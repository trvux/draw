import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import { MapIcon } from "lucide-react"
import { useEffect, useRef, useState, type PointerEvent } from "react"

import { Button } from "@/components/ui/button"

const W = 220
const H = 150
const KEY = "draw.minimap"

type Api = ExcalidrawImperativeAPI

/** Bản đồ thu nhỏ: hình chữ nhật cho mỗi phần tử, khung xanh là phần đang xem. Bấm hoặc kéo để chuyển tới đó. */
export function Minimap({ editor, dark }: { editor: { current: Api | null }; dark: boolean }) {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) === "1")
  const canvas = useRef<HTMLCanvasElement>(null)
  // Phép đổi từ toạ độ cảnh sang điểm ảnh bản đồ, giữ lại để đổi ngược khi bấm.
  const map = useRef({ x: 0, y: 0, k: 1 })

  useEffect(() => {
    localStorage.setItem(KEY, open ? "1" : "0")
    const api = editor.current
    if (!open || !api) return
    let frame = 0
    const draw = () => {
      frame = 0
      const ctx = canvas.current?.getContext("2d")
      if (!ctx) return
      const app = api.getAppState()
      const els = api.getSceneElements()
      const view = {
        x: -app.scrollX,
        y: -app.scrollY,
        w: app.width / app.zoom.value,
        h: app.height / app.zoom.value,
      }
      let x0 = view.x, y0 = view.y, x1 = view.x + view.w, y1 = view.y + view.h
      for (const e of els) {
        x0 = Math.min(x0, e.x, e.x + e.width)
        y0 = Math.min(y0, e.y, e.y + e.height)
        x1 = Math.max(x1, e.x, e.x + e.width)
        y1 = Math.max(y1, e.y, e.y + e.height)
      }
      const pad = 8
      const k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1))
      const ox = (W - (x1 - x0) * k) / 2 - x0 * k
      const oy = (H - (y1 - y0) * k) / 2 - y0 * k
      map.current = { x: ox, y: oy, k }
      const dpr = devicePixelRatio || 1
      const el = canvas.current!
      el.width = W * dpr
      el.height = H * dpr
      ctx.scale(dpr, dpr)
      // Màu lấy từ design token nên đổi theo giao diện sáng/tối và theo token mới.
      const probe = document.createElement("span")
      el.parentElement!.append(probe)
      const token = (name: string) => {
        probe.style.color = `var(${name})`
        return getComputedStyle(probe).color
      }
      ctx.globalAlpha = 0.45
      ctx.fillStyle = token("--muted-foreground")
      for (const e of els) {
        const w = Math.max(1.5, Math.abs(e.width) * k)
        const h = Math.max(1.5, Math.abs(e.height) * k)
        ctx.fillRect(Math.min(e.x, e.x + e.width) * k + ox, Math.min(e.y, e.y + e.height) * k + oy, w, h)
      }
      ctx.globalAlpha = 0.16
      ctx.fillStyle = token("--brand")
      ctx.fillRect(view.x * k + ox, view.y * k + oy, view.w * k, view.h * k)
      ctx.globalAlpha = 1
      ctx.strokeStyle = token("--brand")
      ctx.lineWidth = 1.5
      ctx.strokeRect(view.x * k + ox, view.y * k + oy, view.w * k, view.h * k)
      probe.remove()
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    queue()
    const off = [api.onChange(queue), api.onScrollChange(queue)]
    return () => {
      off.forEach((f) => f())
      cancelAnimationFrame(frame)
    }
  }, [open, dark, editor])

  const go = (event: PointerEvent<HTMLCanvasElement>) => {
    const api = editor.current
    if (!api || !(event.buttons & 1)) return
    const rect = event.currentTarget.getBoundingClientRect()
    const { x, y, k } = map.current
    const app = api.getAppState()
    const sceneX = (event.clientX - rect.left - x) / k
    const sceneY = (event.clientY - rect.top - y) / k
    api.updateScene({
      appState: {
        scrollX: -(sceneX - app.width / app.zoom.value / 2),
        scrollY: -(sceneY - app.height / app.zoom.value / 2),
      },
    })
  }

  return (
    <div className="pointer-events-none absolute bottom-(--float-edge) left-(--float-after-history) z-3 hidden flex-col items-start gap-2 font-sans group-has-[.excalidraw--mobile]/editor:hidden compact:flex">
      {open && (
        <canvas
          ref={canvas}
          style={{ width: W, height: H }}
          className="pointer-events-auto cursor-crosshair touch-none rounded-xl bg-popover shadow-island"
          aria-label="Minimap"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            go(e)
          }}
          onPointerMove={go}
        />
      )}
      <Button
        variant="ghost"
        size="icon"
        title={open ? "Hide minimap" : "Show minimap"}
        aria-label="Minimap"
        aria-pressed={open}
        className={`pointer-events-auto size-(--float-size) rounded-full bg-popover shadow-island ${open ? "bg-accent" : ""}`}
        onClick={() => setOpen((v) => !v)}
      >
        <MapIcon />
      </Button>
    </div>
  )
}
