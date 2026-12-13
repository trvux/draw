import { Trash2Icon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogHeader, ResponsiveDialogTitle } from "@/components/ui/responsive-dialog"
import { api, type Member } from "@/lib/api"

export function MembersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [members, setMembers] = useState<Member[]>([])
  const fail = (e: Error) => void toast.error(e.message)

  useEffect(() => {
    if (open) api.members().then(setMembers, fail)
  }, [open])

  const remove = (name: string) =>
    api.removeMember(name).then(() => {
      setMembers((all) => all.filter((m) => m.name !== name))
      toast("Member removed", { icon: <Trash2Icon />, description: name })
    }, fail)

  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Members</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ItemGroup className="-mx-2 w-auto max-h-[60svh] gap-1 overflow-y-auto">
          {members.map((member) => (
            <Item key={member.name} role="listitem" variant="row" size="row">
              <Avatar className="size-9">
                <AvatarFallback className="bg-sidebar-accent font-medium text-sidebar-accent-foreground uppercase">
                  {member.name[0]}
                </AvatarFallback>
              </Avatar>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full truncate">{member.name}</ItemTitle>
              </ItemContent>
              {member.admin ? (
                <span className="text-xs text-muted-foreground">Admin</span>
              ) : (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Remove"
                      aria-label={`Remove ${member.name}`}
                    >
                      <Trash2Icon />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remove {member.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        They are signed out at once. Their drawings are kept on the server.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => void remove(member.name)}>
                        Remove
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </Item>
          ))}
        </ItemGroup>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
