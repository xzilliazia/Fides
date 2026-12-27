import {
  BIOMETRIC_LOCK_GRACE_MS,
  __resetSessionLockGuardForTests,
  isBackgroundLockSuspended,
  runWithBackgroundLockSuspended,
  shouldLockAfterBackground,
} from "../services/sessionLockGuard";

describe("sessionLockGuard", () => {
  beforeEach(() => {
    __resetSessionLockGuardForTests();
  });

  it("does not lock before the 5-minute grace window expires", () => {
    const startMs = 1_000_000;
    expect(
      shouldLockAfterBackground(startMs, startMs + BIOMETRIC_LOCK_GRACE_MS - 1, true, false),
    ).toBe(false);
    expect(
      shouldLockAfterBackground(startMs, startMs + BIOMETRIC_LOCK_GRACE_MS, true, false),
    ).toBe(true);
  });

  it("never locks when biometric is disabled, suspended, or background timestamp is null", () => {
    const startMs = 1_000_000;
    const farLater = startMs + BIOMETRIC_LOCK_GRACE_MS * 2;
    expect(shouldLockAfterBackground(startMs, farLater, false, false)).toBe(false);
    expect(shouldLockAfterBackground(startMs, farLater, true, true)).toBe(false);
    expect(shouldLockAfterBackground(null, farLater, true, false)).toBe(false);
  });

  it("suspends lock during async picker activity and even after failure", async () => {
    expect(isBackgroundLockSuspended()).toBe(false);

    await runWithBackgroundLockSuspended(async () => {
      expect(isBackgroundLockSuspended()).toBe(true);
    });

    expect(isBackgroundLockSuspended()).toBe(true);

    __resetSessionLockGuardForTests();
    await expect(
      runWithBackgroundLockSuspended(async () => {
        expect(isBackgroundLockSuspended()).toBe(true);
        throw new Error("picker cancelled");
      }),
    ).rejects.toThrow("picker cancelled");

    expect(isBackgroundLockSuspended(Date.now() + 5000)).toBe(false);
  });
});
