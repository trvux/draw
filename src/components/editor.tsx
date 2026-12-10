import { Excalidraw, serializeAsJSON } from "@excalidraw/excalidraw"
import "@excalidraw/excalidraw/index.css"
import { useEffect, useRef, useState, type ComponentProps } from "react"
import { toast } from "sonner"

import { SidebarTrigger } from "@/components/ui/sidebar"
import { api, saver } from "@/lib/api"

type Props = ComponentProps<typeof Excalidraw>
type Change = Parameters<NonNullable<Props["onChange"]>>

const LIBRARY = "draw-library"

export default function Editor({ path, dark }: { path: string; dark: boolean }) {
  const [data, setData] = useState<Props["initialData"]>()
  const latest = useRef<Change>(null)
  const saved = useRef("")
  const timer = useRef(0)
  const queue = useRef(Promise.resolve())

  function save() {
    clearTimeout(timer.current)
    queue.current = queue.current.then(async () => {
      const change = latest.current
      if (!change) return
      latest.current = null
      const json = serializeAsJSON(...change, "local")
      if (json === saved.current) return
      try {
        await api.save(path, json)
        saved.current = json
      } catch (error) {
        latest.current ??= change
        toast.error(`Chưa lưu được: ${(error as Error).message}`, { id: "save" })
      }
    })
    return queue.current
  }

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
  })

  if (!data) return null

  return (
    <Excalidraw
      initialData={data}
      theme={dark ? "dark" : "light"}
      name={path.split("/").pop()}
      onChange={(...change) => {
        latest.current = change
        clearTimeout(timer.current)
        timer.current = window.setTimeout(save, 800)
      }}
      onLibraryChange={(items) => localStorage.setItem(LIBRARY, JSON.stringify(items))}
      renderTopRightUI={() => <SidebarTrigger className="size-9" />}
    />
  )
}
