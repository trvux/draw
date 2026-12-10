// Trang không giao diện cho `/api/anim`: mô phỏng vật lý (Rapier, bước cố định), rồi ghép các lớp đã vẽ sẵn bằng canvas.
// Mỗi bản vẽ chỉ được Excalidraw vẽ một lần; mỗi khung chỉ là vài lệnh drawImage nên rất rẻ.
import { exportToCanvas } from "@excalidraw/excalidraw"
import type { Joint, Op, Spec, Vec } from "./anim-spec"

type Box = { x?: number; y?: number; width?: number; height?: number; isDeleted?: boolean }
type Scene = { elements: Box[]; files?: never }
type Sprite = { canvas: ImageBitmap; w: number; h: number; scale: number; ss: number } // w, h: cỡ hộp bản vẽ (đơn vị bản vẽ)

declare global {
  interface Window {
    animStart: (spec: Spec, drawings: Record<string, Scene>) => Promise<number>
    animFrames: (from: number, count: number) => Promise<string[]>
    animVideo: () => Promise<number | null>
    animVideoPart: (index: number) => string
    animTrace: () => { t: number; bodies: { x: number; y: number; angle: number }[] }[]
  }
}

const PAD = 10 // lề quanh bản vẽ khi xuất, để nét dày không bị cắt
const hex = (c: string) => (c.length === 4 ? "#" + [...c.slice(1)].map((x) => x + x).join("") : c)

// Hộp bao của bản vẽ theo x, y, rộng, cao của từng phần tử (bản vẽ đọc thẳng từ file nên chưa qua restore).
function boxOf(elements: Box[]): [number, number, number, number] {
  const live = elements.filter((e) => !e.isDeleted)
  return [
    Math.min(...live.map((e) => e.x ?? 0)),
    Math.min(...live.map((e) => e.y ?? 0)),
    Math.max(...live.map((e) => (e.x ?? 0) + (e.width ?? 0))),
    Math.max(...live.map((e) => (e.y ?? 0) + (e.height ?? 0))),
  ]
}

async function sprite(scene: Scene, scale: number, ss: number): Promise<Sprite> {
  const elements = scene.elements.filter((e) => !e.isDeleted) as never[]
  const [x0, y0, x1, y1] = boxOf(scene.elements)
  const s = Math.max(0.05, Math.min(8, scale))
  const canvas = await exportToCanvas({
    elements,
    appState: { exportBackground: false, exportWithDarkMode: false, exportScale: s },
    files: scene.files ?? {},
    exportPadding: PAD,
  })
  // ImageBitmap bất biến: vẽ lại hàng trăm lần mỗi khung không phải sao chép bản vẽ nguồn.
  return { canvas: await createImageBitmap(canvas), w: x1 - x0, h: y1 - y0, scale: s, ss }
}

type Frame = {
  bodies: { x: number; y: number; angle: number; pose: string }[]
  lines: { a: Vec; b: Vec; color: string; width: number }[]
  camera: { x: number; y: number; zoom: number }
}

let frames: Frame[] = []
let canvas: HTMLCanvasElement | undefined
let current: { spec: Spec; sprites: Map<string, Sprite>; layerSprites: Sprite[]; bodySprites: Map<string, Sprite>[] } | undefined

window.animStart = async (spec, drawings) => {
  await document.fonts.ready
  const RAPIER = (await import("@dimforge/rapier2d-compat")).default
  await RAPIER.init()
  const pxm = spec.pxm
  const dt = 1 / spec.hz
  const per = spec.hz / spec.fps
  const total = Math.round(spec.time * spec.fps)

  // Phóng to máy quay thì vẽ sprite to hơn tương ứng (tối đa gấp đôi) để không bị mờ.
  const ss = Math.min(2, Math.max(1, ...spec.timeline.flatMap((e) => (e.op.op === "camera" && e.op.zoom ? [e.op.zoom] : []))))
  // ---- sprites: mỗi (bản vẽ, tỉ lệ) vẽ một lần ----
  const cache = new Map<string, Sprite>()
  const get = async (path: string, scale: number) => {
    const key = `${path}@${scale}`
    let s = cache.get(key)
    if (!s) {
      const scene = drawings[path]
      if (!scene) throw new Error(`drawing ${path} was not sent`)
      // Sprite nhỏ vẽ gấp ss lần cho nét khi phóng; nền khổng lồ thì giữ vừa bộ nhớ (≤ ~8 triệu điểm ảnh).
      const [x0, y0, x1, y1] = boxOf(scene.elements)
      const own = Math.max(1, Math.min(ss, Math.sqrt(8e6 / Math.max(1, (x1 - x0) * (y1 - y0) * scale * scale))))
      s = await sprite(scene, scale * own, own)
      cache.set(key, s)
    }
    return s
  }
  const layerSprites: Sprite[] = []
  const bodySprites: Map<string, Sprite>[] = []
  for (const it of spec.items) {
    if (it.kind === "layer") {
      let scale = it.scale
      if (it.fit) {
        const [x0, y0, x1, y1] = boxOf(drawings[it.path]!.elements)
        scale = Math.max(spec.w / (x1 - x0), spec.h / (y1 - y0))
      }
      layerSprites.push(await get(it.path, scale))
      bodySprites.push(new Map())
    } else {
      layerSprites.push(await get(it.path, it.scale))
      const poses = new Map<string, Sprite>([["base", layerSprites.at(-1)!]])
      for (const [name, path] of Object.entries(it.poses)) poses.set(name, await get(path, it.scale))
      bodySprites.push(poses)
    }
  }

  // ---- vật lý ----
  const world = new RAPIER.World({ x: 0, y: spec.gravity })
  world.timestep = dt
    const bodies = new Map<string, { body: import("@dimforge/rapier2d-compat").RigidBody; w: number; h: number; pose: string; it: (typeof spec.items)[number] & { kind: "body" } }>()
  spec.items.forEach((it, i) => {
    if (it.kind !== "body") return
    const sp = layerSprites[i]!
    const w = sp.w * (sp.scale / sp.ss)
    const h = sp.h * (sp.scale / sp.ss)
    let desc = (it.hold ? RAPIER.RigidBodyDesc.fixed() : it.kinematic ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(it.at[0] / pxm, it.at[1] / pxm)
      .setRotation(it.rot)
      .setLinvel(it.vel[0] / pxm, it.vel[1] / pxm)
      .setLinearDamping(it.damping)
      .setAngularDamping(it.damping)
    if (it.lock) desc = desc.lockRotations()
    const body = world.createRigidBody(desc)
    const shape = it.circle ? RAPIER.ColliderDesc.ball(Math.min(w, h) / 2 / pxm) : RAPIER.ColliderDesc.cuboid(w / 2 / pxm, h / 2 / pxm)
    world.createCollider(shape.setDensity(it.density).setFriction(it.friction).setRestitution(it.restitution), body)
    bodies.set(it.name, { body, w, h, pose: "base", it })
  })
  for (const s of spec.statics) {
    const [cx, cy, hx, hy] = s.kind === "ground" ? [spec.w / 2, s.y + 50, 1e5, 50] : [s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2]
    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx / pxm, cy / pxm))
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx / pxm, hy / pxm).setFriction(s.friction).setRestitution(s.restitution), fixed)
  }
  const pointBodies = new Map<string, import("@dimforge/rapier2d-compat").RigidBody>()
  for (const [name, p] of Object.entries(spec.points))
    pointBodies.set(name, world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p[0] / pxm, p[1] / pxm)))

  const local = (ref: { body: string; attach: string }) => {
    const b = bodies.get(ref.body)!
    const a = b.it.attach[ref.attach]!
    return { body: b.body, v: { x: (a[0] * b.it.scale - b.w / 2) / pxm, y: (a[1] * b.it.scale - b.h / 2) / pxm } }
  }
  const worldOf = (body: import("@dimforge/rapier2d-compat").RigidBody, v: { x: number; y: number }): Vec => {
    const t = body.translation()
    const r = body.rotation()
    return [(t.x + v.x * Math.cos(r) - v.y * Math.sin(r)) * pxm, (t.y + v.x * Math.sin(r) + v.y * Math.cos(r)) * pxm]
  }

  type Live = { joint: Joint; handle: import("@dimforge/rapier2d-compat").ImpulseJoint; a: ReturnType<typeof local>; b: ReturnType<typeof local> }
  const live = new Map<string, Live>()
  const addJoint = (j: Joint) => {
    const a = local(j.a)
    const b = "point" in j.b ? { body: pointBodies.get(j.b.point)!, v: { x: 0, y: 0 } } : local(j.b)
    const pa = worldOf(a.body, a.v)
    const pb = worldOf(b.body, b.v)
    const dist = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) / pxm
    const length = j.len !== undefined ? j.len / pxm : dist
    const data =
      j.kind === "rope" ? RAPIER.JointData.rope(length, a.v, b.v)
      : j.kind === "pin" ? RAPIER.JointData.revolute(a.v, b.v)
      : RAPIER.JointData.spring(length, j.stiffness, j.damping, a.v, b.v)
    const handle = world.createImpulseJoint(data, a.body, b.body, true)
    if (j.motor !== undefined) (handle as import("@dimforge/rapier2d-compat").RevoluteImpulseJoint).configureMotorVelocity(j.motor, j.force)
    live.set(j.name, { joint: j, handle, a, b })
  }

  // ---- sự kiện theo thời gian ----
  let camera: Extract<Op, { op: "camera" }> = { op: "camera" }
  let next = 0
  const pump = (now: number) => {
    while (next < spec.timeline.length && spec.timeline[next]!.t <= now + 1e-9) {
      const op = spec.timeline[next++]!.op
      if (op.op === "joint") addJoint(op.joint)
      else if (op.op === "cut") {
        const l = live.get(op.name)
        if (l) world.removeImpulseJoint(l.handle, true)
        live.delete(op.name)
      } else if (op.op === "drop") bodies.get(op.body)!.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
      else if (op.op === "spin") {
        const l = live.get(op.joint)
        if (l) (l.handle as import("@dimforge/rapier2d-compat").RevoluteImpulseJoint).configureMotorVelocity(op.v, l.joint.force)
      } else if (op.op === "pose") bodies.get(op.body)!.pose = op.pose
      else if (op.op === "move") {
        const b = bodies.get(op.body)!.body
        b.setLinvel({ x: op.v[0] / pxm, y: op.v[1] / pxm }, true)
        b.setAngvel(op.w, true)
      } else if (op.op === "kick") {
        const b = bodies.get(op.body)!.body
        const v = b.linvel()
        b.setLinvel({ x: v.x + op.v[0] / pxm, y: v.y + op.v[1] / pxm }, true)
      } else camera = { ...camera, ...op, follow: op.at ? undefined : (op.follow ?? camera.follow) }
    }
  }

  // ---- mô phỏng cả đoạn, ghi trạng thái mỗi khung ----
  frames = []
  const cam = { x: spec.w / 2, y: spec.h / 2 }
  let zoom = spec.timeline.find((e) => e.t <= 0 && e.op.op === "camera" && e.op.zoom)?.op.op === "camera" ? ((spec.timeline.find((e) => e.t <= 0 && e.op.op === "camera" && (e.op as { zoom?: number }).zoom)!.op as { zoom: number }).zoom) : 1
  let first = true
  for (let f = 0; f < total; f++) {
    pump(f / spec.fps)
    const followed = camera.follow ? bodies.get(camera.follow)?.body.translation() : undefined
    // Máy quay đi tới đích (một điểm hoặc một vật) rồi dừng; lag càng lớn thì càng êm và chậm.
    const target = camera.at ? { x: camera.at[0], y: camera.at[1] } : followed ? { x: followed.x * pxm, y: followed.y * pxm } : undefined
    const k = first || !camera.lag ? 1 : 1 - Math.exp(-1 / spec.fps / Math.max(0.01, camera.lag))
    if (target) { cam.x += (target.x - cam.x) * k; cam.y += (target.y - cam.y) * k }
    zoom += ((camera.zoom ?? 1) - zoom) * k
    first = false
    frames.push({
      bodies: spec.items.flatMap((it) => {
        const b = it.kind === "body" ? bodies.get(it.name)! : undefined
        return b ? [{ x: b.body.translation().x * pxm, y: b.body.translation().y * pxm, angle: b.body.rotation(), pose: b.pose }] : []
      }),
      lines: [...live.values()]
        .filter((l) => l.joint.kind !== "pin")
        .map((l) => ({ a: worldOf(l.a.body, l.a.v), b: worldOf(l.b.body, l.b.v), color: l.joint.color, width: l.joint.width })),
      camera: { x: cam.x, y: cam.y, zoom },
    })
    for (let s = 0; s < per; s++) {
      pump(f / spec.fps + s * dt)
      world.step()
    }
  }
  world.free()

  canvas = document.createElement("canvas")
  canvas.width = spec.w
  canvas.height = spec.h
  current = { spec, sprites: cache, layerSprites, bodySprites }
  return total
}

window.animTrace = () => frames.map((f, k) => ({ t: k / current!.spec.fps, bodies: f.bodies.map(({ x, y, angle }) => ({ x, y, angle })) }))

// Nhường một nhịp mà không bị setTimeout làm tròn lên 4 ms mỗi lần.
function yieldNow(): Promise<void> {
  return new Promise((resolve) => {
    const c = new MessageChannel()
    c.port1.onmessage = () => { c.port1.close(); resolve() }
    c.port2.postMessage(0)
  })
}

function paint(k: number) {
  if (!current || !canvas) throw new Error("animStart first")
  const { spec, layerSprites, bodySprites } = current
  const ctx = canvas.getContext("2d")!
  ctx.imageSmoothingQuality = "low"
  {
    const fr = frames[k]!
    const { x: cx, y: cy, zoom: z } = fr.camera
    const c0 = { x: spec.w / 2, y: spec.h / 2 }
    // Vị trí trên màn hình của điểm p ở lớp có hệ số parallax q (q = 1: đi cùng thế giới).
    const screen = (p: Vec, q: number): Vec => [(p[0] - c0.x - (cx - c0.x) * q) * z + c0.x, (p[1] - c0.y - (cy - c0.y) * q) * z + c0.y]
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = hex(spec.background)
    ctx.fillRect(0, 0, spec.w, spec.h)
    let bi = 0
    spec.items.forEach((it, i) => {
      if (it.kind === "layer") {
        const sp = layerSprites[i]!
        const [sx, sy] = screen(it.fit ? [0, 0] : it.at, it.parallax)
        const pad = PAD * (sp.scale / sp.ss)
        // Chỉ vẽ phần nằm trong khung hình: nền khổng lồ co giãn nguyên tấm vừa chậm vừa ngốn bộ nhớ.
        const dx = sx - pad * z, dy = sy - pad * z
        const dw = (sp.canvas.width / sp.ss) * z, dh = (sp.canvas.height / sp.ss) * z
        const x0 = Math.max(0, dx), y0 = Math.max(0, dy), x1 = Math.min(spec.w, dx + dw), y1 = Math.min(spec.h, dy + dh)
        if (x1 > x0 && y1 > y0) {
          const kx = sp.canvas.width / dw, ky = sp.canvas.height / dh
          ctx.drawImage(sp.canvas, (x0 - dx) * kx, (y0 - dy) * ky, (x1 - x0) * kx, (y1 - y0) * ky, x0, y0, x1 - x0, y1 - y0)
        }
      } else {
        const b = fr.bodies[bi++]!
        const sp = bodySprites[i]!.get(b.pose) ?? layerSprites[i]!
        const [sx, sy] = screen([b.x, b.y], 1)
        ctx.setTransform(z, 0, 0, z, 0, 0)
        ctx.translate(sx / z, sy / z)
        ctx.rotate(b.angle)
        ctx.drawImage(sp.canvas, -sp.canvas.width / sp.ss / 2, -sp.canvas.height / sp.ss / 2, sp.canvas.width / sp.ss, sp.canvas.height / sp.ss)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
    })
    ctx.lineCap = "round"
    for (const l of fr.lines) {
      const [ax, ay] = screen(l.a, 1)
      const [bx, by] = screen(l.b, 1)
      ctx.strokeStyle = hex(l.color)
      ctx.lineWidth = l.width * z
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
  }
}

// Đường nhanh: mã hoá thẳng trong trang bằng WebCodecs (VP8, có sẵn trong Chromium), không đọc từng khung ra JPEG.
// Trả về file IVF (base64) để ffmpeg chuyển sang mp4; null nếu trình duyệt không hỗ trợ (khi đó dùng các khung JPEG).
window.animVideo = async () => {
  if (!current || !canvas) throw new Error("animStart first")
  const { w, h, fps } = current.spec
  if (typeof VideoEncoder === "undefined") return null
  const config = { codec: "vp8", width: w, height: h, bitrate: Math.min(16e6, w * h * fps * 0.1), framerate: fps }
  if (!(await VideoEncoder.isConfigSupported(config).then((r) => r.supported, () => false))) return null
  const chunks: { pts: number; data: Uint8Array }[] = []
  let failure: Error | undefined
  const encoder = new VideoEncoder({
    output: (c) => {
      const data = new Uint8Array(c.byteLength)
      c.copyTo(data)
      chunks.push({ pts: Math.round((c.timestamp / 1e6) * fps), data })
    },
    error: (e) => (failure = e),
  })
  encoder.configure(config)
  for (let k = 0; k < frames.length; k++) {
    if (failure) throw failure
    await yieldNow() // nhường trình duyệt dọn bộ nhớ giữa các khung
    paint(k)
    const frame = new VideoFrame(canvas, { timestamp: Math.round((k * 1e6) / fps) })
    encoder.encode(frame, { keyFrame: k % 60 === 0 })
    frame.close()
    while (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }))
  }
  await encoder.flush()
  if (failure) throw failure
  // IVF: 32 byte đầu file, rồi mỗi khung có 12 byte đầu (kích thước, số thứ tự).
  const size = 32 + chunks.reduce((n, c) => n + 12 + c.data.length, 0)
  const file = new DataView(new ArrayBuffer(size))
  new Uint8Array(file.buffer).set([0x44, 0x4b, 0x49, 0x46]) // "DKIF"
  file.setUint16(6, 32, true)
  new Uint8Array(file.buffer).set([0x56, 0x50, 0x38, 0x30], 8) // "VP80"
  file.setUint16(12, w, true); file.setUint16(14, h, true)
  file.setUint32(16, fps, true); file.setUint32(20, 1, true); file.setUint32(24, chunks.length, true)
  let at = 32
  for (const c of chunks) {
    file.setUint32(at, c.data.length, true)
    file.setUint32(at + 4, c.pts, true)
    new Uint8Array(file.buffer).set(c.data, at + 12)
    at += 12 + c.data.length
  }
  ivf = new Uint8Array(file.buffer)
  return ivf.length
}

// Gửi file IVF ra từng mảnh 3 MB (base64) để không dồn cả trăm MB qua một lần trả về.
let ivf = new Uint8Array(0)
const PART = 3 * 1024 * 1024
window.animVideoPart = (index) => {
  let binary = ""
  const part = ivf.subarray(index * PART, (index + 1) * PART)
  for (let i = 0; i < part.length; i += 0x8000) binary += String.fromCharCode(...part.subarray(i, i + 0x8000))
  return btoa(binary)
}

window.animFrames = async (from, count) => {
  const out: string[] = []
  for (let k = from; k < Math.min(from + count, frames.length); k++) {
    paint(k)
    out.push(canvas!.toDataURL("image/jpeg", 0.92).split(",")[1]!)
    await yieldNow() // nhường trình duyệt dọn bộ nhớ; vẽ liền tay nhiều khung 1080p làm trang chết
  }
  return out
}
