import { ArrowLeftIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"
import { saveState } from "@/lib/api"
import { nameOf, parentOf } from "@/lib/paths"

const LABEL = { saved: "Saved", saving: "Saving…", error: "Not saved" }

function SaveStatus() {
  const state = useSyncExternalStore(saveState.subscribe, saveState.get)
  return (
    <span
      key={state}
      role="status"
      className={`ml-auto shrink-0 animate-in text-xs fade-in duration-300 ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}
    >
      {LABEL[state]}
    </span>
  )
}

export function EditorBar({
  path,
  onBack,
  onRename,
}: {
  path: string
  onBack: () => void
  onRename: () => void
}) {
  const folder = parentOf(path)
  return (
    <header className="flex h-11 shrink-0 items-center gap-1 border-b bg-sidebar px-2 pr-4">
      <Button variant="ghost" size="sm" className="min-w-0 shrink text-muted-foreground" onClick={onBack}>
        <ArrowLeftIcon />
        <span className="truncate">{folder || "Recent"}</span>
      </Button>
      <span className="text-muted-foreground">/</span>
      <Button variant="ghost" size="sm" className="min-w-0 shrink font-semibold" title="Rename" onClick={onRename}>
        <span className="truncate">{nameOf(path)}</span>
      </Button>
      <SaveStatus />
    </header>
  )
}
