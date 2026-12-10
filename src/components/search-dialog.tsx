import { defaultFilter } from "cmdk"
import { FileIcon, SquarePenIcon } from "lucide-react"
import { useEffect } from "react"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import type { Node } from "@/lib/api"
import { drawings, fold, parentOf } from "@/lib/paths"

export function SearchDialog({
  open,
  onOpenChange,
  tree,
  onPick,
  onNewDrawing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tree: Node[]
  onPick: (path: string) => void
  onNewDrawing: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "p" || !(e.metaKey || e.ctrlKey) || e.shiftKey) return
      e.preventDefault()
      e.stopPropagation()
      onOpenChange(!open)
    }
    // capture: nhận phím trước khi khung vẽ xử lý.
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, onOpenChange])

  const run = (action: () => void) => {
    onOpenChange(false)
    action()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search drawings"
      description=""
      className="top-24 max-md:top-4 data-open:animate-none data-closed:animate-none"
    >
      <Command filter={(value, search) => defaultFilter(fold(value), fold(search))}>
        <CommandInput placeholder="Drawing or folder name…" />
        <CommandList>
          <CommandEmpty>No results.</CommandEmpty>
          <CommandGroup heading="Drawings">
            {drawings(tree).map((node) => (
              <CommandItem key={node.path} value={node.path} onSelect={() => run(() => onPick(node.path))}>
                <FileIcon />
                <span className="truncate">{node.name}</span>
                <span className="truncate text-muted-foreground">
                  {parentOf(node.path)}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Actions">
            <CommandItem onSelect={() => run(onNewDrawing)}>
              <SquarePenIcon /> New drawing
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
