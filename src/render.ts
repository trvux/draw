// Trang không giao diện cho `/api/render` và `/api/video`: server mở nó trong Chromium rồi gọi các hàm window.render*.
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw"

type Binding = { elementId: string } | null
type El = {
  id: string
  type?: string
  isDeleted?: boolean
  containerId?: string | null
  opacity?: number
  startBinding?: Binding
  endBinding?: Binding
}
type Scene = { elements: El[]; appState?: Record<string, unknown>; files?: never }

declare global {
  interface Window {
    renderScene: (scene: Scene, format: "png" | "svg") => Promise<string>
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

window.renderScene = async (scene, format) => {
  await document.fonts.ready
  const o = options(scene)
  if (format === "svg") return (await exportToSvg(o)).outerHTML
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
