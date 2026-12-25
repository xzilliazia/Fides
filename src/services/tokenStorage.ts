import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const TOKEN_STORAGE_KEY = "fides.auth.tokens";
const BIOMETRIC_SESSION_KEY = "fides.auth.biometric-session";
const BIOMETRIC_LOGIN_KEY = "fides.auth.biometric-login";

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
};

function ensureNativePlatform() {
  if (Platform.OS === "web") {
    throw new Error("Secure token storage is available on iOS and Android only.");
  }
}

/** Parses and validates a JSON-serialized token pair from SecureStore. */
function parseStoredTokens(raw: string): StoredTokens {
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as Record<string, unknown>).accessToken !== "string" ||
    typeof (parsed as Record<string, unknown>).refreshToken !== "string"
  ) {
    throw new Error("Stored token data is invalid. Wipe it and try again.");
  }

  return parsed as StoredTokens;
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  ensureNativePlatform();
  await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

export async function loadTokens(): Promise<StoredTokens | null> {
  ensureNativePlatform();
  const value = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  if (!value) return null;
  return parseStoredTokens(value);
}

export async function wipeTokens(): Promise<void> {
  ensureNativePlatform();
  await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
}

/** Stores Supabase session tokens dedicated to biometric login, isolated from /token-storage. */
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


// const ExpoSecureStoreTokenStorage = {
//   saveTokens,
//   loadTokens,
//   wipeTokens,
// };
