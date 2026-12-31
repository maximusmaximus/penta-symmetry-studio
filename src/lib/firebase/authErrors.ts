export const SIGN_IN_FAILED_MESSAGE = "Sign-in didn't finish. Please try again.";
export const SIGN_OUT_FAILED_MESSAGE = "Sign-out didn't finish. Please try again.";
export const POPUP_BLOCKED_MESSAGE =
  'The sign-in pop-up was blocked. Allow pop-ups for this site, then try again.';
export const POPUP_BLOCKED_SAVE_MESSAGE =
  'The sign-in pop-up was blocked. Allow pop-ups for this site, then sign in again. Your design is still here.';

const CANCELLED_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/user-cancelled',
  'auth/cancelled-popup-request',
]);

export function authErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
}

/** True when the user simply dismissed or cancelled the sign-in flow. */
export function isCancelledSignIn(err: unknown): boolean {
  return CANCELLED_CODES.has(authErrorCode(err));
}

/** True when a pop-up could not be opened (blocked, or unsupported in this browser). */
export function isPopupUnavailable(err: unknown): boolean {
  const code = authErrorCode(err);
  return code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment';
}

/**
 * Maps an auth failure to friendly plain copy.
 * Returns null for user-cancelled flows (nothing should be shown).
 * Never returns raw provider error strings.
 */
export function friendlyAuthErrorMessage(
  err: unknown,
  fallback: string = SIGN_IN_FAILED_MESSAGE,
): string | null {
  const code = authErrorCode(err);
  if (CANCELLED_CODES.has(code)) return null;
  switch (code) {
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      return POPUP_BLOCKED_MESSAGE;
    case 'auth/unauthorized-domain':
      return "Sign-in isn't available on this web address yet. Please try again later.";
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return "Sign-in isn't turned on right now. Please try again later.";
    case 'auth/network-request-failed':
      return "Couldn't reach the sign-in service. Check your connection and try again.";
    case 'auth/user-disabled':
      return 'This account has been disabled, so it cannot sign in.';
    case 'auth/web-storage-unsupported':
      return 'Sign-in needs browser storage, which is turned off or unavailable in this browser.';
    default:
      return fallback;
  }
}
