import { FileIcon, FolderIcon } from "lucide-react"
import { useEffect, useState } from "react"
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

  async function run(action: Promise<unknown>) {
    try {
      await action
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
          <DialogTitle>Thùng rác</DialogTitle>
        </DialogHeader>
        {items.length === 0 && <p className="text-muted-foreground">Trống.</p>}
        <ul className="grid max-h-[60svh] gap-2 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              {item.dir ? <FolderIcon className="size-4" /> : <FileIcon className="size-4" />}
              <span className="min-w-0 flex-1 truncate">{item.path}</span>
              <Button variant="outline" size="sm" onClick={() => run(api.restore(item.id))}>
                Khôi phục
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    Xoá hẳn
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Xoá hẳn “{item.path}”?</AlertDialogTitle>
                    <AlertDialogDescription>Không khôi phục lại được.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Thôi</AlertDialogCancel>
                    <AlertDialogAction onClick={() => run(api.purge(item.id))}>
                      Xoá hẳn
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
