import { ArrowLeftIcon } from "lucide-react"
import { useSyncExternalStore, type ReactNode } from "react"

import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Island } from "@/components/ui/island"
import { saveState } from "@/lib/api"
import { nameOf, parentOf } from "@/lib/paths"

const LABEL = { saved: "Saved", saving: "Saving…", error: "Not saved" }
const DOT = { saved: "bg-success", saving: "bg-warning animate-pulse", error: "bg-destructive" }

const dot = "size-2 rounded-full transition-colors" // design-ok: true circle

function SaveStatus() {
  const state = useSyncExternalStore(saveState.subscribe, saveState.get)
  return (
    <span role="status" title={LABEL[state]} className="grid size-6 shrink-0 place-items-center">
      <span className={`${dot} ${DOT[state]}`} />
      <span className="sr-only">{LABEL[state]}</span>
    </span>
  )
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
