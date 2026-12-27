import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import type { Href } from "expo-router";
import { Platform } from "react-native";
import type { NotificationRow } from "./database.types";
import { getSupabaseClient } from "./supabase";

export const NOTIFICATION_HISTORY_WINDOW_HOURS = 24;
const MS_PER_HOUR = 60 * 60 * 1000;
const FUTURE_SKEW_TOLERANCE_MS = 60 * 1000;

export const notificationRoutes = [
  "/home",
  "/notifications" as Href,
  "/loans",
  "/staff-requests",
] as const satisfies readonly Href[];

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermissionAsync(): Promise<void> {
  if (Platform.OS === "web") {
    throw new Error("Notifikasi perangkat hanya tersedia di aplikasi iOS dan Android.");
  }

  // shortcut: Expo Go Android SDK 58 lacks Kotlin NotificationsChannelsProvider, custom channel runs on dev/release build
  if (Platform.OS === "android" && !isRunningInExpoGo()) {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Notifikasi Fides",
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#0066FF",
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  const finalStatus = existingStatus === "granted"
    ? existingStatus
    : (await Notifications.requestPermissionsAsync()).status;

  if (finalStatus !== "granted") {
    throw new Error("Izin notifikasi ditolak. Aktifkan izin dari pengaturan perangkat.");
  }
}

export async function registerForPushNotificationsAsync(): Promise<string> {
  if (!Device.isDevice) {
    throw new Error("Registrasi push perlu perangkat fisik.");
  }
  if (Platform.OS === "android" && isRunningInExpoGo()) {
    throw new Error(
      "Push remote tidak tersedia di Expo Go Android. Gunakan development build Fides.",
    );
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

  if (!projectId) {
    throw new Error("EAS projectId belum dikonfigurasi untuk aplikasi ini.");
  }

  await requestNotificationPermissionAsync();

  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  return token.data;
}

export function getNotificationRoute(data: Record<string, unknown> | null | undefined): Href {
  const screen = data?.screen;

  if (typeof screen !== "string") {
    return "/home";
  }

  const matched = notificationRoutes.find((route) => route === screen);
  if (!matched) {
    return "/home";
  }

  if (
    (matched === "/loans" || matched === "/staff-requests") &&
    data?.tab === "lab"
  ) {
    return `${matched}?tab=lab` as Href;
  }

  return matched;
}

/** Filters notification rows to the last 24 hours and sorts them newest-first. */
export function filterRecentNotifications(
  items: NotificationRow[],
  nowMs: number = Date.now(),
): NotificationRow[] {
  const maxAgeMs = NOTIFICATION_HISTORY_WINDOW_HOURS * MS_PER_HOUR;

  return items
    .filter((item) => {
      const createdMs = Date.parse(item.created_at);
      if (!Number.isFinite(createdMs)) return false;
      const ageMs = nowMs - createdMs;
      return ageMs >= -FUTURE_SKEW_TOLERANCE_MS && ageMs <= maxAgeMs;
    })
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

/** Registers the device Expo push token for the signed-in user when supported. */
export async function syncUserPushTokenAsync(userId: string): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) {
    return null;
  }
  if (Platform.OS === "android" && isRunningInExpoGo()) {
    return null;
  }

  const expoPushToken = await registerForPushNotificationsAsync();
  const platform = Platform.OS === "ios" ? "ios" : "android";
  const { error } = await getSupabaseClient()
    .from("user_push_tokens")
    .upsert(
      {
        user_id: userId,
        expo_push_token: expoPushToken,
        platform,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,expo_push_token" },
    );

  if (error) throw error;
  return expoPushToken;
}

export type PushSyncStatus = {
  ok: boolean;
  token: string | null;
  message: string;
};

/** Registers the device Expo push token and returns a user-readable diagnostic status. */
export async function syncUserPushTokenDetailedAsync(
  userId: string,
): Promise<PushSyncStatus> {
  if (Platform.OS === "web") {
    return {
      ok: false,
      token: null,
      message: "Push notification hanya tersedia di aplikasi Android dan iOS.",
    };
  }
  if (!Device.isDevice) {
    return {
      ok: false,
      token: null,
      message: "Push notification membutuhkan perangkat fisik (bukan emulator).",
    };
  }
  if (Platform.OS === "android" && isRunningInExpoGo()) {
    return {
      ok: false,
      token: null,
      message: "Push remote tidak tersedia di Expo Go Android. Gunakan APK / development build.",
    };
  }

  try {
    const token = await syncUserPushTokenAsync(userId);
    if (!token) {
      return {
        ok: false,
        token: null,
        message: "Token push belum tersedia pada perangkat ini.",
      };
    }
    return {
      ok: true,
      token,
      message: "Push notification aktif dan token perangkat tersimpan di server.",
    };
  } catch (reason) {
    return {
      ok: false,
      token: null,
      message:
        reason instanceof Error
          ? reason.message
          : "Gagal mendaftarkan token push notification.",
    };
  }
}

/** Loads the authenticated user's notification history from the last 24 hours. */
export async function fetchRecentNotificationsAsync(
  userId: string,
): Promise<NotificationRow[]> {
  const cutoffIso = new Date(
    Date.now() - NOTIFICATION_HISTORY_WINDOW_HOURS * MS_PER_HOUR,
  ).toISOString();

  const { data, error } = await getSupabaseClient()
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .gte("created_at", cutoffIso)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return filterRecentNotifications(data ?? []);
}

/** Marks all unread notifications belonging to the user as read. */
export async function markNotificationsReadAsync(userId: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);

  if (error) throw error;
}

/** Fetches unread notification count within the last 24 hours. */
export async function fetchUnreadNotificationCountAsync(
  userId: string,
): Promise<number> {
  const cutoffIso = new Date(
    Date.now() - NOTIFICATION_HISTORY_WINDOW_HOURS * MS_PER_HOUR,
  ).toISOString();

  const { data, error } = await getSupabaseClient()
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .is("read_at", null)
    .gte("created_at", cutoffIso);

  if (error) throw error;
  return (data ?? []).length;
}

/** Fires an immediate local notification on native platforms without throwing. */
export async function sendInstantLocalNotificationAsync(payload: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }

  try {
    await requestNotificationPermissionAsync();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
      },
      trigger: null,
    });
  } catch {
    // Non-blocking: form UX must succeed even if OS notification permission is denied.
  }
}

/** Best-effort trigger for the send-loan-push Edge Function after loan status mutations. */
export async function triggerLoanPushDispatchAsync(payload: {
  loanId?: string;
  assetCode?: string;
  event: string;
}): Promise<void> {
  try {
    await getSupabaseClient().functions.invoke("send-loan-push", {
      body: payload,
    });
  } catch {
    // Notification rows are already persisted by DB trigger; push delivery is non-blocking.
  }
}
