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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { api, type Trashed } from "@/lib/api"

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
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Trash</DialogTitle>
        </DialogHeader>
        {items.length === 0 && <p className="text-muted-foreground">Empty.</p>}
        <ul className="grid max-h-[60svh] gap-2 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              {item.dir ? <FolderIcon className="size-4" /> : <FileIcon className="size-4" />}
              <span className="min-w-0 flex-1 truncate">{item.path}</span>
              <Button variant="outline" size="sm" onClick={() => run(api.restore(item.id), "Restored", item.path, <RotateCcwIcon />)}>
                Restore
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    Delete forever
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete “{item.path}” forever?</AlertDialogTitle>
                    <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => run(api.purge(item.id), "Deleted forever", item.path, <Trash2Icon />)}>
                      Delete forever
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
