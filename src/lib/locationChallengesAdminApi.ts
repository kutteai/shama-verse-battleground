import { apiRequest } from "@/lib/apiClient"

export interface LocationChallengeAdminUser {
  id: number
  username: string
  profile_pic?: string | null
}

/** The competition categories: the artist talents the app sends, exactly. */
export const COMPETITION_CATEGORIES = [
  "Hip-hop/Rap",
  "Comedian",
  "Singer",
  "Spoken Word",
  "Beat Producer",
] as const
export type CompetitionCategory = (typeof COMPETITION_CATEGORIES)[number]

/** One area of a competition; the competition area is the union of their boxes. */
export interface CompetitionPlace {
  place_id: string
  name: string
  type: string
  ne_lat: number
  ne_lng: number
  sw_lat: number
  sw_lng: number
}

export interface CategoryPrize {
  category: CompetitionCategory
  amount: number
}

export interface Money {
  amount: number
  currency: string
  /** Built by the server, e.g. "$1,000". */
  display: string
}

/** places = Google Places search (default), or a shape drawn on the map. */
export type AreaShape = "places" | "circle" | "rectangle" | "polygon"

export interface AreaPoint {
  lat: number
  lng: number
}

export type StageEntry = "all_joined" | "qualified"
export type StageChallengeCreation = "artists" | "system"
export type StageRanking = "pair_votes" | "artist_votes" | "artist_wins"
export type StageResultsMode = "admin" | "automatic"
export type StageStatus = "upcoming" | "open" | "results_pending" | "results_confirmed"

/** The rules of one stage, as the admin sets them. */
export interface CompetitionStageRules {
  name: string
  starts_at: string
  ends_at: string
  entry: StageEntry
  challenge_creation: StageChallengeCreation
  /** Open (pending, accepted, running) challenges per artist at once; null = no limit. */
  max_active_challenges: number | null
  /** Challenges per artist in the stage (declined/expired/cancelled don't count); null = no limit. */
  max_challenges: number | null
  ranking: StageRanking
  /** Pairs (pair ranking) or artists that move on, per category. Ignored on the last stage. */
  advance_count: number
  requires_verification: boolean
  verification_hours: number
  results_mode: StageResultsMode
}

export interface CompetitionStage extends CompetitionStageRules {
  id: string
  order: number
  status: StageStatus
  is_last: boolean
  results_confirmed_at: string | null
}

/** Sent on create/update: stages with an id are updated, new ones created, missing ones removed. */
export type CompetitionStagePayload = CompetitionStageRules & { id?: string }

export type WinnerDecision = "results" | "single_challenge" | "walkover" | "admin"

export interface CategoryWinner {
  category: string
  user_id: number
  username: string
  profile_pic: string | null
  amount: number
  decision: WinnerDecision
  note: string
  created_at: string
}

export interface LocationChallengeEvent {
  id: string
  location: string
  /** Geofence: all three of center_latitude/center_longitude/radius_meters are set, or all null. */
  address: string | null
  center_latitude: number | null
  center_longitude: number | null
  radius_meters: number | null
  /** How the area is defined; circle uses center/radius, rectangle and polygon use area_points. */
  area_shape: AreaShape
  area_points: AreaPoint[] | null
  /** Branding: hex color like "#2563EB", and S3 URLs from uploadEventImage(). */
  theme_color: string | null
  icon_url: string | null
  image_url: string | null
  banner_url: string | null
  /** Markdown. */
  rules: string | null
  title_short: string | null
  locations_text: string | null
  location_short_name: string | null
  currency: string
  sponsor_name: string | null
  sponsor_icon_url: string | null
  badge_name: string | null
  badge_icon_url: string | null
  places: CompetitionPlace[]
  category_prizes: CategoryPrize[]
  /** Rounds in order; [] when the competition has none. */
  stages: CompetitionStage[]
  winners: CategoryWinner[]
  /** Sum of the category prizes. */
  total_prize: Money
  /** Artists currently joined. */
  participants_count: number
  instructions: LocationChallengeInstruction[]
  tag: string | null
  title: string
  description: string | null
  starts_at: string
  ends_at: string
  is_active: boolean
  is_live: boolean
  ended_at: string | null
  completion_email_sent: boolean
  created_by: number | null
  created_by_username: string | null
  created_at: string
  updated_at: string
}

export interface LocationChallengeInstruction {
  id: string
  text: string
  icon_url: string | null
  /** Lower shows first. */
  sort_order: number
}

export interface LocationChallengeInstructionPayload {
  text: string
  icon_url?: string | null
  sort_order?: number
}

export interface LocationChallengeLedgerEntry {
  id: string
  user: LocationChallengeAdminUser
  wins: number
  losses: number
  ties: number
  points: number
  challenges_count: number
}

export interface LocationChallengeEventDetail {
  event: LocationChallengeEvent
  ledger_entries: LocationChallengeLedgerEntry[]
}

export interface PaginatedLocationChallengeEvents {
  count: number
  next: string | null
  previous: string | null
  results: LocationChallengeEvent[]
}

export interface LocationChallengeEventPayload {
  /** Optional: defaults to the first place's name. */
  location?: string
  address?: string | null
  center_latitude?: number | null
  center_longitude?: number | null
  radius_meters?: number | null
  area_shape?: AreaShape
  /** rectangle: two opposite corners; polygon: corners in order (3+). null otherwise. */
  area_points?: AreaPoint[] | null
  theme_color?: string | null
  icon_url?: string | null
  image_url?: string | null
  banner_url?: string | null
  rules?: string | null
  title_short?: string | null
  locations_text?: string | null
  location_short_name?: string | null
  sponsor_name?: string | null
  sponsor_icon_url?: string | null
  badge_name?: string | null
  badge_icon_url?: string | null
  /** Replaces the saved list when sent. */
  places?: CompetitionPlace[]
  /** Replaces the saved list when sent. Categories and the total prize come from these rows. */
  category_prizes?: CategoryPrize[]
  /** Replaces the event's whole instruction list when sent. */
  instructions?: LocationChallengeInstructionPayload[]
  /** Replaces the stage list when sent (see CompetitionStagePayload). */
  stages?: CompetitionStagePayload[]
  tag?: string
  title: string
  description?: string
  starts_at: string
  ends_at: string
}

export function getEvents(params: {
  location?: string
  is_live?: boolean
  search?: string
  page?: number
} = {}): Promise<PaginatedLocationChallengeEvents> {
  const query = new URLSearchParams()
  if (params.location) query.set("location", params.location)
  if (params.is_live != null) query.set("is_live", String(params.is_live))
  if (params.search) query.set("search", params.search)
  if (params.page && params.page > 1) query.set("page", String(params.page))
  return apiRequest<PaginatedLocationChallengeEvents>(
    `/api/v1/location-challenges/admin/events/?${query.toString()}`
  )
}

// The backend returns the event's own fields flattened at the top level
// plus a sibling `ledger` array (not a nested `{event, ledger_entries}`
// envelope) — reshape it here so the rest of the app can keep using the
// more convenient nested shape without touching every call site.
type RawLocationChallengeEventDetail = LocationChallengeEvent & {
  ledger: LocationChallengeLedgerEntry[]
}

export function getEventDetail(eventId: string): Promise<LocationChallengeEventDetail> {
  return apiRequest<RawLocationChallengeEventDetail>(
    `/api/v1/location-challenges/admin/events/${eventId}/`
  ).then(({ ledger, ...event }) => ({ event, ledger_entries: ledger }))
}

export function createEvent(data: LocationChallengeEventPayload): Promise<LocationChallengeEvent> {
  return apiRequest<LocationChallengeEvent>(`/api/v1/location-challenges/admin/events/`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export function updateEvent(
  eventId: string,
  data: Partial<LocationChallengeEventPayload> & { is_active?: boolean }
): Promise<LocationChallengeEvent> {
  return apiRequest<LocationChallengeEvent>(`/api/v1/location-challenges/admin/events/${eventId}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
}

export function endEvent(eventId: string, reason?: string): Promise<LocationChallengeEvent> {
  return apiRequest<LocationChallengeEvent>(`/api/v1/location-challenges/admin/events/${eventId}/end/`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? "" }),
  })
}

export type EventImageKind =
  | "icon"
  | "image"
  | "banner"
  | "instruction_icon"
  | "sponsor_icon"
  | "badge_icon"

/** Uploads an event icon (max 2 MB), cover image or banner (max 10 MB each) to S3; returns its URL. */
export function uploadEventImage(file: File, kind: EventImageKind): Promise<string> {
  const body = new FormData()
  body.append("file", file)
  body.append("kind", kind)
  return apiRequest<{ kind: EventImageKind; file_url: string }>(
    `/api/v1/location-challenges/admin/uploads/`,
    { method: "POST", body }
  ).then((data) => data.file_url)
}

// --------------------------------------------------------------------------
// Stages: results, confirmation, ID checks, winners
// --------------------------------------------------------------------------

export type QualifierStatus =
  | "pending_verification"
  | "verified"
  | "failed"
  | "missed_deadline"
  | "dropped"
  | "reserve"

export interface StageQualifier {
  id: string
  user: LocationChallengeAdminUser | null
  /** Artists with the same group (one challenge's pair) qualify and drop out together. */
  group: string
  rank: number
  score: number
  engagement: number
  challenge_id: string | null
  /** Wins the category once verified (last stage, or the only challenge in it). */
  direct_winner: boolean
  status: QualifierStatus
  verification_deadline: string | null
  checked_at: string | null
  checked_by: string | null
  failure_reason: string
}

export interface ProvisionalGroup {
  rank: number
  members: (LocationChallengeAdminUser & { votes: number })[]
  score: number
  wins: number
  engagement: number
  challenge_id: string | null
  /** Still tied after engagement: the order shown is a random drawing (not yet recorded). */
  tied_draw: boolean
}

export interface StageDrawRecord {
  tied_groups: { group: string; members: number[] }[]
  seed: string
  created_at: string
}

export interface StageCategoryResults {
  category: string
  qualifiers: StageQualifier[]
  winner: CategoryWinner | null
  provisional?: ProvisionalGroup[]
  draws?: StageDrawRecord[]
}

export interface StageResults {
  stage: CompetitionStage
  /** True once the stage has ended and every challenge in it has finished. */
  ready: boolean
  open_challenges: number
  categories: StageCategoryResults[]
}

const ADMIN_BASE = "/api/v1/location-challenges/admin"

export function getStageResults(eventId: string, stageId: string): Promise<StageResults> {
  return apiRequest<StageResults>(`${ADMIN_BASE}/events/${eventId}/stages/${stageId}/results/`)
}

export function confirmStageResults(eventId: string, stageId: string): Promise<StageResults> {
  return apiRequest<StageResults>(`${ADMIN_BASE}/events/${eventId}/stages/${stageId}/confirm/`, {
    method: "POST",
  })
}

/** Records a live ID check. Never upload or store a copy of the ID. */
export function verifyQualifier(
  qualifierId: string,
  passed: boolean,
  reason = ""
): Promise<StageResults> {
  return apiRequest<StageResults>(`${ADMIN_BASE}/qualifiers/${qualifierId}/verify/`, {
    method: "POST",
    body: JSON.stringify({ passed, reason }),
  })
}

export function setCategoryWinner(
  eventId: string,
  data: { category: string; user_id: number; note?: string }
): Promise<CategoryWinner> {
  return apiRequest<CategoryWinner>(`${ADMIN_BASE}/events/${eventId}/winners/`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}
