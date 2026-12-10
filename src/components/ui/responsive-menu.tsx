import { CheckIcon } from "lucide-react"
import { createContext, useContext } from "react"
import type { ComponentProps, ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

// Desktop: DropdownMenu nhỏ cạnh nút. Điện thoại: Drawer từ đáy, hàng cao 48px cho ngón tay.

export function ResponsiveMenu(props: ComponentProps<typeof DropdownMenu>) {
  const Root = useIsMobile() ? Drawer : DropdownMenu
  return <Root {...props} />
}

export function ResponsiveMenuTrigger(props: ComponentProps<typeof DropdownMenuTrigger>) {
  const Trigger = useIsMobile() ? DrawerTrigger : DropdownMenuTrigger
  return <Trigger {...props} />
}

/** `title` đọc cho trình đọc màn hình ở bản điện thoại. */
export function ResponsiveMenuContent({
  title,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuContent> & { title: string }) {
  if (useIsMobile())
    return (
      <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        <div className="grid gap-1 overflow-y-auto p-2 pt-4">{children}</div>
      </DrawerContent>
    )
  return <DropdownMenuContent {...props}>{children}</DropdownMenuContent>
}

const RadioContext = createContext<{ value: string; onValueChange: (v: string) => void } | null>(null)
const useRadio = () => useContext(RadioContext)

const row =
  "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base outline-none active:bg-accent [&_svg]:size-5 [&_svg]:shrink-0"

type ItemProps = { onSelect?: () => void; variant?: "default" | "destructive"; children: ReactNode }

export function ResponsiveMenuItem({ onSelect, variant, children }: ItemProps) {
  if (useIsMobile())
    return (
      <DrawerClose asChild>
        <button type="button" className={cn(row, variant === "destructive" && "text-destructive")} onClick={onSelect}>
          {children}
        </button>
      </DrawerClose>
    )
  return (
    <DropdownMenuItem variant={variant} onSelect={onSelect}>
      {children}
    </DropdownMenuItem>
  )
}

export function ResponsiveMenuLabel({ children }: { children: ReactNode }) {
  return useIsMobile() ? (
    <p className="px-3 pt-2 text-sm text-muted-foreground">{children}</p>
  ) : (
    <DropdownMenuLabel>{children}</DropdownMenuLabel>
  )
}

export function ResponsiveMenuSeparator() {
  return useIsMobile() ? <hr className="my-1 border-border" /> : <DropdownMenuSeparator />
}

export function ResponsiveMenuRadioGroup<T extends string>({
  value,
  onValueChange,
  children,
}: {
  value: T
  onValueChange: (value: T) => void
  children: ReactNode
}) {
  if (useIsMobile())
    return (
      <RadioContext.Provider value={{ value, onValueChange: onValueChange as (v: string) => void }}>
        {children}
      </RadioContext.Provider>
    )
  return (
    <DropdownMenuRadioGroup value={value} onValueChange={onValueChange as (v: string) => void}>
      {children}
    </DropdownMenuRadioGroup>
  )
}

export function ResponsiveMenuRadioItem({ value, children }: { value: string; children: ReactNode }) {
  const radio = useRadio()
  if (useIsMobile())
    return (
      <DrawerClose asChild>
        <button type="button" className={row} onClick={() => radio?.onValueChange(value)}>
          {children}
          {radio?.value === value && <CheckIcon className="ml-auto" />}
        </button>
      </DrawerClose>
    )
  return (
    <DropdownMenuRadioItem value={value} onSelect={(e) => e.preventDefault()}>
      {children}
    </DropdownMenuRadioItem>
  )
}
