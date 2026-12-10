import { ArrowLeftIcon } from "lucide-react"
import { useSyncExternalStore, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { saveState } from "@/lib/api"
import { nameOf, parentOf } from "@/lib/paths"

const LABEL = { saved: "Saved", saving: "Saving…", error: "Not saved" }
const DOT = { saved: "bg-emerald-500", saving: "bg-amber-400 animate-pulse", error: "bg-destructive" }

function SaveStatus() {
  const state = useSyncExternalStore(saveState.subscribe, saveState.get)
  return (
    <span role="status" title={LABEL[state]} className="grid size-6 shrink-0 place-items-center">
      <span className={`size-2 rounded-full transition-colors ${DOT[state]}`} />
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
    <div
      className={`pointer-events-auto flex h-(--float-size) min-w-0 items-center rounded-lg bg-popover font-sans text-popover-foreground shadow-island ${className}`}
    >
      <Button variant="ghost" size="icon" title={back} aria-label={back} onClick={onBack}>
        <ArrowLeftIcon />
      </Button>
      <Button variant="ghost" className="drawing-name hidden max-w-56 min-w-0 px-2 min-[1180px]:inline-flex group-has-[.excalidraw--mobile]/editor:inline-flex" title="Rename" onClick={onRename}>
        <span className="truncate">{nameOf(path)}</span>
      </Button>
      <SaveStatus />
      {children}
    </div>
  )
}
