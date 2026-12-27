import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { authenticateLocally, isBiometricAvailable } from "../services/localAuthentication";
import {
  isBackgroundLockSuspended,
  shouldLockAfterBackground,
} from "../services/sessionLockGuard";
import { getSupabaseClient } from "../services/supabase";
import {
  getBiometricLoginEnabled,
  loadBiometricSession,
  saveBiometricSession,
  setBiometricLoginEnabled as storeBiometricLoginEnabled,
  wipeBiometricSession,
  wipeLegacyDemoTokens,
} from "../services/tokenStorage";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  locked: boolean;
  biometricAvailable: boolean;
  biometricLoginEnabled: boolean;
  biometricSessionStored: boolean;
  loading: boolean;
  configError: string | null;
  signUp: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithBiometric: () => Promise<void>;
  unlockWithBiometric: () => Promise<void>;
  lockSession: () => void;
  hasStoredSession: () => Promise<boolean>;
  setBiometricLoginEnabled: (enabled: boolean) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLoginEnabled, setBiometricLoginEnabledState] = useState(false);
  const [biometricSessionStored, setBiometricSessionStored] = useState(false);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  // Keeps the latest biometric preference accessible inside auth event callbacks.
  const biometricEnabledRef = useRef(false);
  // Prevents onAuthStateChange from clearing loading before initial biometric lock state is resolved.
  const bootstrappedRef = useRef(false);
  // Tracks when the app entered background so biometric lock only triggers after the grace window.
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    biometricEnabledRef.current = biometricLoginEnabled;
  }, [biometricLoginEnabled]);

  useEffect(() => {
    let active = true;
    let client;

    try {
      client = getSupabaseClient();
    } catch (error) {
      queueMicrotask(() => {
        if (!active) return;
        setConfigError(error instanceof Error ? error.message : "Supabase is not configured.");
        setLoading(false);
      });
      return () => { active = false; };
    }

    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "INITIAL_SESSION" || !bootstrappedRef.current) return;
      if (active) {
        setSession(nextSession);
        if (!nextSession) {
          setLocked(false);
        }
        setLoading(false);
      }
      if (nextSession && Platform.OS !== "web" && biometricEnabledRef.current) {
        void saveBiometricSession({
          accessToken: nextSession.access_token,
          refreshToken: nextSession.refresh_token,
        })
          .then(() => {
            if (active) setBiometricSessionStored(true);
          })
          .catch((error: unknown) => {
            console.error("Could not refresh the stored biometric session.", error);
          });
      }
    });

    void (async () => {
      await wipeLegacyDemoTokens();

      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (error) setConfigError(error.message);

      let biometricEnabled = false;
      let hardwareAvailable = false;
      let hasStoredBioSession = false;

      if (Platform.OS !== "web") {
        const [hardwareResult, enabledResult, bioSessionResult] = await Promise.allSettled([
          isBiometricAvailable(),
          getBiometricLoginEnabled(),
          loadBiometricSession(),
        ]);

        if (hardwareResult.status === "fulfilled") {
          hardwareAvailable = hardwareResult.value;
        }
        if (enabledResult.status === "fulfilled") {
          biometricEnabled = enabledResult.value;
        } else {
          setConfigError(
            enabledResult.reason instanceof Error
              ? enabledResult.reason.message
              : "Could not read biometric preference.",
          );
        }
        if (bioSessionResult.status === "fulfilled") {
          hasStoredBioSession = Boolean(bioSessionResult.value);
        }
      }

      if (!active) return;
      biometricEnabledRef.current = biometricEnabled;
      setBiometricAvailable(hardwareAvailable);
      setBiometricLoginEnabledState(biometricEnabled);
      setBiometricSessionStored(hasStoredBioSession);
      setSession(data.session);
      setLocked(!!data.session && biometricEnabled);

      if (data.session && biometricEnabled && Platform.OS !== "web") {
        try {
          await saveBiometricSession({
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
          });
          if (active) setBiometricSessionStored(true);
        } catch (reason: unknown) {
          console.error("Could not refresh the stored biometric session.", reason);
        }
      }

      if (active) {
        bootstrappedRef.current = true;
        setLoading(false);
      }
    })().catch((error: unknown) => {
      if (!active) return;
      bootstrappedRef.current = true;
      setConfigError(error instanceof Error ? error.message : "Could not restore the session.");
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;

    let active = true;
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void isBiometricAvailable()
          .then((available) => {
            if (active) setBiometricAvailable(available);
          })
          .catch(() => {
            if (active) setBiometricAvailable(false);
          });
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!session || Platform.OS === "web") return;

    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (previousState !== "background" && nextState === "background") {
        // Ignore transitions triggered by external pickers or print dialogs.
        backgroundedAtRef.current = isBackgroundLockSuspended() ? null : Date.now();
      } else if (nextState === "active") {
        const shouldLock = shouldLockAfterBackground(
          backgroundedAtRef.current,
          Date.now(),
          biometricLoginEnabled,
          isBackgroundLockSuspended(),
        );
        backgroundedAtRef.current = null;
        if (shouldLock) {
          setLocked(true);
        }
      }
      previousState = nextState;
    });

    return () => subscription.remove();
  }, [session, biometricLoginEnabled]);

  const value = useMemo<AuthContextValue>(() => {
    const authenticateAndUnlockSession = async (promptMessage: string) => {
      if (Platform.OS === "web") {
        throw new Error("Autentikasi biometrik hanya tersedia di iOS dan Android.");
      }

      if (session) {
        await authenticateLocally(promptMessage);
        if (biometricEnabledRef.current) {
          await saveBiometricSession({
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
          });
          setBiometricSessionStored(true);
        }
        setLocked(false);
        return;
      }

      const tokens = await loadBiometricSession();
      if (!tokens) {
        throw new Error("Belum ada sesi biometrik tersimpan. Masuk dengan email dan kata sandi.");
      }

      await authenticateLocally(promptMessage);
      const { data, error } = await getSupabaseClient().auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
      if (error || !data.session) {
        await Promise.all([wipeBiometricSession(), storeBiometricLoginEnabled(false)]);
        biometricEnabledRef.current = false;
        setBiometricLoginEnabledState(false);
        setBiometricSessionStored(false);
        throw new Error("Sesi biometrik sudah kedaluwarsa. Masuk kembali dengan email dan kata sandi.");
      }

      await saveBiometricSession({
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
      setSession(data.session);
      setBiometricSessionStored(true);
      setLocked(false);
    };

    return {
      session,
      user: session?.user ?? null,
      locked,
      biometricAvailable,
      biometricLoginEnabled,
      biometricSessionStored,
      loading,
      configError,
      signUp: async (fullName, email, password) => {
        const { data, error } = await getSupabaseClient().auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });
        if (error) throw error;
        if (data.session) {
          setSession(data.session);
          setLocked(false);
          if (biometricEnabledRef.current && Platform.OS !== "web") {
            await saveBiometricSession({
              accessToken: data.session.access_token,
              refreshToken: data.session.refresh_token,
            });
            setBiometricSessionStored(true);
          }
        }
        return { needsEmailConfirmation: !data.session };
      },
      signIn: async (email, password) => {
        const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.session) {
          setSession(data.session);
        }
        setLocked(false);
        if (biometricEnabledRef.current && data.session && Platform.OS !== "web") {
          await saveBiometricSession({
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
          });
          setBiometricSessionStored(true);
        }
      },
      hasStoredSession: async () => {
        if (Platform.OS === "web") return false;
        try {
          const [tokens, hardwareAvailable, enabled] = await Promise.all([
            loadBiometricSession(),
            isBiometricAvailable(),
            getBiometricLoginEnabled(),
          ]);
          return !!tokens && hardwareAvailable && enabled;
        } catch {
          return false;
        }
      },
      signInWithBiometric: () => authenticateAndUnlockSession("Masuk ke Fides"),
      unlockWithBiometric: () => authenticateAndUnlockSession("Buka sesi Fides"),
      lockSession: () => {
        if (!session) return;
        if (Platform.OS !== "web" && biometricEnabledRef.current) {
          void saveBiometricSession({
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
          })
            .then(() => setBiometricSessionStored(true))
            .catch((reason: unknown) => {
              console.error("Could not sync biometric session before locking.", reason);
            });
        }
        setLocked(true);
      },
      setBiometricLoginEnabled: async (enabled) => {
        if (Platform.OS === "web") {
          throw new Error("Login biometrik hanya tersedia di iOS dan Android.");
        }
        if (!enabled) {
          await Promise.all([storeBiometricLoginEnabled(false), wipeBiometricSession()]);
          biometricEnabledRef.current = false;
          setBiometricLoginEnabledState(false);
          setBiometricSessionStored(false);
          return;
        }
        const available = await isBiometricAvailable();
        setBiometricAvailable(available);
        if (!available) {
          throw new Error("Aktifkan sidik jari atau Face ID di pengaturan perangkat terlebih dahulu.");
        }
        const tokens = session
          ? { accessToken: session.access_token, refreshToken: session.refresh_token }
          : await loadBiometricSession();
        if (!tokens) {
          throw new Error("Masuk ulang dengan kata sandi sebelum mengaktifkan biometrik.");
        }
        await authenticateLocally("Aktifkan login biometrik Fides");
        await saveBiometricSession(tokens);
        await storeBiometricLoginEnabled(true);
        biometricEnabledRef.current = true;
        setBiometricLoginEnabledState(true);
        setBiometricSessionStored(true);
      },
      signOut: async () => {
        const { error } = await getSupabaseClient().auth.signOut({ scope: "local" });
        if (error) throw error;

        try {
          await wipeLegacyDemoTokens();
          if (Platform.OS !== "web") {
            await wipeBiometricSession();
            setBiometricSessionStored(false);
          }
        } finally {
          setSession(null);
          setLocked(false);
        }
      },
    };
  }, [session, locked, biometricAvailable, biometricLoginEnabled, biometricSessionStored, loading, configError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
