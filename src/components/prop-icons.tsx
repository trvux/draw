import type { ReactNode } from "react"

/** Hình xem trước cho các lựa chọn trong bảng thuộc tính (nét dày, kiểu nét, độ nguệch ngoạc, cạnh, tô). Vẽ bằng currentColor. */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  )
}

export const WIDTH = (w: number) => (
  <Svg>
    <path d="M3 10h14" strokeWidth={w} />
  </Svg>
)

export const STYLE: Record<string, ReactNode> = {
  solid: (
    <Svg>
      <path d="M3 10h14" strokeWidth={2} />
    </Svg>
  ),
  dashed: (
    <Svg>
      <path d="M3 10h14" strokeWidth={2} strokeDasharray="3.5 3" />
    </Svg>
  ),
  dotted: (
    <Svg>
      <path d="M3 10h14" strokeWidth={2} strokeDasharray="0.1 3.4" />
    </Svg>
  ),
}

export const ROUGH: Record<string, ReactNode> = {
  "0": (
    <Svg>
      <path d="M3 10h14" strokeWidth={1.8} />
    </Svg>
  ),
  "1": (
    <Svg>
      <path d="M3 11c3-3 5 3 7 0s4-3 7 0" strokeWidth={1.8} />
    </Svg>
  ),
  "2": (
    <Svg>
      <path d="M3 12c2-6 3 5 5-1s3 4 5-2 2 3 4-1" strokeWidth={1.8} />
    </Svg>
  ),
}

export const EDGES: Record<string, ReactNode> = {
  sharp: (
    <Svg>
      <path d="M4 16V4h12" strokeWidth={1.8} />
    </Svg>
  ),
  round: (
    <Svg>
      <path d="M4 16V10a6 6 0 0 1 6-6h6" strokeWidth={1.8} />
    </Svg>
  ),
}

export const FILL: Record<string, ReactNode> = {
  hachure: (
    <Svg>
      <rect x="3" y="3" width="14" height="14" rx="3" strokeWidth={1.4} />
      <path d="M6 14 14 6M9 16l7-7M4 11l5-5" strokeWidth={1.2} />
    </Svg>
  ),
  "cross-hatch": (
    <Svg>
      <rect x="3" y="3" width="14" height="14" rx="3" strokeWidth={1.4} />
      <path d="M6 14 14 6M9 16l7-7M4 11l5-5M6 6l8 8M4 9l7 7M9 4l7 7" strokeWidth={1} />
    </Svg>
  ),
  solid: (
    <Svg>
      <rect x="3" y="3" width="14" height="14" rx="3" fill="currentColor" strokeWidth={1.4} />
    </Svg>
  ),
}

/** Đầu mũi tên: vẽ ở đầu phải của một đường ngang. */
export const HEAD: Record<string, ReactNode> = {
  none: (
    <Svg>
      <path d="M3 10h13" strokeWidth={1.8} />
    </Svg>
  ),
  arrow: (
    <Svg>
      <path d="M3 10h14M12 5l5 5-5 5" strokeWidth={1.8} />
    </Svg>
  ),
  bar: (
    <Svg>
      <path d="M3 10h13M16 5v10" strokeWidth={1.8} />
    </Svg>
  ),
  dot: (
    <Svg>
      <path d="M3 10h9" strokeWidth={1.8} />
      <circle cx="14.5" cy="10" r="2.5" fill="currentColor" />
    </Svg>
  ),
  triangle: (
    <Svg>
      <path d="M3 10h9" strokeWidth={1.8} />
      <path d="m12 5.5 5.5 4.5-5.5 4.5z" fill="currentColor" strokeWidth={1} />
    </Svg>
  ),
}
