import type { ComponentProps } from "react"

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

// Shadcn khuyên: Dialog trên desktop, Drawer kéo từ đáy trên điện thoại. Cùng API để chỗ dùng khỏi rẽ nhánh.

export function ResponsiveDialog(props: ComponentProps<typeof Dialog>) {
  const Root = useIsMobile() ? Drawer : Dialog
  return <Root {...props} />
}

export function ResponsiveDialogContent({ className, children, ...props }: ComponentProps<typeof DialogContent>) {
  if (useIsMobile())
    return (
      <DrawerContent className={cn("pb-[env(safe-area-inset-bottom)]", className)}>
        <div className="grid gap-4 overflow-y-auto p-4">{children}</div>
      </DrawerContent>
    )
  return (
    <DialogContent className={className} {...props}>
      {children}
    </DialogContent>
  )
}

export function ResponsiveDialogHeader(props: ComponentProps<"div">) {
  return useIsMobile() ? <DrawerHeader className="p-0 text-left" {...props} /> : <DialogHeader {...props} />
}

export function ResponsiveDialogTitle(props: ComponentProps<typeof DialogTitle>) {
  return useIsMobile() ? <DrawerTitle {...props} /> : <DialogTitle {...props} />
}

export function ResponsiveDialogDescription(props: ComponentProps<typeof DialogDescription>) {
  return useIsMobile() ? <DrawerDescription {...props} /> : <DialogDescription {...props} />
}

export function ResponsiveDialogFooter(props: ComponentProps<"div">) {
  return useIsMobile() ? <DrawerFooter className="p-0" {...props} /> : <DialogFooter {...props} />
}
