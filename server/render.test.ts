import { afterAll, expect, test } from "bun:test"
import { join } from "node:path"
import { createRenderer } from "./render"

const dist = join(import.meta.dir, "../dist")
const chrome = process.env.CHROME_PATH

test("without Chromium it says so instead of hanging", async () => {
  await expect(createRenderer("http://x/render.html", undefined).image(null, "png")).rejects.toThrow("not set up")
})

// Cần Chromium và `bun run build` (trang render nằm trong dist); không có thì bỏ qua.
const real = chrome && (await Bun.file(join(dist, "render.html")).exists()) ? test : test.skip

const site = Bun.serve({
  port: 0,
  async fetch(req) {
    const file = Bun.file(join(dist, new URL(req.url).pathname))
    return (await file.exists()) ? new Response(file) : new Response("", { status: 404 })
  },
})
afterAll(() => site.stop(true))

const scene = {
  elements: [
    { id: "a", type: "rectangle", x: 0, y: 0, width: 120, height: 60, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, groupIds: [], frameId: null, index: "a0", roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false },
  ],
  appState: {},
  files: {},
}

real("renders PNG and SVG from one warm page", async () => {
  const render = createRenderer(`http://127.0.0.1:${site.port}/render.html`, chrome)
  const png = (await render.image(scene, "png")) as Blob
  expect([...new Uint8Array(await png.arrayBuffer()).slice(1, 4)]).toEqual([0x50, 0x4e, 0x47])
  expect(await render.image(scene, "svg")).toContain("<svg")
  expect(await render.image(scene, "png")).toBeInstanceOf(Blob)
}, 60_000)
