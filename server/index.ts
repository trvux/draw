import { mkdir } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createHandler } from "./api"

const data = resolve(process.env.DATA_DIR ?? "data")
const dist = resolve(import.meta.dir, "../dist")
await mkdir(data, { recursive: true })
const api = createHandler(data)

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  maxRequestBodySize: 50 * 1024 * 1024,
  async fetch(req) {
    const { pathname } = new URL(req.url)
    if (pathname.startsWith("/api/")) return api(req)
    const path = join(dist, pathname)
    const file = Bun.file(path)
    if (path.startsWith(dist + "/") && (await file.exists())) {
      const immutable = /^\/(assets|fonts)\//.test(pathname)
      return new Response(file, {
        headers: immutable ? { "cache-control": "public, max-age=31536000, immutable" } : {},
      })
    }
    return new Response(Bun.file(join(dist, "index.html")))
  },
})
console.log(`http://localhost:${server.port}`)
