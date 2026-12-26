import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { Database } from "./database.types";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECURE_STORE_CHUNK_SIZE = 1800;
const MAX_SECURE_STORE_CHUNKS = 128;
const KEY_SAFE_REGEX = /[^A-Za-z0-9._-]/g;

let client: SupabaseClient<Database> | undefined;

function sanitizeStorageKey(key: string): string {
  return key.replace(KEY_SAFE_REGEX, "_");
}

function getChunkCountKey(baseKey: string): string {
  return `${baseKey}.count`;
}

function getChunkKey(baseKey: string, index: number): string {
  return `${baseKey}.chunk.${index}`;
}

/** Chunked SecureStore adapter so Supabase sessions persist on native without exceeding the 2 KB limit. */
function createNativeSessionStorage() {
  return {
    async getItem(key: string): Promise<string | null> {
      const baseKey = sanitizeStorageKey(key);
      const countRaw = await SecureStore.getItemAsync(getChunkCountKey(baseKey));
      if (!countRaw) return null;

      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count <= 0 || count > MAX_SECURE_STORE_CHUNKS) return null;

      const chunks = await Promise.all(
        Array.from({ length: count }, (_, index) =>
          SecureStore.getItemAsync(getChunkKey(baseKey, index)),
        ),
      );
      if (chunks.some((chunk) => chunk === null)) return null;
      return chunks.join("");
    },

    async setItem(key: string, value: string): Promise<void> {
      const baseKey = sanitizeStorageKey(key);
      const countKey = getChunkCountKey(baseKey);
      const previousCountRaw = await SecureStore.getItemAsync(countKey);
      const previousCount = previousCountRaw ? Number.parseInt(previousCountRaw, 10) : 0;

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += SECURE_STORE_CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + SECURE_STORE_CHUNK_SIZE));
      }

      await Promise.all(
        chunks.map((chunk, index) =>
          SecureStore.setItemAsync(getChunkKey(baseKey, index), chunk),
        ),
      );
      await SecureStore.setItemAsync(countKey, String(chunks.length));

      const boundedPreviousCount = Number.isFinite(previousCount)
        ? Math.min(previousCount, MAX_SECURE_STORE_CHUNKS)
        : 0;
      if (boundedPreviousCount > chunks.length) {
        await Promise.all(
          Array.from({ length: boundedPreviousCount - chunks.length }, (_, offset) =>
            SecureStore.deleteItemAsync(getChunkKey(baseKey, chunks.length + offset)),
          ),
        );
      }
    },

    async removeItem(key: string): Promise<void> {
      const baseKey = sanitizeStorageKey(key);
      const countKey = getChunkCountKey(baseKey);
      const countRaw = await SecureStore.getItemAsync(countKey);
      const count = countRaw ? Number.parseInt(countRaw, 10) : 0;

      await SecureStore.deleteItemAsync(countKey);
      const boundedCount = Number.isFinite(count)
        ? Math.min(count, MAX_SECURE_STORE_CHUNKS)
        : 0;
      if (boundedCount > 0) {
        await Promise.all(
          Array.from({ length: boundedCount }, (_, index) =>
            SecureStore.deleteItemAsync(getChunkKey(baseKey, index)),
          ),
        );
      }
    },
  };
}

/** Derives the default Supabase JS auth storage key from the configured project URL. */
export function getSupabaseStorageKey(): string | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return null;

  try {
    const projectRef = new URL(url).hostname.split(".")[0];
    return projectRef ? `sb-${projectRef}-auth-token` : null;
  } catch {
    return null;
  }
}

/** Checks whether a persisted Supabase session exists without returning raw token strings. */
export async function hasPersistedSupabaseSession(): Promise<boolean> {
  const storageKey = getSupabaseStorageKey();
  if (!storageKey) return false;

  try {
    if (Platform.OS === "web") {
      const storage = (
        globalThis as { localStorage?: { getItem?: (key: string) => string | null } }
      ).localStorage;
      return Boolean(storage?.getItem?.(storageKey));
    }

    const persistedValue = await createNativeSessionStorage().getItem(storageKey);
    return persistedValue !== null && persistedValue.length > 0;
  } catch {
    return false;
  }
}

/** Creates the persistent Supabase client using SecureStore on native and localStorage on web. */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env, then restart Expo.",
    );
  }

  if (!client) {
    const isWeb = Platform.OS === "web";
    client = createClient<Database>(supabaseUrl, supabasePublishableKey, {
      auth: {
        ...(isWeb ? {} : { storage: createNativeSessionStorage() }),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: isWeb,
      },
    });
  }

  return client;
}
