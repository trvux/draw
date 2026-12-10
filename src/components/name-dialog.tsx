import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export type NameRequest = {
  title: string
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
            aria-label="Tên"
            defaultValue={request?.initial}
            pattern="[^./\\][^/\\]*"
            title="Không dùng dấu / và không bắt đầu bằng dấu chấm"
            autoComplete="off"
            autoFocus
            required
            onFocus={(e) => e.target.select()}
          />
          <DialogFooter>
            <Button type="submit">Xong</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
