import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import { BookOpenIcon, HelpCircleIcon, MinusIcon, PlusIcon, Redo2Icon, Undo2Icon } from "lucide-react"
import { useEffect, useState, type RefObject } from "react"

import { HISTORY, useHistory } from "@/components/mobile-tools"
import { Button } from "@/components/ui/button"

/** Thanh dưới của app: zoom, undo, redo. Bấm vào nút gốc (đang bị ẩn) của Excalidraw vì nó không đưa các lệnh này ra API. */
export function ZoomBar({ api, root }: { api: ExcalidrawImperativeAPI | null; root: RefObject<HTMLElement | null> }) {
  const off = useHistory(root)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    if (!api) return
    const sync = () => setZoom(api.getAppState().zoom.value)
    sync()
    return api.onChange(sync)
  }, [api])

  const press = (selector: string) => root.current?.querySelector<HTMLButtonElement>(selector)?.click()
  const bar = "pointer-events-auto flex h-(--float-size) items-center rounded-full bg-popover px-0.5 shadow-island"

  return (
    <div className="flex items-center gap-2 font-sans text-popover-foreground">
      <div className={bar}>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => press('.zoom-actions button[aria-label="Zoom out"]')}>
          <MinusIcon />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-14 px-0 font-mono text-xs"
          aria-label="Reset zoom"
          onClick={() => press('.zoom-actions button[aria-label="Reset zoom"]')}
        >
          {Math.round(zoom * 100)}%
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => press('.zoom-actions button[aria-label="Zoom in"]')}>
          <PlusIcon />
        </Button>
      </div>
      <div className={bar}>
        <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={off.undo} onClick={() => press(`[data-testid=${HISTORY.undo}]`)}>
          <Undo2Icon />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={off.redo} onClick={() => press(`[data-testid=${HISTORY.redo}]`)}>
          <Redo2Icon />
        </Button>
      </div>
    </div>
  )
}

/** Nút trợ giúp góc dưới phải thay cho nút gốc. */
export function HelpButton({ root }: { root: RefObject<HTMLElement | null> }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Help"
      className="pointer-events-auto size-(--float-size) rounded-full bg-popover shadow-island"
      onClick={() => root.current?.querySelector<HTMLButtonElement>(".help-icon")?.click()}
    >
      <HelpCircleIcon />
    </Button>
  )
}

/** Nút Library góc trên phải thay cho nút gốc; mở thanh bên mặc định của Excalidraw. */
export function LibraryButton({ api }: { api: ExcalidrawImperativeAPI | null }) {
  return (
    <Button
      variant="secondary"
      className="pointer-events-auto h-(--float-size) rounded-full px-3 shadow-island"
      onClick={() => api?.toggleSidebar({ name: "default" })}
    >
      <BookOpenIcon /> Library
    </Button>
  )
}
