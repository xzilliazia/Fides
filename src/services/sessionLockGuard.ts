export const BIOMETRIC_LOCK_GRACE_MS = 5 * 60 * 1000;
const RELEASE_GRACE_MS = 1500;

let activeSuspensionCount = 0;
let suspendedUntilMs = 0;

/**
 * Returns true while an external native picker/print dialog is active
 * or within a brief grace window right after returning to the app.
 */
export function isBackgroundLockSuspended(nowMs: number = Date.now()): boolean {
  return activeSuspensionCount > 0 || nowMs < suspendedUntilMs;
}

/**
 * Runs an async external activity (gallery picker, document picker, print dialog)
 * without triggering the background biometric session lock.
 */
export async function runWithBackgroundLockSuspended<T>(
  action: () => Promise<T>,
): Promise<T> {
  activeSuspensionCount += 1;
  try {
    return await action();
  } finally {
    activeSuspensionCount = Math.max(0, activeSuspensionCount - 1);
    suspendedUntilMs = Date.now() + RELEASE_GRACE_MS;
  }
}

/**
 * Decides whether returning from background should lock the current session.
 */
export function shouldLockAfterBackground(
  backgroundedAtMs: number | null,
  nowMs: number,
  biometricEnabled: boolean,
  suspended: boolean,
): boolean {
  if (!biometricEnabled || suspended || backgroundedAtMs === null) {
    return false;
  }
  return nowMs - backgroundedAtMs >= BIOMETRIC_LOCK_GRACE_MS;
}

/** Resets in-memory suspension state for unit tests. */
export function __resetSessionLockGuardForTests(): void {
  activeSuspensionCount = 0;
  suspendedUntilMs = 0;
}
