import { expect, test } from "bun:test"
import { MAX_FRAMES, encode } from "./video"

const ffmpeg = Bun.which("ffmpeg") ?? undefined
const pixel = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64")])

test("it says what is missing instead of failing inside ffmpeg", async () => {
  await expect(encode([pixel], 1, undefined)).rejects.toThrow("not set up")
  await expect(encode([], 1, "ffmpeg")).rejects.toThrow("empty")
  await expect(encode(Array(MAX_FRAMES + 1).fill(pixel), 1, "ffmpeg")).rejects.toThrow("At most")
})

const real = ffmpeg ? test : test.skip

real("encodes frames into a 1080p mp4", async () => {
  const video = await encode([pixel, pixel], 0.5, ffmpeg)
  expect(video.type).toBe("video/mp4")
  expect(Buffer.from(await video.arrayBuffer()).subarray(4, 8).toString()).toBe("ftyp")
})
