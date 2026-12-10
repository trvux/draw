import {
  ChevronRightIcon,
  ClockIcon,
  FolderIcon,
  FolderPlusIcon,
  MoonIcon,
  MoreHorizontalIcon,
  SearchIcon,
  SunIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"

import { ItemMenu } from "@/components/item-menu"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Kbd } from "@/components/ui/kbd"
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
import { dropInto, draggable, type Actions } from "@/lib/actions"
import type { Node } from "@/lib/api"
import type { View } from "@/lib/paths"

const folders = (nodes: Node[]) => nodes.filter((n) => n.children)

function Folder({ node, active, actions }: { node: Node; active: string; actions: Actions }) {
  const key = `open:${node.path}`
  const inside = active.startsWith(node.path + "/")
  const [open, setOpenState] = useState(() => inside || localStorage.getItem(key) === "1")
  const setOpen = (next: boolean) => {
    localStorage.setItem(key, next ? "1" : "0")
    setOpenState(next)
  }
  const children = folders(node.children!)

  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <div
          className="group/menu-item relative flex items-center"
          {...draggable(node.path)}
          {...dropInto(node.path, actions)}
        >
          <CollapsibleTrigger
            className={`grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent ${children.length ? "" : "invisible"}`}
            aria-label={`Mở rộng ${node.name}`}
          >
            <ChevronRightIcon className={`size-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
          </CollapsibleTrigger>
          <SidebarMenuButton
            className="pr-8"
            isActive={active === node.path}
            onClick={() => actions.go({ type: "folder", path: node.path })}
          >
            <FolderIcon />
            <span>{node.name}</span>
          </SidebarMenuButton>
          <ItemMenu node={node} actions={actions}>
            <SidebarMenuAction showOnHover aria-label={`Tuỳ chọn cho ${node.name}`}>
              <MoreHorizontalIcon />
            </SidebarMenuAction>
          </ItemMenu>
        </div>
        <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
          <SidebarMenuSub className="mr-0 ml-3 pr-0 pl-1">
            {children.map((child) => (
              <Folder key={child.path} node={child} active={active} actions={actions} />
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

export function AppSidebar({
  tree,
  view,
  actions,
  dark,
  onToggleTheme,
  onOpenTrash,
  onSearch,
}: {
  tree: Node[]
  view: View
  actions: Actions
  dark: boolean
  onToggleTheme: () => void
  onOpenTrash: () => void
  onSearch: () => void
}) {
  const { setOpenMobile } = useSidebar()
  // Trên màn hình hẹp thanh bên là ngăn kéo: chọn xong thì đóng.
  const done = (action: () => void) => () => {
    setOpenMobile(false)
    action()
  }
  const rowActions: Actions = { ...actions, go: (next) => done(() => actions.go(next))() }
  const active = view.type === "folder" ? view.path : ""

  return (
    <Sidebar>
      <SidebarHeader className="gap-3 p-3">
        <span className="px-2 font-heading text-lg font-semibold tracking-tight">draw</span>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={done(onSearch)}>
              <SearchIcon />
              <span>Tìm kiếm</span>
              <Kbd className="ml-auto max-md:hidden">⌘P</Kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={view.type === "recent"}
              onClick={done(() => actions.go({ type: "recent" }))}
            >
              <ClockIcon />
              <span>Gần đây</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent {...dropInto("", actions)}>
        <SidebarGroup className="px-3">
          <SidebarGroupLabel>Project</SidebarGroupLabel>
          <SidebarGroupAction
            className="right-4"
            aria-label="Project mới"
            onClick={done(() => actions.newFolder(""))}
          >
            <FolderPlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {folders(tree).map((node) => (
                <Folder key={node.path} node={node} active={active} actions={rowActions} />
              ))}
            </SidebarMenu>
            {folders(tree).length === 0 && (
              <p className="px-2 py-1 text-sm text-muted-foreground">Chưa có project.</p>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={done(onOpenTrash)}>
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
