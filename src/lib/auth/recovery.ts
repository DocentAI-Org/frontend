/** Set when the link of the recovery email is opened: only then can a new password be saved. */
export const RECOVERY_COOKIE = "docentai_recovery";
export const RECOVERY_SECONDS = 15 * 60;

/** The backend's rule for new accounts (schemas/admin.py). */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
