import { Excalidraw, MainMenu, exportToBlob, getSceneVersion, serializeAsJSON } from "@excalidraw/excalidraw"
import "@excalidraw/excalidraw/index.css"
import { memo, useCallback, useEffect, useRef, useState, type ComponentProps } from "react"
import { toast } from "sonner"

import { api, saver, saveState } from "@/lib/api"

type Props = ComponentProps<typeof Excalidraw>
type Change = Parameters<NonNullable<Props["onChange"]>>

const LIBRARY = "draw-library"

/** Hình thu nhỏ cho trang chủ, lưu ngay trong file bản vẽ. */
async function thumbnailOf([elements, appState, files]: Change) {
  const visible = elements.filter((e) => !e.isDeleted)
  if (visible.length === 0) return ""
  const blob = await exportToBlob({
    elements: visible,
    appState: { ...appState, exportBackground: true, exportWithDarkMode: false },
    files,
    mimeType: "image/webp",
    quality: 0.8,
    maxWidthOrHeight: 480,
    exportPadding: 24,
  })
  return new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

function Editor({ path, dark }: { path: string; dark: boolean }) {
  const [data, setData] = useState<Props["initialData"]>()
  const scene = useRef<Change>(null)
  const thumbnail = useRef("")
  const dirty = useRef(false)
  const staleThumbnail = useRef(false)
  const seen = useRef("")
  const timers = useRef({ save: 0, thumbnail: 0 })
  const queue = useRef(Promise.resolve())

  const save = useCallback(() => {
    clearTimeout(timers.current.save)
    queue.current = queue.current.then(async () => {
      if (!dirty.current || !scene.current) return
      dirty.current = false
      const json = serializeAsJSON(...scene.current, "local")
      const body = thumbnail.current
        ? json.replace(/\s*\}\s*$/, `,\n"thumbnail": ${JSON.stringify(thumbnail.current)}\n}`)
        : json
      try {
        await api.save(path, body)
        if (!dirty.current) saveState.set("saved")
      } catch (error) {
        dirty.current = true
        saveState.set("error")
        toast.error(`Chưa lưu được: ${(error as Error).message}`, { id: "save" })
      }
    })
    return queue.current
  }, [path])

  /** Vẽ lại hình thu nhỏ tốn hơn lưu, nên chỉ làm khi nghỉ tay hoặc lúc rời đi. */
  const flush = useCallback(async () => {
    clearTimeout(timers.current.thumbnail)
    if (staleThumbnail.current && scene.current) {
      staleThumbnail.current = false
      thumbnail.current = await thumbnailOf(scene.current).catch(() => thumbnail.current)
      dirty.current = true
    }
    await save()
  }, [save])

  useEffect(() => {
    // Nạp sẵn chữ Việt để khung vẽ đo và vẽ đúng ngay từ lần đầu.
    const font = document.fonts.load("20px Excalifont", "ấữợ").catch(() => [])
    Promise.all([api.load(path), font]).then(
      ([loaded]) => {
        thumbnail.current = loaded.thumbnail ?? ""
        setData({
          ...loaded,
          scrollToContent: true,
          libraryItems: JSON.parse(localStorage.getItem(LIBRARY) ?? "[]"),
        })
      },
      (error) => toast.error(error.message)
    )
  }, [path])

  useEffect(() => {
    saveState.set("saved")
    saver.flush = flush
    const onHide = () => void save()
    const onUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault()
      void save()
    }
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("beforeunload", onUnload)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("beforeunload", onUnload)
      void flush().then(() => saver.afterExit())
    }
  }, [save, flush])

  if (!data) return null

  return (
    <Excalidraw
      initialData={data}
      theme={dark ? "dark" : "light"}
      langCode="vi-VN"
      name={path.split("/").pop()}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false } }}
      onChange={(...change) => {
        // onChange bắn cả khi chỉ rê chuột hay cuộn: bỏ qua nếu nội dung không đổi.
        const [elements, appState, files] = change
        const version = `${getSceneVersion(elements)}:${Object.keys(files).length}:${appState.viewBackgroundColor}:${appState.gridModeEnabled}`
        if (version === seen.current) return
        const first = seen.current === ""
        seen.current = version
        scene.current = change
        // Lần đầu là lúc vừa mở: chỉ cần làm gì nếu file chưa có hình thu nhỏ.
        if (first) {
          staleThumbnail.current = !thumbnail.current && elements.length > 0
          return
        }
        dirty.current = true
        staleThumbnail.current = true
        saveState.set("saving")
        clearTimeout(timers.current.save)
        clearTimeout(timers.current.thumbnail)
        timers.current.save = window.setTimeout(save, 800)
        timers.current.thumbnail = window.setTimeout(flush, 4000)
      }}
      onLibraryChange={(items) => localStorage.setItem(LIBRARY, JSON.stringify(items))}
    >
      <MainMenu>
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.Export />
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>
    </Excalidraw>
  )
}

export default memo(Editor)
