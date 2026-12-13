import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { FolderInputIcon, FolderPlusIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { AppSidebar } from "@/components/app-sidebar"
import { MembersDialog } from "@/components/members-dialog"
import { Library } from "@/components/library"
import { NameDialog, type NameRequest } from "@/components/name-dialog"
import { StyleTuner } from "@/components/style-tuner"
import { SearchDialog } from "@/components/search-dialog"
import { useSearchMorph } from "@/lib/search-morph"
import { useTheme } from "@/components/theme-provider"
import { TrashDialog } from "@/components/trash-dialog"
import { Button } from "@/components/ui/button"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { Actions } from "@/lib/actions"
import { api, saver, type Node } from "@/lib/api"
import { isLocal } from "@/lib/tuner"
import { childrenOf, join, nameOf, parentOf, parseHash, toHash, type View } from "@/lib/paths"

// Khung vẽ nặng, tải riêng để trang chủ hiện ngay.
const Editor = lazy(() => import("@/components/editor"))

export function App() {
  const [tree, setTree] = useState<Node[]>([])
  const [view, setView] = useState<View>(() => parseHash(location.hash))
  const [sidebarOpen, setSidebarOpen] = useState(() => !document.cookie.includes("sidebar_state=false"))
  const [naming, setNaming] = useState<NameRequest | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useSearchMorph()
  const { theme } = useTheme()
  const dark =
    theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)

  const refresh = useCallback(
    () => api.tree().then(setTree, (e) => void toast.error(e.message)),
    []
  )

  useEffect(() => {
    void refresh()
    saver.afterExit = refresh
    const onHash = () => {
      const next = parseHash(location.hash)
      // Chuyển cảnh mờ dần giữa trang chủ, folder và khung vẽ.
      if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches)
        return setView(next)
      document.startViewTransition(() => flushSync(() => setView(next)))
    }
    addEventListener("hashchange", onHash)
    return () => removeEventListener("hashchange", onHash)
  }, [refresh])

  // Đổi địa chỉ bằng hash để nút Back của trình duyệt dùng được.
  const go = (next: View) => {
    location.hash = toHash(next)
  }

  const fail = (e: unknown) => void toast.error((e as Error).message)

  /** Đổi tên, chuyển hoặc xoá. Nếu đụng thứ đang mở: lưu, rời đi, làm, quay lại. */
  async function change(path: string, next: string, action: () => Promise<unknown>) {
    const open = view.type === "recent" ? "" : view.path
    const affected = open === path || open.startsWith(path + "/")
    if (affected) {
      if (view.type === "drawing") await saver.flush()
      go({ type: "recent" })
    }
    try {
      await action()
      if (affected && next && view.type !== "recent")
        go({ type: view.type, path: next + open.slice(path.length) })
    } catch (e) {
      if (affected) go(view)
      fail(e)
    }
    await refresh()
  }

  const move = (from: string, to: string) => {
    if (from === to) return
    const renamed = parentOf(from) === parentOf(to)
    void change(from, to, async () => {
      await api.move(from, to)
      toast(renamed ? "Renamed" : "Moved", {
        icon: renamed ? <PencilIcon /> : <FolderInputIcon />,
        description: renamed
          ? `${nameOf(from)} → ${nameOf(to)}`
          : `${nameOf(to)} → ${parentOf(to) || "top level"}`,
      })
    })
  }

  const actions: Actions = {
    go,
    /** Một cú bấm là vẽ được ngay, đổi tên sau. */
    newDrawing: async (folder) => {
      const taken = new Set(childrenOf(tree, folder).map((n) => n.name))
      let name = "Untitled"
      for (let i = 2; taken.has(name); i++) name = `Untitled ${i}`
      try {
        await api.create(join(folder, name), false)
        await refresh()
        go({ type: "drawing", path: join(folder, name) })
      } catch (e) {
        fail(e)
      }
    },
    newFolder: (parent) =>
      setNaming({
        title: parent ? "New folder" : "New project",
        action: "Create",
        initial: "",
        submit: async (name) => {
          try {
            await api.create(join(parent, name), true)
            toast(parent ? "Folder created" : "Project created", {
              icon: <FolderPlusIcon />,
              description: name,
            })
            await refresh()
            go({ type: "folder", path: join(parent, name) })
          } catch (e) {
            fail(e)
          }
        },
      }),
    rename: (path) =>
      setNaming({
        title: "Rename",
        action: "Rename",
        initial: nameOf(path),
        submit: (name) => move(path, join(parentOf(path), name)),
      }),
    move: (path, folder) => {
      if (folder !== path) move(path, join(folder, nameOf(path)))
    },
    remove: (path) =>
      void change(path, "", async () => {
        const { id } = await api.remove(path)
        const undo = () => {
          toast.dismiss(id)
          void api.restore(id).then(refresh, fail)
        }
        toast("Moved to trash", {
          id,
          icon: <Trash2Icon />,
          description: nameOf(path),
          duration: 8000,
          action: (
            <Button variant="ghost" size="sm" className="ml-auto text-primary" onClick={undo}>
              Undo
            </Button>
          ),
        })
      }),
  }

  const back = async (path: string) => {
    // Quay ra là để chọn bản vẽ khác: cho thấy thanh bên luôn, đỡ một cú bấm mở nó.
    setSidebarOpen(true)
    await saver.flush()
    await refresh()
    const folder = parentOf(path)
    go(folder ? { type: "folder", path: folder } : { type: "recent" })
  }

  // Khung vẽ được memo, nên đưa cho nó hai hàm cố định trỏ tới bản mới nhất.
  const drawing = useRef({ back: () => {}, rename: () => {} })
  useEffect(() => {
    if (view.type !== "drawing") return
    drawing.current = {
      back: () => void back(view.path),
      rename: () => actions.rename(view.path),
    }
  })
  const onBack = useCallback(() => drawing.current.back(), [])
  const onRename = useCallback(() => drawing.current.rename(), [])

  return (
    <TooltipProvider>
      <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
        {view.type === "drawing" ? (
          <main className="relative h-dvh w-full min-w-0">
            <div key={view.path} className="absolute inset-0 animate-in fade-in duration-300">
              <Suspense fallback={null}>
                <Editor key={view.path} path={view.path} dark={dark} onBack={onBack} onRename={onRename} />
              </Suspense>
            </div>
          </main>
        ) : (
          <>
            <AppSidebar
              tree={tree}
              view={view}
              actions={actions}
              onOpenTrash={() => setTrashOpen(true)}
              onOpenMembers={() => setMembersOpen(true)}
              onSearch={() => setSearchOpen(true)}
              searching={searchOpen}
            />
            <SidebarInset className="h-dvh min-w-0 overflow-hidden">
              <Library key={toHash(view)} tree={tree} view={view} actions={actions} />
            </SidebarInset>
          </>
        )}
        <SearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          tree={tree}
          onPick={(path) => go({ type: "drawing", path })}
          onNewDrawing={() =>
            actions.newDrawing(
              view.type === "folder" ? view.path : view.type === "drawing" ? parentOf(view.path) : ""
            )
          }
        />
        <MembersDialog open={membersOpen} onClose={() => setMembersOpen(false)} />
        <NameDialog request={naming} onClose={() => setNaming(null)} />
        <TrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} onRestored={refresh} />
        {isLocal && <StyleTuner />}
        {/* Trong khung vẽ, góc đó có nút trợ giúp (máy tính) và thanh công cụ (điện thoại). */}
        <Toaster
          offset={{ bottom: 16, right: view.type === "drawing" ? 64 : 16 }}
          mobileOffset={{ left: 12, right: 12, bottom: view.type === "drawing" ? 72 : 12 }}
        />
      </SidebarProvider>
    </TooltipProvider>
  )
}

export default App
