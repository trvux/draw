// Trang không giao diện cho `/api/render` và `/api/video`: server mở nó trong Chromium rồi gọi các hàm window.render*.
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw"
import "./anim"

type Binding = { elementId: string } | null
type El = {
  id: string
  type?: string
  fontFamily?: number
  x?: number
  y?: number
  width?: number
  height?: number
  isDeleted?: boolean
  containerId?: string | null
  opacity?: number
  startBinding?: Binding
  endBinding?: Binding
}
type Scene = { elements: El[]; appState?: Record<string, unknown>; files?: never }

declare global {
  interface Window {
    renderScene: (scene: Scene, format: "png" | "svg", scale?: number) => Promise<string>
    revealStart: (scene: Scene) => Promise<number>
    revealFrame: (k: number) => Promise<string>
  }
}

const base64 = (blob: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result).split(",")[1])
    reader.readAsDataURL(blob)
  })

const options = (scene: Scene) => ({
  elements: scene.elements.filter((e) => !e.isDeleted) as never[],
  appState: { exportBackground: true, exportScale: 2, exportWithDarkMode: false, viewBackgroundColor: "#ffffff", ...scene.appState },
  files: scene.files ?? {},
})

// Nhúng font vào SVG mất ~2 giây mỗi lần; cùng bộ font thì nhúng một lần rồi dùng lại.
const fontStyles = new Map<string, string>()

async function svgOf(o: ReturnType<typeof options>) {
  const families = [...new Set((o.elements as El[]).filter((e) => e.type === "text").map((e) => e.fontFamily))].sort()
  const key = families.join()
  const cached = fontStyles.get(key)
  if (cached === undefined) {
    const svg = await exportToSvg(o)
    fontStyles.set(key, svg.querySelector("style.style-fonts")?.outerHTML ?? "")
    return svg
  }
  const svg = await exportToSvg({ ...o, skipInliningFonts: true })
  svg.querySelector("defs")?.insertAdjacentHTML("afterbegin", cached)
  return svg
}

window.renderScene = async (scene, format, scale) => {
  await document.fonts.ready
  const o = options(scene)
  if (scale) o.appState.exportScale = scale
  if (format === "svg") return (await svgOf(o)).outerHTML
  return base64(await exportToBlob({ ...o, mimeType: "image/png" }))
}

// Một khung cho mỗi bước: bước k hiện k phần tử đầu theo thứ tự vẽ. Phần tử chưa tới lượt chỉ trong suốt
// (không bị bỏ đi) nên mọi khung có cùng kích thước và cùng chỗ. Chữ gắn vào hình hiện cùng hình đó.
// Mỗi khung một lệnh gọi riêng: gom hết trong một lệnh làm trang hết bộ nhớ khi bản vẽ có cả trăm nét.
let reveal: { options: ReturnType<typeof options>; steps: string[] } | undefined

window.revealStart = async (scene) => {
  await document.fonts.ready
  const options_ = options(scene)
  const all = options_.elements as El[]
  const steps: string[] = []
  for (const e of all) {
    // Mũi tên chờ tới khi hai đầu của nó đã hiện: câu chuyện đi từng hộp, nối tới đâu hiện tới đó.
    if (e.type === "arrow" && (e.startBinding || e.endBinding)) continue
    const step = e.containerId ?? e.id
    if (!steps.includes(step)) steps.push(step)
  }
  for (const e of all) {
    if (e.type !== "arrow" || !(e.startBinding || e.endBinding)) continue
    const ends = [e.startBinding, e.endBinding].map((b) => (b ? steps.indexOf(b.elementId) : -1))
    steps.splice(Math.max(...ends) + 1, 0, e.id)
  }
  // Vẽ ngay ở cỡ khung video (1920x1080): khỏi tạo ảnh to rồi để ffmpeg thu nhỏ hay phóng lại.
  const pad = 48
  const box = all.reduce(
    (b, e) => ({
      x0: Math.min(b.x0, e.x ?? 0), y0: Math.min(b.y0, e.y ?? 0),
      x1: Math.max(b.x1, (e.x ?? 0) + (e.width ?? 0)), y1: Math.max(b.y1, (e.y ?? 0) + (e.height ?? 0)),
    }),
    { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  )
  const scale = Math.min(1920 / (box.x1 - box.x0 + 2 * pad), 1080 / (box.y1 - box.y0 + 2 * pad))
  options_.appState.exportScale = Math.max(0.25, Math.min(4, scale))
  reveal = { options: options_, steps }
  return steps.length
}

window.revealFrame = async (k) => {
  if (!reveal) throw new Error("revealStart first")
  const shown = new Set(reveal.steps.slice(0, k))
  const elements = (reveal.options.elements as El[]).map((e) => (shown.has(e.containerId ?? e.id) ? e : { ...e, opacity: 0 }))
  return base64(await exportToBlob({ ...reveal.options, elements: elements as never[], exportPadding: 48, mimeType: "image/png" }))
}
document.documentElement.dataset.ready = "1"
