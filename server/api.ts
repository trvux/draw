// Mỗi project/folder là một thư mục, mỗi bản vẽ là một file .excalidraw.
import { access, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import type { Node } from "./types"

const EXT = ".excalidraw"
const EMPTY = '{"type":"excalidraw","elements":[],"appState":{},"files":{}}'

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const exists = (p: string) => access(p).then(() => true, () => false)

function check(path: unknown): string {
  const ok =
    typeof path === "string" &&
    path.split("/").every((s) => s && !s.startsWith(".") && !/[\\\0]/.test(s))
  if (!ok) throw new HttpError(400, "Invalid name")
  return path as string
}

export function createHandler(root: string) {
  const trash = join(root, ".trash")
  const dirOf = (path: string) => join(root, check(path))
  const fileOf = (path: string) => dirOf(path) + EXT

  /** Đường dẫn thật của một mục đang tồn tại: thư mục hoặc bản vẽ. */
  async function locate(path: string) {
    for (const [full, dir] of [[dirOf(path), true], [fileOf(path), false]] as const) {
      const info = await stat(full).catch(() => null)
      if (info && info.isDirectory() === dir) return { full, dir }
    }
    throw new HttpError(404, "Not found")
  }

  async function assertFree(path: string) {
    if ((await exists(dirOf(path))) || (await exists(fileOf(path))))
      throw new HttpError(409, "That name already exists")
  }

  async function list(rel = ""): Promise<Node[]> {
    const entries = await readdir(join(root, rel), { withFileTypes: true })
    const nodes = await Promise.all(
      entries
        .filter((e) => !e.name.startsWith("."))
        .filter((e) => e.isDirectory() || e.name.endsWith(EXT))
        .map(async (e): Promise<Node> => {
          const name = e.isDirectory() ? e.name : e.name.slice(0, -EXT.length)
          const path = rel ? `${rel}/${name}` : name
          return e.isDirectory()
            ? { name, path, children: await list(path) }
            : { name, path, updated: Math.round((await stat(join(root, rel, e.name))).mtimeMs) }
        })
    )
    return nodes.sort(
      (a, b) => Number(!a.children) - Number(!b.children) || a.name.localeCompare(b.name, "vi")
    )
  }

  // Mục trong thùng rác: .trash/<id>/meta.json + .trash/<id>/item
  async function trashed(id: string) {
    if (!/^[\w-]+$/.test(id)) throw new HttpError(400, "Invalid id")
    const meta = Bun.file(join(trash, id, "meta.json"))
    if (!(await meta.exists())) throw new HttpError(404, "Not found")
    return { id, ...((await meta.json()) as { path: string; dir: boolean }) }
  }

  async function route(req: Request): Promise<unknown> {
    const url = new URL(req.url)
    const query = (key: string) => url.searchParams.get(key) ?? ""

    switch (`${req.method} ${url.pathname}`) {
      case "GET /api/tree":
        return list()

      case "POST /api/entry": {
        const { path, dir } = await req.json()
        await assertFree(path)
        if (dir) await mkdir(dirOf(path), { recursive: true })
        else {
          await mkdir(dirname(fileOf(path)), { recursive: true })
          await writeFile(fileOf(path), EMPTY, { flag: "wx" })
        }
        return {}
      }

      case "PATCH /api/entry": {
        const { from, to } = await req.json()
        if (from === to) return {}
        const source = await locate(from)
        await assertFree(to)
        if (to.startsWith(from + "/")) throw new HttpError(400, "Cannot move a folder into itself")
        await rename(source.full, source.dir ? dirOf(to) : fileOf(to))
        return {}
      }

      case "DELETE /api/entry": {
        const path = query("path")
        const source = await locate(path)
        const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
        await mkdir(join(trash, id), { recursive: true })
        await writeFile(join(trash, id, "meta.json"), JSON.stringify({ path, dir: source.dir }))
        await rename(source.full, join(trash, id, "item"))
        return { id }
      }

      case "GET /api/file": {
        const file = Bun.file(fileOf(query("path")))
        if (!(await file.exists())) throw new HttpError(404, "Not found")
        return new Response(file, { headers: { "content-type": "application/json" } })
      }

      case "GET /api/thumb": {
        const file = Bun.file(fileOf(query("path")))
        const scene = (await file.exists()) ? await file.json().catch(() => null) : null
        const match = /^data:(image\/(?:webp|png));base64,(.+)$/.exec(scene?.thumbnail ?? "")
        if (!match) throw new HttpError(404, "No thumbnail")
        return new Response(Buffer.from(match[2], "base64"), {
          // URL kèm thời gian sửa (?v=) nên cache được vĩnh viễn.
          headers: { "content-type": match[1], "cache-control": "private, max-age=31536000, immutable" },
        })
      }

      case "PUT /api/file": {
        const path = query("path")
        const full = fileOf(path)
        // ?new: tạo kèm nội dung trong một lần gọi, không bao giờ đè lên mục đã có.
        if (url.searchParams.has("new")) {
          await assertFree(path)
          await mkdir(dirname(full), { recursive: true })
          await writeFile(full, await req.text(), { flag: "wx" })
          return {}
        }
        if (!(await exists(full))) throw new HttpError(404, "The drawing was deleted or renamed")
        // Ghi ra file tạm rồi đổi tên để không bao giờ có file ghi dở.
        const tmp = join(dirname(full), `.${crypto.randomUUID()}.tmp`)
        await writeFile(tmp, await req.text())
        await rename(tmp, full)
        return {}
      }

      case "GET /api/trash": {
        const ids = await readdir(trash).catch(() => [])
        return Promise.all(ids.sort().reverse().map(trashed))
      }

      case "POST /api/trash": {
        const item = await trashed((await req.json()).id)
        await assertFree(item.path)
        const target = item.dir ? dirOf(item.path) : fileOf(item.path)
        await mkdir(dirname(target), { recursive: true })
        await rename(join(trash, item.id, "item"), target)
        await rm(join(trash, item.id), { recursive: true })
        return {}
      }

      case "DELETE /api/trash": {
        const item = await trashed(query("id"))
        await rm(join(trash, item.id), { recursive: true })
        return {}
      }
    }
    throw new HttpError(404, "Not found")
  }

  return async (req: Request): Promise<Response> => {
    try {
      // Chặn trang web khác gửi lệnh ghi bằng phiên đăng nhập của mình.
      if (req.method !== "GET" && req.headers.get("sec-fetch-site") === "cross-site")
        throw new HttpError(403, "Blocked")
      const result = await route(req)
      return result instanceof Response ? result : Response.json(result)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      if (status === 500) console.error(error)
      const message = error instanceof HttpError ? error.message : "Server error"
      return Response.json({ error: message }, { status })
    }
  }
}
