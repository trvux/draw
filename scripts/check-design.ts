// Chặn màu và cỡ ngoài design system trong src/components (trừ ui/). Xem docs/design.md.
import { Glob } from "bun"

const rules: [RegExp, string][] = [
  [/#[0-9a-fA-F]{3,8}\b/, "raw hex colour: use a semantic colour"],
  [/rgba?\(/, "raw rgb colour: use a semantic colour"],
  [/rounded-\[/, "arbitrary radius: use rounded-md/lg/full"],
  [/shadow-\[/, "arbitrary shadow: use shadow-island or shadow-modal"],
  [/text-\[\d/, "arbitrary text size: use text-xs/sm/base"],
  [/(?<![-\w])z-\[/, "arbitrary z-index: use the named layers in docs/design.md"],
]

const bad: string[] = []
for await (const file of new Glob("src/components/**/*.tsx").scan(".")) {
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
