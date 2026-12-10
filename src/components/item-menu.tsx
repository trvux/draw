import { FolderPlusIcon, PencilIcon, SquarePenIcon, Trash2Icon } from "lucide-react"
import type { ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Node } from "@/lib/api"
import type { Actions } from "@/lib/actions"

/** Menu "…" dùng chung cho thanh bên và thẻ ở trang chủ. */
export function ItemMenu({
  node,
  actions,
  children,
}: {
  node: Node
  actions: Actions
  children: ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        {node.children && (
          <>
            <DropdownMenuItem onSelect={() => actions.newDrawing(node.path)}>
              <SquarePenIcon /> Bản vẽ mới
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.newFolder(node.path)}>
              <FolderPlusIcon /> Folder mới
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => actions.rename(node.path)}>
          <PencilIcon /> Đổi tên
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(node.path)}>
          <Trash2Icon /> Chuyển vào thùng rác
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
