import { CopyIcon, Trash2Icon } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog"
import { Input } from "@/components/ui/input"
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { api, type Token } from "@/lib/api"
import { timeAgo } from "@/lib/paths"

const fail = (e: Error) => void toast.error(e.message)
const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(() => void toast("Copied", { icon: <CopyIcon /> }), fail)

function Copyable({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-lg bg-muted py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 text-xs break-all select-all">{value}</code>
        <Button variant="ghost" size="icon-sm" aria-label={`Copy ${label}`} onClick={() => void copy(value)}>
          <CopyIcon />
        </Button>
      </div>
    </div>
  )
}

/** Kết nối app AI: mỗi app một token. Token chỉ hiện đúng một lần, đóng hộp thoại là mất. */
export function TokenDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tokens, setTokens] = useState<Token[]>([])
  const [name, setName] = useState("")
  const [token, setToken] = useState("")
  const load = () => api.tokens().then(setTokens, fail)

  useEffect(() => {
    if (open) void load()
  }, [open])

  const create = (event: FormEvent) => {
    event.preventDefault()
    api.createToken(name).then((r) => {
      setToken(r.token)
      setName("")
      void load()
    }, fail)
  }
  const revoke = (id: string) => api.revokeToken(id).then(load, fail)
  const close = () => {
    setToken("")
    onClose()
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && close()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Connect apps</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Add the server URL to an AI app, then press Allow when it opens this site. Apps that cannot sign
            in, and the draw command line, need a token.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <Copyable label="MCP server URL" value={`${location.origin}/mcp`} />
        {token && <Copyable label="New token, shown only once" value={token} />}
        <form className="flex gap-2" onSubmit={create}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="App name, e.g. Claude"
            aria-label="App name"
            maxLength={40}
          />
          <Button type="submit">Create token</Button>
        </form>
        {tokens.length > 0 && (
          <ItemGroup className="-mx-2 w-auto max-h-[30svh] gap-1 overflow-y-auto">
            {tokens.map((t) => (
              <Item key={t.id} role="listitem" variant="row" size="row">
                <ItemContent className="min-w-0">
                  <ItemTitle className="w-full truncate">{t.name}</ItemTitle>
                </ItemContent>
                <span className="text-xs text-muted-foreground">{timeAgo(t.created)}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Revoke ${t.name}`}
                  title="Revoke"
                  onClick={() => void revoke(t.id)}
                >
                  <Trash2Icon />
                </Button>
              </Item>
            ))}
          </ItemGroup>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
