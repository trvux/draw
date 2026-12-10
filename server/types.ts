export type Node = { name: string; path: string; children?: Node[]; updated?: number }
export type Trashed = { id: string; path: string; dir: boolean }
