/** The part of a Supabase Auth error that says what happened. */
type AuthFailure = { status?: number; code?: string };

/**
 * Whether Supabase Auth refused the data, asked to slow down, or could not answer: a network
 * failure has status 0 or none, and 401 means that it refused the app's own key.
 */
export function authFailure({ status }: AuthFailure): "refused" | "rate_limited" | "unavailable" {
  if (status === 429) return "rate_limited";
  return status && status >= 400 && status < 500 && status !== 401 ? "refused" : "unavailable";
}
