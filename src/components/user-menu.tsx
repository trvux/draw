import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon, UsersIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { useTheme } from "@/components/theme-provider"
import { TokenDialog } from "@/components/token-dialog"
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
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar"
import { api } from "@/lib/api"
import { useUser } from "@/lib/session"

const THEMES = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon },
] as const

/** Khối người dùng ở đáy thanh bên: tên, giao diện, thành viên (admin), đăng xuất. */
export function UserMenu({ onOpenMembers }: { onOpenMembers: () => void }) {
  const user = useUser()
  const { theme, setTheme } = useTheme()
  const { isMobile } = useSidebar()
  const [tokenOpen, setTokenOpen] = useState(false)

  const signOut = () =>
    api.logout().then(
      () => location.replace("/"),
      (e: Error) => void toast.error(e.message)
    )

  return (
    <>
      <TokenDialog open={tokenOpen} onClose={() => setTokenOpen(false)} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton className="px-1.5" aria-label={`Account: ${user.name}`}>
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground uppercase">
              {user.name[0]}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
            <ChevronsUpDownIcon className="text-muted-foreground" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side={isMobile ? "top" : "right"} align="end" sideOffset={8} className="w-56">
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
            {THEMES.map(({ value, label, Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}>
                <Icon />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {user.admin && (
            <DropdownMenuItem onSelect={onOpenMembers}>
              <UsersIcon />
              Members
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setTokenOpen(true)}>
            <KeyRoundIcon />
            Connect apps
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
