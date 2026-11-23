import { apiRequest } from "@/lib/apiClient"

export type ModerationTarget = "video" | "challenge"
export type ModerationAction = "temporary-ban" | "ban" | "lift-ban" | "delete"

export interface ModerationFlags {
  is_paused_by_admin: boolean
  is_banned_by_admin: boolean
}

const BASE = "/api/v1/challenge/admin"

/**
 * Temporary ban (until an admin lifts it), ban, lift ban (clears both) or
 * permanently delete a video or a challenge. Banned and temporarily banned
 * content is hidden in the app from everyone except its owner. Every action
 * is written to the moderation log with the optional reason.
 */
export function moderate(
  target: ModerationTarget,
  id: string,
  action: ModerationAction,
  reason?: string
): Promise<unknown> {
  const body = JSON.stringify({ reason: reason ?? "" })
  const path = `${BASE}/${target}s/${id}/`
  if (action === "delete") return apiRequest(path, { method: "DELETE", body })
  return apiRequest(`${path}${action}/`, { method: "POST", body })
}
