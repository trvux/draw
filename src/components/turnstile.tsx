import { useEffect, useRef } from "react"

type Widget = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Widget
  }
}

let script: Promise<void> | undefined
const load = () =>
  (script ??= new Promise((resolve, reject) => {
    const tag = document.createElement("script")
    tag.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    tag.onload = () => resolve()
    tag.onerror = () => {
      script = undefined
      reject(new Error("Could not load the human check"))
    }
    document.head.appendChild(tag)
  }))

/** Ô "chống bot" của Cloudflare. Mỗi token chỉ dùng một lần: đổi `key` để lấy cái mới. */
export function Turnstile({
  siteKey,
  dark,
  onToken,
  onError,
}: {
  siteKey: string
  dark: boolean
  onToken: (token: string) => void
  onError: (message: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id: string | undefined
    let gone = false
    load().then(
      () => {
        if (gone || !box.current) return
        id = window.turnstile!.render(box.current, {
          sitekey: siteKey,
          theme: dark ? "dark" : "light",
          size: "flexible",
          callback: onToken,
          "expired-callback": () => onToken(""),
          "error-callback": () => onError("The human check failed. Reload the page."),
        })
      },
      (e: Error) => onError(e.message)
    )
    return () => {
      gone = true
      if (id) window.turnstile?.remove(id)
    }
  }, [siteKey, dark, onToken, onError])
  return <div ref={box} className="min-h-[65px]" />
}
