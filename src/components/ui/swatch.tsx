import * as React from "react"

import { Toggle } from "@/components/ui/toggle"

/**
 * Ô mẫu màu. Excalidraw đảo màu nét ở chế độ tối nên ô mẫu đảo theo, để khớp màu thấy trên canvas.
 * Màu là dữ liệu của người dùng (không phải token), nên đặt bằng style.
 */
function SwatchFill({ color }: { color: string }) {
  return <span className="block size-full dark:[filter:invert(93%)_hue-rotate(180deg)]" style={{ background: color }} />
}

function Swatch({
  color,
  size = "swatch",
  children,
  ...props
}: Omit<React.ComponentProps<typeof Toggle>, "variant"> & { color?: string }) {
  return (
    <Toggle variant="swatch" size={size} {...props}>
      {children ?? (color && <SwatchFill color={color} />)}
    </Toggle>
  )
}

export { Swatch, SwatchFill }
