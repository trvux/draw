import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export type NameRequest = {
  title: string
  action: string
  initial: string
  submit: (name: string) => void
}

export function NameDialog({ request, onClose }: { request: NameRequest | null; onClose: () => void }) {
  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const name = String(new FormData(e.currentTarget).get("name")).trim()
            if (!name) return
            onClose()
            request?.submit(name)
          }}
        >
          <DialogHeader>
            <DialogTitle>{request?.title}</DialogTitle>
          </DialogHeader>
          <Input
            name="name"
            aria-label="Name"
            defaultValue={request?.initial}
            pattern="[^./\\][^/\\]*"
            title="No slashes, and it cannot start with a dot"
            autoComplete="off"
            autoFocus
            required
            onFocus={(e) => e.target.select()}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{request?.action}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
