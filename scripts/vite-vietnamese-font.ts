import type { Plugin } from "vite"

const ORIGINAL =
  "./fonts/Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2"

/** [chuỗi trong Excalidraw, thay bằng]: font Latin nhận thêm chữ Việt, font Latin-ext nhường chỗ. */
const RANGES = [
  [
    "U+20-7e,U+a0-a3",
    "U+102-103,U+110-111,U+128-129,U+168-169,U+1a0-1a1,U+1af-1b0,U+1ea0-1ef9,U+20-7e,U+a0-a3",
  ],
  ["U+100-130,U+132-137", "U+100-101,U+104-10f,U+112-127,U+12a-130,U+132-137"],
  ["U+154-17e", "U+154-167,U+16a-17e"],
  [",U+1ef2-1ef3,U+2113", ",U+2113"],
]

/** Bảo Excalidraw dùng public/vi/excalifont.woff2 (xem vietnamese-font.py) thay cho font Latin gốc. */
export function vietnameseFont(): Plugin {
  return {
    name: "excalidraw-vietnamese-font",
    transform(code) {
      if (!code.includes(ORIGINAL)) return null
      let out = code.replaceAll(ORIGINAL, "./vi/excalifont.woff2")
      for (const [from, to] of RANGES) {
        if (!out.includes(from))
          this.error(`Excalidraw đã đổi dải font, không thấy ${from}`)
        out = out.replace(from, to)
      }
      return { code: out, map: null }
    },
  }
}
