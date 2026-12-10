import { Excalidraw, getSceneVersion, serializeAsJSON } from "@excalidraw/excalidraw"
import "@excalidraw/excalidraw/index.css"
import { memo, useCallback, useEffect, useRef, useState, type ComponentProps } from "react"
import { toast } from "sonner"

import { api, saver, saveState } from "@/lib/api"

type Props = ComponentProps<typeof Excalidraw>
type Change = Parameters<NonNullable<Props["onChange"]>>

const LIBRARY = "draw-library"

function Editor({ path, dark }: { path: string; dark: boolean }) {
  const [data, setData] = useState<Props["initialData"]>()
  const latest = useRef<Change>(null)
  const saved = useRef("")
  const seen = useRef("")
  const timer = useRef(0)
  const queue = useRef(Promise.resolve())

  const save = useCallback(() => {
    clearTimeout(timer.current)
    queue.current = queue.current.then(async () => {
      const change = latest.current
      if (!change) return
      latest.current = null
      const json = serializeAsJSON(...change, "local")
      if (json === saved.current) return saveState.set("saved")
      try {
        await api.save(path, json)
        saved.current = json
        if (!latest.current) saveState.set("saved")
      } catch (error) {
        latest.current ??= change
        saveState.set("error")
        toast.error(`Chưa lưu được: ${(error as Error).message}`, { id: "save" })
      }
    })
    return queue.current
  }, [path])

  useEffect(() => {
    api.load(path).then(
      (scene) =>
        setData({
          ...scene,
          scrollToContent: true,
          libraryItems: JSON.parse(localStorage.getItem(LIBRARY) ?? "[]"),
        }),
      (error) => toast.error(error.message)
    )
  }, [path])

  useEffect(() => {
    saveState.set("saved")
    saver.flush = save
    const onHide = () => void save()
    const onUnload = (event: BeforeUnloadEvent) => {
      if (latest.current) event.preventDefault()
      void save()
    }
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("beforeunload", onUnload)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("beforeunload", onUnload)
      void save()
    }
  }, [save])

  if (!data) return null

  return (
    <Excalidraw
      initialData={data}
      theme={dark ? "dark" : "light"}
      name={path.split("/").pop()}
      onChange={(...change) => {
        // onChange bắn cả khi chỉ rê chuột hay cuộn: bỏ qua nếu nội dung không đổi.
        const [elements, appState, files] = change
        const version = `${getSceneVersion(elements)}:${Object.keys(files).length}:${appState.viewBackgroundColor}:${appState.gridModeEnabled}`
        if (version === seen.current) return
        seen.current = version
        latest.current = change
        saveState.set("saving")
        clearTimeout(timer.current)
        timer.current = window.setTimeout(save, 800)
      }}
      onLibraryChange={(items) => localStorage.setItem(LIBRARY, JSON.stringify(items))}
    />
  )
}

export default memo(Editor)
