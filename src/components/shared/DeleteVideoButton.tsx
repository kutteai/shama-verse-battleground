import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteVideo } from "@/lib/freestylesAdminApi";

interface DeleteVideoButtonProps {
  videoId: string;
  title?: string | null;
  /** Challenge videos carry votes; the dialog warns that they go too. */
  isChallengeVideo?: boolean;
  /** "icon" for tight rows, "button" for cards and dialogs. */
  display?: "icon" | "button";
  onDeleted?: () => void;
}

/**
 * Delete button + confirmation for any video. Used by every admin list that
 * shows videos. On success every cached admin query is refreshed, because a
 * deleted video affects counts, leaderboards, reports and challenge details.
 */
const DeleteVideoButton = ({
  videoId,
  title,
  isChallengeVideo = false,
  display = "button",
  onDeleted,
}: DeleteVideoButtonProps) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => deleteVideo(videoId, reason.trim()),
    onSuccess: () => {
      toast.success("Video deleted");
      setOpen(false);
      setReason("");
      queryClient.invalidateQueries();
      onDeleted?.();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to delete video"),
  });

  return (
    <>
      {display === "icon" ? (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-destructive hover:text-destructive"
          aria-label="Delete video"
          title="Delete video"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          <Trash2 className="h-4 w-4 mr-1" />
          Delete
        </Button>
      )}

      <AlertDialog open={open} onOpenChange={(next) => !mutation.isPending && setOpen(next)}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete video</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently delete {title ? <strong>“{title}”</strong> : "this video"}? Its likes,
              views, comments{isChallengeVideo ? ", votes" : ""} and reports are deleted too.
              {isChallengeVideo && " The challenge stays, without this video and its votes."} This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`delete-reason-${videoId}`}>Reason (optional)</Label>
            <Textarea
              id={`delete-reason-${videoId}`}
              placeholder="Saved to the moderation log"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Deleting…" : "Delete video"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default DeleteVideoButton;
