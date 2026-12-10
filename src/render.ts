// Trang không giao diện cho `/api/render`: server mở nó trong Chromium rồi gọi window.renderScene.
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw"

type Scene = { elements: never[]; appState?: Record<string, unknown>; files?: never }

declare global {
  interface Window {
    renderScene: (scene: Scene, format: "png" | "svg") => Promise<string>
  }
}

window.renderScene = async (scene, format) => {
  await document.fonts.ready
  const elements = scene.elements.filter((e: { isDeleted?: boolean }) => !e.isDeleted)
  const appState = { exportBackground: true, exportScale: 2, exportWithDarkMode: false, viewBackgroundColor: "#ffffff", ...scene.appState }
  const files = scene.files ?? {}
  if (format === "svg") return (await exportToSvg({ elements, appState, files })).outerHTML
  const blob = await exportToBlob({ elements, appState, files, mimeType: "image/png" })
  return await new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result).split(",")[1])
    reader.readAsDataURL(blob)
  })
}
document.documentElement.dataset.ready = "1"
