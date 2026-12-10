import type { DragEvent } from "react"

import type { View } from "@/lib/paths"

export type Actions = {
  go: (view: View) => void
  newDrawing: (folder: string) => void
  newFolder: (parent: string) => void
  rename: (path: string) => void
  remove: (path: string) => void
  move: (path: string, folder: string) => void
}

const DRAG = "text/x-draw-path"

export const draggable = (path: string) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => e.dataTransfer.setData(DRAG, path),
})

/** Cho phép thả một mục vào folder ("" là ngoài cùng). */
export const dropInto = (folder: string, actions: Actions) => ({
  onDragOver: (e: DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG)) return
    e.preventDefault()
    e.stopPropagation()
  },
  onDrop: (e: DragEvent) => {
    const path = e.dataTransfer.getData(DRAG)
    if (!path) return
    e.preventDefault()
    e.stopPropagation()
    actions.move(path, folder)
  },
})
