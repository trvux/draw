import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types"
import { exportToBlob } from "@excalidraw/excalidraw"
import { ImageDownIcon, MenuIcon, Redo2Icon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useEffect, useState, type RefObject } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  ResponsiveMenu,
  ResponsiveMenuContent,
  ResponsiveMenuItem,
  ResponsiveMenuTrigger,
} from "@/components/ui/responsive-menu"

export const HISTORY = { undo: "button-undo", redo: "button-redo" } as const

/** Trạng thái bật/tắt của undo/redo, đọc từ nút gốc của Excalidraw (nó không đưa ra API). */
export function useHistory(root: RefObject<HTMLElement | null>) {
  const [off, setOff] = useState({ undo: true, redo: true })
  useEffect(() => {
    const box = root.current
    if (!box) return
    const read = () =>
      setOff({
        undo: box.querySelector<HTMLButtonElement>(`[data-testid=${HISTORY.undo}]`)?.disabled ?? true,
        redo: box.querySelector<HTMLButtonElement>(`[data-testid=${HISTORY.redo}]`)?.disabled ?? true,
      })
    read()
    // Quan sát cả khung: React có thể dựng lại thanh đáy, nút cũ không còn.
    const watch = new MutationObserver(read)
    watch.observe(box, { attributes: true, attributeFilter: ["disabled"], childList: true, subtree: true })
    return () => watch.disconnect()
  }, [root])
  return off
}

/** Điện thoại: menu (Drawer), undo, redo nằm trong đảo trên cùng thay cho thanh đáy của Excalidraw. */
export function MobileTools({
  editor,
  root,
  name,
}: {
  editor: RefObject<ExcalidrawImperativeAPI | null>
  root: RefObject<HTMLElement | null>
  name: string
}) {
  const off = useHistory(root)
  const [clearing, setClearing] = useState(false)
  const press = (id: string) => root.current?.querySelector<HTMLButtonElement>(`[data-testid=${id}]`)?.click()

  async function saveImage() {
    const api = editor.current
    if (!api) return
    const blob = await exportToBlob({
      elements: api.getSceneElements(),
      appState: { ...api.getAppState(), exportBackground: true },
      files: api.getFiles(),
      mimeType: "image/png",
    })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `${name}.png`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <>
      <ResponsiveMenu>
        <ResponsiveMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Menu">
            <MenuIcon />
          </Button>
        </ResponsiveMenuTrigger>
        <ResponsiveMenuContent title="Menu">
          <ResponsiveMenuItem onSelect={() => void saveImage()}>
            <ImageDownIcon /> Save as image
          </ResponsiveMenuItem>
          <ResponsiveMenuItem variant="destructive" onSelect={() => setClearing(true)}>
            <Trash2Icon /> Clear canvas
          </ResponsiveMenuItem>
        </ResponsiveMenuContent>
      </ResponsiveMenu>
      <AlertDialog open={clearing} onOpenChange={setClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear the canvas?</AlertDialogTitle>
            <AlertDialogDescription>This removes everything in “{name}”.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => editor.current?.resetScene()}>
              Clear canvas
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="ghost" size="icon" aria-label="Undo" disabled={off.undo} onClick={() => press(HISTORY.undo)}>
        <Undo2Icon />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Redo" disabled={off.redo} onClick={() => press(HISTORY.redo)}>
        <Redo2Icon />
      </Button>
    </>
  )
}
