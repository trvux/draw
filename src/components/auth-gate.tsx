import { useEffect, useState, type ReactNode } from "react"

import { LoginPage } from "@/components/login-page"
import { Button } from "@/components/ui/button"
import { api, type Session } from "@/lib/api"
import { SessionContext } from "@/lib/session"

/** Chưa đăng nhập thì hiện trang đăng nhập, chưa tải gì của app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    api.session().then(setSession, (e) => setError(e.message))
  }, [])

  if (error)
    return (
      <main className="grid h-svh place-content-center justify-items-center gap-4">
        <p>{error}</p>
        <Button onClick={() => location.reload()}>Try again</Button>
      </main>
    )
  if (!session) return null
  if (!session.user)
    return <LoginPage session={session} onSignedIn={(user) => setSession({ ...session, user })} />
  return <SessionContext value={session.user}>{children}</SessionContext>
}
