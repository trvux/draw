import { useCallback, useState } from "react"
import { flushSync } from "react-dom"

const POPUP = "[data-slot=dialog-content]"
const name = (el: HTMLElement | null | undefined, value: string) => {
  if (el) el.style.viewTransitionName = value
}
const popup = () => document.querySelector<HTMLElement>(POPUP)

/**
 * Nút Search "biến hình" thành hộp tìm và ẩn đi khi hộp mở (View Transition tên "search").
 * Không có nút trên màn hình (đang ở khung vẽ, thanh bên đã gập), trình duyệt không hỗ trợ
 * hoặc bật giảm chuyển động thì mở thẳng.
 */
export function useSearchMorph() {
  const [open, setOpenState] = useState(false)

  const setOpen = useCallback((next: boolean) => {
    const trigger = document.querySelector<HTMLElement>("[data-search-trigger]")
    const onScreen = !!trigger && trigger.getBoundingClientRect().right > 0
    // Điện thoại: thanh bên là ngăn kéo đang đóng lại, không có nút để biến hình.
    if (
      !onScreen ||
      window.matchMedia("(max-width: 767px)").matches ||
      !("startViewTransition" in document) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setOpenState(next)
      return
    }
    const from = next ? trigger : popup()
    name(from, "search")
    const transition = document.startViewTransition(() => {
      name(from, "")
      if (!next && from) from.style.visibility = "hidden"
      flushSync(() => setOpenState(next))
      name(next ? popup() : trigger, "search")
      if (next) popup()?.querySelector("input")?.focus()
    })
    void transition.finished.finally(() => name(next ? popup() : trigger, ""))
  }, [])

  return [open, setOpen] as const
}
