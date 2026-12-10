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

const drawings = (nodes: Node[]): Node[] =>
  nodes.flatMap((node) => (node.children ? drawings(node.children) : [node]))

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
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Tìm bản vẽ" description="">
      <Command>
        <CommandInput placeholder="Tên bản vẽ hoặc folder…" />
        <CommandList>
          <CommandEmpty>Không tìm thấy.</CommandEmpty>
          <CommandGroup heading="Bản vẽ">
            {drawings(tree).map((node) => (
              <CommandItem key={node.path} value={node.path} onSelect={() => run(() => onPick(node.path))}>
                <FileIcon />
                <span className="truncate">{node.name}</span>
                <span className="truncate text-muted-foreground">
                  {node.path.split("/").slice(0, -1).join(" / ")}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Lệnh">
            <CommandItem onSelect={() => run(onNewDrawing)}>
              <SquarePenIcon /> Bản vẽ mới
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
