import { FolderPlusIcon, PencilIcon, SquarePenIcon, Trash2Icon } from "lucide-react"
import type { ReactNode } from "react"

import {
  ResponsiveMenu,
  ResponsiveMenuContent,
  ResponsiveMenuItem,
  ResponsiveMenuSeparator,
  ResponsiveMenuTrigger,
} from "@/components/ui/responsive-menu"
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
    <ResponsiveMenu>
      <ResponsiveMenuTrigger asChild>{children}</ResponsiveMenuTrigger>
      <ResponsiveMenuContent title={node.path} align="start" className="w-44">
        {node.children && (
          <>
            <ResponsiveMenuItem onSelect={() => actions.newDrawing(node.path)}>
              <SquarePenIcon /> New drawing
            </ResponsiveMenuItem>
            <ResponsiveMenuItem onSelect={() => actions.newFolder(node.path)}>
              <FolderPlusIcon /> New folder
            </ResponsiveMenuItem>
            <ResponsiveMenuSeparator />
          </>
        )}
        <ResponsiveMenuItem onSelect={() => actions.rename(node.path)}>
          <PencilIcon /> Rename
        </ResponsiveMenuItem>
        <ResponsiveMenuItem variant="destructive" onSelect={() => actions.remove(node.path)}>
          <Trash2Icon /> Move to trash
        </ResponsiveMenuItem>
      </ResponsiveMenuContent>
    </ResponsiveMenu>
  )
}
