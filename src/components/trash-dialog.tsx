import { FileIcon, FolderIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogHeader, ResponsiveDialogTitle } from "@/components/ui/responsive-dialog"
import { api, type Trashed } from "@/lib/api"
import { nameOf, parentOf } from "@/lib/paths"

export function TrashDialog({
  open,
  onClose,
  onRestored,
}: {
  open: boolean
  onClose: () => void
  onRestored: () => void
}) {
  const [items, setItems] = useState<Trashed[]>([])

  useEffect(() => {
    if (open) api.trash().then(setItems, (e) => toast.error(e.message))
  }, [open])

  async function run(action: Promise<unknown>, done: string, name: string, icon: ReactNode) {
    try {
      await action
      toast(done, { icon, description: name })
      setItems(await api.trash())
      onRestored()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <ResponsiveDialogContent aria-describedby={undefined} className="sm:max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Trash</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        {items.length === 0 && (
          <p className="py-8 text-center font-hand text-xl text-muted-foreground">Nothing in here</p>
        )}
        <ul className="-mx-2 grid max-h-[60svh] gap-1 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-accent">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-accent text-sidebar-accent-foreground">
                {item.dir ? <FolderIcon className="size-4" /> : <FileIcon className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{nameOf(item.path)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {parentOf(item.path) || "Top level"}
                </span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => run(api.restore(item.id), "Restored", item.path, <RotateCcwIcon />)}
              >
                Restore
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Delete forever"
                    aria-label={`Delete ${item.path} forever`}
                  >
                    <Trash2Icon />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete forever?</AlertDialogTitle>
                    <AlertDialogDescription>
                      “{item.path}” cannot be restored afterwards.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => run(api.purge(item.id), "Deleted forever", item.path, <Trash2Icon />)}
                    >
                      Delete forever
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
