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
import { Button } from "@/components/ui/button"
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
        <ul className="-mx-2 grid max-h-[60svh] gap-1 overflow-y-auto">
          {members.map((member) => (
            <li key={member.name} className="flex min-h-12 items-center gap-3 rounded-lg p-2 hover:bg-accent">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar-accent font-medium text-sidebar-accent-foreground uppercase">
                {member.name[0]}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{member.name}</span>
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
            </li>
          ))}
        </ul>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
