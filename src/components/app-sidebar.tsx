import {
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderPlusIcon,
  MoonIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SquarePenIcon,
  SunIcon,
  Trash2Icon,
} from "lucide-react"
import { useState, type DragEvent } from "react"

import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from "@/components/ui/sidebar"
import { Kbd } from "@/components/ui/kbd"
import type { Node } from "@/lib/api"

export type Actions = {
  open: (path: string) => void
  create: (parent: string, dir: boolean) => void
  rename: (path: string) => void
  remove: (path: string) => void
  move: (path: string, folder: string) => void
}

const DRAG = "text/x-draw-path"

/** Cho phép thả một mục vào folder ("" là ngoài cùng). */
function dropInto(folder: string, actions: Actions) {
  return {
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
  }
}

function Row({ node, current, actions }: { node: Node; current: string; actions: Actions }) {
  const folder = node.children
  const key = `open:${node.path}`
  const inside = current.startsWith(node.path + "/")
  const [open, setOpenState] = useState(() => {
    const stored = localStorage.getItem(key)
    return inside || (stored ? stored === "1" : !node.path.includes("/"))
  })
  const setOpen = (next: boolean) => {
    localStorage.setItem(key, next ? "1" : "0")
    setOpenState(next)
  }
  // Mở bản vẽ từ ô tìm kiếm thì bung folder chứa nó.
  const [last, setLast] = useState(current)
  if (current !== last) {
    setLast(current)
    if (inside) setOpenState(true)
  }

  const row = (
    <div
      className="group/menu-item relative"
      draggable
      onDragStart={(e) => e.dataTransfer.setData(DRAG, node.path)}
      {...(folder ? dropInto(node.path, actions) : {})}
    >
      {folder ? (
        <CollapsibleTrigger asChild>
          <SidebarMenuButton className="pr-8">
            <ChevronRightIcon className={`transition-transform ${open ? "rotate-90" : ""}`} />
            <FolderIcon />
            <span>{node.name}</span>
          </SidebarMenuButton>
        </CollapsibleTrigger>
      ) : (
        <SidebarMenuButton
          className="pr-8"
          isActive={current === node.path}
          onClick={() => actions.open(node.path)}
        >
          <FileIcon />
          <span>{node.name}</span>
        </SidebarMenuButton>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuAction showOnHover aria-label={`Tuỳ chọn cho ${node.name}`}>
            <MoreHorizontalIcon />
          </SidebarMenuAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" className="w-44">
          {folder && (
            <>
              <DropdownMenuItem
                onSelect={() => {
                  setOpen(true)
                  actions.create(node.path, false)
                }}
              >
                <PlusIcon /> Bản vẽ mới
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setOpen(true)
                  actions.create(node.path, true)
                }}
              >
                <FolderPlusIcon /> Folder mới
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onSelect={() => actions.rename(node.path)}>
            <PencilIcon /> Đổi tên
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(node.path)}>
            <Trash2Icon /> Xoá
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  if (!folder) return <SidebarMenuItem>{row}</SidebarMenuItem>

  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        {row}
        <CollapsibleContent>
          <SidebarMenuSub className="mr-0 pr-0">
            {folder.map((child) => (
              <Row key={child.path} node={child} current={current} actions={actions} />
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

export function AppSidebar({
  tree,
  current,
  actions,
  dark,
  onToggleTheme,
  onOpenTrash,
  onNewDrawing,
  onSearch,
}: {
  tree: Node[]
  current: string
  actions: Actions
  dark: boolean
  onToggleTheme: () => void
  onOpenTrash: () => void
  onNewDrawing: () => void
  onSearch: () => void
}) {
  const { setOpenMobile } = useSidebar()
  // Trên màn hình hẹp, sidebar che khung vẽ nên đóng lại sau khi chọn.
  const rowActions: Actions = {
    ...actions,
    open: (path) => {
      setOpenMobile(false)
      actions.open(path)
    },
  }

  const closeThen = (action: () => void) => () => {
    setOpenMobile(false)
    action()
  }

  return (
    <Sidebar>
      <SidebarHeader className="gap-1.5 p-2">
        <Button className="justify-start" onClick={closeThen(onNewDrawing)}>
          <SquarePenIcon /> Bản vẽ mới
        </Button>
        <Button variant="outline" className="justify-start text-muted-foreground" onClick={closeThen(onSearch)}>
          <SearchIcon /> Tìm bản vẽ
          <Kbd className="ml-auto max-md:hidden">⌘P</Kbd>
        </Button>
      </SidebarHeader>
      <SidebarContent {...dropInto("", actions)}>
        <SidebarGroup>
          <SidebarGroupLabel>Project</SidebarGroupLabel>
          <SidebarGroupAction aria-label="Project mới" onClick={() => actions.create("", true)}>
            <FolderPlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {tree.map((node) => (
                <Row key={node.path} node={node} current={current} actions={rowActions} />
              ))}
            </SidebarMenu>
            {tree.length === 0 && (
              <p className="px-2 py-1 text-sm text-muted-foreground">Chưa có gì ở đây.</p>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenTrash}>
              <Trash2Icon />
              <span>Thùng rác</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onToggleTheme}>
              {dark ? <SunIcon /> : <MoonIcon />}
              <span>{dark ? "Giao diện sáng" : "Giao diện tối"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
