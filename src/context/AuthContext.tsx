import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { authenticateLocally, isBiometricAvailable } from "../services/localAuthentication";
import { getSupabaseClient } from "../services/supabase";
import {
  getBiometricLoginEnabled,
  loadBiometricSession,
  saveBiometricSession,
  setBiometricLoginEnabled as storeBiometricLoginEnabled,
  wipeBiometricSession,
} from "../services/tokenStorage";

type AuthContextValue = {
  session: Session | null;
  locked: boolean;
  biometricLoginEnabled: boolean;
  loading: boolean;
  configError: string | null;
  signUp: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithBiometric: () => Promise<void>;
  hasStoredSession: () => Promise<boolean>;
  setBiometricLoginEnabled: (enabled: boolean) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState(false);
  const [biometricLoginEnabled, setBiometricLoginEnabledState] = useState(false);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  // Keeps the latest biometric preference accessible inside auth event callbacks.
  const biometricEnabledRef = useRef(false);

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
      if (event === "INITIAL_SESSION") return;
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
        }).catch((error: unknown) => {
          console.error("Could not refresh the stored biometric session.", error);
        });
      }
    });

    void (async () => {
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (error) setConfigError(error.message);

      let biometricEnabled = false;
      if (Platform.OS !== "web") {
        try {
          biometricEnabled = await getBiometricLoginEnabled();
        } catch (reason) {
          setConfigError(
            reason instanceof Error ? reason.message : "Could not read biometric preference.",
          );
        }
      }

      if (!active) return;
      biometricEnabledRef.current = biometricEnabled;
      setSession(data.session);
      setBiometricLoginEnabledState(biometricEnabled);
      setLocked(!!data.session && biometricEnabled);
      setLoading(false);
      if (data.session && biometricEnabled && Platform.OS !== "web") {
        void saveBiometricSession({
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        }).catch((reason: unknown) => {
          console.error("Could not refresh the stored biometric session.", reason);
        });
      }
    })().catch((error: unknown) => {
      if (!active) return;
      setConfigError(error instanceof Error ? error.message : "Could not restore the session.");
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session || Platform.OS === "web") return;

    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener("change", (nextState) => {
      // Lock only when fully backgrounded; "inactive" fires during system biometric prompts.
      if (previousState === "active" && nextState === "background" && biometricLoginEnabled) {
        setLocked(true);
      }
      previousState = nextState;
    });

    return () => subscription.remove();
  }, [session, biometricLoginEnabled]);

  const value = useMemo<AuthContextValue>(() => ({
    session,
    locked,
    biometricLoginEnabled,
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
        setLocked(false);
        if (biometricEnabledRef.current && Platform.OS !== "web") {
          await saveBiometricSession({
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
          });
        }
      }
      return { needsEmailConfirmation: !data.session };
    },
    signIn: async (email, password) => {
      const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
      if (error) throw error;
      setLocked(false);
      if (biometricEnabledRef.current && data.session && Platform.OS !== "web") {
        await saveBiometricSession({
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        });
      }
    },
    hasStoredSession: async () => {
      if (Platform.OS === "web") return false;
      try {
        const [tokens, biometricAvailable, enabled] = await Promise.all([
          loadBiometricSession(),
          isBiometricAvailable(),
          getBiometricLoginEnabled(),
        ]);
        return !!tokens && biometricAvailable && enabled;
      } catch {
        return false;
      }
    },
    signInWithBiometric: async () => {
      if (Platform.OS === "web") {
        throw new Error("Autentikasi biometrik hanya tersedia di iOS dan Android.");
      }
      const tokens = await loadBiometricSession();
      if (!tokens) {
        throw new Error("Belum ada sesi biometrik tersimpan. Masuk dengan email dan kata sandi.");
      }
      await authenticateLocally("Masuk ke Fides");
      const { data, error } = await getSupabaseClient().auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
      if (error || !data.session) {
        await Promise.all([wipeBiometricSession(), storeBiometricLoginEnabled(false)]);
        biometricEnabledRef.current = false;
        setBiometricLoginEnabledState(false);
        throw new Error("Sesi biometrik sudah kedaluwarsa. Masuk kembali dengan email dan kata sandi.");
      }
      await saveBiometricSession({
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
      setSession(data.session);
      setLocked(false);
    },
    setBiometricLoginEnabled: async (enabled) => {
      if (Platform.OS === "web") {
        throw new Error("Login biometrik hanya tersedia di iOS dan Android.");
      }
      if (!enabled) {
        await Promise.all([storeBiometricLoginEnabled(false), wipeBiometricSession()]);
        biometricEnabledRef.current = false;
        setBiometricLoginEnabledState(false);
        return;
      }
      if (!(await isBiometricAvailable())) {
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
    },
    signOut: async () => {
      if (Platform.OS !== "web" && biometricEnabledRef.current) {
        if (session) {
          await saveBiometricSession({
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
          });
        }
        // Keep the server session alive when biometric login is enabled; locking blocks protected routes.
        setLocked(true);
        return;
      }

      const { error } = await getSupabaseClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      if (Platform.OS !== "web") {
        await wipeBiometricSession();
      }
      setLocked(false);
    },
  }), [session, locked, biometricLoginEnabled, loading, configError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
