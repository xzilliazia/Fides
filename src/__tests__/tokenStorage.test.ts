import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { hasPersistedSupabaseSession } from "../services/supabase";
import * as tokenStorage from "../services/tokenStorage";

const mockStore = new Map<string, string>();

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStore.delete(key);
  }),
}));

describe("tokenStorage and session security snapshot", () => {
  const originalOS = Platform.OS;
  const originalSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const originalLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;

  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    process.env.EXPO_PUBLIC_SUPABASE_URL = "https://fidesdemo.supabase.co";
  });

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    process.env.EXPO_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: originalLocalStorage,
    });
  });

  it("does not export legacy manual demo token functions", () => {
    const exported = tokenStorage as Record<string, unknown>;
    expect(exported.saveTokens).toBeUndefined();
    expect(exported.loadTokens).toBeUndefined();
    expect(exported.wipeTokens).toBeUndefined();
  });

  it("wipes legacy fides.auth.tokens on native and skips on web", async () => {
    mockStore.set("fides.auth.tokens", "{\"accessToken\":\"old\",\"refreshToken\":\"old\"}");
    await tokenStorage.wipeLegacyDemoTokens();
    expect(mockStore.has("fides.auth.tokens")).toBe(false);

    mockStore.set("fides.auth.tokens", "still-here");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    await tokenStorage.wipeLegacyDemoTokens();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(mockStore.has("fides.auth.tokens")).toBe(true);
  });

  it("saves, loads, validates, and wipes biometric session tokens on native", async () => {
    await tokenStorage.saveBiometricSession({
      accessToken: "jwt-access-secret",
      refreshToken: "jwt-refresh-secret",
    });

    await expect(tokenStorage.loadBiometricSession()).resolves.toEqual({
      accessToken: "jwt-access-secret",
      refreshToken: "jwt-refresh-secret",
    });

    mockStore.set("fides.auth.biometric-session", "{bad-json");
    await expect(tokenStorage.loadBiometricSession()).resolves.toBeNull();
    expect(mockStore.has("fides.auth.biometric-session")).toBe(false);

    await tokenStorage.saveBiometricSession({
      accessToken: "jwt-access-secret",
      refreshToken: "jwt-refresh-secret",
    });
    await tokenStorage.wipeBiometricSession();
    expect(mockStore.has("fides.auth.biometric-session")).toBe(false);
  });

  it("throws on web for native-only biometric storage helpers", async () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });

    await expect(
      tokenStorage.saveBiometricSession({ accessToken: "a", refreshToken: "b" }),
    ).rejects.toThrow("Secure token storage is available on iOS and Android only.");
    await expect(tokenStorage.loadBiometricSession()).rejects.toThrow(
      "Secure token storage is available on iOS and Android only.",
    );
    await expect(tokenStorage.wipeBiometricSession()).rejects.toThrow(
      "Secure token storage is available on iOS and Android only.",
    );
    await expect(tokenStorage.getBiometricLoginEnabled()).rejects.toThrow(
      "Secure token storage is available on iOS and Android only.",
    );
    await expect(tokenStorage.setBiometricLoginEnabled(true)).rejects.toThrow(
      "Secure token storage is available on iOS and Android only.",
    );
  });

  it("builds SessionSecuritySnapshot from chunked SecureStore without leaking raw JWTs", async () => {
    mockStore.set("fides.auth.tokens", "legacy-demo-secret");
    mockStore.set("sb-fidesdemo-auth-token.count", "2");
    mockStore.set("sb-fidesdemo-auth-token.chunk.0", "{\"access_token\":\"raw-jwt-1\",");
    mockStore.set("sb-fidesdemo-auth-token.chunk.1", "\"refresh_token\":\"raw-refresh-1\"}");
    await tokenStorage.saveBiometricSession({
      accessToken: "raw-bio-jwt",
      refreshToken: "raw-bio-refresh",
    });
    await tokenStorage.setBiometricLoginEnabled(true);

    const snapshot = await tokenStorage.getSessionSecuritySnapshot();

    expect(snapshot).toEqual({
      hasPersistedSession: true,
      hasBiometricSession: true,
      biometricLoginEnabled: true,
    });
    expect(mockStore.has("fides.auth.tokens")).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain("raw-jwt-1");
    expect(JSON.stringify(snapshot)).not.toContain("raw-bio-jwt");
  });

  it("detects web localStorage Supabase session in SessionSecuritySnapshot", async () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: jest.fn((key: string) =>
          key === "sb-fidesdemo-auth-token" ? "{\"access_token\":\"web-secret\"}" : null,
        ),
      },
    });

    const snapshot = await tokenStorage.getSessionSecuritySnapshot();

    expect(snapshot).toEqual({
      hasPersistedSession: true,
      hasBiometricSession: false,
      biometricLoginEnabled: false,
    });
    expect(JSON.stringify(snapshot)).not.toContain("web-secret");
  });

  it("rejects and cleans up empty or whitespace-only stored biometric tokens", async () => {
    mockStore.set(
      "fides.auth.biometric-session",
      JSON.stringify({ accessToken: "", refreshToken: "" }),
    );
    await expect(tokenStorage.loadBiometricSession()).resolves.toBeNull();
    expect(mockStore.has("fides.auth.biometric-session")).toBe(false);

    mockStore.set(
      "fides.auth.biometric-session",
      JSON.stringify({ accessToken: "valid-access", refreshToken: "   " }),
    );
    await expect(tokenStorage.loadBiometricSession()).resolves.toBeNull();
    expect(mockStore.has("fides.auth.biometric-session")).toBe(false);
  });

  it("short-circuits oversized SecureStore chunk counts above MAX_SECURE_STORE_CHUNKS", async () => {
    mockStore.set("sb-fidesdemo-auth-token.count", "129");
    mockStore.set("sb-fidesdemo-auth-token.chunk.0", "{\"access_token\":\"x\"}");

    await expect(hasPersistedSupabaseSession()).resolves.toBe(false);
    expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(1);
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith("sb-fidesdemo-auth-token.count");
  });
});
