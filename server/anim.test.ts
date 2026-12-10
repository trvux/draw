import { expect, test } from "bun:test"
import { parseAnim, paths } from "./anim"

const story = `
size 1280,720
fps 30
time 4
background #0b1330
point A = 225,250
layer city = sp/bg fit parallax 0.5
body hero = sp/s at 100,300 density 2 restitution 0.1 attach hand=93,12
pose hero fly = sp/t
rope web = hero.hand A len 230 color #fff width 4
at 1.5 cut web
at 1.5 pose hero fly
at 1.5 kick hero 120,-300
camera follow hero lag 0.2
ground 650
`

test("it reads layers, bodies, joints, events and the camera", () => {
  const s = parseAnim(story)
  expect([s.w, s.h, s.fps, s.time, s.background]).toEqual([1280, 720, 30, 4, "#0b1330"])
  expect(s.items.map((i) => i.kind)).toEqual(["layer", "body"])
  const hero = s.items[1]!
  expect(hero.kind === "body" && [hero.density, hero.restitution, hero.attach.hand]).toEqual([2, 0.1, [93, 12]])
  expect(s.timeline.map((e) => [e.t, e.op.op])).toEqual([[0, "joint"], [0, "camera"], [1.5, "cut"], [1.5, "pose"], [1.5, "kick"]])
  expect(s.statics).toEqual([{ kind: "ground", y: 650, friction: 0.5, restitution: 0.2 }])
  expect(paths(s).sort()).toEqual(["sp/bg", "sp/s", "sp/t"])
})

test("errors name the line and what to change", () => {
  const cases: [string, string][] = [
    ["layer a = x\nbody b = y", "line 2: body needs at x,y"],
    ["body b = y at 1,1\nrope r = b.hand b.hand", "line 2: rope: body b has no attach point hand (add: attach hand=x,y)"],
    ["body b = y at 1,1 attach h=1,1\nrope r = b.h nowhere", `line 2: rope: "nowhere" is neither a point nor body.attach`],
    ["fps 25", "line 1: fps must be one of 12, 15, 20, 24, 30, 40, 48, 60 (it must divide 240)"],
    ["time 5\nat 9 cut x", "line 2: at 9: outside 0..5 s (set time first)"],
    ["layer a = x\nlayer a = y", "line 2: the name a is already used"],
    ["body b = x at 1,1 density 0", "line 1: density must be above 0"],
    ["body b = x at 1,1 colour red", `line 1: body: unknown option "colour"`],
    ["jump 1", `line 1: unknown command "jump"`],
    ["", "nothing to animate: add a layer or body"],
    ["time 60\nfps 60\nlayer a = x", "at most 1800 frames (time x fps)"],
  ]
  for (const [src, message] of cases) expect(() => parseAnim(src)).toThrow(message)
})

test("machines: hold/drop, motors, spin and hz parse; misuse is explained", () => {
  const spec = parseAnim(`size 400,300
hz 60
fps 30
time 3
point A = 100,100
body gear = a/g at 100,100 circle attach c=20,20
body ball = a/b at 200,0 hold
pin axle = gear.c A motor 2 force 500
at 1 drop ball
at 1.5 spin axle -3`)
  expect(spec.hz).toBe(60)
  const gear = spec.items.find((i) => i.kind === "body" && i.name === "gear")
  const ball = spec.items.find((i) => i.kind === "body" && i.name === "ball")
  expect(ball && ball.kind === "body" && ball.hold).toBe(true)
  expect(gear && gear.kind === "body" && gear.hold).toBe(false)
  expect(spec.timeline[0]!.op).toMatchObject({ op: "joint", joint: { kind: "pin", motor: 2, force: 500 } })
  expect(spec.timeline.map((e) => e.op.op)).toEqual(["joint", "drop", "spin"])
  expect(() => parseAnim("body a = x/y at 0,0\nat 1 drop a")).toThrow("not held")
  expect(() => parseAnim("hz 50")).toThrow("hz must be one of")
  expect(() => parseAnim("fps 24\nhz 60\ntime 1\nlayer a = x/y")).toThrow("multiple of fps")
  expect(() => parseAnim("point A = 0,0\nbody a = x/y at 0,0 attach h=1,1\nrope r = a.h A motor 2")).toThrow("motor only works on pin")
})
