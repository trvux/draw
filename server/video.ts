// Ghép các khung hiện dần thành mp4 (1920x1080, có nền trắng). Lồng tiếng và phụ đề là việc của người dùng.
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const MAX_FRAMES = 300 // khung phải vẽ
export const MAX_OUTPUT = 2 * MAX_FRAMES // khung trong video, tính cả khung giữ nguyên
export const MAX_ANIM_OUTPUT = 1800 // hoạt hình vật lý: tối đa 60 giây ở 30 khung/giây

type El = Record<string, unknown>
type Scene = { elements?: El[] }

const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)

/**
 * Khung trung gian giữa hai cảnh cùng cấu trúc (cùng số phần tử, cùng loại theo thứ tự):
 * x, y, góc xoay (và các điểm của nét có cùng số điểm) chạy giữa hai cảnh; màu và chữ theo cảnh gần hơn.
 * Mặc định chạy thẳng; có `around` (cảnh trước và sau) thì đi theo đường cong Catmull-Rom qua các cảnh,
 * nên tốc độ liên tục, không dừng rồi đi lại ở mỗi cảnh. Khác cấu trúc thì trả undefined (cắt thẳng).
 */
export function between(a: Scene, b: Scene, t: number, around?: { before?: Scene; after?: Scene }): Scene | undefined {
  const live = (s: Scene) => (s.elements ?? []).filter((e) => !e.isDeleted)
  const same = (x: El[], y: El[]) => x.length === y.length && x.every((e, i) => e.type === y[i]!.type)
  const ea = live(a)
  const eb = live(b)
  if (!same(ea, eb)) return undefined
  const pre = around?.before && live(around.before)
  const post = around?.after && live(around.after)
  const before = pre && same(pre, ea) ? pre : ea
  const after = post && same(eb, post) ? post : eb
  const smooth = around !== undefined
  const near = t < 0.5 ? ea : eb
  const at = (get: (e: El) => number, i: number) =>
    smooth
      ? cubic(get(before[i]!), get(ea[i]!), get(eb[i]!), get(after[i]!), t)
      : get(ea[i]!) + (get(eb[i]!) - get(ea[i]!)) * t
  const num = (k: string) => (e: El) => Number(e[k] ?? 0)
  // Nét có cùng số điểm thì các điểm cũng chạy: dây tơ vẫn dính vào một chỗ cố định, tay chân đổi dáng.
  const pts = (e: El) => (Array.isArray(e.points) ? (e.points as number[][]) : undefined)
  return {
    ...b,
    elements: near.map((e, i) => {
      const moved: El = { ...e, x: at(num("x"), i), y: at(num("y"), i) }
      if (ea[i]!.angle !== undefined || eb[i]!.angle !== undefined) moved.angle = at(num("angle"), i)
      const pa = pts(ea[i]!)
      const pb = pts(eb[i]!)
      if (pa && pb && pa.length === pb.length) {
        const ok = (p?: number[][]) => (p && p.length === pa.length ? p : undefined)
        const p0 = ok(pts(before[i]!)) ?? pa
        const p3 = ok(pts(after[i]!)) ?? pb
        const coord = (k: number, c: 0 | 1) =>
          smooth ? cubic(p0[k]![c]!, pa[k]![c]!, pb[k]![c]!, p3[k]![c]!, t) : pa[k]![c]! + (pb[k]![c]! - pa[k]![c]!) * t
        moved.points = pa.map((_, k) => [coord(k, 0), coord(k, 1)])
        moved.width = at(num("width"), i)
        moved.height = at(num("height"), i)
      }
      return moved
    }),
  }
}

/** File IVF (VP8) từ trang hoạt hình sang mp4 H.264: ffmpeg chỉ chuyển mã, không phải dựng lại cảnh. */
export async function fromIvf(ivf: Blob, ffmpeg: string | undefined): Promise<Blob> {
  if (!ffmpeg) throw new Error("Video export is not set up on this server")
  const dir = await mkdtemp(join(tmpdir(), "draw-video-"))
  try {
    await Bun.write(join(dir, "in.ivf"), ivf)
    const out = join(dir, "out.mp4")
    const proc = Bun.spawn(
      [ffmpeg, "-y", "-loglevel", "error", "-i", join(dir, "in.ivf"),
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=full:out_range=tv:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p,tpad=stop_mode=clone:stop_duration=1",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-movflags", "+faststart", out],
      { stderr: "pipe", timeout: 90_000 }
    )
    const [err, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited])
    if (code !== 0) throw new Error(`ffmpeg failed: ${err.trim().split("\n").at(-1)}`)
    return new Blob([await Bun.file(out).arrayBuffer()], { type: "video/mp4" })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export async function encode(frames: Blob[], step: number, ffmpeg: string | undefined, fps = 10, native = false): Promise<Blob> {
  if (!ffmpeg) throw new Error("Video export is not set up on this server")
  if (frames.length === 0) throw new Error("The drawing is empty")
  const cap = native ? MAX_ANIM_OUTPUT : MAX_OUTPUT
  if (frames.length > cap) throw new Error(`At most ${cap} frames per video`)
  const dir = await mkdtemp(join(tmpdir(), "draw-video-"))
  const ext = frames[0]!.type === "image/jpeg" ? "jpg" : "png"
  try {
    await Promise.all(frames.map((f, i) => Bun.write(join(dir, `f${String(i).padStart(4, "0")}.${ext}`), f)))
    const out = join(dir, "out.mp4")
    const proc = Bun.spawn(
      [
        ffmpeg, "-y", "-loglevel", "error",
        "-framerate", String(1 / step), "-i", join(dir, `f%04d.${ext}`),
        "-vf", native
          ? "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p,tpad=stop_mode=clone:stop_duration=1"
          : "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p,tpad=stop_mode=clone:stop_duration=2",
        "-r", String(fps), "-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-movflags", "+faststart", out,
      ],
      { stderr: "pipe", timeout: 90_000 }
    )
    const [err, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited])
    if (code !== 0) throw new Error(`ffmpeg failed: ${err.trim().split("\n").at(-1)}`)
    return new Blob([await Bun.file(out).arrayBuffer()], { type: "video/mp4" })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
