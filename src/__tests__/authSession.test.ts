import { act, render, waitFor } from "@testing-library/react-native";
import type { Session } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { createElement, useEffect } from "react";
import { AppState, type AppStateStatus, Platform } from "react-native";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { authenticateLocally, isBiometricAvailable } from "../services/localAuthentication";
import { getSupabaseClient } from "../services/supabase";

const mockSecureStore = new Map<string, string>();

const mockGetSession = jest.fn();
const mockSetSession = jest.fn();
const mockSignOut = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockSignUp = jest.fn();
const mockUnsubscribe = jest.fn();
const mockOnAuthStateChange = jest.fn(() => ({
  data: { subscription: { unsubscribe: mockUnsubscribe } },
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

jest.mock("../services/localAuthentication", () => ({
  isBiometricAvailable: jest.fn().mockResolvedValue(true),
  authenticateLocally: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(() => ({
    auth: {
      getSession: mockGetSession,
      setSession: mockSetSession,
      signOut: mockSignOut,
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      onAuthStateChange: mockOnAuthStateChange,
    },
  })),
  hasPersistedSupabaseSession: jest.fn().mockResolvedValue(false),
}));

function makeSession(overrides?: Partial<Session>): Session {
  return {
    access_token: "access-token-123",
    refresh_token: "refresh-token-123",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: "user-1",
      email: "mhs@kampus.ac.id",
      app_metadata: {},
      user_metadata: { full_name: "Mahasiswa Lab" },
      aud: "authenticated",
      created_at: "2026-01-01T00:00:00Z",
    },
    ...overrides,
  } as Session;
}

describe("AuthContext session security", () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockSecureStore.clear();
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    jest.mocked(isBiometricAvailable).mockResolvedValue(true);
    jest.mocked(authenticateLocally).mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue({ error: null });
  });

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
  });

  async function renderWithAuth() {
    let latestAuth: ReturnType<typeof useAuth> | null = null;
    function Consumer() {
      const auth = useAuth();
      useEffect(() => {
        latestAuth = auth;
      }, [auth]);
      return null;
    }

    await render(createElement(AuthProvider, null, createElement(Consumer)));

    const getAuth = () => {
      if (!latestAuth) throw new Error("Auth context not ready");
      return latestAuth;
    };

    return { getAuth };
  }

  it("separates lockSession from real signOut even when biometricLoginEnabled is true", async () => {
    const activeSession = makeSession();
    mockSecureStore.set("fides.auth.biometric-login", "true");
    mockSecureStore.set("fides.auth.tokens", "legacy-demo-value");
    mockGetSession.mockResolvedValue({ data: { session: activeSession }, error: null });

    const { getAuth } = await renderWithAuth();

    await waitFor(() => {
      expect(getAuth().loading).toBe(false);
    });

    expect(getAuth().session?.user.id).toBe("user-1");
    expect(getAuth().user?.email).toBe("mhs@kampus.ac.id");
    expect(getAuth().locked).toBe(true);
    expect(getAuth().biometricAvailable).toBe(true);
    expect(getAuth().biometricLoginEnabled).toBe(true);
    expect(getAuth().biometricSessionStored).toBe(true);
    expect(mockSecureStore.has("fides.auth.tokens")).toBe(false);

    // Unlock an already-loaded locked session without unsafe setSession call.
    await act(async () => {
      await getAuth().unlockWithBiometric();
    });
    expect(authenticateLocally).toHaveBeenCalledWith("Buka sesi Fides");
    expect(mockSetSession).not.toHaveBeenCalled();
    expect(getAuth().locked).toBe(false);

    // Explicit lock keeps the Supabase and biometric session intact.
    await act(async () => {
      getAuth().lockSession();
    });
    expect(getAuth().locked).toBe(true);
    expect(getAuth().session).not.toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();

    // Real signOut revokes the local Supabase session and wipes biometric + legacy tokens.
    mockSecureStore.set("fides.auth.tokens", "reappeared-legacy");
    await act(async () => {
      await getAuth().signOut();
    });

    expect(getSupabaseClient().auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("fides.auth.biometric-session");
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("fides.auth.tokens");
    expect(getAuth().session).toBeNull();
    expect(getAuth().user).toBeNull();
    expect(getAuth().locked).toBe(false);
    expect(getAuth().biometricSessionStored).toBe(false);
  });

  it("toggles biometric protection and supports cold biometric signIn", async () => {
    const activeSession = makeSession();
    mockGetSession.mockResolvedValue({ data: { session: activeSession }, error: null });

    const { getAuth } = await renderWithAuth();

    await waitFor(() => {
      expect(getAuth().loading).toBe(false);
    });
    expect(getAuth().biometricLoginEnabled).toBe(false);
    expect(getAuth().locked).toBe(false);

    await act(async () => {
      await getAuth().setBiometricLoginEnabled(true);
    });
    expect(authenticateLocally).toHaveBeenCalledWith("Aktifkan login biometrik Fides");
    expect(getAuth().biometricLoginEnabled).toBe(true);
    expect(getAuth().biometricSessionStored).toBe(true);

    await act(async () => {
      await getAuth().setBiometricLoginEnabled(false);
    });
    expect(getAuth().biometricLoginEnabled).toBe(false);
    expect(getAuth().biometricSessionStored).toBe(false);
    expect(mockSecureStore.has("fides.auth.biometric-session")).toBe(false);

    // Cold signOut clears in-memory session; then seed biometric session for cold signInWithBiometric.
    await act(async () => {
      await getAuth().signOut();
    });
    mockSecureStore.set(
      "fides.auth.biometric-session",
      JSON.stringify({ accessToken: "cold-access", refreshToken: "cold-refresh" }),
    );
    const refreshedSession = makeSession({ access_token: "fresh-access" });
    mockSetSession.mockResolvedValueOnce({ data: { session: refreshedSession }, error: null });

    await act(async () => {
      await getAuth().signInWithBiometric();
    });

    expect(mockSetSession).toHaveBeenCalledWith({
      access_token: "cold-access",
      refresh_token: "cold-refresh",
    });
    expect(getAuth().session?.access_token).toBe("fresh-access");
    expect(getAuth().locked).toBe(false);
    expect(getAuth().biometricSessionStored).toBe(true);
  });

  it("ignores transient inactive AppState and auto-locks on iOS inactive-to-background transition", async () => {
    const originalCurrentState = AppState.currentState;
    const originalAddEventListener = AppState.addEventListener;
    const activeListeners = new Set<(state: AppStateStatus) => void>();
    AppState.addEventListener = jest.fn((event, listener) => {
      const callback = listener as (state: AppStateStatus) => void;
      if (event === "change") {
        activeListeners.add(callback);
      }
      return {
        remove: jest.fn(() => {
          activeListeners.delete(callback);
        }),
      } as unknown as ReturnType<typeof AppState.addEventListener>;
    });

    Object.defineProperty(AppState, "currentState", {
      configurable: true,
      writable: true,
      value: "active",
    });

    try {
      const activeSession = makeSession();
      mockSecureStore.set("fides.auth.biometric-login", "true");
      mockGetSession.mockResolvedValue({ data: { session: activeSession }, error: null });

      const { getAuth } = await renderWithAuth();

      await waitFor(() => {
        expect(getAuth().loading).toBe(false);
      });

      await act(async () => {
        await getAuth().unlockWithBiometric();
      });
      expect(getAuth().locked).toBe(false);
      expect(activeListeners.size).toBeGreaterThan(0);

      // Transient system prompt ("active" -> "inactive" -> "active") must NOT lock.
      await act(async () => {
        for (const listener of activeListeners) listener("inactive");
      });
      expect(getAuth().locked).toBe(false);

      await act(async () => {
        for (const listener of activeListeners) listener("active");
      });
      expect(getAuth().locked).toBe(false);

      // Entering background does NOT lock immediately within the 5-minute grace window.
      const dateNowSpy = jest.spyOn(Date, "now");
      const baseTime = 1_700_000_000_000;
      dateNowSpy.mockReturnValue(baseTime);

      await act(async () => {
        for (const listener of activeListeners) listener("inactive");
      });
      expect(getAuth().locked).toBe(false);

      await act(async () => {
        for (const listener of activeListeners) listener("background");
      });
      expect(getAuth().locked).toBe(false);

      // Returning after 2 minutes stays unlocked.
      dateNowSpy.mockReturnValue(baseTime + 2 * 60 * 1000);
      await act(async () => {
        for (const listener of activeListeners) listener("active");
      });
      expect(getAuth().locked).toBe(false);

      // Returning after 5+ minutes in background locks the session.
      dateNowSpy.mockReturnValue(baseTime + 3 * 60 * 1000);
      await act(async () => {
        for (const listener of activeListeners) listener("background");
      });
      dateNowSpy.mockReturnValue(baseTime + 9 * 60 * 1000);
      await act(async () => {
        for (const listener of activeListeners) listener("active");
      });
      expect(getAuth().locked).toBe(true);
      dateNowSpy.mockRestore();
    } finally {
      AppState.addEventListener = originalAddEventListener;
      Object.defineProperty(AppState, "currentState", {
        configurable: true,
        writable: true,
        value: originalCurrentState,
      });
    }
  });

  it("preserves biometric session and active state when auth.signOut fails", async () => {
    const activeSession = makeSession();
    mockSecureStore.set("fides.auth.biometric-login", "true");
    mockGetSession.mockResolvedValue({ data: { session: activeSession }, error: null });

    const { getAuth } = await renderWithAuth();

    await waitFor(() => {
      expect(getAuth().loading).toBe(false);
    });
    expect(getAuth().biometricSessionStored).toBe(true);
    expect(mockSecureStore.has("fides.auth.biometric-session")).toBe(true);

    mockSignOut.mockResolvedValueOnce({ error: new Error("Local signOut failed") });

    let caughtError: unknown;
    await act(async () => {
      try {
        await getAuth().signOut();
      } catch (error) {
        caughtError = error;
      }
    });

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toBe("Local signOut failed");
    expect(getAuth().session).not.toBeNull();
    expect(getAuth().biometricSessionStored).toBe(true);
    expect(mockSecureStore.has("fides.auth.biometric-session")).toBe(true);
  });
});
