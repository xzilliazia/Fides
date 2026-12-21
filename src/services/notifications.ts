import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import type { Href } from "expo-router";
import { Platform } from "react-native";

const notificationRoutes = [
  "/home",
  "/local",
  "/push",
  "/token-storage",
  "/loans",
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

  return notificationRoutes.find((route) => route === screen) ?? "/home";
}
