import { FolderIcon, FolderPlusIcon, MoreHorizontalIcon, ShapesIcon, SquarePenIcon } from "lucide-react"
import { Fragment, useState } from "react"

import { ItemMenu } from "@/components/item-menu"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { draggable, dropInto, type Actions } from "@/lib/actions"
import type { Node } from "@/lib/api"
import { childrenOf, drawings, parentOf, timeAgo, toHash, type View } from "@/lib/paths"

const count = (n: number) => `${n} ${n === 1 ? "drawing" : "drawings"}`

function Thumbnail({ node }: { node: Node }) {
  const [missing, setMissing] = useState(false)
  if (missing)
    return (
      <div className="absolute inset-0 grid place-items-center">
        <ShapesIcon className="size-8 text-muted-foreground/50" />
      </div>
    )
  return (
    <img
      src={`/api/thumb?path=${encodeURIComponent(node.path)}&v=${node.updated}`}
      alt=""
      loading="lazy"
      className="absolute inset-0 size-full object-contain"
      onError={() => setMissing(true)}
    />
  )
}

function MenuButton({ node, actions }: { node: Node; actions: Actions }) {
  return (
    <ItemMenu node={node} actions={actions}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="relative z-10 shrink-0 text-muted-foreground"
        aria-label={`Options for ${node.name}`}
      >
        <MoreHorizontalIcon />
      </Button>
    </ItemMenu>
  )
}

/** Thẻ hiện lần lượt từ trên xuống. */
const enter = "motion-safe:animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-300 ease-out"
const delay = (index: number) => ({ animationDelay: `${Math.min(index, 12) * 35}ms` })

/** Nút phủ kín thẻ: bấm đâu cũng mở, trừ menu "…" nằm trên. */
const cover = "text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"

export function Library({ tree, view, actions }: { tree: Node[]; view: View; actions: Actions }) {
  const folder = view.type === "folder" ? view.path : ""
  const here = childrenOf(tree, folder)
  const subfolders = here.filter((n) => n.children)
  const files =
    view.type === "folder"
      ? here.filter((n) => !n.children)
      : drawings(tree)
          .sort((a, b) => b.updated! - a.updated!)
          .slice(0, 40)
  const parts = folder ? folder.split("/") : []
  const empty = subfolders.length === 0 && files.length === 0
  const home = view.type === "recent"

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-16 shrink-0 items-center gap-2 px-4 md:px-8">
        <SidebarTrigger className="-ml-1" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {view.type === "recent" && (
              <BreadcrumbItem>
                <BreadcrumbPage className="font-heading text-xl font-medium tracking-tight">Home</BreadcrumbPage>
              </BreadcrumbItem>
            )}
            {parts.map((part, i) => {
              const path = parts.slice(0, i + 1).join("/")
              const last = i === parts.length - 1
              return (
                <Fragment key={path}>
                  <BreadcrumbItem className="min-w-0">
                    {last ? (
                      <BreadcrumbPage className="truncate font-heading text-xl font-medium tracking-tight">{part}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink className="truncate" href={toHash({ type: "folder", path })}>
                        {part}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!last && <BreadcrumbSeparator />}
                </Fragment>
              )
            })}
          </BreadcrumbList>
        </Breadcrumb>
        <div className="ml-auto flex shrink-0 gap-2">
          <Button variant="outline" onClick={() => actions.newFolder(folder)}>
            <FolderPlusIcon />
            <span className="max-sm:sr-only">{folder ? "New folder" : "New project"}</span>
          </Button>
          <Button onClick={() => actions.newDrawing(folder)}>
            <SquarePenIcon />
            <span className="max-sm:sr-only">New drawing</span>
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-10 md:px-8" {...dropInto(folder, actions)}>
        {empty && (
          <Empty className="h-full motion-safe:animate-in fade-in zoom-in-95 duration-300">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShapesIcon />
              </EmptyMedia>
              <EmptyTitle>{folder ? "Empty folder" : "No drawings yet"}</EmptyTitle>
              <EmptyDescription>Create your first drawing to get started.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => actions.newDrawing(folder)}>
                <SquarePenIcon /> New drawing
              </Button>
            </EmptyContent>
          </Empty>
        )}

        {subfolders.length > 0 && (
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">{home ? "Projects" : "Folders"}</h2>
        )}
        {subfolders.length > 0 && (
          <ul className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">
            {subfolders.map((node, i) => (
              <li key={node.path} className={enter} style={delay(i)} {...draggable(node.path)} {...dropInto(node.path, actions)}>
                <Card className="relative flex-row items-center gap-3 p-2 transition-[background-color,scale] duration-200 hover:bg-accent active:scale-[0.98]">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sidebar-accent text-sidebar-accent-foreground">
                    <FolderIcon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <button className={`block w-full truncate font-medium ${cover}`} onClick={() => actions.go({ type: "folder", path: node.path })}>
                      {node.name}
                    </button>
                    <p className="text-xs text-muted-foreground">{count(drawings(node.children!).length)}</p>
                  </div>
                  <MenuButton node={node} actions={actions} />
                </Card>
              </li>
            ))}
          </ul>
        )}

        {files.length > 0 && (
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">{home ? "Recent" : "Drawings"}</h2>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">
          {files.map((node, i) => (
            <li key={node.path} className={enter} style={delay(subfolders.length + i)} {...draggable(node.path)}>
              <Card className="group/card relative gap-0 overflow-hidden p-0 transition-[box-shadow,translate,scale] duration-200 ease-out hover:-translate-y-1 hover:shadow-modal active:scale-[0.98] motion-reduce:hover:translate-y-0">
                <div className="grid aspect-[4/3] place-items-center overflow-hidden border-b bg-white p-2">
                  <div className="relative size-full transition-transform duration-300 ease-out motion-safe:group-hover/card:scale-105">
                    <Thumbnail key={node.updated} node={node} />
                  </div>
                </div>
                <div className="flex items-center gap-2 py-2 pr-2 pl-3">
                  <div className="min-w-0 flex-1">
                    <button className={`block w-full truncate font-medium ${cover}`} onClick={() => actions.go({ type: "drawing", path: node.path })}>
                      {node.name}
                    </button>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {view.type === "recent" && parentOf(node.path) ? `${parentOf(node.path)} · ` : ""}
                      {timeAgo(node.updated!)}
                    </p>
                  </div>
                  <MenuButton node={node} actions={actions} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
