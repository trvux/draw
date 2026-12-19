import {
  Excalidraw,
  MainMenu,
  exportToBlob,
  getSceneVersion,
  serializeAsJSON,
} from "@excalidraw/excalidraw"
import "@excalidraw/excalidraw/index.css"
import { CheckIcon, GitBranchIcon, LogOutIcon, PencilIcon, UserPlusIcon } from "lucide-react"
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
} from "react"
import { toast } from "sonner"

import { EditorBar } from "@/components/editor-bar"
import { PropertiesPanel } from "@/components/properties-panel"
import { HelpButton, LibraryButton, ZoomBar } from "@/components/zoom-bar"
import { Toolbar } from "@/components/toolbar"
import { Minimap } from "@/components/minimap"
import { MobileTools } from "@/components/mobile-tools"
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
    appState: {
      ...appState,
      exportBackground: true,
      exportWithDarkMode: false,
    },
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

const signOut = () =>
  api.logout().then(
    () => location.replace("/"),
    (e: Error) => void toast.error(e.message)
  )

function Editor({
  path,
  dark,
  onBack,
  onRename,
}: {
  path: string
  dark: boolean
  onBack: () => void
  onRename: () => void
}) {
  const [data, setData] = useState<Props["initialData"]>()
  const root = useRef<HTMLDivElement>(null)
  const scene = useRef<Change>(null)
  const thumbnail = useRef("")
  const dirty = useRef(false)
  const staleThumbnail = useRef(false)
  const seen = useRef("")
  const timers = useRef({ save: 0, thumbnail: 0 })
  const queue = useRef(Promise.resolve())
  const excalidraw =
    useRef<Parameters<NonNullable<Props["excalidrawAPI"]>>[0]>(null)
  const [canvas, setCanvas] = useState<Parameters<NonNullable<Props["excalidrawAPI"]>>[0] | null>(null)
  const name = path.split("/").pop()!

  /** Bấm chuột vào công cụ ảnh: chọn file xong đặt thẳng giữa màn hình, khỏi bấm thêm. */
  function placeImageDirectly(event: MouseEvent) {
    const target = event.target as HTMLElement
    if (
      !target.closest("label")?.querySelector('[data-testid="toolbar-image"]')
    )
      return
    event.preventDefault()
    event.stopPropagation()
    excalidraw.current?.setActiveTool({
      type: "image",
      insertOnCanvasDirectly: true,
    })
  }

  const save = useCallback(() => {
    clearTimeout(timers.current.save)
    queue.current = queue.current.then(async () => {
      if (!dirty.current || !scene.current) return
      dirty.current = false
      const json = serializeAsJSON(...scene.current, "local")
      const body = thumbnail.current
        ? json.replace(
            /\s*\}\s*$/,
            `,\n"thumbnail": ${JSON.stringify(thumbnail.current)}\n}`
          )
        : json
      try {
        await api.save(path, body)
        if (!dirty.current) saveState.set("saved")
      } catch (error) {
        dirty.current = true
        saveState.set("error")
        toast.error(`Not saved: ${(error as Error).message}`, {
          id: "save",
        })
      }
    })
    return queue.current
  }, [path])

  /** Vẽ lại hình thu nhỏ tốn hơn lưu, nên chỉ làm khi nghỉ tay hoặc lúc rời đi. */
  const flush = useCallback(async () => {
    clearTimeout(timers.current.thumbnail)
    if (staleThumbnail.current && scene.current) {
      staleThumbnail.current = false
      thumbnail.current = await thumbnailOf(scene.current).catch(
        () => thumbnail.current
      )
      dirty.current = true
    }
    await save()
  }, [save])

  useEffect(() => {
    api.load(path).then(
      (loaded) => {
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

  // Bản vẽ rộng hơn màn hình (điện thoại) thì thu nhỏ cho vừa, không chỉ căn giữa.
  // Khung vẽ dựng xong sau lần render đầu, nên thử lại vài khung hình cho tới khi có.
  useEffect(() => {
    if (!data) return
    let frame = 0
    let tries = 0
    const fit = () => {
      const api = excalidraw.current
      const elements = api?.getSceneElements() ?? []
      if (!elements.length && ++tries < 30) {
        frame = requestAnimationFrame(fit)
        return
      }
      if (elements.length) api?.scrollToContent(elements, { fitToViewport: true, viewportZoomFactor: 0.9 })
    }
    frame = requestAnimationFrame(fit)
    return () => cancelAnimationFrame(frame)
  }, [data])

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

  /** Phím tắt 9 cũng vậy. */
  function imageShortcut(event: KeyboardEvent) {
    const target = event.target as HTMLElement
    if (event.key !== "9" || event.metaKey || event.ctrlKey || event.altKey)
      return
    if (
      target.isContentEditable ||
      target.closest("input:not([type=radio]), textarea")
    )
      return
    event.preventDefault()
    event.stopPropagation()
    excalidraw.current?.setActiveTool({
      type: "image",
      insertOnCanvasDirectly: true,
    })
  }

  return (
    <div
      ref={root}
      className="group/editor relative size-full"
      onClickCapture={placeImageDirectly}
      onKeyDownCapture={imageShortcut}
    >
      <Excalidraw
        excalidrawAPI={(editor) => {
          excalidraw.current = editor
          setCanvas(editor)
        }}
        initialData={data}
        theme={dark ? "dark" : "light"}
        name={name}
        UIOptions={{ canvasActions: { saveToActiveFile: false } }}
        onChange={(...change) => {
          // onChange bắn cả khi chỉ rê chuột hay cuộn: bỏ qua nếu nội dung không đổi.
          const [elements, appState, files] = change
          if (appState.toast) {
            const message = appState.toast.message.replace(/\.$/, "")
            toast(message, { id: "canvas", icon: <CheckIcon /> })
            excalidraw.current?.setToast(null)
          }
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
        onLibraryChange={(items) =>
          localStorage.setItem(LIBRARY, JSON.stringify(items))
        }
      >
        <MainMenu>
          <MainMenu.DefaultItems.LoadScene />
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
          <MainMenu.Separator />
          <MainMenu.ItemLink href="https://github.com/u-huey/draw" icon={<GitBranchIcon />}>GitHub</MainMenu.ItemLink>
          <MainMenu.ItemLink href="https://x.com/u_yhuey" icon={<UserPlusIcon />}>Follow me</MainMenu.ItemLink>
          <MainMenu.Item onSelect={onRename} icon={<PencilIcon />}>Rename</MainMenu.Item>
          <MainMenu.Item onSelect={signOut} icon={<LogOutIcon />}>Sign out</MainMenu.Item>
        </MainMenu>
      </Excalidraw>
      <Minimap editor={excalidraw} dark={dark} />
      {/* Thanh công cụ của app: giữa hàng trên, ngang nút menu. Điện thoại vẫn dùng hàng công cụ gốc của Excalidraw. */}
      <div className="pointer-events-none absolute top-(--float-edge) left-1/2 z-3 -translate-x-1/2 group-has-[.excalidraw--mobile]/editor:hidden">
        <Toolbar api={canvas} />
      </div>
      {/* Bảng thuộc tính: cột trái, dưới hàng nút menu; menu và bảng mở xuống nên không đè lên nhau. */}
      <div className="pointer-events-none absolute top-[calc(var(--float-edge)+var(--float-size)+0.75rem)] bottom-[calc(var(--float-edge)+var(--float-size)+0.75rem)] left-(--float-edge) z-3 flex items-start group-has-[.excalidraw--mobile]/editor:hidden">
        <PropertiesPanel api={canvas} />
      </div>
      <div className="pointer-events-none absolute bottom-(--float-edge) left-(--float-edge) z-3 group-has-[.excalidraw--mobile]/editor:hidden">
        <ZoomBar api={canvas} root={root} />
      </div>
      <div className="pointer-events-none absolute top-(--float-edge) right-(--float-edge) z-3 group-has-[.excalidraw--mobile]/editor:hidden">
        <LibraryButton api={canvas} />
      </div>
      <div className="pointer-events-none absolute right-(--float-edge) bottom-(--float-edge) z-3 group-has-[.excalidraw--mobile]/editor:hidden">
        <HelpButton root={root} />
      </div>
      {/* Quay lại và tên nằm ngay phải nút menu, trên cùng hàng: menu và bảng thuộc tính của Excalidraw mở xuống dưới nên không bị che.
          Màn hẹp thì tên co lại, còn mỗi nút quay lại. Điện thoại: hàng công cụ trên kín bề ngang nên đảo xuống dưới nút menu. */}
      <EditorBar
        path={path}
        onBack={onBack}
        onRename={onRename}
        className="absolute! top-[calc(var(--float-edge)+env(safe-area-inset-top))] left-[calc(var(--float-after-menu)+env(safe-area-inset-left))] z-3 max-w-[max(var(--float-pill-min),calc(50%-var(--toolbar-half-width)-var(--float-after-menu)))] overflow-hidden group-has-[.excalidraw--mobile]/editor:top-[calc(4.5rem+env(safe-area-inset-top))] group-has-[.excalidraw--mobile]/editor:left-[calc(0.75rem+env(safe-area-inset-left))] group-has-[.excalidraw--mobile]/editor:max-w-[calc(100%-5.5rem)]"
      >
        {/* Điện thoại: menu, undo, redo thay thanh đáy của Excalidraw. */}
        <div className="hidden group-has-[.excalidraw--mobile]/editor:contents">
          <MobileTools editor={excalidraw} root={root} name={name} />
        </div>
      </EditorBar>
    </div>
  )
}

export default memo(Editor)
