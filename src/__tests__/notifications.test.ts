import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import type { NotificationRow } from "../services/database.types";
import {
  filterRecentNotifications,
  getNotificationRoute,
  notificationRoutes,
  syncUserPushTokenAsync,
} from "../services/notifications";

jest.mock("expo", () => ({
  isRunningInExpoGo: jest.fn(() => false),
}));

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: "test-project-id" } } } },
}));

jest.mock("expo-device", () => ({
  isDevice: true,
}));

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(),
}));

jest.mock("expo-notifications", () => ({
  AndroidImportance: { MAX: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
}));

describe("notifications routing", () => {
  it("excludes removed demo routes from notificationRoutes", () => {
    expect(notificationRoutes).not.toContain("/local");
    expect(notificationRoutes).not.toContain("/push");
    expect(notificationRoutes).not.toContain("/location");
    expect(notificationRoutes).not.toContain("/haptics");
    expect(notificationRoutes).not.toContain("/token-storage");
    expect(notificationRoutes).toEqual([
      "/home",
      "/notifications",
      "/loans",
      "/staff-requests",
    ]);
  });

  it("falls back to /home for removed demo routes and invalid payloads", () => {
    expect(getNotificationRoute(undefined)).toBe("/home");
    expect(getNotificationRoute(null)).toBe("/home");
    expect(getNotificationRoute({})).toBe("/home");
    expect(getNotificationRoute({ screen: 42 })).toBe("/home");
    expect(getNotificationRoute({ screen: "/local" })).toBe("/home");
    expect(getNotificationRoute({ screen: "/push" })).toBe("/home");
    expect(getNotificationRoute({ screen: "/location" })).toBe("/home");
    expect(getNotificationRoute({ screen: "/haptics" })).toBe("/home");
    expect(getNotificationRoute({ screen: "/token-storage" })).toBe("/home");
  });

  it("resolves valid production routes directly and supports tab=lab", () => {
    expect(getNotificationRoute({ screen: "/home" })).toBe("/home");
    expect(getNotificationRoute({ screen: "/notifications" })).toBe("/notifications");
    expect(getNotificationRoute({ screen: "/loans" })).toBe("/loans");
    expect(getNotificationRoute({ screen: "/loans", tab: "lab" })).toBe("/loans?tab=lab");
    expect(getNotificationRoute({ screen: "/staff-requests" })).toBe("/staff-requests");
    expect(getNotificationRoute({ screen: "/staff-requests", tab: "lab" })).toBe(
      "/staff-requests?tab=lab",
    );
    expect(getNotificationRoute({ screen: "https://evil.example", tab: "lab" })).toBe(
      "/home",
    );
  });

  it("does not register a foreground handler on web", () => {
    const originalOS = Platform.OS;
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });

    try {
      jest.isolateModules(() => {
        jest.requireActual("../services/notifications");
      });
      expect(Notifications.setNotificationHandler).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  it("registers a foreground handler on native platforms", () => {
    const originalOS = Platform.OS;
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });

    try {
      jest.isolateModules(() => {
        jest.requireActual("../services/notifications");
      });
      expect(Notifications.setNotificationHandler).toHaveBeenCalledTimes(1);
      expect(Notifications.setNotificationHandler).toHaveBeenCalledWith({
        handleNotification: expect.any(Function),
      });
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });
});

describe("filterRecentNotifications", () => {
  const nowMs = Date.parse("2026-12-25T12:00:00.000Z");

  const makeRow = (id: string, createdAt: string): NotificationRow => ({
    id,
    user_id: "user-1",
    type: "loan_approved",
    title: `Title ${id}`,
    body: `Body ${id}`,
    data: { screen: "/loans" },
    read_at: null,
    created_at: createdAt,
  });

  it("keeps notifications within 24 hours, drops older/invalid rows, and sorts newest first", () => {
    const rows = [
      makeRow("older", "2026-12-24T11:59:59.000Z"),
      makeRow("boundary", "2026-12-24T12:00:00.000Z"),
      makeRow("newest", "2026-12-25T11:30:00.000Z"),
      makeRow("invalid", "not-a-date"),
      makeRow("middle", "2026-12-25T05:00:00.000Z"),
    ];

    const result = filterRecentNotifications(rows, nowMs);
    expect(result.map((row) => row.id)).toEqual(["newest", "middle", "boundary"]);
  });
});

describe("syncUserPushTokenAsync", () => {
  it("returns null on web without requesting a push token", async () => {
    const originalOS = Platform.OS;
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });

    try {
      const token = await syncUserPushTokenAsync("user-1");
      expect(token).toBeNull();
      expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  it("returns null in Expo Go on Android without requesting a push token", async () => {
    const originalOS = Platform.OS;
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    (isRunningInExpoGo as jest.Mock).mockReturnValueOnce(true);

    try {
      const token = await syncUserPushTokenAsync("user-1");
      expect(token).toBeNull();
      expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });
});
