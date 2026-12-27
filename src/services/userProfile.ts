import type { Session } from "@supabase/supabase-js";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { runWithBackgroundLockSuspended } from "./sessionLockGuard";
import { getSupabaseClient } from "./supabase";

const AVATAR_BUCKET = "avatars";
// shortcut: cooldown disabled for testing, restore to 30 for production
export const AVATAR_COOLDOWN_DAYS = 0;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const AVATAR_IMAGE_QUALITY = 0.8;
const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export type AvatarCooldownStatus = {
  canChange: boolean;
  daysRemaining: number;
};

/** Returns the user's identity name from metadata, falling back to email prefix. */
export function getUserDisplayName(session: Session | null): string {
  const metadataName = [
    session?.user.user_metadata?.full_name,
    session?.user.user_metadata?.name,
  ].find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
  if (metadataName) return metadataName.trim();

  const emailName = session?.user.email?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
  return emailName || "Pengguna";
}

/** Returns the user's uploaded profile avatar URL, if present. */
export function getUserAvatarUrl(session: Session | null): string | null {
  const avatarUrl = session?.user.user_metadata?.avatar_url;
  return typeof avatarUrl === "string" && avatarUrl.trim().length > 0
    ? avatarUrl
    : null;
}

/** Calculates whether the user can change their profile avatar under the configured cooldown. */
export function getAvatarCooldownStatus(session: Session | null): AvatarCooldownStatus {
  if (AVATAR_COOLDOWN_DAYS <= 0) {
    return { canChange: true, daysRemaining: 0 };
  }

  const rawTimestamp = session?.user.user_metadata?.avatar_updated_at;
  if (typeof rawTimestamp !== "string") {
    return { canChange: true, daysRemaining: 0 };
  }

  const updatedAtMs = Date.parse(rawTimestamp);
  if (!Number.isFinite(updatedAtMs)) {
    return { canChange: true, daysRemaining: 0 };
  }

  const cooldownMs = AVATAR_COOLDOWN_DAYS * MS_PER_DAY;
  const remainingMs = cooldownMs - (Date.now() - updatedAtMs);
  if (remainingMs <= 0) {
    return { canChange: true, daysRemaining: 0 };
  }

  return {
    canChange: false,
    daysRemaining: Math.ceil(remainingMs / MS_PER_DAY),
  };
}

function resolveImageExtension(mimeType: string | undefined): "png" | "webp" | "jpeg" {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpeg";
}

/** Decodes a base64 string into bytes without relying on global atob on Hermes. */
export function decodeBase64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  const paddingLength = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
  const outputLength = Math.floor((cleaned.length * 3) / 4) - paddingLength;
  const bytes = new Uint8Array(outputLength);
  let byteIndex = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const a = BASE64_CHARS.indexOf(cleaned[i]);
    const b = BASE64_CHARS.indexOf(cleaned[i + 1]);
    const c = BASE64_CHARS.indexOf(cleaned[i + 2]);
    const d = BASE64_CHARS.indexOf(cleaned[i + 3]);

    const triplet = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
    if (byteIndex < outputLength) bytes[byteIndex++] = (triplet >> 16) & 0xff;
    if (byteIndex < outputLength) bytes[byteIndex++] = (triplet >> 8) & 0xff;
    if (byteIndex < outputLength) bytes[byteIndex++] = triplet & 0xff;
  }

  return bytes;
}

/** Picks a square-cropped avatar image, uploads it to Supabase Storage, and records the timestamp. */
export async function pickAndUploadProfileAvatar(userId: string): Promise<string | null> {
  if (Platform.OS !== "web") {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error("Izin galeri ditolak. Aktifkan izin foto di pengaturan perangkat.");
    }
  }

  const result = await runWithBackgroundLockSuspended(() =>
    ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: AVATAR_IMAGE_QUALITY,
      base64: true,
      exif: false,
    }),
  );

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const extension = resolveImageExtension(asset.mimeType);
  const contentType = asset.mimeType ?? `image/${extension}`;
  const filePath = `${userId}/avatar.${extension}`;
  let fileBytes: Uint8Array;
  if (asset.base64) {
    fileBytes = decodeBase64ToBytes(asset.base64);
  } else {
    const response = await fetch(asset.uri);
    const buffer = await response.arrayBuffer();
    fileBytes = new Uint8Array(buffer);
  }

  if (fileBytes.byteLength === 0) {
    throw new Error("File gambar kosong. Pilih foto lain.");
  }

  const client = getSupabaseClient();
  const { error: uploadError } = await client.storage
    .from(AVATAR_BUCKET)
    .upload(filePath, fileBytes, { contentType, upsert: true });
  if (uploadError) throw uploadError;

  const { data: publicUrlData } = client.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(filePath);
  const versionedUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;

  const { error: updateError } = await client.auth.updateUser({
    data: {
      avatar_url: versionedUrl,
      avatar_updated_at: new Date().toISOString(),
    },
  });
  if (updateError) throw updateError;

  return versionedUrl;
}
