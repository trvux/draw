import { ArrowLeftIcon } from "lucide-react"
import { useSyncExternalStore, type ReactNode } from "react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Island } from "@/components/ui/island"
import { StatusDot } from "@/components/ui/status-dot"
import { saveState } from "@/lib/api"
import { nameOf, parentOf } from "@/lib/paths"

const LABEL = { saved: "Saved", saving: "Saving…", error: "Not saved" }
const STATUS = { saved: "success", saving: "warning", error: "destructive" } as const

function SaveStatus() {
  const state = useSyncExternalStore(saveState.subscribe, saveState.get)
  return <StatusDot status={STATUS[state]} label={LABEL[state]} />
}

/** "Đảo" nổi trong khung vẽ: quay lại, tên bản vẽ, trạng thái lưu. */
export function EditorBar({
  path,
  className = "",
  onBack,
  onRename,
  children,
}: {
  path: string
  className?: string
  onBack: () => void
  onRename: () => void
  children?: ReactNode
}) {
  const back = `Back to ${parentOf(path) || "Home"}`
  return (
    <Island className={cn("min-w-0", className)}>
      <Button variant="ghost" size="icon" title={back} aria-label={back} onClick={onBack}>
        <ArrowLeftIcon />
      </Button>
      <Button variant="ghost" className="drawing-name hidden max-w-56 min-w-0 px-2 wide:inline-flex group-has-[.excalidraw--mobile]/editor:inline-flex" title="Rename" onClick={onRename}>
        <span className="truncate">{nameOf(path)}</span>
      </Button>
      <SaveStatus />
      {children}
    </Island>
  )
}
