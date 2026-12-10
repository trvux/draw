// Mô tả hoạt hình sau khi server đã đọc script: trang Chromium chỉ việc mô phỏng và vẽ.
export type Vec = [number, number]
export type Ref = { body: string; attach: string }
export type Target = { point: string } | Ref

export type Joint = {
  kind: "rope" | "pin" | "spring"
  name: string
  a: Ref
  b: Target
  len?: number
  color: string
  width: number
  stiffness: number
  damping: number
  motor?: number // vận tốc quay (rad/s) cho pin
  force: number // độ mạnh của động cơ
}

export type Op =
  | { op: "joint"; joint: Joint }
  | { op: "cut"; name: string }
  | { op: "pose"; body: string; pose: string }
  | { op: "drop"; body: string }
  | { op: "spin"; joint: string; v: number }
  | { op: "kick"; body: string; v: Vec }
  | { op: "move"; body: string; v: Vec; w: number } // đổi vận tốc của vật kinematic (sàn di động)
  | { op: "camera"; follow?: string; at?: Vec; zoom?: number; lag?: number }

export type Item =
  | { kind: "layer"; name: string; path: string; fit: boolean; at: Vec; scale: number; parallax: number }
  | {
      kind: "body"
      name: string
      path: string
      at: Vec
      rot: number
      circle: boolean
      density: number
      friction: number
      restitution: number
      vel: Vec
      scale: number
      lock: boolean
      hold: boolean
      kinematic: boolean // sàn/trục di động: đi theo vận tốc đặt, không bị đẩy lùi
      damping: number
      attach: Record<string, Vec>
      poses: Record<string, string>
    }

export type Static =
  | { kind: "ground"; y: number; friction: number; restitution: number }
  | { kind: "wall"; x: number; y: number; w: number; h: number; friction: number; restitution: number }

export type Spec = {
  w: number
  h: number
  fps: number
  hz: number // bước mô phỏng mỗi giây
  time: number
  gravity: number
  pxm: number
  background: string
  points: Record<string, Vec>
  items: Item[]
  statics: Static[]
  timeline: { t: number; op: Op }[]
}

export const STEPS_PER_SECOND = 240
