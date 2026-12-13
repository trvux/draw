import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/**
 * Bề mặt nổi trên khung vẽ: thanh công cụ, thanh tên, panel thuộc tính, minimap.
 * Mọi thứ nổi dùng chung nền, viền và bóng; chỉ hình dạng khác nhau (xem docs/design.md §3, §11).
 */
const islandVariants = cva("pointer-events-auto bg-popover font-sans text-popover-foreground shadow-island", {
  variants: {
    variant: {
      // Thanh ngang một hàng điều khiển, hình viên thuốc.
      bar: "flex h-(--float-size) items-center rounded-pill",
      // Hộp chứa nhiều hàng.
      panel: "rounded-xl",
    },
  },
  defaultVariants: { variant: "bar" },
})

function Island({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof islandVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div"
  return <Comp data-slot="island" className={cn(islandVariants({ variant }), className)} {...props} />
}

export { Island, islandVariants }
