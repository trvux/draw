/** Các token mà Style tuner cho chỉnh. Tên là biến CSS trong index.css. */
export type Token =
  | { name: string; label: string; kind: "color"; scope: "theme" }
  | { name: string; label: string; kind: "range"; scope: "shared"; min: number; max: number; step: number; unit: string; fullAt?: number }
  | { name: string; label: string; kind: "text"; scope: "shared" }

export const GROUPS: { title: string; tokens: Token[] }[] = [
  {
    title: "Colour (this theme)",
    tokens: [
      { name: "--paper", label: "Paper (page)", kind: "color", scope: "theme" },
      { name: "--surface", label: "Surface (cards, menus)", kind: "color", scope: "theme" },
      { name: "--ink", label: "Ink (text, buttons)", kind: "color", scope: "theme" },
      { name: "--brand", label: "Brand (selection, caret)", kind: "color", scope: "theme" },
      { name: "--success", label: "Success", kind: "color", scope: "theme" },
      { name: "--warning", label: "Warning", kind: "color", scope: "theme" },
      { name: "--info", label: "Info", kind: "color", scope: "theme" },
      { name: "--destructive", label: "Destructive", kind: "color", scope: "theme" },
    ],
  },
  {
    title: "Shape",
    tokens: [
      { name: "--radius", label: "Control radius", kind: "range", scope: "shared", min: 0, max: 1.5, step: 0.0625, unit: "rem" },
      { name: "--pill-size", label: "Pill radius (max = full)", kind: "range", scope: "shared", min: 0, max: 1.5, step: 0.0625, unit: "rem", fullAt: 1.5 },
      { name: "--dialog-size", label: "Dialog radius", kind: "range", scope: "shared", min: 0, max: 3, step: 0.125, unit: "rem" },
    ],
  },
  {
    title: "Layout",
    tokens: [
      { name: "--float-size", label: "Floating bar height", kind: "range", scope: "shared", min: 1.75, max: 3.5, step: 0.0625, unit: "rem" },
      { name: "--float-edge", label: "Distance from screen edge", kind: "range", scope: "shared", min: 0, max: 2.5, step: 0.0625, unit: "rem" },
    ],
  },
  {
    title: "Elevation",
    tokens: [
      { name: "--float-shadow", label: "Floating shadow", kind: "text", scope: "shared" },
      { name: "--modal-shadow", label: "Dialog shadow", kind: "text", scope: "shared" },
    ],
  },
]

export const ALL = GROUPS.flatMap((g) => g.tokens)

type Saved = { shared: Record<string, string>; light: Record<string, string>; dark: Record<string, string> }
const KEY = "draw.tuner"

export const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
export const themeNow = () => (document.documentElement.classList.contains("dark") ? "dark" : "light") as "light" | "dark"

export function load(): Saved {
  try {
    return { shared: {}, light: {}, dark: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }
  } catch {
    return { shared: {}, light: {}, dark: {} }
  }
}
export const save = (s: Saved) => localStorage.setItem(KEY, JSON.stringify(s))

const root = () => document.documentElement

/** Giá trị gốc (khi chưa chỉnh) của một token ở theme hiện tại. */
export function defaultOf(name: string): string {
  const style = root().style
  const prev = style.getPropertyValue(name)
  style.removeProperty(name)
  const value = getComputedStyle(root()).getPropertyValue(name).trim()
  if (prev) style.setProperty(name, prev)
  return value
}

/** Đặt lại toàn bộ biến đã chỉnh theo bản lưu: chung + riêng theme hiện tại. */
export function apply(saved: Saved) {
  for (const t of ALL) root().style.removeProperty(t.name)
  for (const [k, v] of Object.entries({ ...saved.shared, ...saved[themeNow()] })) root().style.setProperty(k, v)
}

export function changed(saved: Saved) {
  const out: Saved = { shared: {}, light: {}, dark: {} }
  for (const [k, v] of Object.entries(saved.shared)) out.shared[k] = v
  for (const th of ["light", "dark"] as const) for (const [k, v] of Object.entries(saved[th])) out[th][k] = v
  return out
}

/** Văn bản để gửi đi: khối CSS và JSON của các token đã đổi. */
export function report(saved: Saved): string {
  const c = changed(saved)
  const block = (sel: string, o: Record<string, string>) =>
    Object.keys(o).length ? `${sel} {\n${Object.entries(o).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n` : ""
  const css = block(":root", c.shared) + block(":root (light)", c.light) + block(".dark", c.dark)
  return `${css || "/* no changes */\n"}\n${JSON.stringify(c, null, 2)}`
}
