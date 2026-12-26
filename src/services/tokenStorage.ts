import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { hasPersistedSupabaseSession } from "./supabase";

const LEGACY_DEMO_TOKEN_STORAGE_KEY = "fides.auth.tokens";
const BIOMETRIC_SESSION_KEY = "fides.auth.biometric-session";
const BIOMETRIC_LOGIN_KEY = "fides.auth.biometric-login";

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
};

export type SessionSecuritySnapshot = {
  hasPersistedSession: boolean;
  hasBiometricSession: boolean;
  biometricLoginEnabled: boolean;
};

function ensureNativePlatform() {
  if (Platform.OS === "web") {
    throw new Error("Secure token storage is available on iOS and Android only.");
  }
}

/** Parses and validates a JSON-serialized token pair from SecureStore. */
function parseStoredTokens(raw: string): StoredTokens {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Stored token data is invalid. Wipe it and try again.");
  }

  const record = parsed as Record<string, unknown>;
  if (
    typeof record.accessToken !== "string" ||
    typeof record.refreshToken !== "string" ||
    record.accessToken.trim().length === 0 ||
    record.refreshToken.trim().length === 0
  ) {
    throw new Error("Stored token data is invalid. Wipe it and try again.");
  }

  return {
    accessToken: record.accessToken,
    refreshToken: record.refreshToken,
  };
}

/** Removes any legacy manual demo token entry left by older builds. */
export async function wipeLegacyDemoTokens(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(LEGACY_DEMO_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore cleanup failures so sign-out and status inspection continue safely.
  }
}

/** Stores Supabase session tokens dedicated to biometric login in SecureStore. */
export async function saveBiometricSession(tokens: StoredTokens): Promise<void> {
  ensureNativePlatform();
  await SecureStore.setItemAsync(BIOMETRIC_SESSION_KEY, JSON.stringify(tokens));
}

/** Loads the biometric session token pair, clearing and returning null if corrupt. */
export async function loadBiometricSession(): Promise<StoredTokens | null> {
  ensureNativePlatform();
  const value = await SecureStore.getItemAsync(BIOMETRIC_SESSION_KEY);
  if (!value) return null;

  try {
    return parseStoredTokens(value);
  } catch {
    await SecureStore.deleteItemAsync(BIOMETRIC_SESSION_KEY);
    return null;
  }
}

/** Deletes the saved biometric session token pair. */
export async function wipeBiometricSession(): Promise<void> {
  ensureNativePlatform();
  await SecureStore.deleteItemAsync(BIOMETRIC_SESSION_KEY);
}

export async function getBiometricLoginEnabled(): Promise<boolean> {
  ensureNativePlatform();
  return (await SecureStore.getItemAsync(BIOMETRIC_LOGIN_KEY)) === "true";
}

export async function setBiometricLoginEnabled(enabled: boolean): Promise<void> {
  ensureNativePlatform();
  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC_LOGIN_KEY, "true");
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC_LOGIN_KEY);
  }
}

/** Inspects session persistence and biometric readiness without exposing raw JWT strings. */
export async function getSessionSecuritySnapshot(): Promise<SessionSecuritySnapshot> {
  await wipeLegacyDemoTokens();
  const hasPersistedSession = await hasPersistedSupabaseSession();

  if (Platform.OS === "web") {
    return {
      hasPersistedSession,
      hasBiometricSession: false,
      biometricLoginEnabled: false,
    };
  }

  const [biometricSession, biometricLoginEnabled] = await Promise.all([
    loadBiometricSession(),
    getBiometricLoginEnabled(),
  ]);

  return {
    hasPersistedSession,
    hasBiometricSession: Boolean(biometricSession),
    biometricLoginEnabled,
  };
}
