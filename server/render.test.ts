import { afterAll, expect, test } from "bun:test"
import { join } from "node:path"
import { parseAnim } from "./anim"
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

real("simulates real physics and composites layers into JPEG frames", async () => {
  const render = createRenderer(`http://127.0.0.1:${site.port}/render.html`, chrome)
  const box = (x: number, y: number, w: number, h: number) => ({ ...scene.elements[0]!, x, y, width: w, height: h })
  const spec = parseAnim("size 400,300\nfps 30\ntime 1\nground 280\nlayer sky = a/sky\nbody ball = a/ball at 200,20 circle restitution 0.6")
  const drawings = { "a/sky": { elements: [box(0, 0, 400, 300)] }, "a/ball": { elements: [box(0, 0, 40, 40)] } }
  const out = await render.anim(spec, drawings)
  if (Array.isArray(out)) {
    expect(out).toHaveLength(30) // no WebCodecs: one JPEG per frame
    expect([...new Uint8Array(await out[0]!.arrayBuffer()).slice(0, 2)]).toEqual([0xff, 0xd8])
  } else {
    const ivf = new Uint8Array(await out.arrayBuffer())
    expect(Buffer.from(ivf.slice(0, 4)).toString()).toBe("DKIF") // WebCodecs: one IVF file
    expect(new DataView(ivf.buffer).getUint32(24, true)).toBe(30) // 30 frames
  }
  const trace = await render.trace(spec, drawings)
  const y = trace.map((r) => r.bodies[0]!.y)
  expect(y[0]).toBeCloseTo(20, 0)
  expect(y[15]!).toBeGreaterThan(y[5]!) // falls
  // free fall for 0.5 s at 9.81 m/s2 and 100 px/m is 0.5 * 981 * 0.25 = 122 px (rope-free, ground not reached yet)
  expect(y[15]! - y[0]!).toBeGreaterThan(110)
  expect(y[15]! - y[0]!).toBeLessThan(135)
  expect(Math.max(...y)).toBeLessThan(281) // never goes through the ground
}, 60_000)

real("motors turn pinned bodies, held bodies wait for their drop, gravity follows hz", async () => {
  const render = createRenderer(`http://127.0.0.1:${site.port}/render.html`, chrome)
  const box = (w: number, h: number) => ({ ...scene.elements[0]!, x: 0, y: 0, width: w, height: h })
  const spec = parseAnim(`size 400,300
fps 30
hz 60
time 2
point P = 100,150
body wheel = a/w at 100,150 circle attach c=20,20 density 1
body ball = a/b at 300,20 hold
pin axle = wheel.c P motor 3 force 1000
at 1 drop ball`)
  const trace = await render.trace(spec, { "a/w": { elements: [box(40, 40)] }, "a/b": { elements: [box(20, 20)] } })
  const wheel = trace.map((r) => r.bodies[0]!), ball = trace.map((r) => r.bodies[1]!)
  expect(Math.abs(wheel[14]!.angle)).toBeGreaterThan(1) // spinning at about 3 rad/s (angle wraps at pi)
  expect(wheel[59]!.x).toBeCloseTo(100, 0) // but pinned in place
  expect(ball[25]!.y).toBeCloseTo(20, 0) // held until t = 1 s
  expect(ball[59]!.y).toBeGreaterThan(100) // then falls
}, 60_000)

real("kinematic platforms move on command and carry what stands on them", async () => {
  const render = createRenderer(`http://127.0.0.1:${site.port}/render.html`, chrome)
  const box = (w: number, h: number) => ({ ...scene.elements[0]!, x: 0, y: 0, width: w, height: h })
  const spec = parseAnim(`size 600,300
fps 30
hz 60
time 3
body plat = a/p at 100,200 kinematic vel 100,0
body crate = a/c at 100,175 friction 1
at 2 move plat -100,0`)
  const trace = await render.trace(spec, { "a/p": { elements: [box(200, 20)] }, "a/c": { elements: [box(30, 30)] } })
  const plat = trace.map((r) => r.bodies[0]!), crate = trace.map((r) => r.bodies[1]!)
  expect(plat[59]!.x).toBeGreaterThan(190) // 100 px/s for 2 s
  expect(plat[59]!.y).toBeCloseTo(200, 0) // not pushed by gravity or the crate
  expect(crate[59]!.x).toBeGreaterThan(150) // rode along
  expect(plat[89]!.x).toBeLessThan(plat[59]!.x) // reversed after the move event
}, 60_000)

real("a generative script (repeat, rand, kinematic) renders to one valid IVF file", async () => {
  const render = createRenderer(`http://127.0.0.1:${site.port}/render.html`, chrome)
  const box = (w: number, h: number) => ({ ...scene.elements[0]!, x: 0, y: 0, width: w, height: h })
  const spec = parseAnim(`size 320,240
fps 30
time 1
seed 4
layer bg = a/bg
ground 220
body lift = a/lift at 160,200 kinematic vel 40,0
repeat 12 as i
  body b{i} = a/b at {30+i*20},{-20-i*15} circle restitution {rand(0.2,0.8)}
end`)
  const out = await render.anim(spec, { "a/bg": { elements: [box(320, 240)] }, "a/lift": { elements: [box(120, 10)] }, "a/b": { elements: [box(16, 16)] } })
  expect(Array.isArray(out)).toBe(false)
  const ivf = new Uint8Array(await (out as Blob).arrayBuffer())
  expect(Buffer.from(ivf.slice(0, 4)).toString()).toBe("DKIF")
  expect(new DataView(ivf.buffer).getUint32(24, true)).toBe(30)
}, 60_000)
