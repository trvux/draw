import { Fragment, useSyncExternalStore } from "react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { saveState } from "@/lib/api"

const LABEL = { saved: "Đã lưu", saving: "Đang lưu…", error: "Chưa lưu được" }

function SaveStatus() {
  const state = useSyncExternalStore(saveState.subscribe, saveState.get)
  return (
    <span
      role="status"
      className={`ml-auto shrink-0 text-xs ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}
    >
      {LABEL[state]}
    </span>
  )
}

export function TopBar({ path, onRename }: { path: string; onRename: () => void }) {
  const parts = path ? path.split("/") : []
  const name = parts.pop()

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b px-2 pr-3">
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarTrigger />
        </TooltipTrigger>
        <TooltipContent>Ẩn/hiện thanh bên (⌘B)</TooltipContent>
      </Tooltip>
      {name && (
        <>
          <Separator orientation="vertical" className="my-3" />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {parts.map((part, i) => (
                <Fragment key={i}>
                  <BreadcrumbItem className="truncate">{part}</BreadcrumbItem>
                  <BreadcrumbSeparator />
                </Fragment>
              ))}
              <BreadcrumbItem className="min-w-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-w-0 font-semibold text-foreground"
                  title="Đổi tên"
                  onClick={onRename}
                >
                  <span className="truncate">{name}</span>
                </Button>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <SaveStatus />
        </>
      )}
    </header>
  )
}
