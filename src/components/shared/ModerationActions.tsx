import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Clock, MoreHorizontal, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  moderate,
  type ModerationAction,
  type ModerationFlags,
  type ModerationTarget,
} from "@/lib/moderationAdminApi";

const HIDDEN_NOTE = "It is hidden in the app from everyone except its owner.";

const ACTIONS: Record<
  ModerationAction,
  {
    label: string;
    pending: string;
    done: string;
    destructive: boolean;
    describe: (target: ModerationTarget, isChallengeVideo: boolean) => string;
  }
> = {
  "temporary-ban": {
    label: "Temporary ban",
    pending: "Banning…",
    done: "temporarily banned",
    destructive: false,
    describe: () => `${HIDDEN_NOTE} It stays hidden until an admin lifts the ban.`,
  },
  ban: {
    label: "Ban",
    pending: "Banning…",
    done: "banned",
    destructive: true,
    describe: (target) =>
      `${HIDDEN_NOTE}${target === "challenge" ? " Its videos are hidden too." : ""} An admin can lift the ban later.`,
  },
  "lift-ban": {
    label: "Lift ban",
    pending: "Lifting…",
    done: "ban lifted",
    destructive: false,
    describe: () => "Clears the temporary ban and the ban. It shows in the app again.",
  },
  delete: {
    label: "Delete",
    pending: "Deleting…",
    done: "deleted",
    destructive: true,
    describe: (target, isChallengeVideo) =>
      target === "challenge"
        ? "Permanently deletes the challenge. Its videos are kept but no longer linked to it; delete or ban them separately if needed. This cannot be undone."
        : `Permanently deletes the video with its likes, views, comments${isChallengeVideo ? ", votes" : ""} and reports.${
            isChallengeVideo ? " The challenge stays, without this video and its votes." : ""
          } This cannot be undone.`,
  },
};

/** "Temporarily banned" / "Banned" badges; nothing when not moderated. */
export const ModerationBadges = ({ flags }: { flags?: Partial<ModerationFlags> | null }) => {
  if (!flags?.is_paused_by_admin && !flags?.is_banned_by_admin) return null;
  return (
    <span className="inline-flex gap-1">
      {flags.is_paused_by_admin && (
        <Badge variant="outline" className="text-xs text-yellow-600 border-yellow-500 whitespace-nowrap">
          Temporarily banned
        </Badge>
      )}
      {flags.is_banned_by_admin && (
        <Badge variant="destructive" className="text-xs">Banned</Badge>
      )}
    </span>
  );
};

interface ModerationActionsProps {
  target: ModerationTarget;
  id: string;
  title?: string | null;
  flags?: Partial<ModerationFlags> | null;
  /** A video that belongs to a challenge (its votes go with it on delete). */
  isChallengeVideo?: boolean;
  /** "icon" = ⋯ button for rows, "button" = labelled "Moderate" button. */
  display?: "icon" | "button";
  /** Extra menu items shown above the moderation actions. */
  extraItems?: ReactNode;
  onDeleted?: () => void;
}

/**
 * Temporary ban / Ban / Lift ban / Delete for a video or challenge. Used by
 * every admin list that shows videos or challenges. On success every cached
 * admin query is refreshed, since moderation changes lists, counts and reports.
 */
const ModerationActions = ({
  target,
  id,
  title,
  flags,
  isChallengeVideo = false,
  display = "icon",
  extraItems,
  onDeleted,
}: ModerationActionsProps) => {
  const [action, setAction] = useState<ModerationAction | null>(null);
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const noun = target === "video" ? "Video" : "Challenge";

  const mutation = useMutation({
    mutationFn: (chosen: ModerationAction) => moderate(target, id, chosen, reason.trim()),
    onSuccess: (_data, chosen) => {
      toast.success(`${noun} ${ACTIONS[chosen].done}`);
      setAction(null);
      setReason("");
      queryClient.invalidateQueries();
      if (chosen === "delete") onDeleted?.();
    },
    onError: (err: Error) => toast.error(err.message || `Failed to update ${noun.toLowerCase()}`),
  });

  const isTempBanned = !!flags?.is_paused_by_admin;
  const isBanned = !!flags?.is_banned_by_admin;
  const config = action ? ACTIONS[action] : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {display === "icon" ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              aria-label={`Moderate ${noun.toLowerCase()}`}
              onClick={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>
              <ShieldAlert className="h-4 w-4 mr-1" />
              Moderate
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          {extraItems && (
            <>
              {extraItems}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuLabel>Moderate {noun.toLowerCase()}</DropdownMenuLabel>
          {!isTempBanned && (
            <DropdownMenuItem onClick={() => setAction("temporary-ban")}>
              <Clock className="mr-2 h-4 w-4 text-yellow-500" />
              Temporary ban
            </DropdownMenuItem>
          )}
          {!isBanned && (
            <DropdownMenuItem onClick={() => setAction("ban")}>
              <Ban className="mr-2 h-4 w-4 text-orange-500" />
              Ban
            </DropdownMenuItem>
          )}
          {(isTempBanned || isBanned) && (
            <DropdownMenuItem onClick={() => setAction("lift-ban")}>
              <RotateCcw className="mr-2 h-4 w-4 text-green-600" />
              Lift ban
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={() => setAction("delete")}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setAction(null);
        }}
      >
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          {config && action && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {config.label} {noun.toLowerCase()}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {title && <span className="block font-medium text-foreground mb-2">“{title}”</span>}
                  {config.describe(target, isChallengeVideo)}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-2">
                <Label htmlFor={`moderation-reason-${id}`}>Reason (optional)</Label>
                <Textarea
                  id={`moderation-reason-${id}`}
                  placeholder="Saved to the moderation log"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
                <Button
                  variant={config.destructive ? "destructive" : "default"}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate(action)}
                >
                  {mutation.isPending ? config.pending : config.label}
                </Button>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ModerationActions;
