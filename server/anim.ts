// Đọc script hoạt hình (mỗi dòng một lệnh) thành Spec. Lỗi nêu số dòng để LLM sửa đúng dòng đó.
import { expand } from "./anim-expand"
import { STEPS_PER_SECOND, type Item, type Joint, type Op, type Spec, type Static, type Vec } from "../src/anim-spec"

export const MAX_ANIM_FRAMES = 1800
const FPS = [12, 15, 20, 24, 30, 40, 48, 60] // phải chia hết số bước mô phỏng mỗi giây (hz)
const HZ = [60, 120, 240, 480]
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const NAME = /^[A-Za-z][A-Za-z0-9_-]*$/

class Bad extends Error {}
const bad = (m: string): never => {
  throw new Bad(m)
}

function num(tok: string | undefined, what: string): number {
  const n = Number(tok)
  if (tok === undefined || tok === "" || !Number.isFinite(n)) bad(`${what} needs a number, got ${JSON.stringify(tok ?? "nothing")}`)
  return n
}
function vec(tok: string | undefined, what: string): Vec {
  const parts = (tok ?? "").split(",")
  if (parts.length !== 2) bad(`${what} needs x,y, got ${JSON.stringify(tok ?? "nothing")}`)
  return [num(parts[0], what), num(parts[1], what)]
}
function name(tok: string | undefined, what: string): string {
  if (!tok || !NAME.test(tok)) bad(`${what} needs a name (letters, digits, - and _), got ${JSON.stringify(tok ?? "nothing")}`)
  return tok!
}
const colour = (tok: string | undefined) => (tok && HEX.test(tok) ? tok : bad(`colour needs #rgb or #rrggbb, got ${JSON.stringify(tok ?? "nothing")}`))

export function parseAnim(source: string): Spec {
  const spec: Spec = {
    w: 1280, h: 720, fps: 30, hz: STEPS_PER_SECOND, time: 5, gravity: 9.81, pxm: 100, background: "#ffffff",
    points: {}, items: [], statics: [], timeline: [],
  }
  const bodies = new Map<string, Extract<Item, { kind: "body" }>>()
  const names = new Set<string>()
  const joints = new Set<string>()
  let jointCount = 0

  const claim = (n: string) => {
    if (names.has(n)) bad(`the name ${n} is already used`)
    names.add(n)
  }
  const ref = (tok: string | undefined, what: string): { body: string; attach: string } => {
    const [b, a, extra] = (tok ?? "").split(".")
    if (!b || !a || extra !== undefined) bad(`${what} needs body.attach, got ${JSON.stringify(tok ?? "nothing")}`)
    const body = bodies.get(b!)
    if (!body) bad(`${what}: no body called ${b}`)
    if (!body!.attach[a!]) bad(`${what}: body ${b} has no attach point ${a} (add: attach ${a}=x,y)`)
    return { body: b!, attach: a! }
  }

  function joint(kind: Joint["kind"], t: string[]): Op {
    const n = name(t[0], kind)
    if (t[1] !== "=") bad(`${kind} ${n} needs =`)
    if (joints.has(n)) bad(`the joint ${n} is already used`)
    const a = ref(t[2], kind)
    const to = t[3]
    const b = to !== undefined && to.includes(".") ? ref(to, kind) : spec.points[to ?? ""] ? { point: to! } : bad(`${kind}: ${JSON.stringify(to ?? "nothing")} is neither a point nor body.attach`)
    const j: Joint = { kind, name: n, a, b, color: "#e8e8e8", width: 3, stiffness: 50, damping: 2, force: 1000 }
    for (let i = 4; i < t.length; i += 2) {
      switch (t[i]) {
        case "len": j.len = num(t[i + 1], "len"); break
        case "color": j.color = colour(t[i + 1]); break
        case "width": j.width = num(t[i + 1], "width"); break
        case "stiffness": j.stiffness = num(t[i + 1], "stiffness"); break
        case "damping": j.damping = num(t[i + 1], "damping"); break
        case "motor": if (kind !== "pin") bad("motor only works on pin"); j.motor = num(t[i + 1], "motor"); break
        case "force": j.force = num(t[i + 1], "force"); break
        default: bad(`${kind}: unknown option ${JSON.stringify(t[i])}`)
      }
    }
    if (++jointCount > 300) bad("at most 300 joints")
    joints.add(n)
    return { op: "joint", joint: j }
  }

  function op(t: string[]): Op {
    switch (t[0]) {
      case "rope": case "pin": case "spring":
        return joint(t[0], t.slice(1))
      case "cut": {
        const n = name(t[1], "cut")
        if (!joints.has(n)) bad(`cut: no joint called ${n}`)
        return { op: "cut", name: n }
      }
      case "drop": {
        const b = bodies.get(t[1] ?? "")
        if (!b) bad(`drop: no body called ${t[1] ?? ""}`)
        if (!b!.hold) bad(`drop: body ${t[1]} is not held (add: hold)`)
        return { op: "drop", body: t[1]! }
      }
      case "spin": {
        const n = name(t[1], "spin")
        if (!joints.has(n)) bad(`spin: no joint called ${n}`)
        return { op: "spin", joint: n, v: num(t[2], "spin") }
      }
      case "pose": {
        const b = bodies.get(t[1] ?? "")
        if (!b) bad(`pose: no body called ${t[1] ?? ""}`)
        if (t[2] !== "base" && !b!.poses[t[2] ?? ""]) bad(`pose: body ${t[1]} has no pose ${t[2] ?? ""} (use "base" for the first drawing)`)
        return { op: "pose", body: t[1]!, pose: t[2]! }
      }
      case "move": {
        const b = bodies.get(t[1] ?? "")
        if (!b) bad(`move: no body called ${t[1] ?? ""}`)
        if (!b!.kinematic) bad(`move: body ${t[1]} is not kinematic (add: kinematic)`)
        return { op: "move", body: t[1]!, v: vec(t[2], "move"), w: t[3] === undefined ? 0 : num(t[3], "move spin") }
      }
      case "kick": {
        if (!bodies.has(t[1] ?? "")) bad(`kick: no body called ${t[1] ?? ""}`)
        return { op: "kick", body: t[1]!, v: vec(t[2], "kick") }
      }
      case "camera": {
        const c: Extract<Op, { op: "camera" }> = { op: "camera" }
        let i = 1
        if (t[1] === "follow") {
          if (!bodies.has(t[2] ?? "")) bad(`camera follow: no body called ${t[2] ?? ""}`)
          c.follow = t[2]; i = 3
        } else if (t[1] === "at") {
          c.at = vec(t[2], "camera at"); i = 3
        }
        for (; i < t.length; i += 2) {
          if (t[i] === "zoom") c.zoom = num(t[i + 1], "zoom")
          else if (t[i] === "lag") c.lag = num(t[i + 1], "lag")
          else bad(`camera: unknown option ${JSON.stringify(t[i])}`)
        }
        return c
      }
    }
    return bad(`unknown command ${JSON.stringify(t[0])}`)
  }

  expand(source).forEach(({ text: line, n: n0 }) => {
    const n = n0 - 1
    const t = line.split(/\s+/)
    try {
      switch (t[0]) {
        case "size": {
          const [w, h] = vec(t[1], "size")
          if (w < 64 || h < 64 || w > 1920 || h > 1080) bad("size must be between 64x64 and 1920x1080")
          spec.w = Math.round(w); spec.h = Math.round(h)
          break
        }
        case "hz":
          spec.hz = num(t[1], "hz")
          if (!HZ.includes(spec.hz)) bad(`hz must be one of ${HZ.join(", ")}`)
          break
        case "fps":
          spec.fps = num(t[1], "fps")
          if (!FPS.includes(spec.fps)) bad(`fps must be one of ${FPS.join(", ")} (it must divide ${STEPS_PER_SECOND})`)
          break
        case "time":
          spec.time = num(t[1], "time")
          if (!(spec.time > 0 && spec.time <= 60)) bad("time must be between 0 and 60 seconds")
          break
        case "gravity": spec.gravity = num(t[1], "gravity"); break
        case "scale":
          spec.pxm = num(t[1], "scale")
          if (!(spec.pxm >= 10 && spec.pxm <= 1000)) bad("scale (pixels per metre) must be between 10 and 1000")
          break
        case "background": spec.background = colour(t[1]); break
        case "point": {
          const n2 = name(t[1], "point")
          if (t[2] !== "=") bad("point needs =")
          claim(n2)
          spec.points[n2] = vec(t[3], "point")
          break
        }
        case "layer": {
          const n2 = name(t[1], "layer")
          if (t[2] !== "=" || !t[3]) bad("layer needs = drawing/path")
          claim(n2)
          const it: Extract<Item, { kind: "layer" }> = { kind: "layer", name: n2, path: t[3]!, fit: false, at: [0, 0], scale: 1, parallax: 1 }
          for (let i = 4; i < t.length; ) {
            if (t[i] === "fit") { it.fit = true; i += 1; continue }
            if (t[i] === "at") it.at = vec(t[i + 1], "at")
            else if (t[i] === "scale") it.scale = num(t[i + 1], "scale")
            else if (t[i] === "parallax") it.parallax = num(t[i + 1], "parallax")
            else bad(`layer: unknown option ${JSON.stringify(t[i])}`)
            i += 2
          }
          spec.items.push(it)
          break
        }
        case "body": {
          const n2 = name(t[1], "body")
          if (t[2] !== "=" || !t[3]) bad("body needs = drawing/path")
          claim(n2)
          const it: Extract<Item, { kind: "body" }> = {
            kind: "body", name: n2, path: t[3]!, at: [0, 0], rot: 0, circle: false, density: 1, friction: 0.5, restitution: 0.2,
            vel: [0, 0], scale: 1, lock: false, hold: false, kinematic: false, damping: 0, attach: {}, poses: {},
          }
          let placed = false
          for (let i = 4; i < t.length; ) {
            const k = t[i]
            if (k === "circle") { it.circle = true; i += 1; continue }
            if (k === "lock") { it.lock = true; i += 1; continue }
            if (k === "hold") { it.hold = true; i += 1; continue }
            if (k === "kinematic") { it.kinematic = true; i += 1; continue }
            const v = t[i + 1]
            if (k === "at") { it.at = vec(v, "at"); placed = true }
            else if (k === "rot") it.rot = (num(v, "rot") * Math.PI) / 180
            else if (k === "density") it.density = num(v, "density")
            else if (k === "friction") it.friction = num(v, "friction")
            else if (k === "restitution") it.restitution = num(v, "restitution")
            else if (k === "vel") it.vel = vec(v, "vel")
            else if (k === "scale") it.scale = num(v, "scale")
            else if (k === "damping") it.damping = num(v, "damping")
            else if (k === "attach") {
              const [an, av, extra] = (v ?? "").split("=")
              if (extra !== undefined || !an) bad("attach needs name=x,y")
              it.attach[name(an, "attach")] = vec(av, "attach")
            } else bad(`body: unknown option ${JSON.stringify(k)}`)
            i += 2
          }
          if (!placed) bad("body needs at x,y")
          if (!(it.density > 0)) bad("density must be above 0")
          if (bodies.size >= 300) bad("at most 300 bodies")
          bodies.set(n2, it)
          spec.items.push(it)
          break
        }
        case "pose": {
          const b = bodies.get(t[1] ?? "")
          if (!b) bad(`pose: no body called ${t[1] ?? ""}`)
          const p = name(t[2], "pose")
          if (t[3] !== "=" || !t[4]) bad("pose needs = drawing/path")
          b!.poses[p] = t[4]!
          break
        }
        case "ground": {
          const s: Static = { kind: "ground", y: num(t[1], "ground"), friction: 0.5, restitution: 0.2 }
          for (let i = 2; i < t.length; i += 2) {
            if (t[i] === "friction") s.friction = num(t[i + 1], "friction")
            else if (t[i] === "restitution") s.restitution = num(t[i + 1], "restitution")
            else bad(`ground: unknown option ${JSON.stringify(t[i])}`)
          }
          spec.statics.push(s)
          break
        }
        case "wall": {
          const [x, y] = vec(t[1]?.split(",").slice(0, 2).join(","), "wall")
          const [w, h] = vec(t[1]?.split(",").slice(2).join(","), "wall")
          const s: Static = { kind: "wall", x, y, w, h, friction: 0.5, restitution: 0.2 }
          for (let i = 2; i < t.length; i += 2) {
            if (t[i] === "friction") s.friction = num(t[i + 1], "friction")
            else if (t[i] === "restitution") s.restitution = num(t[i + 1], "restitution")
            else bad(`wall: unknown option ${JSON.stringify(t[i])}`)
          }
          spec.statics.push(s)
          break
        }
        case "at": {
          const when = num(t[1], "at")
          if (when < 0 || when > spec.time) bad(`at ${when}: outside 0..${spec.time} s (set time first)`)
          spec.timeline.push({ t: when, op: op(t.slice(2)) })
          break
        }
        default:
          spec.timeline.push({ t: 0, op: op(t) })
      }
    } catch (e) {
      if (e instanceof Bad) throw new Error(`line ${n + 1}: ${e.message}`, { cause: e })
      throw e
    }
  })

  if (spec.items.length === 0) throw new Error("nothing to animate: add a layer or body")
  if (spec.hz % spec.fps !== 0) throw new Error(`hz ${spec.hz} must be a multiple of fps ${spec.fps}`)
  if (Math.round(spec.time * spec.fps) > MAX_ANIM_FRAMES) throw new Error(`at most ${MAX_ANIM_FRAMES} frames (time x fps)`)
  spec.timeline.sort((a, b) => a.t - b.t)
  return spec
}

export const paths = (spec: Spec): string[] => [
  ...new Set(spec.items.flatMap((i) => (i.kind === "body" ? [i.path, ...Object.values(i.poses)] : [i.path]))),
]
