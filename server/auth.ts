// Đăng nhập, đăng ký, và chia kho: mỗi người một thư mục data/users/<tên>.
import { parseAnim, paths } from "./anim"
import { mkdir, readdir, rename, stat } from "node:fs/promises"
import { join } from "node:path"
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

import { createHandler } from "./api"
import { serveMcp } from "./mcp"
import { createRenderer, type Format } from "./render"
import { encode, fromIvf, MAX_FRAMES } from "./video"
import { createOAuth, publicUrl } from "./oauth"
import type { Member, Token } from "./types"

type StoredToken = Token & { hash: string; oauth?: boolean }
type User = { name: string; admin: boolean; hash?: string; tokens?: StoredToken[] }

export type Config = {
  /** Mật khẩu của admin (bcrypt), đặt bằng deploy/set-password. */
  passwordHash?: string
  turnstileSiteKey?: string
  /** Chỉ bản chạy thử trên máy: GET /api/dev-login đăng nhập thẳng bằng tài khoản đầu tiên. */
  devLogin?: boolean
  turnstileSecretKey?: string
  adminName?: string
  /** Binary `draw` cho MCP, và địa chỉ server nhìn từ chính nó. */
  bin?: string
  internalUrl?: string
  /** Đường dẫn Chromium; không có thì /api/render báo chưa cài. */
  chrome?: string
  /** Đường dẫn ffmpeg; không có thì /api/video báo chưa cài. */
  ffmpeg?: string
  verifyHuman?: (token: string, ip: string) => Promise<boolean>
}

const DAY = 86_400_000
const SESSION_DAYS = 30
// Ai cũng đăng ký được, nên chặn việc tạo hàng loạt và làm đầy ổ đĩa.
const SIGNUPS_PER_IP = 3
const MAX_USERS = 20
const QUOTA = 200 * 1024 * 1024
const TRIES = 5
const MAX_TOKENS = 10
const LOCK_MS = 15 * 60_000
const NAME = /^[a-z0-9][a-z0-9_-]{1,19}$/

// Token cho CLI chỉ đụng được bản vẽ, không quản lý thành viên hay tạo token mới.
const TOKEN_PATHS = new Set(["/api/tree", "/api/entry", "/api/file", "/api/render", "/api/video", "/api/anim"])
const digest = (token: string) => createHash("sha256").update(token).digest("hex")

const fail = (status: number, error: string) => Response.json({ error }, { status })

async function readJson<T>(path: string, fallback: T): Promise<T> {
  const file = Bun.file(path)
  return (await file.exists()) ? ((await file.json()) as T) : fallback
}

async function writeJson(path: string, value: unknown) {
  const tmp = `${path}.${crypto.randomUUID()}.tmp`
  await Bun.write(tmp, JSON.stringify(value), { mode: 0o600 })
  await rename(tmp, path)
}

async function sizeOf(dir: string): Promise<number> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
  const sizes = await Promise.all(
    entries.filter((e) => e.isFile()).map((e) => stat(join(e.parentPath, e.name)).then((i) => i.size, () => 0))
  )
  return sizes.reduce((a, b) => a + b, 0)
}

/** Bản cũ chỉ có một người, bản vẽ nằm thẳng trong data/: chuyển hết vào kho của admin. */
async function migrate(data: string, admin: string) {
  const old = (await readdir(data)).filter((n) => n === ".trash" || !n.startsWith("."))
  const staging = join(data, ".migrate")
  await mkdir(staging, { recursive: true })
  for (const name of old) await rename(join(data, name), join(staging, name))
  await mkdir(join(data, "users"), { recursive: true })
  await rename(staging, join(data, "users", admin))
}

export async function createApp(data: string, config: Config) {
  const usersPath = join(data, ".users.json")
  const secretPath = join(data, ".secret")
  await mkdir(data, { recursive: true })
  const render = createRenderer(`${config.internalUrl}/render.html`, config.chrome)

  let users = await readJson<(User & { token?: string })[]>(usersPath, [])
  // Bản trước chỉ có một token mỗi người: đưa vào danh sách để token đang dùng vẫn chạy.
  users = users.map(({ token, ...u }) =>
    token ? { ...u, tokens: [{ id: crypto.randomUUID(), name: "CLI", created: Date.now(), hash: token }] } : u
  )
  if (users.length === 0 && config.passwordHash) {
    const admin = config.adminName ?? "vux"
    await migrate(data, admin)
    users = [{ name: admin, admin: true }]
    await writeJson(usersPath, users)
  }
  if (!(await Bun.file(secretPath).exists()))
    await Bun.write(secretPath, randomBytes(32).toString("hex"), { mode: 0o600 })
  const secret = await Bun.file(secretPath).text()

  const hashOf = (user: User) => (user.admin ? config.passwordHash : user.hash) ?? ""
  // Chữ ký gồm cả mật khẩu đã mã hoá: đổi mật khẩu hay xoá người là phiên cũ hết hiệu lực.
  const sign = (user: User, expires: number) =>
    createHmac("sha256", secret).update(`${user.name}.${expires}.${hashOf(user)}`).digest("base64url")

  function sessionUser(req: Request): User | undefined {
    const value = /(?:^|; )session=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1]
    const [name, expires, mac] = value?.split(".") ?? []
    const user = users.find((u) => u.name === name)
    if (!user || !mac || !(Number(expires) > Date.now())) return
    const expected = Buffer.from(sign(user, Number(expires)))
    const given = Buffer.from(mac)
    if (given.length === expected.length && timingSafeEqual(given, expected)) return user
  }

  const bearer = (req: Request) => /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1]
  function tokenUser(req: Request): User | undefined {
    const token = bearer(req)
    if (!token) return
    const hashed = digest(token)
    return users.find((u) => u.tokens?.some((t) => t.hash === hashed))
  }

  const tokensOf = (name: string) => users.find((u) => u.name === name)?.tokens ?? []
  async function saveTokens(name: string, tokens: StoredToken[]) {
    users = users.map((u) => (u.name === name ? { ...u, tokens } : u))
    await writeJson(usersPath, users)
  }
  async function issueToken(user: string, name: string, oauth = false) {
    let tokens = tokensOf(user)
    // App kết nối lại nhiều lần thì bỏ token OAuth cũ nhất, khỏi kẹt ở giới hạn.
    const stale = oauth && tokens.length >= MAX_TOKENS ? tokens.find((t) => t.oauth) : undefined
    tokens = tokens.filter((t) => t !== stale)
    const token = `draw_${randomBytes(24).toString("base64url")}`
    const id = crypto.randomUUID()
    await saveTokens(user, [...tokens, { id, name, created: Date.now(), hash: digest(token), oauth }])
    return { id, token }
  }
  const oauth = createOAuth(secret, async (user, name) => (await issueToken(user, name, true)).token)

  const cookie = (req: Request, value: string, maxAge: number) =>
    `session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
    (req.headers.get("x-forwarded-proto") === "https" ? "; Secure" : "")

  function signedIn(req: Request, user: User) {
    const expires = Date.now() + SESSION_DAYS * DAY
    const value = `${user.name}.${expires}.${sign(user, expires)}`
    return Response.json(
      { name: user.name, admin: user.admin },
      { headers: { "set-cookie": cookie(req, value, (SESSION_DAYS * DAY) / 1000) } }
    )
  }

  const verifyHuman =
    config.verifyHuman ??
    (async (token: string, ip: string) => {
      if (!config.turnstileSecretKey) return true
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: new URLSearchParams({ secret: config.turnstileSecretKey, response: token, remoteip: ip }),
      })
      return ((await res.json()) as { success: boolean }).success
    })

  // Không có Turnstile thì đóng đăng ký, kẻo bot tạo tài khoản thoải mái.
  const signup = !!(config.verifyHuman || config.turnstileSecretKey) && !!config.passwordHash
  const created = new Map<string, number[]>()

  // Đếm lần thử theo IP, trong bộ nhớ là đủ cho một máy chủ.
  const tries = new Map<string, { count: number; until: number }>()
  function attempt(ip: string) {
    const now = Date.now()
    for (const [key, t] of tries) if (t.until < now) tries.delete(key)
    const t = tries.get(ip) ?? { count: 0, until: now + LOCK_MS }
    if (t.count >= TRIES) return false
    tries.set(ip, { ...t, count: t.count + 1 })
    return true
  }

  const dummy = await Bun.password.hash("not a real password", { algorithm: "bcrypt", cost: 10 })
  const stores = new Map<string, ReturnType<typeof createHandler>>()
  async function store(name: string) {
    let handler = stores.get(name)
    if (!handler) {
      const root = join(data, "users", name)
      await mkdir(root, { recursive: true })
      stores.set(name, (handler = createHandler(root)))
    }
    return handler
  }

  async function route(req: Request, ip: string): Promise<Response> {
    const url = new URL(req.url)
    const me = sessionUser(req)
    const body = async () => ((await req.json().catch(() => null)) ?? {}) as Record<string, string>

    if (url.pathname === "/mcp") {
      if (!tokenUser(req)) {
        const metadata = `${publicUrl(req)}/.well-known/oauth-protected-resource/mcp`
        return new Response(null, {
          status: 401,
          headers: { "www-authenticate": `Bearer resource_metadata="${metadata}"` },
        })
      }
      if (!config.bin || !config.internalUrl) return fail(503, "MCP is not set up on this server")
      return serveMcp(req, bearer(req)!, publicUrl(req), { bin: config.bin, internalUrl: config.internalUrl })
    }
    const open = await oauth.open(req)
    if (open) return open

    switch (`${req.method} ${url.pathname}`) {
      case "GET /api/session":
        return Response.json({
          user: me ? { name: me.name, admin: me.admin } : null,
          siteKey: config.turnstileSiteKey ?? null,
          signup,
        })

      case "POST /api/login": {
        const { name, password, turnstile } = await body()
        if (!attempt(ip)) return fail(429, "Too many attempts. Try again in 15 minutes.")
        if (!(await verifyHuman(turnstile ?? "", ip))) return fail(403, "Verification failed. Try again.")
        const user = users.find((u) => u.name === String(name).trim().toLowerCase())
        const hash = user && hashOf(user)
        // Luôn so mật khẩu, kể cả khi sai tên, để không lộ tên nào có thật.
        const ok = await Bun.password.verify(String(password ?? ""), hash || dummy).catch(() => false)
        if (!user || !hash || !ok) return fail(401, "Wrong username or password")
        tries.delete(ip)
        return signedIn(req, user)
      }

      case "GET /api/dev-login": {
        // Chỉ khi bật cờ và chỉ từ localhost, để bản thật không bao giờ có cửa này.
        if (!config.devLogin || !["localhost", "127.0.0.1"].includes(url.hostname)) return fail(404, "Not found")
        const first = users[0]
        if (!first) return fail(404, "Not found")
        const cookieHeader = (await signedIn(req, first)).headers.get("set-cookie") ?? ""
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": cookieHeader } })
      }

      case "POST /api/logout":
        return Response.json({}, { headers: { "set-cookie": cookie(req, "", 0) } })

      case "POST /api/signup": {
        const { name, password, turnstile } = await body()
        if (!signup) return fail(403, "Sign-up is closed")
        if (!(await verifyHuman(turnstile ?? "", ip))) return fail(403, "Verification failed. Try again.")
        const clean = String(name ?? "").trim().toLowerCase()
        if (!NAME.test(clean)) return fail(400, "Username: 2–20 letters, numbers, - or _")
        if (String(password ?? "").length < 8) return fail(400, "Password needs at least 8 characters")
        const hash = await Bun.password.hash(password)
        // Kiểm sau khi chờ rồi thêm ngay, để hai yêu cầu cùng lúc không lọt qua.
        const recent = (created.get(ip) ?? []).filter((t) => t > Date.now() - DAY)
        if (recent.length >= SIGNUPS_PER_IP) return fail(429, "Too many new accounts. Try again tomorrow.")
        if (users.some((u) => u.name === clean)) return fail(409, "That username is taken")
        if (users.length >= MAX_USERS) return fail(403, "No more accounts can be created")
        const user = { name: clean, admin: false, hash }
        users = [...users, user]
        created.set(ip, [...recent, Date.now()])
        await writeJson(usersPath, users)
        return signedIn(req, user)
      }
    }

    const user = me ?? (TOKEN_PATHS.has(url.pathname) ? tokenUser(req) : undefined)
    if (!user) return fail(401, "Sign in required")

    if (url.pathname === "/api/authorize") return oauth.consent(req, user.name)

    // Mỗi client một token để thu hồi riêng được. Chuỗi token chỉ hiện đúng một lần.
    if (url.pathname === "/api/token") {
      const tokens = tokensOf(user.name)
      switch (req.method) {
        case "GET":
          return Response.json(tokens.map(({ id, name, created }): Token => ({ id, name, created })))
        case "POST": {
          const name = String((await body()).name ?? "").trim().slice(0, 40) || "token"
          if (tokens.length >= MAX_TOKENS) return fail(400, `At most ${MAX_TOKENS} tokens. Remove one first.`)
          return Response.json(await issueToken(user.name, name))
        }
        case "DELETE":
          await saveTokens(user.name, tokens.filter((t) => t.id !== url.searchParams.get("id")))
          return Response.json({})
      }
      return fail(404, "Not found")
    }

    if (url.pathname === "/api/members") {
      if (!user.admin) return fail(403, "Only the admin can manage members")
      switch (`${req.method} ${url.pathname}`) {
        case "GET /api/members":
          return Response.json(users.map(({ name, admin }): Member => ({ name, admin })))
        case "DELETE /api/members": {
          const user = users.find((u) => u.name === url.searchParams.get("name"))
          if (!user || user.admin) return fail(400, "Cannot remove this member")
          users = users.filter((u) => u !== user)
          stores.delete(user.name)
          await writeJson(usersPath, users)
          // Cất bản vẽ sang chỗ khác, để người sau trùng tên không thừa hưởng.
          await mkdir(join(data, "removed"), { recursive: true })
          await rename(join(data, "users", user.name), join(data, "removed", `${user.name}-${Date.now()}`)).catch(() => {})
          return Response.json({})
        }
      }
      return fail(404, "Not found")
    }

    const handle = await store(user.name)

    if (url.pathname === "/api/video" && req.method === "GET") {
      const step = Number(url.searchParams.get("step") ?? 0.8)
      const moving = Number(url.searchParams.get("tween") ?? 0) > 0 // khung chuyển động cần giữ cảnh chính rất ngắn
      if (!(step >= (moving ? 0.02 : 0.2) && step <= 10)) return fail(400, `step must be between ${moving ? 0.02 : 0.2} and 10 seconds`)
      // Một bản vẽ: hiện dần từng phần tử. Nhiều bản vẽ: mỗi bản một cảnh, nối nhau như hoạt hình tĩnh.
      const scenes: unknown[] = []
      for (const path of url.searchParams.getAll("path")) {
        const file = await handle(new Request(new URL(`/api/file?path=${encodeURIComponent(path)}`, url)))
        if (!file.ok) return file
        scenes.push(await file.json())
      }
      if (scenes.length === 0) return fail(400, "path is required")
      const tween = Number(url.searchParams.get("tween") ?? 0)
      if (!Number.isInteger(tween) || tween < 0 || tween > 30) return fail(400, "tween must be a whole number from 0 to 30")
      const fps = Number(url.searchParams.get("fps") ?? 10)
      if (!Number.isInteger(fps) || fps < 5 || fps > 30) return fail(400, "fps must be a whole number from 5 to 30")
      const ease = url.searchParams.get("ease") ?? "linear"
      if (ease !== "linear" && ease !== "smooth") return fail(400, "ease must be linear or smooth")
      try {
        // Có khung chuyển động: video chạy 10 khung/giây, cảnh chính giữ `step` giây.
        const smooth = tween > 0 && scenes.length > 1
        const frames =
          scenes.length === 1
            ? await render.frames(scenes[0], MAX_FRAMES)
            : await render.finals(scenes, MAX_FRAMES, tween, smooth ? Math.max(1, Math.round(step * fps)) : 1, ease === "smooth")
        return new Response(await encode(frames, smooth ? 1 / fps : step, config.ffmpeg, fps), { headers: { "content-type": "video/mp4" } })
      } catch (e) {
        return fail(503, (e as Error).message)
      }
    }

    if (url.pathname === "/api/anim" && req.method === "POST") {
      const source = await req.text()
      if (source.length > 64_000) return fail(413, "The script is too long (64 KB at most)")
      let spec
      try {
        spec = parseAnim(source)
      } catch (e) {
        return fail(400, (e as Error).message)
      }
      const drawings: Record<string, unknown> = {}
      for (const path of paths(spec)) {
        const file = await handle(new Request(new URL(`/api/file?path=${encodeURIComponent(path)}`, url)))
        if (!file.ok) return fail(file.status, `drawing ${path}: ${((await file.json().catch(() => ({}))) as { error?: string }).error ?? "not found"}`)
        drawings[path] = await file.json()
      }
      try {
        if (url.searchParams.has("check")) {
          const names = spec.items.flatMap((i) => (i.kind === "body" ? [i.name] : []))
          const every = Math.max(1, Math.round(spec.fps / 2)) // mỗi nửa giây một dòng
          const rows = (await render.trace(spec, drawings)).filter((_, k) => k % every === 0)
          const text = rows
            .map((r) => `t=${r.t.toFixed(1)}s  ` + r.bodies.map((b, i) => `${names[i]} (${Math.round(b.x)}, ${Math.round(b.y)}) ${Math.round((b.angle * 180) / Math.PI)}deg`).join("  "))
            .join("\n")
          return new Response(text + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } })
        }
        const out = await render.anim(spec, drawings)
        const video = Array.isArray(out) ? await encode(out, 1 / spec.fps, config.ffmpeg, spec.fps, true) : await fromIvf(out, config.ffmpeg)
        return new Response(video, { headers: { "content-type": "video/mp4" } })
      } catch (e) {
        return fail(503, (e as Error).message)
      }
    }

    // Bản vẽ tạo bằng dòng lệnh chưa từng mở trong trình soạn nên chưa có ảnh nhỏ: dựng ngay lúc cần.
    // Địa chỉ có ?v=thời-gian-sửa nên trình duyệt giữ ảnh cho tới khi bản vẽ đổi.
    if (url.pathname === "/api/thumb" && req.method === "GET") {
      const stored = await handle(req)
      if (stored.status !== 404) return stored
      const file = await handle(new Request(new URL(`/api/file?path=${encodeURIComponent(url.searchParams.get("path") ?? "")}`, url)))
      if (!file.ok) return stored
      try {
        const scene = await file.json()
        if (!scene.elements?.some((e: { isDeleted?: boolean }) => !e.isDeleted)) return stored
        // Cỡ ảnh nhỏ cố định (~640 px ngang) dù bản vẽ nhỏ hay lớn: nhỏ thì phóng lên, lớn thì thu xuống.
        const live = scene.elements.filter((e: { isDeleted?: boolean }) => !e.isDeleted) as { x: number; width: number }[]
        const span = Math.max(1, Math.max(...live.map((e) => e.x + e.width)) - Math.min(...live.map((e) => e.x)))
        const out = (await render.image(scene, "png", Math.min(4, Math.max(0.1, 640 / span)))) as Blob
        return new Response(out, { headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" } })
      } catch {
        return stored
      }
    }

    if (url.pathname === "/api/render" && req.method === "GET") {
      const format = url.searchParams.get("format") ?? "png"
      if (format !== "png" && format !== "svg") return fail(400, "format must be png or svg")
      const file = await handle(new Request(new URL(`/api/file${url.search}`, url)))
      if (!file.ok) return file
      try {
        const out = await render.image(await file.json(), format as Format)
        return new Response(out, { headers: { "content-type": format === "png" ? "image/png" : "image/svg+xml" } })
      } catch (e) {
        return fail(503, (e as Error).message)
      }
    }
    const grows = req.method === "PUT" || req.method === "POST"
    if (grows && !user.admin && (await sizeOf(join(data, "users", user.name))) > QUOTA)
      return fail(507, "Your space is full. Empty the trash or delete drawings.")
    return handle(req)
  }

  return async (req: Request, ip = "local"): Promise<Response> => {
    // Chặn trang web khác gửi lệnh ghi bằng phiên đăng nhập của mình.
    // /mcp và /oauth/ không dùng cookie nên không cần chặn.
    const { pathname } = new URL(req.url)
    const cookieless = pathname === "/mcp" || pathname.startsWith("/oauth/")
    if (!cookieless && req.method !== "GET" && req.headers.get("sec-fetch-site") === "cross-site")
      return fail(403, "Blocked")
    try {
      return await route(req, ip)
    } catch (error) {
      console.error(error)
      return fail(500, "Server error")
    }
  }
}
