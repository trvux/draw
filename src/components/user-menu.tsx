import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon, UsersIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { useTheme } from "@/components/theme-provider"
import { TokenDialog } from "@/components/token-dialog"
import {
  ResponsiveMenu,
  ResponsiveMenuContent,
  ResponsiveMenuItem,
  ResponsiveMenuLabel,
  ResponsiveMenuRadioGroup,
  ResponsiveMenuRadioItem,
  ResponsiveMenuSeparator,
  ResponsiveMenuTrigger,
} from "@/components/ui/responsive-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
      <ResponsiveMenu>
        <ResponsiveMenuTrigger asChild>
          <SidebarMenuButton className="px-1.5" aria-label={`Account: ${user.name}`}>
            <Avatar size="sm">
              <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground uppercase">{user.name[0]}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
            <ChevronsUpDownIcon className="text-muted-foreground" />
          </SidebarMenuButton>
        </ResponsiveMenuTrigger>
        <ResponsiveMenuContent title="Account" side={isMobile ? "top" : "right"} align="end" sideOffset={8} className="w-56">
          <ResponsiveMenuLabel>Theme</ResponsiveMenuLabel>
          <ResponsiveMenuRadioGroup value={theme} onValueChange={setTheme}>
            {THEMES.map(({ value, label, Icon }) => (
              <ResponsiveMenuRadioItem key={value} value={value}>
                <Icon />
                {label}
              </ResponsiveMenuRadioItem>
            ))}
          </ResponsiveMenuRadioGroup>
          <ResponsiveMenuSeparator />
          {user.admin && (
            <ResponsiveMenuItem onSelect={onOpenMembers}>
              <UsersIcon />
              Members
            </ResponsiveMenuItem>
          )}
          <ResponsiveMenuItem onSelect={() => setTokenOpen(true)}>
            <KeyRoundIcon />
            Connect apps
          </ResponsiveMenuItem>
          <ResponsiveMenuItem onSelect={() => void signOut()}>
            <LogOutIcon />
            Sign out
          </ResponsiveMenuItem>
        </ResponsiveMenuContent>
      </ResponsiveMenu>
    </>
  )
}
