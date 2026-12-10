import { Button } from "@/components/ui/button"
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogFooter, ResponsiveDialogHeader, ResponsiveDialogTitle } from "@/components/ui/responsive-dialog"
import { Input } from "@/components/ui/input"

export type NameRequest = {
  title: string
  action: string
  initial: string
  submit: (name: string) => void
}

export function NameDialog({ request, onClose }: { request: NameRequest | null; onClose: () => void }) {
  return (
    <ResponsiveDialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent aria-describedby={undefined}>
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
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{request?.title}</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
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
          <ResponsiveDialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{request?.action}</Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
