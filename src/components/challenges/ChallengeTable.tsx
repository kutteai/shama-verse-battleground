
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Eye } from "lucide-react";
import ModerationActions, { ModerationBadges } from "@/components/shared/ModerationActions";
import type { AdminChallenge } from "@/lib/challengesAdminApi";

interface ChallengeTableProps {
  challenges: AdminChallenge[];
  onViewChallenge: (challenge: AdminChallenge) => void;
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));

const ChallengeTable = ({
  challenges,
  onViewChallenge,
}: ChallengeTableProps) => {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Title</TableHead>
          <TableHead>Challenger</TableHead>
          <TableHead>Challengee</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Flags</TableHead>
          <TableHead>Date</TableHead>
          <TableHead className="w-10"></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {challenges.length === 0 ? (
          <TableRow>
            <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
              No challenges found.
            </TableCell>
          </TableRow>
        ) : (
          challenges.map((ch) => (
            <TableRow key={ch.id}>
              <TableCell className="font-medium max-w-[180px] truncate">{ch.title}</TableCell>
              <TableCell className="text-sm">@{ch.challenger.username}</TableCell>
              <TableCell className="text-sm">@{ch.challengee.username}</TableCell>
              <TableCell>
                <Badge variant={ch.challenge_type === 2 ? "default" : "outline"} className="text-xs">
                  {ch.challenge_type_display}
                </Badge>
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="text-xs">{ch.status_display}</Badge>
              </TableCell>
              <TableCell>
                {ch.is_paused_by_admin || ch.is_banned_by_admin ? (
                  <ModerationBadges flags={ch} />
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{formatDate(ch.created_at)}</TableCell>
              <TableCell>
                <ModerationActions
                  target="challenge"
                  id={ch.id}
                  title={ch.title}
                  flags={ch}
                  extraItems={
                    <DropdownMenuItem onClick={() => onViewChallenge(ch)}>
                      <Eye className="mr-2 h-4 w-4 text-blue-500" />
                      View Videos &amp; Stats
                    </DropdownMenuItem>
                  }
                />
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
};

export default ChallengeTable;
