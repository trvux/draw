import { CopyIcon, RotateCcwIcon, SlidersHorizontalIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { ALL, GROUPS, apply, defaultOf, load, report, save, themeNow, type Token } from "@/lib/tuner"

/** Pane chỉnh token thiết kế lúc chạy, chỉ hiện trên localhost. Đổi xong bấm Copy để gửi số liệu. */
export function StyleTuner() {
  const [saved, setSaved] = useState(load)
  const [theme, setTheme] = useState(themeNow)

  // Áp bản lưu khi mở trang và mỗi lần đổi sáng/tối.
  useEffect(() => {
    apply(saved)
    const watch = new MutationObserver(() => {
      setTheme(themeNow())
      apply(saved)
    })
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => watch.disconnect()
  }, [saved])

  const set = (t: Token, value: string) => {
    const next = { ...saved }
    if (t.scope === "shared") next.shared = { ...saved.shared, [t.name]: value }
    else next[theme] = { ...saved[theme], [t.name]: value }
    save(next)
    setSaved(next)
  }
  const current = (t: Token) => (t.scope === "shared" ? saved.shared[t.name] : saved[theme][t.name]) ?? defaultOf(t.name)
  const count = Object.keys(saved.shared).length + Object.keys(saved.light).length + Object.keys(saved.dark).length

  const reset = () => {
    const empty = { shared: {}, light: {}, dark: {} }
    save(empty)
    setSaved(empty)
  }
  const copy = () => navigator.clipboard.writeText(report(saved)).then(() => toast("Copied", { description: `${count} changed` }))

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="float" size="icon-xs" aria-label="Style tuner" title="Style tuner (local only)" className="fixed top-1 right-1 z-50 size-7">
          <SlidersHorizontalIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={52}
        className="max-h-[calc(100svh-4rem)] w-80 gap-4 overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm font-medium">Style tuner · {theme}</span>
          <Button variant="ghost" size="icon-sm" aria-label="Reset all" title="Reset all" onClick={reset} disabled={!count}>
            <RotateCcwIcon />
          </Button>
          <Button size="sm" onClick={() => void copy()}>
            <CopyIcon /> Copy
          </Button>
        </div>
        {GROUPS.map((g) => (
          <div key={g.title} className="grid gap-3">
            <h3 className="text-xs text-muted-foreground">{g.title}</h3>
            {g.tokens.map((t) => (
              <Control key={t.name} t={t} value={current(t)} onChange={(v) => set(t, v)} />
            ))}
          </div>
        ))}
        <p className="text-xs text-muted-foreground">{ALL.length} tokens. Saved in this browser per theme; shape and layout apply to both.</p>
      </PopoverContent>
    </Popover>
  )
}

function Control({ t, value, onChange }: { t: Token; value: string; onChange: (v: string) => void }) {
  if (t.kind === "color")
    return (
      <Label className="grid grid-cols-[1fr_auto_5.5rem] items-center gap-2 text-xs">
        {t.label}
        <Input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-10 p-0.5" />
        <Input value={value} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && onChange(e.target.value)} className="h-7 font-mono text-xs" />
      </Label>
    )
  if (t.kind === "text")
    return (
      <Label className="grid items-stretch gap-1.5 text-xs">
        {t.label}
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="h-7 font-mono text-xs" />
      </Label>
    )
  const num = value.endsWith("px") && !value.startsWith("9999") ? parseFloat(value) / 16 : value.startsWith("9999") ? (t.fullAt ?? t.max) : parseFloat(value)
  return (
    <div className="grid gap-1.5 text-xs">
      <div className="flex justify-between">
        <span>{t.label}</span>
        <span className="font-mono text-muted-foreground">{t.fullAt && num >= t.fullAt ? "full" : `${num}${t.unit}`}</span>
      </div>
      <Slider
        min={t.min}
        max={t.max}
        step={t.step}
        value={[num]}
        aria-label={t.label}
        onValueChange={([v]) => onChange(t.fullAt && v >= t.fullAt ? "9999px" : `${v}${t.unit}`)}
      />
    </div>
  )
}
