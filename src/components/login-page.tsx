import { useState, type FormEvent } from "react"

import { useTheme } from "@/components/theme-provider"
import { Turnstile } from "@/components/turnstile"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { api, type Member, type Session } from "@/lib/api"

export function LoginPage({
  session,
  onSignedIn,
}: {
  session: Session
  onSignedIn: (user: Member) => void
}) {
  const [creating, setCreating] = useState(false)
  const [token, setToken] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { theme } = useTheme()
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get("username")).trim()
    const password = String(form.get("password"))
    setBusy(true)
    setError("")
    try {
      onSignedIn(await (creating ? api.signup : api.login)(name, password, token))
    } catch (e) {
      setError((e as Error).message)
      // Token đã dùng rồi, xin cái mới cho lần thử sau.
      setToken("")
      setAttempt((n) => n + 1)
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-sidebar p-4">
      <div className="grid w-full max-w-sm animate-in gap-6 fade-in slide-in-from-bottom-2 duration-300">
        <h1 className="text-center font-hand text-6xl text-primary">draw</h1>
        <Card className="gap-4 p-6">
          <h2 className="font-heading text-xl font-medium tracking-tight">
            {creating ? "Create your account" : "Sign in"}
          </h2>
          <form className="grid gap-4" onSubmit={submit}>
            <Label className="grid items-stretch gap-1.5">
              Username
              <Input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                pattern={creating ? "[A-Za-z0-9][A-Za-z0-9_\\-]{1,19}" : undefined}
                title="2–20 letters, numbers, - or _"
                autoFocus
                required
              />
            </Label>
            <Label className="grid items-stretch gap-1.5">
              Password
              <Input
                key={String(creating)}
                name="password"
                type="password"
                autoComplete={creating ? "new-password" : "current-password"}
                minLength={creating ? 8 : undefined}
                placeholder={creating ? "At least 8 characters" : undefined}
                required
              />
            </Label>
            {session.siteKey && (
              <Turnstile key={attempt} siteKey={session.siteKey} dark={dark} onToken={setToken} onError={setError} />
            )}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" disabled={busy || (!!session.siteKey && !token)}>
              {creating ? "Create account" : "Sign in"}
            </Button>
          </form>
        </Card>
        {session.signup && (
          <p className="text-center text-sm text-muted-foreground">
            {creating ? "Already have an account?" : "New here?"}
            <Button
              variant="link"
              className="px-1.5"
              onClick={() => {
                setCreating(!creating)
                setError("")
              }}
            >
              {creating ? "Sign in" : "Create account"}
            </Button>
          </p>
        )}
      </div>
    </main>
  )
}
