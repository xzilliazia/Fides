import { jest } from "@jest/globals";
import type { BarcodeScanningResult } from "expo-camera";
import type * as ExpoModule from "expo";
import type { ImagePickerResult } from "expo-image-picker";
import type {
  LocalAuthenticationOptions,
  LocalAuthenticationResult,
} from "expo-local-authentication";
import type {
  Notification,
  NotificationBehavior,
  NotificationContentInput,
  NotificationRequest,
  NotificationResponse,
} from "expo-notifications";
import type { WebBrowserOpenOptions, WebBrowserResult } from "expo-web-browser";
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Linking,
  Platform,
  View,
  type AlertButton,
  type AlertOptions,
  type AppStateStatus,
} from "react-native";

export type SupportedPlatformOS = "ios" | "android" | "web";
export type NotificationPermissionStatus = "granted" | "denied" | "undetermined";

export interface FakePermissionResponse {
  status: NotificationPermissionStatus;
  granted: boolean;
  canAskAgain: boolean;
  expires: "never";
}

export interface FakeHapticCall {
  kind: "notification" | "impact" | "selection" | "android";
  arg?: string;
}

export interface FakeAlertCall {
  title: string;
  message?: string;
  buttons?: AlertButton[];
  options?: AlertOptions;
}

export interface FakeWebBrowserCall {
  url: string;
  options?: WebBrowserOpenOptions;
}

export interface FakeFileDownloadRecord {
  url: string;
  destinationUri: string;
  localUri: string;
}

export interface FakeFilePreviewRecord {
  uris: string[];
  title?: string;
  mimeType?: string;
  initialIndex?: number;
}

interface FakeCameraViewProps {
  onCameraReady?: () => void;
  onMountError?: (event: { message: string }) => void;
  onBarcodeScanned?: (result: BarcodeScanningResult) => void;
  facing?: string;
  enableTorch?: boolean;
  barcodeScannerSettings?: unknown;
  style?: unknown;
  children?: ReactNode;
}

interface FakeExpoImageProps {
  source?: { uri?: string } | number;
  accessibilityLabel?: string;
  onLoad?: () => void;
  onError?: (event: { error: string }) => void;
  style?: unknown;
  contentFit?: string;
  cachePolicy?: string;
  children?: ReactNode;
}

interface FakeDeviceState {
  platformOS: SupportedPlatformOS;
  isRunningInExpoGo: boolean;
  deviceInfo: {
    isDevice: boolean;
    osName: string;
    modelName: string;
    brand: string;
  };
  easProjectId: string | null;
  secureStore: Map<string, string>;
  secureStoreError: Error | null;
  biometrics: {
    hasHardware: boolean;
    isEnrolled: boolean;
    nextResult: LocalAuthenticationResult;
    calls: LocalAuthenticationOptions[];
  };
  notifications: {
    permissionStatus: NotificationPermissionStatus;
    canAskAgain: boolean;
    nextRequestStatus: NotificationPermissionStatus | null;
    expoPushToken: string | null;
    tokenError: Error | null;
    scheduled: NotificationRequest[];
    channels: Map<string, unknown>;
    handler: ((notification: Notification) => Promise<NotificationBehavior>) | null;
    responseListeners: Set<(response: NotificationResponse) => void>;
    receivedListeners: Set<(notification: Notification) => void>;
    lastResponse: NotificationResponse | null;
  };
  haptics: {
    calls: FakeHapticCall[];
    shouldThrow: boolean;
  };
  camera: {
    permission: FakePermissionResponse;
    nextRequestPermission: FakePermissionResponse | null;
    permissionListeners: Set<(next: FakePermissionResponse) => void>;
    activeCallbacks: {
      onBarcodeScanned?: (result: BarcodeScanningResult) => void;
      onMountError?: (event: { message: string }) => void;
    };
    autoReady: boolean;
  };
  clipboard: {
    text: string;
    shouldThrow: boolean;
  };
  webBrowser: {
    calls: FakeWebBrowserCall[];
    nextResult: WebBrowserResult;
    shouldThrow: boolean;
  };
  fileSystem: {
    files: Map<string, string>;
    downloads: FakeFileDownloadRecord[];
    previews: FakeFilePreviewRecord[];
    canPreviewResult: boolean | null;
    nextDownloadError: Error | null;
    nextPreviewError: Error | null;
  };
  imagePicker: {
    permission: FakePermissionResponse;
    nextResult: ImagePickerResult;
  };
  image: {
    failingUris: Set<string>;
  };
  appState: {
    currentState: AppStateStatus;
    listeners: Set<(state: AppStateStatus) => void>;
  };
  backHandler: {
    listeners: (() => boolean | null | undefined)[];
    exitCalls: number;
  };
  alerts: {
    calls: FakeAlertCall[];
    webConfirmResult: boolean;
  };
  linking: {
    openURLCalls: string[];
    openSettingsCalls: number;
  };
  localStorageMap: Map<string, string>;
}

const DEFAULT_EAS_PROJECT_ID = "2e96a9b2-a344-4d91-9069-effd323ea45c";
const DEFAULT_EXPO_PUSH_TOKEN = "ExponentPushToken[e2e-test-token]";
const DEFAULT_CACHE_DIR = "file:///fake-cache/";
const DEFAULT_DOCUMENT_DIR = "file:///fake-documents/";
const DEFAULT_BUNDLE_DIR = "file:///fake-bundle/";

let scheduledCounter = 1;
let hooksInstalled = false;

function createInitialDeviceState(): FakeDeviceState {
  return {
    platformOS: "ios",
    isRunningInExpoGo: false,
    deviceInfo: {
      isDevice: true,
      osName: "iOS",
      modelName: "iPhone 15",
      brand: "Apple",
    },
    easProjectId: DEFAULT_EAS_PROJECT_ID,
    secureStore: new Map(),
    secureStoreError: null,
    biometrics: {
      hasHardware: true,
      isEnrolled: true,
      nextResult: { success: true },
      calls: [],
    },
    notifications: {
      permissionStatus: "granted",
      canAskAgain: true,
      nextRequestStatus: null,
      expoPushToken: DEFAULT_EXPO_PUSH_TOKEN,
      tokenError: null,
      scheduled: [],
      channels: new Map(),
      handler: null,
      responseListeners: new Set(),
      receivedListeners: new Set(),
      lastResponse: null,
    },
    haptics: {
      calls: [],
      shouldThrow: false,
    },
    camera: {
      permission: {
        status: "granted",
        granted: true,
        canAskAgain: true,
        expires: "never",
      },
      nextRequestPermission: null,
      permissionListeners: new Set(),
      activeCallbacks: {},
      autoReady: true,
    },
    clipboard: {
      text: "",
      shouldThrow: false,
    },
    webBrowser: {
      calls: [],
      nextResult: { type: "opened" as WebBrowserResult["type"] },
      shouldThrow: false,
    },
    fileSystem: {
      files: new Map(),
      downloads: [],
      previews: [],
      canPreviewResult: null,
      nextDownloadError: null,
      nextPreviewError: null,
    },
    imagePicker: {
      permission: {
        status: "granted",
        granted: true,
        canAskAgain: true,
        expires: "never",
      },
      nextResult: { canceled: true, assets: null },
    },
    image: {
      failingUris: new Set(),
    },
    appState: {
      currentState: "active",
      listeners: new Set(),
    },
    backHandler: {
      listeners: [],
      exitCalls: 0,
    },
    alerts: {
      calls: [],
      webConfirmResult: true,
    },
    linking: {
      openURLCalls: [],
      openSettingsCalls: 0,
    },
    localStorageMap: new Map(),
  };
}

const deviceState: FakeDeviceState = createInitialDeviceState();

function installLocalStorageShim(): void {
  const globalRecord = globalThis as {
    localStorage?: {
      getItem: (key: string) => string | null;
      setItem: (key: string, value: string) => void;
      removeItem: (key: string) => void;
      clear: () => void;
    };
  };

  globalRecord.localStorage = {
    getItem(key: string): string | null {
      return deviceState.localStorageMap.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      deviceState.localStorageMap.set(key, value);
    },
    removeItem(key: string): void {
      deviceState.localStorageMap.delete(key);
    },
    clear(): void {
      deviceState.localStorageMap.clear();
    },
  };
}

function installWebConfirmShim(): void {
  const globalRecord = globalThis as {
    confirm?: (message?: string) => boolean;
  };
  globalRecord.confirm = () => deviceState.alerts.webConfirmResult;
}

/** Installs live React Native hooks (`Platform`, `AppState`, `BackHandler`, `Alert`, `Linking`) once. */
export function mockInstallReactNativeHooks(): void {
  installLocalStorageShim();
  installWebConfirmShim();

  if (hooksInstalled) return;
  hooksInstalled = true;

  Object.defineProperty(Platform, "OS", {
    configurable: true,
    enumerable: true,
    get: () => deviceState.platformOS,
    set: (next: SupportedPlatformOS) => {
      deviceState.platformOS = next;
    },
  });

  Object.defineProperty(Platform, "select", {
    configurable: true,
    enumerable: true,
    value: <T,>(specifics: {
      ios?: T;
      android?: T;
      web?: T;
      native?: T;
      default?: T;
    }): T | undefined => {
      const os = deviceState.platformOS;
      if (os in specifics && specifics[os] !== undefined) {
        return specifics[os];
      }
      if (os !== "web" && "native" in specifics && specifics.native !== undefined) {
        return specifics.native;
      }
      return specifics.default;
    },
  });

  Object.defineProperty(AppState, "currentState", {
    configurable: true,
    enumerable: true,
    get: () => deviceState.appState.currentState,
    set: (next: AppStateStatus) => {
      deviceState.appState.currentState = next;
    },
  });

  Object.defineProperty(AppState, "addEventListener", {
    configurable: true,
    enumerable: true,
    value: (type: string, listener: (state: AppStateStatus) => void) => {
      if (type === "change") {
        deviceState.appState.listeners.add(listener);
      }
      return {
        remove: () => {
          deviceState.appState.listeners.delete(listener);
        },
      };
    },
  });

  Object.defineProperty(BackHandler, "addEventListener", {
    configurable: true,
    enumerable: true,
    value: (eventName: string, handler: () => boolean | null | undefined) => {
      if (eventName === "hardwareBackPress") {
        deviceState.backHandler.listeners.push(handler);
      }
      return {
        remove: () => {
          const index = deviceState.backHandler.listeners.indexOf(handler);
          if (index >= 0) {
            deviceState.backHandler.listeners.splice(index, 1);
          }
        },
      };
    },
  });

  Object.defineProperty(BackHandler, "exitApp", {
    configurable: true,
    enumerable: true,
    value: () => {
      deviceState.backHandler.exitCalls += 1;
    },
  });

  Object.defineProperty(Alert, "alert", {
    configurable: true,
    enumerable: true,
    value: (
      title: string,
      message?: string,
      buttons?: AlertButton[],
      options?: AlertOptions,
    ) => {
      deviceState.alerts.calls.push({ title, message, buttons, options });
    },
  });

  Object.defineProperty(Linking, "openSettings", {
    configurable: true,
    enumerable: true,
    value: async () => {
      deviceState.linking.openSettingsCalls += 1;
    },
  });

  Object.defineProperty(Linking, "openURL", {
    configurable: true,
    enumerable: true,
    value: async (url: string) => {
      deviceState.linking.openURLCalls.push(url);
    },
  });

  Object.defineProperty(Linking, "canOpenURL", {
    configurable: true,
    enumerable: true,
    value: async () => true,
  });
}

/** Resets all fake device hardware, permissions, listeners, storage, and spies to iOS defaults. */
export function resetFakeDevice(): void {
  scheduledCounter = 1;
  deviceState.platformOS = "ios";
  deviceState.isRunningInExpoGo = false;
  deviceState.deviceInfo = {
    isDevice: true,
    osName: "iOS",
    modelName: "iPhone 15",
    brand: "Apple",
  };
  deviceState.easProjectId = DEFAULT_EAS_PROJECT_ID;
  deviceState.secureStore.clear();
  deviceState.secureStoreError = null;
  deviceState.biometrics = {
    hasHardware: true,
    isEnrolled: true,
    nextResult: { success: true },
    calls: [],
  };
  deviceState.notifications.permissionStatus = "granted";
  deviceState.notifications.canAskAgain = true;
  deviceState.notifications.nextRequestStatus = null;
  deviceState.notifications.expoPushToken = DEFAULT_EXPO_PUSH_TOKEN;
  deviceState.notifications.tokenError = null;
  deviceState.notifications.scheduled = [];
  deviceState.notifications.channels.clear();
  deviceState.notifications.handler = null;
  deviceState.notifications.responseListeners.clear();
  deviceState.notifications.receivedListeners.clear();
  deviceState.notifications.lastResponse = null;
  deviceState.haptics.calls = [];
  deviceState.haptics.shouldThrow = false;
  deviceState.camera.permission = {
    status: "granted",
    granted: true,
    canAskAgain: true,
    expires: "never",
  };
  deviceState.camera.nextRequestPermission = null;
  deviceState.camera.permissionListeners.clear();
  deviceState.camera.activeCallbacks = {};
  deviceState.camera.autoReady = true;
  deviceState.clipboard.text = "";
  deviceState.clipboard.shouldThrow = false;
  deviceState.webBrowser.calls = [];
  deviceState.webBrowser.nextResult = { type: "opened" as WebBrowserResult["type"] };
  deviceState.webBrowser.shouldThrow = false;
  deviceState.fileSystem.files.clear();
  deviceState.fileSystem.downloads = [];
  deviceState.fileSystem.previews = [];
  deviceState.fileSystem.canPreviewResult = null;
  deviceState.fileSystem.nextDownloadError = null;
  deviceState.fileSystem.nextPreviewError = null;
  deviceState.imagePicker.permission = {
    status: "granted",
    granted: true,
    canAskAgain: true,
    expires: "never",
  };
  deviceState.imagePicker.nextResult = { canceled: true, assets: null };
  deviceState.image.failingUris.clear();
  deviceState.appState.currentState = "active";
  deviceState.appState.listeners.clear();
  deviceState.backHandler.listeners = [];
  deviceState.backHandler.exitCalls = 0;
  deviceState.alerts.calls = [];
  deviceState.alerts.webConfirmResult = true;
  deviceState.linking.openURLCalls = [];
  deviceState.linking.openSettingsCalls = 0;
  deviceState.localStorageMap.clear();
  mockInstallReactNativeHooks();
}

export function setPlatformOS(os: SupportedPlatformOS): void {
  deviceState.platformOS = os;
  if (os === "ios") {
    deviceState.deviceInfo.osName = "iOS";
    deviceState.deviceInfo.brand = "Apple";
    deviceState.deviceInfo.modelName = "iPhone 15";
  } else if (os === "android") {
    deviceState.deviceInfo.osName = "Android";
    deviceState.deviceInfo.brand = "Google";
    deviceState.deviceInfo.modelName = "Pixel 8";
  } else {
    deviceState.deviceInfo.osName = "Web";
    deviceState.deviceInfo.brand = "Browser";
    deviceState.deviceInfo.modelName = "Desktop";
  }
}

export function setRunningInExpoGo(running: boolean): void {
  deviceState.isRunningInExpoGo = running;
}

export function setDevicePhysical(isDevice: boolean): void {
  deviceState.deviceInfo.isDevice = isDevice;
}

export function setEasProjectId(projectId: string | null): void {
  deviceState.easProjectId = projectId;
}

export function getSecureStoreMap(): Map<string, string> {
  return deviceState.secureStore;
}

export function setSecureStoreItem(key: string, value: string): void {
  deviceState.secureStore.set(key, value);
}

export function setSecureStoreFailure(error: Error | null): void {
  deviceState.secureStoreError = error;
}

export function setBiometricHardware(options: {
  hasHardware?: boolean;
  isEnrolled?: boolean;
  nextResult?: LocalAuthenticationResult;
}): void {
  if (options.hasHardware !== undefined) {
    deviceState.biometrics.hasHardware = options.hasHardware;
  }
  if (options.isEnrolled !== undefined) {
    deviceState.biometrics.isEnrolled = options.isEnrolled;
  }
  if (options.nextResult !== undefined) {
    deviceState.biometrics.nextResult = options.nextResult;
  }
}

export function getBiometricCalls(): LocalAuthenticationOptions[] {
  return [...deviceState.biometrics.calls];
}

export function setNotificationPermission(
  status: NotificationPermissionStatus,
  canAskAgain = true,
  nextRequestStatus: NotificationPermissionStatus | null = null,
): void {
  deviceState.notifications.permissionStatus = status;
  deviceState.notifications.canAskAgain = canAskAgain;
  deviceState.notifications.nextRequestStatus = nextRequestStatus;
}

export function setExpoPushToken(token: string | null, error: Error | null = null): void {
  deviceState.notifications.expoPushToken = token;
  deviceState.notifications.tokenError = error;
}

export function getScheduledNotifications(): NotificationRequest[] {
  return [...deviceState.notifications.scheduled];
}

function buildFakeNotification(options: {
  identifier?: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}): Notification {
  return {
    date: Date.now(),
    request: {
      identifier: options.identifier ?? `notif-req-${scheduledCounter++}`,
      content: {
        title: options.title ?? "Fides",
        subtitle: null,
        body: options.body ?? "",
        data: options.data ?? {},
        categoryIdentifier: null,
        sound: null,
        image: null,
        launchImageName: null,
        badge: null,
        attachments: [],
        threadIdentifier: null,
      },
      trigger: null as unknown as Notification["request"]["trigger"],
    },
  };
}

export function triggerNotificationResponse(
  data: Record<string, unknown>,
  options: {
    identifier?: string;
    actionIdentifier?: string;
    title?: string;
    body?: string;
  } = {},
): NotificationResponse {
  const response: NotificationResponse = {
    actionIdentifier: options.actionIdentifier ?? "expo.modules.notifications.actions.DEFAULT",
    notification: buildFakeNotification({
      identifier: options.identifier,
      title: options.title,
      body: options.body,
      data,
    }),
  };
  deviceState.notifications.lastResponse = response;
  for (const listener of [...deviceState.notifications.responseListeners]) {
    listener(response);
  }
  return response;
}

export function triggerForegroundNotification(options: {
  identifier?: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}): Notification {
  const notification = buildFakeNotification(options);
  for (const listener of [...deviceState.notifications.receivedListeners]) {
    listener(notification);
  }
  return notification;
}

export function getHapticCalls(): FakeHapticCall[] {
  return [...deviceState.haptics.calls];
}

export function setHapticsShouldThrow(shouldThrow: boolean): void {
  deviceState.haptics.shouldThrow = shouldThrow;
}

export function setCameraPermission(options: {
  status: NotificationPermissionStatus;
  granted?: boolean;
  canAskAgain?: boolean;
  nextRequestPermission?: FakePermissionResponse | null;
}): void {
  const next: FakePermissionResponse = {
    status: options.status,
    granted: options.granted ?? options.status === "granted",
    canAskAgain: options.canAskAgain ?? true,
    expires: "never",
  };
  deviceState.camera.permission = next;
  if (options.nextRequestPermission !== undefined) {
    deviceState.camera.nextRequestPermission = options.nextRequestPermission;
  }
  for (const listener of [...deviceState.camera.permissionListeners]) {
    listener(next);
  }
}

export function setCameraAutoReady(autoReady: boolean): void {
  deviceState.camera.autoReady = autoReady;
}

export function triggerCameraBarcode(
  result: Pick<BarcodeScanningResult, "data" | "type">,
): void {
  const callback = deviceState.camera.activeCallbacks.onBarcodeScanned;
  if (!callback) {
    throw new Error("No active CameraView onBarcodeScanned handler is mounted.");
  }
  callback({
    data: result.data,
    type: result.type,
    cornerPoints: [],
    bounds: { origin: { x: 0, y: 0 }, size: { width: 100, height: 100 } },
  });
}

export function triggerCameraMountError(message: string): void {
  const callback = deviceState.camera.activeCallbacks.onMountError;
  if (!callback) {
    throw new Error("No active CameraView onMountError handler is mounted.");
  }
  callback({ message });
}

export function getClipboardText(): string {
  return deviceState.clipboard.text;
}

export function setClipboardShouldThrow(shouldThrow: boolean): void {
  deviceState.clipboard.shouldThrow = shouldThrow;
}

export function getWebBrowserCalls(): FakeWebBrowserCall[] {
  return [...deviceState.webBrowser.calls];
}

export function setWebBrowserResult(
  result: WebBrowserResult,
  shouldThrow = false,
): void {
  deviceState.webBrowser.nextResult = result;
  deviceState.webBrowser.shouldThrow = shouldThrow;
}

export function getFileSystemDownloads(): FakeFileDownloadRecord[] {
  return [...deviceState.fileSystem.downloads];
}

export function getFileSystemPreviews(): FakeFilePreviewRecord[] {
  return [...deviceState.fileSystem.previews];
}

export function getFileSystemFiles(): Map<string, string> {
  return deviceState.fileSystem.files;
}

export function setFileSystemDownloadError(error: Error | null): void {
  deviceState.fileSystem.nextDownloadError = error;
}

export function setFileSystemCanPreview(canPreview: boolean | null): void {
  deviceState.fileSystem.canPreviewResult = canPreview;
}

export function setFileSystemPreviewError(error: Error | null): void {
  deviceState.fileSystem.nextPreviewError = error;
}

export function setImagePickerResult(
  result: ImagePickerResult,
  permissionGranted = true,
): void {
  deviceState.imagePicker.nextResult = result;
  deviceState.imagePicker.permission = {
    status: permissionGranted ? "granted" : "denied",
    granted: permissionGranted,
    canAskAgain: permissionGranted,
    expires: "never",
  };
}

export function setImageFailureUri(uri: string, shouldFail = true): void {
  if (shouldFail) {
    deviceState.image.failingUris.add(uri);
  } else {
    deviceState.image.failingUris.delete(uri);
  }
}

export function triggerAppStateChange(nextState: AppStateStatus): void {
  deviceState.appState.currentState = nextState;
  for (const listener of [...deviceState.appState.listeners]) {
    listener(nextState);
  }
}

export function triggerHardwareBackPress(): boolean {
  for (let index = deviceState.backHandler.listeners.length - 1; index >= 0; index -= 1) {
    const handled = deviceState.backHandler.listeners[index]();
    if (handled) return true;
  }
  return false;
}

export function getAlertCalls(): FakeAlertCall[] {
  return [...deviceState.alerts.calls];
}

export function confirmLastAlert(buttonText?: string): void {
  const lastCall = deviceState.alerts.calls.at(-1);
  if (!lastCall?.buttons || lastCall.buttons.length === 0) {
    throw new Error("No alert with buttons has been recorded.");
  }
  const target = buttonText
    ? lastCall.buttons.find((button) => button.text === buttonText)
    : lastCall.buttons.find((button) => button.style !== "cancel") ?? lastCall.buttons.at(-1);
  if (!target) {
    throw new Error(`Alert button "${buttonText ?? "confirm"}" not found.`);
  }
  target.onPress?.();
}

export function dismissLastAlert(): void {
  const lastCall = deviceState.alerts.calls.at(-1);
  const cancelButton = lastCall?.buttons?.find((button) => button.style === "cancel");
  cancelButton?.onPress?.();
}

export function setWebConfirmResult(confirmed: boolean): void {
  deviceState.alerts.webConfirmResult = confirmed;
}

export function getLinkingCalls(): {
  openURLCalls: string[];
  openSettingsCalls: number;
} {
  return {
    openURLCalls: [...deviceState.linking.openURLCalls],
    openSettingsCalls: deviceState.linking.openSettingsCalls,
  };
}

// ============================================================================
// Hoist-safe `mock*` factory builders consumed by `e2e/setup/mocks.ts`
// ============================================================================

export function mockCreateExpoModule() {
  const actual = jest.requireActual<typeof ExpoModule>("expo");
  return {
    ...actual,
    isRunningInExpoGo: () => deviceState.isRunningInExpoGo,
  };
}

export function mockCreateNotificationsModule() {
  return {
    AndroidImportance: {
      UNKNOWN: 0,
      UNSPECIFIED: 1,
      NONE: 2,
      MIN: 3,
      LOW: 4,
      DEFAULT: 5,
      HIGH: 6,
      MAX: 7,
    },
    SchedulableTriggerInputTypes: {
      CALENDAR: "calendar",
      DAILY: "daily",
      WEEKLY: "weekly",
      MONTHLY: "monthly",
      YEARLY: "yearly",
      DATE: "date",
      TIME_INTERVAL: "timeInterval",
    },
    DEFAULT_ACTION_IDENTIFIER: "expo.modules.notifications.actions.DEFAULT",
    setNotificationHandler(
      handler: ((notification: Notification) => Promise<NotificationBehavior>) | null,
    ) {
      deviceState.notifications.handler = handler;
    },
    async setNotificationChannelAsync(channelId: string, channel: unknown) {
      deviceState.notifications.channels.set(channelId, channel);
      return channel;
    },
    async getPermissionsAsync(): Promise<FakePermissionResponse> {
      return {
        status: deviceState.notifications.permissionStatus,
        granted: deviceState.notifications.permissionStatus === "granted",
        canAskAgain: deviceState.notifications.canAskAgain,
        expires: "never",
      };
    },
    async requestPermissionsAsync(): Promise<FakePermissionResponse> {
      if (deviceState.notifications.nextRequestStatus) {
        deviceState.notifications.permissionStatus = deviceState.notifications.nextRequestStatus;
      }
      return {
        status: deviceState.notifications.permissionStatus,
        granted: deviceState.notifications.permissionStatus === "granted",
        canAskAgain: deviceState.notifications.canAskAgain,
        expires: "never",
      };
    },
    async getExpoPushTokenAsync(_options?: { projectId?: string }) {
      if (deviceState.notifications.tokenError) {
        throw deviceState.notifications.tokenError;
      }
      if (!deviceState.notifications.expoPushToken) {
        throw new Error("Push token unavailable.");
      }
      return {
        type: "expo",
        data: deviceState.notifications.expoPushToken,
      };
    },
    async getDevicePushTokenAsync() {
      return {
        type: deviceState.platformOS === "android" ? "fcm" : "apns",
        data: "fake-device-push-token",
      };
    },
    async scheduleNotificationAsync(input: {
      identifier?: string;
      content: NotificationContentInput;
      trigger: unknown;
    }): Promise<string> {
      const identifier = input.identifier ?? `scheduled-${scheduledCounter++}`;
      const request: NotificationRequest = {
        identifier,
        content: {
          title: input.content.title ?? null,
          subtitle: input.content.subtitle ?? null,
          body: input.content.body ?? null,
          data: input.content.data ?? {},
          categoryIdentifier: input.content.categoryIdentifier ?? null,
          sound: null,
          image: null,
          launchImageName: null,
          badge: null,
          attachments: [],
          threadIdentifier: null,
        },
        trigger: (input.trigger ?? null) as NotificationRequest["trigger"],
      };
      deviceState.notifications.scheduled.push(request);
      return identifier;
    },
    async getAllScheduledNotificationsAsync(): Promise<NotificationRequest[]> {
      return [...deviceState.notifications.scheduled];
    },
    async cancelScheduledNotificationAsync(identifier: string): Promise<void> {
      deviceState.notifications.scheduled = deviceState.notifications.scheduled.filter(
        (item) => item.identifier !== identifier,
      );
    },
    async cancelAllScheduledNotificationsAsync(): Promise<void> {
      deviceState.notifications.scheduled = [];
    },
    addNotificationReceivedListener(listener: (notification: Notification) => void) {
      deviceState.notifications.receivedListeners.add(listener);
      return {
        remove: () => {
          deviceState.notifications.receivedListeners.delete(listener);
        },
      };
    },
    addNotificationResponseReceivedListener(
      listener: (response: NotificationResponse) => void,
    ) {
      deviceState.notifications.responseListeners.add(listener);
      return {
        remove: () => {
          deviceState.notifications.responseListeners.delete(listener);
        },
      };
    },
    async getLastNotificationResponseAsync(): Promise<NotificationResponse | null> {
      return deviceState.notifications.lastResponse;
    },
    getLastNotificationResponse(): NotificationResponse | null {
      return deviceState.notifications.lastResponse;
    },
    async clearLastNotificationResponseAsync(): Promise<void> {
      deviceState.notifications.lastResponse = null;
    },
    clearLastNotificationResponse(): void {
      deviceState.notifications.lastResponse = null;
    },
  };
}

export function mockCreateSplashScreenModule() {
  return {
    preventAutoHideAsync: async () => true,
    hideAsync: async () => {},
    hide: () => {},
    setOptions: () => {},
  };
}

export function mockCreateSecureStoreModule() {
  const throwIfConfigured = () => {
    if (deviceState.secureStoreError) {
      throw deviceState.secureStoreError;
    }
  };

  return {
    AFTER_FIRST_UNLOCK: 1,
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 2,
    ALWAYS: 3,
    ALWAYS_THIS_DEVICE_ONLY: 4,
    WHEN_UNLOCKED: 5,
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
    WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 7,
    isAvailableAsync: async () => true,
    canUseBiometricAuthentication: () => deviceState.biometrics.hasHardware,
    async getItemAsync(key: string): Promise<string | null> {
      throwIfConfigured();
      return deviceState.secureStore.get(key) ?? null;
    },
    async setItemAsync(key: string, value: string): Promise<void> {
      throwIfConfigured();
      deviceState.secureStore.set(key, value);
    },
    async deleteItemAsync(key: string): Promise<void> {
      throwIfConfigured();
      deviceState.secureStore.delete(key);
    },
    getItem(key: string): string | null {
      throwIfConfigured();
      return deviceState.secureStore.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      throwIfConfigured();
      deviceState.secureStore.set(key, value);
    },
  };
}

export function mockCreateLocalAuthModule() {
  return {
    AuthenticationType: {
      FINGERPRINT: 1,
      FACIAL_RECOGNITION: 2,
      IRIS: 3,
    },
    SecurityLevel: {
      NONE: 0,
      SECRET: 1,
      BIOMETRIC: 2,
      BIOMETRIC_WEAK: 2,
      BIOMETRIC_STRONG: 3,
    },
    async hasHardwareAsync(): Promise<boolean> {
      return deviceState.biometrics.hasHardware;
    },
    async isEnrolledAsync(): Promise<boolean> {
      return deviceState.biometrics.isEnrolled;
    },
    async supportedAuthenticationTypesAsync(): Promise<number[]> {
      return deviceState.biometrics.hasHardware ? [1, 2] : [];
    },
    async getEnrolledLevelAsync(): Promise<number> {
      return deviceState.biometrics.hasHardware && deviceState.biometrics.isEnrolled ? 3 : 0;
    },
    async authenticateAsync(
      options: LocalAuthenticationOptions = {},
    ): Promise<LocalAuthenticationResult> {
      deviceState.biometrics.calls.push(options);
      return deviceState.biometrics.nextResult;
    },
    async cancelAuthenticate(): Promise<void> {},
  };
}

export function mockCreateHapticsModule() {
  return {
    NotificationFeedbackType: {
      Success: "success",
      Warning: "warning",
      Error: "error",
    },
    ImpactFeedbackStyle: {
      Light: "light",
      Medium: "medium",
      Heavy: "heavy",
      Soft: "soft",
      Rigid: "rigid",
    },
    AndroidHaptics: {
      Confirm: "confirm",
      Reject: "reject",
    },
    async notificationAsync(type = "success"): Promise<void> {
      if (deviceState.haptics.shouldThrow) {
        throw new Error("Haptics unavailable");
      }
      deviceState.haptics.calls.push({ kind: "notification", arg: type });
    },
    async impactAsync(style = "medium"): Promise<void> {
      if (deviceState.haptics.shouldThrow) {
        throw new Error("Haptics unavailable");
      }
      deviceState.haptics.calls.push({ kind: "impact", arg: style });
    },
    async selectionAsync(): Promise<void> {
      if (deviceState.haptics.shouldThrow) {
        throw new Error("Haptics unavailable");
      }
      deviceState.haptics.calls.push({ kind: "selection" });
    },
    async performAndroidHapticsAsync(type: string): Promise<void> {
      if (deviceState.haptics.shouldThrow) {
        throw new Error("Haptics unavailable");
      }
      deviceState.haptics.calls.push({ kind: "android", arg: type });
    },
  };
}

export function mockCreateCameraModule() {
  function CameraView(props: FakeCameraViewProps) {
    const { onCameraReady, onBarcodeScanned, onMountError, children } = props;
    const onCameraReadyRef = useRef(onCameraReady);
    onCameraReadyRef.current = onCameraReady;

    useEffect(() => {
      if (deviceState.camera.autoReady) {
        onCameraReadyRef.current?.();
      }
    }, []);

    useEffect(() => {
      deviceState.camera.activeCallbacks.onBarcodeScanned = onBarcodeScanned;
      deviceState.camera.activeCallbacks.onMountError = onMountError;
      return () => {
        if (deviceState.camera.activeCallbacks.onBarcodeScanned === onBarcodeScanned) {
          deviceState.camera.activeCallbacks.onBarcodeScanned = undefined;
        }
        if (deviceState.camera.activeCallbacks.onMountError === onMountError) {
          deviceState.camera.activeCallbacks.onMountError = undefined;
        }
      };
    }, [onBarcodeScanned, onMountError]);

    return createElement(View, { accessibilityLabel: "Kamera pemindai" }, children);
  }

  function useCameraPermissions(): [FakePermissionResponse, () => Promise<FakePermissionResponse>] {
    const [permission, setPermission] = useState<FakePermissionResponse>(
      () => deviceState.camera.permission,
    );

    useEffect(() => {
      const listener = (next: FakePermissionResponse) => {
        setPermission(next);
      };
      deviceState.camera.permissionListeners.add(listener);
      return () => {
        deviceState.camera.permissionListeners.delete(listener);
      };
    }, []);

    const requestPermission = async (): Promise<FakePermissionResponse> => {
      const resolved =
        deviceState.camera.nextRequestPermission ?? deviceState.camera.permission;
      deviceState.camera.permission = resolved;
      for (const listener of [...deviceState.camera.permissionListeners]) {
        listener(resolved);
      }
      return resolved;
    };

    return [permission, requestPermission];
  }

  return {
    CameraView,
    useCameraPermissions,
    useMicrophonePermissions: useCameraPermissions,
    Camera: {
      getCameraPermissionsAsync: async () => deviceState.camera.permission,
      requestCameraPermissionsAsync: async () =>
        deviceState.camera.nextRequestPermission ?? deviceState.camera.permission,
      scanFromURLAsync: async () => [],
    },
  };
}

function resolveFileUri(input: string | { uri: string }): string {
  return typeof input === "string" ? input : input.uri;
}

function joinPathUris(...parts: (string | { uri: string })[]): string {
  const resolved = parts
    .map(resolveFileUri)
    .filter((part) => part.length > 0);
  if (resolved.length === 0) return "";

  return resolved
    .map((part, index) => {
      if (index === 0) {
        return resolved.length > 1 ? part.replace(/\/+$/, "") : part;
      }
      const trimmedStart = part.replace(/^\/+/, "");
      return index < resolved.length - 1 ? trimmedStart.replace(/\/+$/, "") : trimmedStart;
    })
    .join("/");
}

function joinDestinationUri(destination: string | { uri: string }, url: string): string {
  const baseUri = resolveFileUri(destination);
  if (!baseUri.endsWith("/")) {
    return baseUri;
  }
  const cleanName = url.split("?")[0]?.split("/").pop() || "document.pdf";
  return `${baseUri}${cleanName}`;
}

interface FakeDownloadFileOptions {
  headers?: Record<string, string>;
  idempotent?: boolean;
  onProgress?: (data: { bytesWritten: number; totalBytes: number }) => void;
  signal?: AbortSignal;
}

interface FakeFilePreviewOptions {
  title?: string;
  mimeType?: string;
  initialIndex?: number;
}

export function mockCreateFileSystemModule() {
  class FakeDirectory {
    readonly uri: string;

    constructor(...uris: (string | { uri: string })[]) {
      const joined = joinPathUris(...uris);
      this.uri = joined.endsWith("/") ? joined : `${joined}/`;
    }

    get exists(): boolean {
      return true;
    }

    create(): void {}
  }

  class FakeFile {
    readonly uri: string;

    constructor(...uris: (string | { uri: string })[]) {
      this.uri = joinPathUris(...uris);
    }

    get exists(): boolean {
      return deviceState.fileSystem.files.has(this.uri);
    }

    get size(): number | null {
      const content = deviceState.fileSystem.files.get(this.uri);
      return content !== undefined ? content.length : null;
    }

    async text(): Promise<string> {
      return deviceState.fileSystem.files.get(this.uri) ?? "";
    }

    async bytes(): Promise<Uint8Array> {
      return new TextEncoder().encode(deviceState.fileSystem.files.get(this.uri) ?? "");
    }

    write(content: string): void {
      deviceState.fileSystem.files.set(this.uri, content);
    }

    delete(): void {
      deviceState.fileSystem.files.delete(this.uri);
    }

    async canPreview(_options?: { mimeType?: string }): Promise<boolean> {
      if (deviceState.fileSystem.nextPreviewError) {
        throw deviceState.fileSystem.nextPreviewError;
      }
      if (!this.exists) {
        return false;
      }
      return deviceState.fileSystem.canPreviewResult ?? true;
    }

    async preview(options?: { title?: string; mimeType?: string }): Promise<void> {
      if (deviceState.fileSystem.nextPreviewError) {
        throw deviceState.fileSystem.nextPreviewError;
      }
      if (!this.exists || deviceState.fileSystem.canPreviewResult === false) {
        throw new Error(`File cannot be previewed: ${this.uri}`);
      }
      deviceState.fileSystem.previews.push({
        uris: [this.uri],
        title: options?.title,
        mimeType: options?.mimeType,
      });
    }

    static async canPreview(
      input: FakeFile | FakeFile[],
      options?: { mimeType?: string },
    ): Promise<boolean> {
      const files = Array.isArray(input) ? [...input] : [input];
      if (files.length === 0) {
        throw new RangeError("At least one file is required for a preview.");
      }
      for (const file of files) {
        if (!(file instanceof FakeFile)) {
          throw new TypeError("Preview input must contain File instances.");
        }
      }
      if (files.length > 1 && deviceState.platformOS !== "ios") {
        return false;
      }
      const results = await Promise.all(files.map((file) => file.canPreview(options)));
      return results.every(Boolean);
    }

    static async preview(
      input: FakeFile | FakeFile[],
      options?: FakeFilePreviewOptions,
    ): Promise<void> {
      const files = Array.isArray(input) ? [...input] : [input];
      if (files.length === 0) {
        throw new RangeError("At least one file is required for a preview.");
      }
      for (const file of files) {
        if (!(file instanceof FakeFile)) {
          throw new TypeError("Preview input must contain File instances.");
        }
      }
      const initialIndex = options?.initialIndex ?? 0;
      if (!Number.isInteger(initialIndex) || initialIndex < 0 || initialIndex >= files.length) {
        throw new RangeError("initialIndex must be an integer within the preview collection.");
      }
      if (
        files.length > 1 &&
        (options?.title !== undefined || options?.mimeType !== undefined)
      ) {
        throw new TypeError("title and mimeType are only supported for single-file previews.");
      }
      if (files.length === 1) {
        await files[0].preview({ title: options?.title, mimeType: options?.mimeType });
        return;
      }
      if (deviceState.platformOS !== "ios") {
        throw new Error("Multiple file preview is only supported on iOS.");
      }
      if (deviceState.fileSystem.nextPreviewError) {
        throw deviceState.fileSystem.nextPreviewError;
      }
      if (deviceState.fileSystem.canPreviewResult === false || files.some((file) => !file.exists)) {
        throw new Error("One or more files cannot be previewed.");
      }
      deviceState.fileSystem.previews.push({
        uris: files.map((file) => file.uri),
        initialIndex,
      });
    }

    static async downloadFileAsync(
      url: string,
      destination: string | { uri: string },
      options?: FakeDownloadFileOptions,
    ): Promise<FakeFile> {
      if (options?.signal?.aborted) {
        const abortError = new Error("The operation was aborted.");
        abortError.name = "AbortError";
        throw abortError;
      }
      if (deviceState.fileSystem.nextDownloadError) {
        throw deviceState.fileSystem.nextDownloadError;
      }
      const destinationUri = resolveFileUri(destination);
      const localUri = joinDestinationUri(destination, url);
      if (!options?.idempotent && deviceState.fileSystem.files.has(localUri)) {
        const existsError = new Error(`DestinationAlreadyExists: File already exists at ${localUri}`);
        existsError.name = "DestinationAlreadyExists";
        throw existsError;
      }
      const content = `downloaded:${url}`;
      deviceState.fileSystem.files.set(localUri, content);
      deviceState.fileSystem.downloads.push({ url, destinationUri, localUri });
      options?.onProgress?.({ bytesWritten: content.length, totalBytes: content.length });
      return new FakeFile(localUri);
    }
  }

  return {
    Paths: {
      cache: new FakeDirectory(DEFAULT_CACHE_DIR),
      document: new FakeDirectory(DEFAULT_DOCUMENT_DIR),
      bundle: new FakeDirectory(DEFAULT_BUNDLE_DIR),
      join: (...parts: (string | { uri: string })[]) => joinPathUris(...parts),
    },
    Directory: FakeDirectory,
    File: FakeFile,
  };
}

export function mockCreateFileSystemLegacyModule() {
  return {
    documentDirectory: DEFAULT_DOCUMENT_DIR,
    cacheDirectory: DEFAULT_CACHE_DIR,
    async downloadAsync(url: string, fileUri: string) {
      if (deviceState.fileSystem.nextDownloadError) {
        throw deviceState.fileSystem.nextDownloadError;
      }
      deviceState.fileSystem.files.set(fileUri, `downloaded:${url}`);
      deviceState.fileSystem.downloads.push({
        url,
        destinationUri: fileUri,
        localUri: fileUri,
      });
      return {
        uri: fileUri,
        status: 200,
        headers: { "content-type": "application/pdf" },
      };
    },
    async getInfoAsync(fileUri: string) {
      const content = deviceState.fileSystem.files.get(fileUri);
      if (content === undefined) {
        return { exists: false, isDirectory: false, uri: fileUri };
      }
      return {
        exists: true,
        isDirectory: false,
        uri: fileUri,
        size: content.length,
      };
    },
    async readAsStringAsync(fileUri: string): Promise<string> {
      return deviceState.fileSystem.files.get(fileUri) ?? "";
    },
    async writeAsStringAsync(fileUri: string, contents: string): Promise<void> {
      deviceState.fileSystem.files.set(fileUri, contents);
    },
    async deleteAsync(fileUri: string): Promise<void> {
      deviceState.fileSystem.files.delete(fileUri);
    },
    async makeDirectoryAsync(): Promise<void> {},
  };
}

export function mockCreateWebBrowserModule() {
  return {
    WebBrowserResultType: {
      CANCEL: "cancel",
      DISMISS: "dismiss",
      OPENED: "opened",
      LOCKED: "locked",
    },
    WebBrowserPresentationStyle: {
      FULL_SCREEN: "fullScreen",
      PAGE_SHEET: "pageSheet",
      FORM_SHEET: "formSheet",
      CURRENT_CONTEXT: "currentContext",
      OVER_FULL_SCREEN: "overFullScreen",
      OVER_CURRENT_CONTEXT: "overCurrentContext",
      POPOVER: "popover",
      AUTOMATIC: "automatic",
    },
    async openBrowserAsync(
      url: string,
      options?: WebBrowserOpenOptions,
    ): Promise<WebBrowserResult> {
      deviceState.webBrowser.calls.push({ url, options });
      if (deviceState.webBrowser.shouldThrow) {
        throw new Error("Could not open browser.");
      }
      return deviceState.webBrowser.nextResult;
    },
    async dismissBrowser(): Promise<void> {},
    async openAuthSessionAsync(url: string): Promise<WebBrowserResult> {
      deviceState.webBrowser.calls.push({ url });
      return deviceState.webBrowser.nextResult;
    },
  };
}

export function mockCreateClipboardModule() {
  return {
    async setStringAsync(text: string): Promise<boolean> {
      if (deviceState.clipboard.shouldThrow) {
        throw new Error("Clipboard unavailable");
      }
      deviceState.clipboard.text = text;
      return true;
    },
    async getStringAsync(): Promise<string> {
      return deviceState.clipboard.text;
    },
    async hasStringAsync(): Promise<boolean> {
      return deviceState.clipboard.text.length > 0;
    },
    addClipboardListener() {
      return { remove: () => {} };
    },
  };
}

export function mockCreateDeviceModule() {
  const deviceModule = {
    DeviceType: {
      UNKNOWN: 0,
      PHONE: 1,
      TABLET: 2,
      DESKTOP: 3,
      TV: 4,
    },
    async getDeviceTypeAsync() {
      return 1;
    },
  };

  Object.defineProperty(deviceModule, "isDevice", {
    enumerable: true,
    get: () => deviceState.deviceInfo.isDevice,
  });
  Object.defineProperty(deviceModule, "osName", {
    enumerable: true,
    get: () => deviceState.deviceInfo.osName,
  });
  Object.defineProperty(deviceModule, "modelName", {
    enumerable: true,
    get: () => deviceState.deviceInfo.modelName,
  });
  Object.defineProperty(deviceModule, "brand", {
    enumerable: true,
    get: () => deviceState.deviceInfo.brand,
  });

  return deviceModule;
}

export function mockCreateConstantsModule() {
  const constantsObject = {
    ExecutionEnvironment: {
      Bare: "bare",
      Standalone: "standalone",
      StoreClient: "storeClient",
    },
    AppOwnership: {
      Expo: "expo",
      Standalone: "standalone",
      Guest: "guest",
    },
  };

  Object.defineProperty(constantsObject, "expoConfig", {
    enumerable: true,
    get: () => ({
      name: "Fides",
      slug: "Fides",
      extra: {
        router: { asyncRoutes: { web: false } },
        eas: deviceState.easProjectId ? { projectId: deviceState.easProjectId } : undefined,
      },
    }),
  });

  Object.defineProperty(constantsObject, "easConfig", {
    enumerable: true,
    get: () => (deviceState.easProjectId ? { projectId: deviceState.easProjectId } : null),
  });

  return {
    __esModule: true,
    default: constantsObject,
  };
}

export function mockCreateImagePickerModule() {
  return {
    MediaTypeOptions: {
      All: "All",
      Videos: "Videos",
      Images: "Images",
    },
    PermissionStatus: {
      GRANTED: "granted",
      DENIED: "denied",
      UNDETERMINED: "undetermined",
    },
    async requestMediaLibraryPermissionsAsync() {
      return deviceState.imagePicker.permission;
    },
    async getMediaLibraryPermissionsAsync() {
      return deviceState.imagePicker.permission;
    },
    async requestCameraPermissionsAsync() {
      return deviceState.imagePicker.permission;
    },
    async launchImageLibraryAsync(): Promise<ImagePickerResult> {
      return deviceState.imagePicker.nextResult;
    },
    async launchCameraAsync(): Promise<ImagePickerResult> {
      return deviceState.imagePicker.nextResult;
    },
  };
}

export function mockCreateImageModule() {
  function FakeExpoImage(props: FakeExpoImageProps) {
    const uri = typeof props.source === "object" && props.source !== null
      ? props.source.uri
      : undefined;
    const { onError, onLoad, accessibilityLabel, children } = props;
    const onErrorRef = useRef(onError);
    const onLoadRef = useRef(onLoad);
    onErrorRef.current = onError;
    onLoadRef.current = onLoad;

    useEffect(() => {
      if (uri && deviceState.image.failingUris.has(uri)) {
        onErrorRef.current?.({ error: "Failed to load image" });
      } else {
        onLoadRef.current?.();
      }
    }, [uri]);

    return createElement(View, { accessibilityLabel }, children);
  }

  return {
    Image: FakeExpoImage,
    ImageBackground: FakeExpoImage,
    useImage: () => null,
  };
}

export function mockCreateVectorIconsModule() {
  function createMockIconSet() {
    function MockIcon(_props: { name?: string; size?: number; color?: string; style?: unknown }) {
      return createElement(View, {
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants",
      });
    }
    MockIcon.glyphMap = {} as Record<string, number>;
    return MockIcon;
  }

  const Ionicons = createMockIconSet();
  const MaterialIcons = createMockIconSet();
  const MaterialCommunityIcons = createMockIconSet();
  const Feather = createMockIconSet();
  const FontAwesome = createMockIconSet();
  const FontAwesome5 = createMockIconSet();
  const FontAwesome6 = createMockIconSet();
  const AntDesign = createMockIconSet();
  const Entypo = createMockIconSet();
  const EvilIcons = createMockIconSet();
  const Foundation = createMockIconSet();
  const Octicons = createMockIconSet();
  const SimpleLineIcons = createMockIconSet();
  const Zocial = createMockIconSet();

  return {
    Ionicons,
    MaterialIcons,
    MaterialCommunityIcons,
    Feather,
    FontAwesome,
    FontAwesome5,
    FontAwesome6,
    AntDesign,
    Entypo,
    EvilIcons,
    Foundation,
    Octicons,
    SimpleLineIcons,
    Zocial,
    createIconSet: () => createMockIconSet(),
  };
}

export function mockCreateMontserratFontsModule() {
  return {
    MontserratAlternates_600SemiBold: 1,
    useFonts: () => [true, null] as const,
  };
}
