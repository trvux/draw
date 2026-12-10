import { expect, test } from "bun:test"
import { MAX_OUTPUT, between, encode } from "./video"

const ffmpeg = Bun.which("ffmpeg") ?? undefined
const pixel = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64")])

test("it says what is missing instead of failing inside ffmpeg", async () => {
  await expect(encode([pixel], 1, undefined)).rejects.toThrow("not set up")
  await expect(encode([], 1, "ffmpeg")).rejects.toThrow("empty")
  await expect(encode(Array(MAX_OUTPUT + 1).fill(pixel), 1, "ffmpeg")).rejects.toThrow("At most")
})

const real = ffmpeg ? test : test.skip

real("encodes frames into a 1080p mp4", async () => {
  const video = await encode([pixel, pixel], 0.5, ffmpeg)
  expect(video.type).toBe("video/mp4")
  expect(Buffer.from(await video.arrayBuffer()).subarray(4, 8).toString()).toBe("ftyp")
})

test("between moves x and y in a straight line and keeps the nearer scene's look", () => {
  const a = { elements: [{ type: "rectangle", x: 0, y: 0, backgroundColor: "red" }, { type: "text", x: 10, y: 10, text: "a" }] }
  const b = { elements: [{ type: "rectangle", x: 100, y: 40, backgroundColor: "blue" }, { type: "text", x: 30, y: 10, text: "b" }] }
  const quarter = between(a, b, 0.25)!.elements!
  expect([quarter[0]!.x, quarter[0]!.y, quarter[0]!.backgroundColor, quarter[1]!.x, quarter[1]!.text]).toEqual([25, 10, "red", 15, "a"])
  expect(between(a, b, 0.75)!.elements![0]!.backgroundColor).toBe("blue")
  expect(between(a, { elements: [b.elements[0]!] }, 0.5)).toBeUndefined() // different structure: cut
  expect(between(a, { elements: [b.elements[1]!, b.elements[0]!] }, 0.5)).toBeUndefined() // different order
})

test("between also morphs strokes with the same number of points, so a web stays on its anchor", () => {
  // web from the hand to a fixed anchor at (100, 0): the hand moves from (0, 100) to (60, 100)
  const web = (x: number) => ({ elements: [{ type: "freedraw", x, y: 100, width: 100 - x, height: 100, points: [[0, 0], [100 - x, -100]] }] })
  const mid = between(web(0), web(60), 0.5)!.elements![0]!
  expect([mid.x, (mid.points as number[][])[1]![0]! + (mid.x as number)]).toEqual([30, 100]) // end stays at the anchor
  expect(mid.width).toBe(70)
  const three = { elements: [{ type: "freedraw", x: 0, y: 0, points: [[0, 0], [1, 1], [2, 2]] }] }
  expect(between(web(0), three, 0.25)!.elements![0]!.points).toHaveLength(2) // different point counts: only x, y move
})
