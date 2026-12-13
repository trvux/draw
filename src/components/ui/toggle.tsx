import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Toggle as TogglePrimitive } from "radix-ui"

const toggleVariants = cva(
  "group/toggle inline-flex shrink-0 items-center justify-center gap-1 text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Bật = nền accent.
        default: "rounded-lg hover:bg-accent aria-pressed:bg-accent aria-checked:bg-accent",
        // Công cụ trên thanh nổi: bật = viên thuốc màu ink.
        tool: "rounded-pill hover:bg-accent aria-pressed:bg-primary aria-checked:bg-primary aria-pressed:text-primary-foreground aria-checked:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-checked:hover:bg-primary/90",
        // Thanh chọn (segmented): tắt = chữ xám trên nền muted, bật = nền sáng nổi lên bằng viền mảnh.
        segmented:
          "rounded-pill text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-checked:bg-background aria-pressed:text-foreground aria-checked:text-foreground aria-pressed:shadow-island aria-checked:shadow-island",
        // Nút bật/tắt đứng riêng trên khung vẽ: cùng bề mặt với Island.
        float: "pointer-events-auto rounded-pill bg-popover shadow-island hover:bg-accent aria-pressed:bg-accent",
        // Ô mẫu màu: bật = vòng ring.
        swatch: "rounded-lg border aria-pressed:ring-2 aria-checked:ring-2 aria-pressed:ring-ring aria-checked:ring-ring",
      },
      size: {
        default: "h-8 min-w-8 px-2.5",
        sm: "h-7 min-w-7 px-2.5 text-xs",
        icon: "size-9",
        "icon-float": "size-(--float-size)",
        "icon-sm": "size-8",
        swatch: "size-7 overflow-hidden p-0",
        "swatch-sm": "size-6 overflow-hidden p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
