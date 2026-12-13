import {
  ChevronRightIcon,
  HouseIcon,
  FolderIcon,
  FolderPlusIcon,
  MoreHorizontalIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"

import { ItemMenu } from "@/components/item-menu"
import { UserMenu } from "@/components/user-menu"
import { Button } from "@/components/ui/button"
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
          className="group/menu-item relative"
          {...draggable(node.path)}
          {...dropInto(node.path, actions)}
        >
          <SidebarMenuButton
            className="pr-8"
            isActive={active === node.path}
            onClick={() => actions.go({ type: "folder", path: node.path })}
          >
            <FolderIcon className={children.length ? "group-hover/menu-item:invisible max-md:invisible" : ""} />
            <span>{node.name}</span>
          </SidebarMenuButton>
          {/* Mũi tên nằm đè lên icon folder, để hàng nào cũng thẳng với Home và Trash. */}
          {children.length > 0 && (
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="absolute top-1.5 left-1.5 rounded-lg text-muted-foreground opacity-0 group-hover/menu-item:opacity-100 hover:bg-sidebar-accent focus-visible:bg-sidebar focus-visible:opacity-100 max-md:opacity-100"
                aria-label={`Expand ${node.name}`}
              >
                <ChevronRightIcon className={`size-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
              </Button>
            </CollapsibleTrigger>
          )}
          <ItemMenu node={node} actions={actions}>
            <SidebarMenuAction showOnHover aria-label={`Options for ${node.name}`}>
              <MoreHorizontalIcon />
            </SidebarMenuAction>
          </ItemMenu>
        </div>
        <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
          <SidebarMenuSub className="mr-0 ml-4 gap-0.5 pr-0 pl-2">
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
  onOpenTrash,
  onOpenMembers,
  onSearch,
  searching,
}: {
  tree: Node[]
  view: View
  actions: Actions
  onOpenTrash: () => void
  onOpenMembers: () => void
  onSearch: () => void
  searching: boolean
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
      <SidebarHeader className="gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))]">
        <span className="px-2.5 font-hand text-3xl leading-9 text-primary">draw</span>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              data-search-trigger=""
              className={`mb-1 bg-muted text-muted-foreground ${searching ? "invisible" : ""}`}
              onClick={done(onSearch)}
            >
              <SearchIcon />
              <span>Search</span>
              <Kbd className="ml-auto max-md:hidden">⌘P</Kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={view.type === "recent"}
              onClick={done(() => actions.go({ type: "recent" }))}
            >
              <HouseIcon />
              <span>Home</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent {...dropInto("", actions)}>
        <SidebarGroup className="px-3">
          <SidebarGroupLabel className="px-2.5">Projects</SidebarGroupLabel>
          <SidebarGroupAction
            className="right-4"
            aria-label="New project"
            onClick={done(() => actions.newFolder(""))}
          >
            <FolderPlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {folders(tree).map((node) => (
                <Folder key={node.path} node={node} active={active} actions={rowActions} />
              ))}
            </SidebarMenu>
            {folders(tree).length === 0 && (
              <p className="px-2.5 py-1 text-sm text-muted-foreground">No projects yet.</p>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={done(onOpenTrash)}>
              <Trash2Icon />
              <span>Trash</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="mt-1 border-t pt-2">
            <UserMenu onOpenMembers={done(onOpenMembers)} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
