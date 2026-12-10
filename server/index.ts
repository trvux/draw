import { join, resolve } from "node:path"
import { createApp } from "./auth"

const data = resolve(process.env.DATA_DIR ?? "data")
const dist = resolve(import.meta.dir, "../dist")
const api = await createApp(data, {
  passwordHash: process.env.PASSWORD_HASH || undefined,
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || undefined,
  turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || undefined,
})
if (!process.env.TURNSTILE_SECRET_KEY) console.warn("Turnstile is off: TURNSTILE_SECRET_KEY is not set")

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  maxRequestBodySize: 50 * 1024 * 1024,
  async fetch(req, server) {
    const { pathname } = new URL(req.url)
    if (pathname.startsWith("/api/")) {
      // Sau Caddy, IP thật nằm ở cuối X-Forwarded-For.
      const forwarded = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
      return api(req, forwarded || server.requestIP(req)?.address)
    }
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
