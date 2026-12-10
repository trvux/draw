import { CopyIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { api } from "@/lib/api"

/** Token cho CLI: chỉ hiện đúng một lần, đóng hộp thoại là mất. */
export function TokenDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [token, setToken] = useState("")
  const fail = (e: Error) => void toast.error(e.message)

  const create = () => api.createToken().then((r) => setToken(r.token), fail)
  const copy = () =>
    navigator.clipboard.writeText(token).then(() => void toast("Token copied", { icon: <CopyIcon /> }), fail)
  const close = () => {
    setToken("")
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>API token</DialogTitle>
          <DialogDescription>
            {token
              ? "Copy it now, it is shown only once. Then run draw login and paste it."
              : "Lets the draw command line read and write your drawings. A new token replaces the old one."}
          </DialogDescription>
        </DialogHeader>
        {token ? (
          <>
            <code className="rounded-lg bg-muted p-3 text-xs break-all select-all">{token}</code>
            <Button onClick={() => void copy()}>
              <CopyIcon />
              Copy
            </Button>
          </>
        ) : (
          <Button onClick={() => void create()}>Create token</Button>
        )}
      </DialogContent>
    </Dialog>
  )
}
