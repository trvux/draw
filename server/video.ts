// Ghép các khung hiện dần thành mp4 (1920x1080, có nền trắng). Lồng tiếng và phụ đề là việc của người dùng.
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const MAX_FRAMES = 300

export async function encode(frames: Blob[], step: number, ffmpeg: string | undefined): Promise<Blob> {
  if (!ffmpeg) throw new Error("Video export is not set up on this server")
  if (frames.length === 0) throw new Error("The drawing is empty")
  if (frames.length > MAX_FRAMES) throw new Error(`At most ${MAX_FRAMES} steps per video`)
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
