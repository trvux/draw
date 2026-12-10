import { lazy, Suspense, useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { AppSidebar, type Actions } from "@/components/app-sidebar"
import { NameDialog, type NameRequest } from "@/components/name-dialog"
import { useTheme } from "@/components/theme-provider"
import { TrashDialog } from "@/components/trash-dialog"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { api, saver, type Node } from "@/lib/api"

// Khung vẽ nặng, tải riêng để sidebar hiện ngay.
const Editor = lazy(() => import("@/components/editor"))

const join = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)
const parentOf = (path: string) => path.split("/").slice(0, -1).join("/")
const nameOf = (path: string) => path.split("/").pop()!
const fromHash = () => decodeURIComponent(location.hash.slice(1))

export function App() {
  const [tree, setTree] = useState<Node[]>([])
  const [current, setCurrent] = useState(fromHash)
  const [naming, setNaming] = useState<NameRequest | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const dark =
    theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)

  const refresh = useCallback(
    () => api.tree().then(setTree, (e) => void toast.error(e.message)),
    []
  )
  useEffect(() => void refresh(), [refresh])

  useEffect(() => {
    const onHash = () => setCurrent(fromHash())
    addEventListener("hashchange", onHash)
    return () => removeEventListener("hashchange", onHash)
  }, [])

  const open = (path: string) => {
    history.replaceState(null, "", path ? `#${encodeURIComponent(path)}` : location.pathname)
    setCurrent(path)
  }

  /** Đổi tên, chuyển hoặc xoá. Nếu đụng bản vẽ đang mở: lưu, đóng, làm, mở lại. */
  async function change(path: string, next: string, action: () => Promise<unknown>) {
    const affected = current === path || current.startsWith(path + "/")
    if (affected) {
      await saver.flush()
      open("")
    }
    try {
      await action()
      if (affected && next) open(next + current.slice(path.length))
    } catch (e) {
      if (affected) open(current)
      toast.error((e as Error).message)
    }
    await refresh()
  }

  const move = (from: string, to: string) => {
    if (from !== to) void change(from, to, () => api.move(from, to))
  }

  const actions: Actions = {
    open,
    create: (parent, dir) =>
      setNaming({
        title: dir ? (parent ? "Folder mới" : "Project mới") : "Bản vẽ mới",
        initial: "",
        submit: async (name) => {
          const path = join(parent, name)
          try {
            await api.create(path, dir)
            if (!dir) open(path)
          } catch (e) {
            toast.error((e as Error).message)
          }
          await refresh()
        },
      }),
    rename: (path) =>
      setNaming({
        title: "Đổi tên",
        initial: nameOf(path),
        submit: (name) => move(path, join(parentOf(path), name)),
      }),
    move: (path, folder) => {
      if (folder !== path) move(path, join(folder, nameOf(path)))
    },
    remove: (path) =>
      void change(path, "", async () => {
        await api.remove(path)
        toast(`Đã chuyển “${nameOf(path)}” vào thùng rác`)
      }),
  }

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar
          tree={tree}
          current={current}
          actions={actions}
          dark={dark}
          onToggleTheme={() => setTheme(dark ? "light" : "dark")}
          onOpenTrash={() => setTrashOpen(true)}
        />
        <SidebarInset className="h-svh min-w-0 overflow-hidden">
          {current ? (
            <Suspense fallback={null}>
              <Editor key={current} path={current} dark={dark} />
            </Suspense>
          ) : (
            <>
              <SidebarTrigger className="m-3" />
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>Chưa mở bản vẽ nào</EmptyTitle>
                  <EmptyDescription>Chọn ở thanh bên, hoặc tạo bản vẽ mới.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => actions.create("", false)}>Bản vẽ mới</Button>
                </EmptyContent>
              </Empty>
            </>
          )}
        </SidebarInset>
        <NameDialog request={naming} onClose={() => setNaming(null)} />
        <TrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} onRestored={refresh} />
        <Toaster />
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default App
