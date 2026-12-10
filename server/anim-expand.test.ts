import { expect, test } from "bun:test"
import { expand } from "./anim-expand"
import { parseAnim } from "./anim"

const text = (s: string) => expand(s).map((l) => l.text)

test("repeat, nested repeat and expressions", () => {
  expect(text("repeat 3 as i\nat {i*0.5+1} drop b{i}\nend")).toEqual(["at 1 drop b0", "at 1.5 drop b1", "at 2 drop b2"])
  expect(text("repeat 2 as r\nrepeat 2 as c\nx {r*10+c}\nend\nend")).toEqual(["x 0", "x 1", "x 10", "x 11"])
  expect(text("p {(1+2)*3-4/2} {7%4} {floor(2.9)} {max(1,5)} {abs(-3)}")).toEqual(["p 7 3 2 5 3"])
})

test("rand and pick follow the seed, so the same script gives the same scene", () => {
  const a = text("seed 7\nrepeat 5\nv {rand(0,1)} {pick(a,b,c)}\nend")
  const b = text("seed 7\nrepeat 5\nv {rand(0,1)} {pick(a,b,c)}\nend")
  const c = text("seed 8\nrepeat 5\nv {rand(0,1)} {pick(a,b,c)}\nend")
  expect(a).toEqual(b)
  expect(a).not.toEqual(c)
  expect(new Set(a).size).toBeGreaterThan(1)
})

test("errors point at the original line", () => {
  expect(() => expand("a\nrepeat 3\nb {nope}\nend")).toThrow("line 3: {nope}: unknown name nope")
  expect(() => expand("repeat 3\nb")).toThrow("line 1: repeat without end")
  expect(() => expand("end")).toThrow("line 1: end without repeat")
  expect(() => expand("repeat 5000\nx\nend")).toThrow("0 to 1000")
  expect(() => expand("repeat 1000\nrepeat 1000\nx\nend\nend")).toThrow("more than 5000 lines")
  expect(() => parseAnim("layer a = x/y\nrepeat 2 as i\nbody b{i} = x/y at 0,0 nonsense 1\nend")).toThrow("line 3")
})

test("kinematic bodies take move events", () => {
  const spec = parseAnim("layer a = x/y\nbody plat = x/p at 100,200 kinematic vel 50,0\nat 2 move plat -50,0 0.5")
  expect(spec.timeline[0]!.op).toEqual({ op: "move", body: "plat", v: [-50, 0], w: 0.5 })
  expect(() => parseAnim("body b = x/p at 0,0\nat 1 move b 1,1")).toThrow("not kinematic")
})
