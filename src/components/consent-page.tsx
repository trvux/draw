import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { api } from "@/lib/api"
import { useUser } from "@/lib/session"

/** Trang một app AI mở ra khi xin kết nối: người dùng đã đăng nhập chỉ còn bấm Allow. */
export function ConsentPage() {
  const user = useUser()
  const params = Object.fromEntries(new URLSearchParams(location.search))
  const [app, setApp] = useState<{ name: string; host: string }>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.authorizeRequest(location.search).then(setApp, (e: Error) => setError(e.message))
  }, [])

  const allow = () => {
    setBusy(true)
    api.authorize(params).then(
      (r) => location.assign(r.redirect),
      (e: Error) => setError(e.message)
    )
  }
  const cancel = () => {
    const back = new URL(params.redirect_uri)
    back.searchParams.set("error", "access_denied")
    if (params.state) back.searchParams.set("state", params.state)
    location.assign(back.href)
  }

  return (
    <main className="grid min-h-svh place-items-center bg-sidebar p-4">
      <div className="grid w-full max-w-sm animate-in gap-6 fade-in slide-in-from-bottom-2 duration-300">
        <h1 className="text-center font-hand text-6xl text-primary">draw</h1>
        <Card className="gap-4 p-6">
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : (
            app && (
              <>
                <h2 className="font-heading text-xl font-semibold tracking-tight break-words">
                  Connect {app.name}?
                </h2>
                <p className="text-muted-foreground">
                  It will be able to read, create and delete drawings in <b>{user.name}</b>'s space. You can
                  disconnect it any time in Connect apps.
                </p>
                <p className="text-xs break-all text-muted-foreground">You will be sent back to {app.host}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="lg" onClick={cancel}>
                    Cancel
                  </Button>
                  <Button size="lg" disabled={busy} onClick={allow}>
                    Allow
                  </Button>
                </div>
              </>
            )
          )}
        </Card>
      </div>
    </main>
  )
}
