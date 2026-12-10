// OAuth 2.1 tối thiểu để client MCP kết nối chỉ bằng URL: đăng ký, người dùng bấm Allow, đổi mã lấy token.
// Token cấp ra là token thường, hiện trong Connect apps và thu hồi được ở đó.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

const CODE_MS = 60_000

type Client = { name: string; uris: string[] }

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } })
const refuse = (error: string, description: string) =>
  json({ error, error_description: description }, 400)

export function publicUrl(req: Request) {
  const url = new URL(req.url)
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1)
  return `${proto}://${req.headers.get("host") ?? url.host}`
}

/** Chỉ https, hoặc http về chính máy người dùng, hoặc scheme riêng của app (cursor://…). */
function safeRedirect(uri: unknown): uri is string {
  const url = typeof uri === "string" ? URL.parse(uri) : null
  if (!url || url.hash) return false
  if (url.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  return !["javascript:", "data:", "file:", "vbscript:"].includes(url.protocol)
}

export function createOAuth(secret: string, issueToken: (user: string, name: string) => Promise<string>) {
  // client_id mang sẵn thông tin và có chữ ký, nên đăng ký không phải lưu gì: ai gọi bao nhiêu cũng được.
  const sign = (data: string) => createHmac("sha256", secret).update(`client.${data}`).digest("base64url")
  const clientId = (client: Client) => {
    const data = Buffer.from(JSON.stringify(client)).toString("base64url")
    return `${data}.${sign(data)}`
  }
  function readClient(id: unknown): Client | undefined {
    const [data, mac] = String(id ?? "").split(".")
    if (!data || !mac) return
    const expected = Buffer.from(sign(data))
    const given = Buffer.from(mac)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return
    return JSON.parse(Buffer.from(data, "base64url").toString())
  }

  const codes = new Map<string, { user: string; clientId: string; uri: string; challenge: string; expires: number }>()

  /** Yêu cầu xin quyền: đúng client đã đăng ký, đúng địa chỉ trả về, có PKCE. */
  function request(params: Record<string, string>) {
    const client = readClient(params.client_id)
    if (!client || !client.uris.includes(params.redirect_uri)) return
    if (!params.code_challenge || params.code_challenge_method !== "S256") return
    return client
  }

  return {
    /** Phần công khai: client chưa có gì trong tay gọi vào. */
    async open(req: Request): Promise<Response | undefined> {
      const { pathname } = new URL(req.url)
      const origin = publicUrl(req)
      if (req.method === "GET" && /^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(pathname))
        return json({ resource: `${origin}/mcp`, authorization_servers: [origin], resource_name: "draw" })
      if (req.method === "GET" && pathname === "/.well-known/oauth-authorization-server")
        return json({
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/oauth/token`,
          registration_endpoint: `${origin}/oauth/register`,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["none"],
          authorization_response_iss_parameter_supported: true,
        })
      if (req.method === "POST" && pathname === "/oauth/register") {
        const body = (await req.json().catch(() => null)) as { client_name?: unknown; redirect_uris?: unknown } | null
        const uris = body?.redirect_uris
        if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every(safeRedirect))
          return refuse("invalid_redirect_uri", "Redirect URIs must use https or point to localhost")
        const name = String(body?.client_name ?? "").trim().slice(0, 40) || "App"
        return json(
          { client_id: clientId({ name, uris }), client_name: name, redirect_uris: uris, token_endpoint_auth_method: "none" },
          201
        )
      }
      if (req.method === "POST" && pathname === "/oauth/token") {
        const form = new URLSearchParams(await req.text())
        const code = form.get("code") ?? ""
        const grant = codes.get(code)
        codes.delete(code)
        const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url")
        if (
          form.get("grant_type") !== "authorization_code" ||
          !grant ||
          grant.expires < Date.now() ||
          grant.clientId !== form.get("client_id") ||
          grant.uri !== form.get("redirect_uri") ||
          grant.challenge !== challenge
        )
          return refuse("invalid_grant", "The code is wrong or has expired")
        const token = await issueToken(grant.user, readClient(grant.clientId)!.name)
        return json({ access_token: token, token_type: "Bearer" })
      }
    },

    /** Phần của người đã đăng nhập: trang Allow hỏi thông tin rồi gửi đồng ý. */
    async consent(req: Request, user: string): Promise<Response> {
      const url = new URL(req.url)
      const params = (
        req.method === "POST" ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams)
      ) as Record<string, string>
      const client = request(params)
      if (!client) return refuse("invalid_request", "This connection request is not valid. Start again from the app.")
      const target = new URL(params.redirect_uri)
      if (req.method !== "POST") return json({ name: client.name, host: target.host || target.protocol })
      for (const [code, grant] of codes) if (grant.expires < Date.now()) codes.delete(code)
      const code = randomBytes(32).toString("base64url")
      codes.set(code, {
        user,
        clientId: params.client_id,
        uri: params.redirect_uri,
        challenge: params.code_challenge,
        expires: Date.now() + CODE_MS,
      })
      target.searchParams.set("code", code)
      target.searchParams.set("iss", publicUrl(req))
      if (params.state) target.searchParams.set("state", params.state)
      return json({ redirect: target.href })
    },
  }
}
