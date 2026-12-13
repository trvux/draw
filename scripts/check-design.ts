// Chặn màu và cỡ ngoài design system trong src/components (trừ ui/). Xem docs/design.md.
import { Glob } from "bun"

const rules: [RegExp, string][] = [
  [/#[0-9a-fA-F]{3,8}\b/, "raw hex colour: use a semantic colour"],
  [/rgba?\(/, "raw rgb colour: use a semantic colour"],
  [/rounded-\[/, "arbitrary radius: use rounded-md/lg/full"],
  [/shadow-\[/, "arbitrary shadow: use shadow-island or shadow-modal"],
  [/text-\[\d/, "arbitrary text size: use text-xs/sm/base"],
  [/(?<![-\w])z-\[/, "arbitrary z-index: use the named layers in docs/design.md"],
  [/\brounded-(none|sm|md|2xl|3xl)\b/, "radius off the scale: use rounded-lg (control), rounded-xl (container), rounded-dialog, rounded-pill"],
  [/\bfont-(bold|semibold|extrabold|black)\b/, "no bold: use text-foreground vs text-muted-foreground, or font-medium"],
  [/\btext-(lg|2xl|4xl|5xl)\b/, "type size off the scale: text-xs, text-sm, text-base, text-xl (text-3xl only for the wordmark)"],
  [/\brounded-full\b/, "pill shape: use rounded-pill (rounded-full only for true circles, mark with design-ok)"],
  [/^(?=.*\bgrid\b)(?=.*\bsize-\d)(?=.*\bplace-items-center\b)/, "hand-built icon tile: use Button size=icon*, ItemMedia, Avatar or StatusDot from ui/"],
  [/^(?=.*\bflex\b)(?=.*\bsize-\d)(?=.*\bitems-center\b)(?=.*\bjustify-center\b)/, "hand-built icon tile: use Button size=icon*, ItemMedia, Avatar or StatusDot from ui/"],
  [/<(button|input|textarea|select|label)(?![\w-])/, "raw form control: use Button / Input / Textarea / Label from ui/ (add the shadcn component if missing)"],
  [/role=\{?["'](group|radiogroup|switch|tablist)["']/, "hand-rolled control group: use ToggleGroup / Tabs / Switch from ui/"],
  [/\bshadow-island\b/, "floating surface: use Island or a Button/Toggle float variant, do not repeat the shadow"],
  [/(?<![-\w])bg-popover\b/, "popover surface colour: use Island or a ui/ component"],
  [/\b(?:bg|text|border|ring|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/, "palette colour: use a semantic token (success, warning, info, destructive, muted…)"],
]

const bad: string[] = []
const files = [...new Glob("src/components/**/*.tsx").scanSync("."), "src/App.tsx", "src/main.tsx"]
for (const file of files) {
  if (file.startsWith("src/components/ui/")) continue
  const lines = (await Bun.file(file).text()).split("\n")
  lines.forEach((line, i) => {
    if (line.includes("design-ok")) return
    for (const [re, why] of rules) if (re.test(line)) bad.push(`${file}:${i + 1}  ${why}\n    ${line.trim()}`)
  })
}
if (bad.length) {
  console.error(bad.join("\n"))
  process.exit(1)
}
console.log("design check: ok")
