// Ghép các khung hiện dần thành mp4 (1920x1080, có nền trắng). Lồng tiếng và phụ đề là việc của người dùng.
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const MAX_FRAMES = 300 // khung phải vẽ
export const MAX_OUTPUT = 2 * MAX_FRAMES // khung trong video, tính cả khung giữ nguyên

type El = Record<string, unknown>
type Scene = { elements?: El[] }

/**
 * Khung trung gian giữa hai cảnh cùng cấu trúc (cùng số phần tử, cùng loại theo thứ tự):
 * x, y (và các điểm của nét có cùng số điểm) chạy tuyến tính; màu và chữ theo cảnh gần hơn. Khác cấu trúc thì trả undefined (cắt thẳng).
 */
export function between(a: Scene, b: Scene, t: number): Scene | undefined {
  const live = (s: Scene) => (s.elements ?? []).filter((e) => !e.isDeleted)
  const ea = live(a)
  const eb = live(b)
  if (ea.length !== eb.length || ea.some((e, i) => e.type !== eb[i]!.type)) return undefined
  const near = t < 0.5 ? ea : eb
  const mix = (p: unknown, q: unknown) => Number(p) + (Number(q) - Number(p)) * t
  // Nét có cùng số điểm thì các điểm cũng chạy: dây tơ vẫn dính vào một chỗ cố định, tay chân đổi dáng.
  const pts = (e: El) => (Array.isArray(e.points) ? (e.points as number[][]) : undefined)
  return {
    ...b,
    elements: near.map((e, i) => {
      const pa = pts(ea[i]!)
      const pb = pts(eb[i]!)
      const moved: El = { ...e, x: mix(ea[i]!.x, eb[i]!.x), y: mix(ea[i]!.y, eb[i]!.y) }
      if (pa && pb && pa.length === pb.length) {
        moved.points = pa.map((p, k) => [mix(p[0], pb[k]![0]), mix(p[1], pb[k]![1])])
        moved.width = mix(ea[i]!.width, eb[i]!.width)
        moved.height = mix(ea[i]!.height, eb[i]!.height)
      }
      return moved
    }),
  }
}

export async function encode(frames: Blob[], step: number, ffmpeg: string | undefined): Promise<Blob> {
  if (!ffmpeg) throw new Error("Video export is not set up on this server")
  if (frames.length === 0) throw new Error("The drawing is empty")
  if (frames.length > MAX_OUTPUT) throw new Error(`At most ${MAX_OUTPUT} frames per video`)
  const dir = await mkdtemp(join(tmpdir(), "draw-video-"))
  try {
    await Promise.all(frames.map((f, i) => Bun.write(join(dir, `f${String(i).padStart(4, "0")}.png`), f)))
    const out = join(dir, "out.mp4")
    const proc = Bun.spawn(
      [
        ffmpeg, "-y", "-loglevel", "error",
        "-framerate", String(1 / step), "-i", join(dir, "f%04d.png"),
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p,tpad=stop_mode=clone:stop_duration=2",
        "-r", "10", "-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-movflags", "+faststart", out,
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
