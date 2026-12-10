import type { Node } from "@/lib/api"

export const join = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)
export const parentOf = (path: string) => path.split("/").slice(0, -1).join("/")
export const nameOf = (path: string) => path.split("/").pop()!

export const drawings = (nodes: Node[]): Node[] =>
  nodes.flatMap((node) => (node.children ? drawings(node.children) : [node]))

export function childrenOf(tree: Node[], folder: string): Node[] {
  let nodes = tree
  for (const part of folder ? folder.split("/") : [])
    nodes = nodes.find((n) => n.name === part)?.children ?? []
  return nodes
}

/** Địa chỉ: "" là Gần đây, "a/b/" là folder, "a/b" là bản vẽ. */
export type View = { type: "recent" } | { type: "folder" | "drawing"; path: string }

export function parseHash(hash: string): View {
  const value = decodeURIComponent(hash.replace(/^#/, ""))
  if (!value) return { type: "recent" }
  return value.endsWith("/")
    ? { type: "folder", path: value.slice(0, -1) }
    : { type: "drawing", path: value }
}

export function toHash(view: View) {
  if (view.type === "recent") return ""
  return "#" + encodeURIComponent(view.path + (view.type === "folder" ? "/" : ""))
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

export function timeAgo(time: number) {
  const minutes = Math.round((time - Date.now()) / 60_000)
  if (minutes > -1) return "just now"
  if (minutes > -60) return relative.format(minutes, "minute")
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), "hour")
  return relative.format(Math.round(minutes / 60 / 24), "day")
}

/** Bỏ dấu để gõ "tong" vẫn tìm ra "tổng". "đ" không tách dấu được nên đổi riêng. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D")
