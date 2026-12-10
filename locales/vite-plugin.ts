import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import type { Plugin } from "vite"

type Tree = { [key: string]: Tree | string }

/** Excalidraw mới dịch tiếng Việt một nửa: bù phần thiếu từ vi-extra.txt lúc build. */
export function vietnameseLocale(): Plugin {
  const extra = resolve(import.meta.dirname, "vi-extra.txt")
  return {
    name: "excalidraw-vietnamese",
    async load(id) {
      if (!/excalidraw\/dist\/prod\/locales\/vi-VN-\w+\.js$/.test(id))
        return null
      const original = (await import(pathToFileURL(id).href)).default as Tree
      const merged: Tree = structuredClone(original)
      for (const line of readFileSync(extra, "utf8").split("\n")) {
        const split = line.indexOf("|")
        if (split < 0) continue
        const keys = line.slice(0, split).split(".")
        let node = merged
        for (const key of keys.slice(0, -1)) node = (node[key] ??= {}) as Tree
        node[keys.at(-1)!] = line.slice(split + 1).replaceAll("\\n", "\n")
      }
      const named = Object.entries(merged)
        .map(([key, value]) => `export const ${key} = ${JSON.stringify(value)}`)
        .join("\n")
      return `${named}\nexport default { ${Object.keys(merged).join(", ")} }`
    },
  }
}
