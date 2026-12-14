import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type {
  CompetitionStage,
  CompetitionStagePayload,
  StageChallengeCreation,
  StageEntry,
  StageRanking,
  StageResultsMode,
} from "@/lib/locationChallengesAdminApi";

/** A stage being edited. Dates are datetime-local strings ("YYYY-MM-DDTHH:mm", local time). */
export interface StageDraft {
  key: string;
  id?: string;
  confirmed: boolean;
  name: string;
  startsAt: string;
  endsAt: string;
  entry: StageEntry;
  challengeCreation: StageChallengeCreation;
  maxActive: string;
  maxTotal: string;
  ranking: StageRanking;
  advanceCount: string;
  requiresVerification: boolean;
  verificationHours: string;
  resultsMode: StageResultsMode;
}

const pad = (n: number) => String(n).padStart(2, "0");

export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : "");

let counter = 0;
const newKey = () => `stage-${Date.now()}-${counter++}`;

export const blankStage = (name = ""): StageDraft => ({
  key: newKey(),
  confirmed: false,
  name,
  startsAt: "",
  endsAt: "",
  entry: "all_joined",
  challengeCreation: "artists",
  maxActive: "",
  maxTotal: "",
  ranking: "pair_votes",
  advanceCount: "1",
  requiresVerification: false,
  verificationHours: "24",
  resultsMode: "admin",
});

export const stageDraftsFromEvent = (stages: CompetitionStage[] | undefined): StageDraft[] =>
  (stages ?? []).map((s) => ({
    key: s.id,
    id: s.id,
    confirmed: !!s.results_confirmed_at,
    name: s.name,
    startsAt: toLocalInput(s.starts_at),
    endsAt: toLocalInput(s.ends_at),
    entry: s.entry,
    challengeCreation: s.challenge_creation,
    maxActive: s.max_active_challenges == null ? "" : String(s.max_active_challenges),
    maxTotal: s.max_challenges == null ? "" : String(s.max_challenges),
    ranking: s.ranking,
    advanceCount: String(s.advance_count),
    requiresVerification: s.requires_verification,
    verificationHours: String(s.verification_hours),
    resultsMode: s.results_mode,
  }));

/** The doc's format: preliminary pairs by combined votes, 24h ID check, system-created final. */
export const battleRoyalePreset = (startsAt: string, endsAt: string): StageDraft[] => [
  {
    ...blankStage("Preliminary"),
    startsAt,
    maxActive: "1",
    ranking: "pair_votes",
    advanceCount: "1",
    requiresVerification: true,
    verificationHours: "24",
  },
  {
    ...blankStage("Final"),
    endsAt,
    entry: "qualified",
    challengeCreation: "system",
    ranking: "artist_votes",
  },
];

/** Converts drafts to the API payload, or returns an error message. */
export const stagesPayload = (drafts: StageDraft[]): CompetitionStagePayload[] | string => {
  const out: CompetitionStagePayload[] = [];
  for (const [index, d] of drafts.entries()) {
    const label = d.name.trim() || `Stage ${index + 1}`;
    if (!d.name.trim()) return `Name stage ${index + 1}.`;
    if (!d.startsAt || !d.endsAt) return `${label}: set the start and end.`;
    if (new Date(d.endsAt) <= new Date(d.startsAt)) return `${label}: the end must be after the start.`;
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const maxActive = num(d.maxActive);
    const maxTotal = num(d.maxTotal);
    const advance = Number(d.advanceCount);
    const hours = Number(d.verificationHours);
    for (const [v, what] of [
      [maxActive, "open challenges limit"],
      [maxTotal, "total challenges limit"],
    ] as const) {
      if (v != null && (!Number.isInteger(v) || v < 1)) return `${label}: the ${what} must be a whole number of 1 or more, or empty.`;
    }
    if (!Number.isInteger(advance) || advance < 1) return `${label}: how many move on must be 1 or more.`;
    if (d.requiresVerification && (!Number.isInteger(hours) || hours < 1)) return `${label}: the ID check hours must be 1 or more.`;
    out.push({
      ...(d.id ? { id: d.id } : {}),
      name: d.name.trim(),
      starts_at: fromLocalInput(d.startsAt),
      ends_at: fromLocalInput(d.endsAt),
      entry: d.challengeCreation === "system" ? "qualified" : d.entry,
      challenge_creation: d.challengeCreation,
      max_active_challenges: maxActive,
      max_challenges: maxTotal,
      ranking: d.ranking,
      advance_count: advance,
      requires_verification: d.requiresVerification,
      verification_hours: Number.isInteger(hours) && hours > 0 ? hours : 24,
      results_mode: d.resultsMode,
    });
  }
  return out;
};

const RANKINGS: { value: StageRanking; label: string }[] = [
  { value: "pair_votes", label: "Challenges by both artists' combined votes (the pair moves on)" },
  { value: "artist_votes", label: "Artists by their own votes" },
  { value: "artist_wins", label: "Artists by challenges won" },
];

interface Props {
  value: StageDraft[];
  onChange: (value: StageDraft[]) => void;
  /** Competition dates, used by the preset. */
  competitionStart: string;
  competitionEnd: string;
}

/**
 * Optional rounds. Without stages the competition is one open leaderboard.
 * Each stage has its own dates and rules; the last stage decides the winners.
 */
const StagesEditor = ({ value, onChange, competitionStart, competitionEnd }: Props) => {
  const update = (key: string, patch: Partial<StageDraft>) =>
    onChange(value.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (index: number, delta: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label>Stages (optional)</Label>
          <p className="text-xs text-muted-foreground">
            Split the competition into rounds with their own rules. Leave empty for one open leaderboard.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          {value.length === 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(battleRoyalePreset(competitionStart, competitionEnd))}
            >
              Use Preliminary + Final
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...value, blankStage(value.length === 0 ? "Preliminary" : "")])}
          >
            <Plus className="h-4 w-4 mr-1" /> Add stage
          </Button>
        </div>
      </div>

      {value.map((s, index) => {
        const isFirst = index === 0;
        const isLast = index === value.length - 1;
        const isPair = s.ranking === "pair_votes";
        const id = (f: string) => `stage-${s.key}-${f}`;
        return (
          <div key={s.key} className="rounded-md border p-3 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground w-14 shrink-0">Stage {index + 1}</span>
              <Input
                placeholder="Name, e.g. Preliminary"
                value={s.name}
                onChange={(e) => update(s.key, { name: e.target.value })}
              />
              <Button type="button" variant="ghost" size="icon" disabled={isFirst} onClick={() => move(index, -1)} aria-label="Move up">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button type="button" variant="ghost" size="icon" disabled={isLast} onClick={() => move(index, 1)} aria-label="Move down">
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onChange(value.filter((x) => x.key !== s.key))}
                aria-label="Remove stage"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {s.confirmed && (
              <p className="text-xs text-amber-600">
                Results are confirmed: who enters, ranking, how many move on and ID checks can't change.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={id("start")} className="text-xs">Starts</Label>
                <Input id={id("start")} type="datetime-local" value={s.startsAt} onChange={(e) => update(s.key, { startsAt: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={id("end")} className="text-xs">Ends</Label>
                <Input id={id("end")} type="datetime-local" value={s.endsAt} onChange={(e) => update(s.key, { endsAt: e.target.value })} />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Who creates the challenges</Label>
                <Select
                  value={s.challengeCreation}
                  disabled={isFirst}
                  onValueChange={(v) => update(s.key, { challengeCreation: v as StageChallengeCreation })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="artists">Artists challenge each other</SelectItem>
                    <SelectItem value="system">System pairs the qualifiers (1 v 2, 3 v 4)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Who can enter</Label>
                <Select
                  value={s.challengeCreation === "system" ? "qualified" : s.entry}
                  disabled={isFirst || s.challengeCreation === "system"}
                  onValueChange={(v) => update(s.key, { entry: v as StageEntry })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all_joined">Every joined artist</SelectItem>
                    <SelectItem value="qualified">Only the previous stage's qualifiers</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {s.challengeCreation === "artists" && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor={id("active")} className="text-xs">Open challenges per artist at a time</Label>
                    <Input id={id("active")} type="number" min={1} placeholder="No limit" value={s.maxActive} onChange={(e) => update(s.key, { maxActive: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("total")} className="text-xs">Challenges per artist in this stage</Label>
                    <Input id={id("total")} type="number" min={1} placeholder="No limit" value={s.maxTotal} onChange={(e) => update(s.key, { maxTotal: e.target.value })} />
                  </div>
                </>
              )}

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Ranking</Label>
                <Select value={s.ranking} onValueChange={(v) => update(s.key, { ranking: v as StageRanking })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RANKINGS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Ties: unique hearts + comments + shares, then a recorded random drawing.
                  {isLast && " On the last stage the top artist wins the category."}
                </p>
              </div>

              {!isLast && (
                <div className="space-y-1">
                  <Label htmlFor={id("advance")} className="text-xs">
                    {isPair ? "Pairs" : "Artists"} that move on per category
                  </Label>
                  <Input id={id("advance")} type="number" min={1} value={s.advanceCount} onChange={(e) => update(s.key, { advanceCount: e.target.value })} />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Results</Label>
                <Select value={s.resultsMode} onValueChange={(v) => update(s.key, { resultsMode: v as StageResultsMode })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">An admin confirms them</SelectItem>
                    <SelectItem value="automatic">Automatic when every challenge has finished</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 sm:col-span-2">
                <div>
                  <Label htmlFor={id("verify")} className="text-xs">Live ID check before moving on</Label>
                  <p className="text-xs text-muted-foreground">
                    Failing or missing the deadline drops the {isPair ? "pair" : "artist"} and the next in line moves up.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {s.requiresVerification && (
                    <>
                      <Input
                        type="number"
                        min={1}
                        className="w-20"
                        value={s.verificationHours}
                        onChange={(e) => update(s.key, { verificationHours: e.target.value })}
                        aria-label="Hours to complete the ID check"
                      />
                      <span className="text-xs text-muted-foreground">hours</span>
                    </>
                  )}
                  <Switch
                    id={id("verify")}
                    checked={s.requiresVerification}
                    onCheckedChange={(checked) => update(s.key, { requiresVerification: checked })}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default StagesEditor;
