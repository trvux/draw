import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/** Chấm trạng thái (đã lưu / đang lưu / lỗi) trong khung 24px, cùng cỡ với nút icon nhỏ. */
const statusDotVariants = cva("size-2 rounded-full transition-colors", {
  variants: {
    status: {
      success: "bg-success",
      warning: "animate-pulse bg-warning",
      destructive: "bg-destructive",
      muted: "bg-muted-foreground",
    },
  },
  defaultVariants: { status: "muted" },
})

function StatusDot({
  status,
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & VariantProps<typeof statusDotVariants> & { label: string }) {
  return (
    <span data-slot="status-dot" role="status" title={label} className={cn("grid size-6 shrink-0 place-items-center", className)} {...props}>
      <span className={statusDotVariants({ status })} />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export { StatusDot }
