export type Node = { name: string; path: string; children?: Node[]; updated?: number }
export type Trashed = { id: string; path: string; dir: boolean }
export type Member = { name: string; admin: boolean }
export type Session = {
  user: Member | null
  siteKey: string | null
  signup: boolean
}
