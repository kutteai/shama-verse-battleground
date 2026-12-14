import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown, Shuffle, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  confirmStageResults,
  getStageResults,
  setCategoryWinner,
  verifyQualifier,
  type CategoryWinner,
  type CompetitionStage,
  type LocationChallengeEvent,
  type LocationChallengeLedgerEntry,
  type QualifierStatus,
  type StageQualifier,
  type StageStatus,
  type WinnerDecision,
} from "@/lib/locationChallengesAdminApi";
import { queryKeys } from "@/lib/queryKeys";

const when = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
        new Date(iso)
      )
    : "";

const STAGE_STATUS: Record<StageStatus, { label: string; className: string }> = {
  upcoming: { label: "Upcoming", className: "bg-blue-500" },
  open: { label: "Open", className: "bg-green-500" },
  results_pending: { label: "Results pending", className: "bg-amber-500" },
  results_confirmed: { label: "Results confirmed", className: "bg-slate-600" },
};

const QUALIFIER_STATUS: Record<QualifierStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending_verification: { label: "Waiting for ID check", variant: "outline" },
  verified: { label: "Qualified", variant: "default" },
  failed: { label: "Failed ID check", variant: "destructive" },
  missed_deadline: { label: "Missed deadline", variant: "destructive" },
  dropped: { label: "Dropped with pair", variant: "secondary" },
  reserve: { label: "Next in line", variant: "secondary" },
};

const DECISION: Record<WinnerDecision, string> = {
  results: "Won the last stage",
  single_challenge: "Only finished challenge in the category",
  walkover: "Walkover",
  admin: "Set by an admin",
};

const RANKING_LABEL = {
  pair_votes: "pairs by combined votes",
  artist_votes: "artists by votes",
  artist_wins: "artists by wins",
};

const rulesSummary = (s: CompetitionStage) => {
  const parts = [
    s.challenge_creation === "system" ? "system creates the challenges" : "artists create challenges",
    s.entry === "qualified" ? "qualifiers only" : "every joined artist",
  ];
  if (s.max_active_challenges) parts.push(`${s.max_active_challenges} open at a time`);
  if (s.max_challenges) parts.push(`max ${s.max_challenges} per artist`);
  parts.push(`ranked: ${RANKING_LABEL[s.ranking]}`);
  if (!s.is_last) parts.push(`${s.advance_count} ${s.ranking === "pair_votes" ? "pair" : "artist"}${s.advance_count === 1 ? "" : "s"} move on`);
  if (s.requires_verification) parts.push(`${s.verification_hours}h ID check`);
  parts.push(s.results_mode === "automatic" ? "results automatic" : "admin confirms results");
  return parts.join(" · ");
};

const Who = ({ username }: { username?: string | null }) => (
  <span className="text-sm font-medium">{username ? `@${username}` : "Unknown"}</span>
);

const useInvalidate = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["location-challenges", "events"] });
};

const FailDialog = ({
  target,
  onClose,
  eventId,
  stageId,
}: {
  target: StageQualifier | null;
  onClose: () => void;
  eventId: string;
  stageId: string;
}) => {
  const [reason, setReason] = useState("");
  const invalidate = useInvalidate();
  const mutation = useMutation({
    mutationFn: () => verifyQualifier(target!.id, false, reason.trim()),
    onSuccess: () => {
      toast.success("ID check failure recorded; the next in line moved up");
      setReason("");
      onClose();
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent key={`${eventId}-${stageId}`}>
        <DialogHeader>
          <DialogTitle>Failed ID check: @{target?.user?.username}</DialogTitle>
          <DialogDescription>
            Their whole pair loses the spot and the next in line moves up with a new deadline. Don't store or
            upload any copy of the ID.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="fail-reason">Why did they fail?</Label>
          <Textarea
            id="fail-reason"
            rows={3}
            placeholder="e.g. Under 18, not a USVI resident, ID didn't match"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Saving…" : "Record failure"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const StageCard = ({ event, stage }: { event: LocationChallengeEvent; stage: CompetitionStage }) => {
  const invalidate = useInvalidate();
  const [failTarget, setFailTarget] = useState<StageQualifier | null>(null);
  const status = STAGE_STATUS[stage.status];
  const resultsQuery = useQuery({
    queryKey: queryKeys.locationChallengeStageResults(event.id, stage.id),
    queryFn: () => getStageResults(event.id, stage.id),
    enabled: stage.status !== "upcoming",
  });
  const confirm = useMutation({
    mutationFn: () => confirmStageResults(event.id, stage.id),
    onSuccess: () => {
      toast.success("Results confirmed; qualifiers notified");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const pass = useMutation({
    mutationFn: (q: StageQualifier) => verifyQualifier(q.id, true),
    onSuccess: () => {
      toast.success("ID check passed");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const data = resultsQuery.data;
  const confirmed = !!stage.results_confirmed_at;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              {stage.name}
              <Badge className={`${status.className} text-xs`}>{status.label}</Badge>
              {stage.is_last && <Badge variant="outline" className="text-xs">Decides winners</Badge>}
            </CardTitle>
            <CardDescription>
              {when(stage.starts_at)} &rarr; {when(stage.ends_at)}
            </CardDescription>
            <p className="text-xs text-muted-foreground mt-1">{rulesSummary(stage)}</p>
          </div>
          {!confirmed && stage.status !== "upcoming" && (
            <div className="text-right shrink-0">
              <Button size="sm" disabled={!data?.ready || confirm.isPending} onClick={() => confirm.mutate()}>
                {confirm.isPending ? "Confirming…" : "Confirm results"}
              </Button>
              {data && !data.ready && (
                <p className="text-xs text-muted-foreground mt-1 max-w-[14rem]">
                  {stage.status === "open"
                    ? "Available after the stage ends."
                    : `${data.open_challenges} challenge${data.open_challenges === 1 ? "" : "s"} still running.`}
                </p>
              )}
              {stage.results_mode === "automatic" && (
                <p className="text-xs text-muted-foreground mt-1">Confirms itself when ready.</p>
              )}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {stage.status === "upcoming" && <p className="text-sm text-muted-foreground">Not started yet.</p>}
        {resultsQuery.isLoading && <p className="text-sm text-muted-foreground">Loading results…</p>}
        {resultsQuery.isError && <p className="text-sm text-destructive">Couldn't load results.</p>}
        {data?.categories.map((cat) => (
          <div key={cat.category} className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">{cat.category}</h4>
              {cat.winner && (
                <span className="text-xs flex items-center gap-1 text-amber-600">
                  <Crown className="h-3.5 w-3.5" /> @{cat.winner.username}
                </span>
              )}
            </div>

            {!confirmed &&
              (cat.provisional?.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead>{stage.ranking === "pair_votes" ? "Pair" : "Artist"}</TableHead>
                      <TableHead className="text-right">Votes</TableHead>
                      {stage.ranking === "artist_wins" && <TableHead className="text-right">Wins</TableHead>}
                      <TableHead className="text-right">Engagement</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cat.provisional.map((g) => (
                      <TableRow key={`${g.rank}-${g.challenge_id ?? g.members[0]?.id}`}>
                        <TableCell className="text-muted-foreground tabular-nums">{g.rank}</TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {g.members.map((m) => `@${m.username} (${m.votes})`).join(" + ")}
                          </span>
                          {g.tied_draw && (
                            <Shuffle className="inline h-3.5 w-3.5 ml-1 text-muted-foreground" aria-label="Tied: order set by drawing" />
                          )}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{g.score}</TableCell>
                        {stage.ranking === "artist_wins" && <TableCell className="text-right">{g.wins}</TableCell>}
                        <TableCell className="text-right tabular-nums">{g.engagement}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-xs text-muted-foreground">No finished challenges yet.</p>
              ))}

            {confirmed &&
              (cat.qualifiers.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead>Artist</TableHead>
                      <TableHead className="text-right">Votes</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">ID check</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cat.qualifiers.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell className="text-muted-foreground tabular-nums">{q.rank}</TableCell>
                        <TableCell>
                          <Who username={q.user?.username} />
                          {q.direct_winner && q.status !== "reserve" && (
                            <Crown className="inline h-3.5 w-3.5 ml-1 text-amber-500" aria-label="Wins the category once verified" />
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{q.score}</TableCell>
                        <TableCell>
                          <Badge variant={QUALIFIER_STATUS[q.status].variant} className="text-xs whitespace-nowrap">
                            {QUALIFIER_STATUS[q.status].label}
                          </Badge>
                          {q.status === "pending_verification" && q.verification_deadline && (
                            <div className="text-xs text-muted-foreground mt-0.5">by {when(q.verification_deadline)}</div>
                          )}
                          {q.failure_reason && <div className="text-xs text-muted-foreground mt-0.5">{q.failure_reason}</div>}
                        </TableCell>
                        <TableCell className="text-right">
                          {q.status === "pending_verification" ? (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" disabled={pass.isPending} onClick={() => pass.mutate(q)}>
                                <CheckCircle2 className="h-4 w-4 mr-1 text-green-600" /> Passed
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setFailTarget(q)}>
                                <XCircle className="h-4 w-4 mr-1 text-destructive" /> Failed
                              </Button>
                            </div>
                          ) : q.checked_at ? (
                            <span className="text-xs text-muted-foreground">
                              {when(q.checked_at)}
                              {q.checked_by ? ` by @${q.checked_by}` : ""}
                            </span>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {cat.winner ? "Decided without results in this stage." : "No finished challenges: no prize from this stage."}
                </p>
              ))}

            {(cat.draws ?? []).map((d) => (
              <p key={d.seed} className="text-xs text-muted-foreground flex items-center gap-1">
                <Shuffle className="h-3.5 w-3.5" /> Random drawing on {when(d.created_at)} broke a tie between{" "}
                {d.tied_groups.length} {stage.ranking === "pair_votes" ? "pairs" : "artists"} (record {d.seed.slice(0, 8)}).
              </p>
            ))}
          </div>
        ))}
      </CardContent>
      <FailDialog target={failTarget} onClose={() => setFailTarget(null)} eventId={event.id} stageId={stage.id} />
    </Card>
  );
};

const SetWinnerDialog = ({
  event,
  ledger,
  open,
  onClose,
}: {
  event: LocationChallengeEvent;
  ledger: LocationChallengeLedgerEntry[];
  open: boolean;
  onClose: () => void;
}) => {
  const [category, setCategory] = useState("");
  const [userId, setUserId] = useState("");
  const [note, setNote] = useState("");
  const invalidate = useInvalidate();
  const mutation = useMutation({
    mutationFn: () => setCategoryWinner(event.id, { category, user_id: Number(userId), note: note.trim() }),
    onSuccess: () => {
      toast.success("Winner set and notified");
      setCategory("");
      setUserId("");
      setNote("");
      onClose();
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const users = [...new Map(ledger.map((e) => [e.user.id, e.user])).values()].sort((a, b) =>
    a.username.localeCompare(b.username)
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !mutation.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set a category winner</DialogTitle>
          <DialogDescription>
            For cases the automatic rules don't settle, e.g. a finalist drops out. This replaces any current
            winner of the category, and the artist is notified.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue placeholder="Choose a category" /></SelectTrigger>
              <SelectContent>
                {event.category_prizes.map((p) => (
                  <SelectItem key={p.category} value={p.category}>{p.category}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Artist</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger><SelectValue placeholder="Artists who played in this competition" /></SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>@{u.username}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="winner-note">Why</Label>
            <Textarea
              id="winner-note"
              rows={2}
              placeholder="e.g. The other finalist withdrew"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button
            disabled={!category || !userId || !note.trim() || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Saving…" : "Set winner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const WinnerRow = ({ w }: { w: CategoryWinner }) => (
  <TableRow>
    <TableCell className="text-sm">{w.category}</TableCell>
    <TableCell><Who username={w.username} /></TableCell>
    <TableCell className="text-right tabular-nums">{w.amount.toLocaleString()}</TableCell>
    <TableCell className="text-xs text-muted-foreground">
      {DECISION[w.decision]}
      {w.note ? `: ${w.note}` : ""}
    </TableCell>
  </TableRow>
);

/** Stages, results, ID checks and category winners of one competition. */
const StagesPanel = ({
  event,
  ledger,
}: {
  event: LocationChallengeEvent;
  ledger: LocationChallengeLedgerEntry[];
}) => {
  const [winnerOpen, setWinnerOpen] = useState(false);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-500" /> Winners
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setWinnerOpen(true)}>Set winner</Button>
        </CardHeader>
        <CardContent className="p-0">
          {event.winners?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Artist</TableHead>
                  <TableHead className="text-right">Prize ({event.currency})</TableHead>
                  <TableHead>How</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {event.winners.map((w) => <WinnerRow key={w.category} w={w} />)}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground px-6 pb-4">No winners yet.</p>
          )}
        </CardContent>
      </Card>
      {event.stages.map((stage) => (
        <StageCard key={stage.id} event={event} stage={stage} />
      ))}
      <SetWinnerDialog event={event} ledger={ledger} open={winnerOpen} onClose={() => setWinnerOpen(false)} />
    </div>
  );
};

export default StagesPanel;
