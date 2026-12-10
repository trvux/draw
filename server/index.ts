import { join, resolve } from "node:path"
import { createApp } from "./auth"

const data = resolve(process.env.DATA_DIR ?? "data")
const dist = resolve(import.meta.dir, "../dist")
const port = Number(process.env.PORT ?? 3000)
const api = await createApp(data, {
  bin: process.env.DRAW_BIN || Bun.which("draw") || undefined,
  internalUrl: `http://127.0.0.1:${port}`,
  ffmpeg: process.env.FFMPEG_PATH || Bun.which("ffmpeg") || undefined,
  chrome: process.env.CHROME_PATH || Bun.which("chromium") || undefined,
  passwordHash: process.env.PASSWORD_HASH || undefined,
  devLogin: process.env.DEV_LOGIN === "1",
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || undefined,
  turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || undefined,
})
if (!process.env.TURNSTILE_SECRET_KEY) console.warn("Turnstile is off: TURNSTILE_SECRET_KEY is not set")

const server = Bun.serve({
  port,
  maxRequestBodySize: 50 * 1024 * 1024,
  async fetch(req, server) {
    const { pathname } = new URL(req.url)
    if (pathname === "/mcp" || /^\/(api|oauth|\.well-known\/oauth-[a-z-]+)(\/|$)/.test(pathname)) {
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
    // Không để trang SPA trả lời các câu hỏi dò khác của client.
    if (pathname.startsWith("/.well-known/")) return new Response(null, { status: 404 })
    return new Response(Bun.file(join(dist, "index.html")), {
      // Không cho trang khác nhúng, để không ai lừa bấm nút Allow.
      headers: { "x-frame-options": "DENY" },
    })
  },
})
console.log(`http://localhost:${server.port}`)
