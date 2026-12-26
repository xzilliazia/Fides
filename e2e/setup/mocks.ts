import { jest } from "@jest/globals";
import type * as SupabaseJs from "@supabase/supabase-js";
import { mockCreateSupabaseClient } from "../helpers/fakeBackend";
import {
  mockCreateCameraModule,
  mockCreateClipboardModule,
  mockCreateConstantsModule,
  mockCreateDeviceModule,
  mockCreateExpoModule,
  mockCreateFileSystemLegacyModule,
  mockCreateFileSystemModule,
  mockCreateHapticsModule,
  mockCreateImageModule,
  mockCreateImagePickerModule,
  mockCreateLocalAuthModule,
  mockCreateMontserratFontsModule,
  mockCreateNotificationsModule,
  mockCreateSecureStoreModule,
  mockCreateSplashScreenModule,
  mockCreateVectorIconsModule,
  mockCreateWebBrowserModule,
  mockInstallReactNativeHooks,
} from "../helpers/fakeDevice";

jest.mock("expo", () => mockCreateExpoModule());
jest.mock("expo-notifications", () => mockCreateNotificationsModule());
jest.mock("expo-splash-screen", () => mockCreateSplashScreenModule());
jest.mock("expo-secure-store", () => mockCreateSecureStoreModule());
jest.mock("expo-local-authentication", () => mockCreateLocalAuthModule());
jest.mock("expo-haptics", () => mockCreateHapticsModule());
jest.mock("expo-camera", () => mockCreateCameraModule());
jest.mock("expo-file-system", () => mockCreateFileSystemModule());
jest.mock("expo-file-system/legacy", () => mockCreateFileSystemLegacyModule());
jest.mock("expo-web-browser", () => mockCreateWebBrowserModule());
jest.mock("expo-clipboard", () => mockCreateClipboardModule());
jest.mock("expo-device", () => mockCreateDeviceModule());
jest.mock("expo-constants", () => mockCreateConstantsModule());
jest.mock("expo-image-picker", () => mockCreateImagePickerModule());
jest.mock("expo-image", () => mockCreateImageModule());
jest.mock("@expo/vector-icons", () => mockCreateVectorIconsModule());
jest.mock("@expo-google-fonts/montserrat-alternates", () => mockCreateMontserratFontsModule());
jest.mock("@supabase/supabase-js", () => ({
  ...jest.requireActual<typeof SupabaseJs>("@supabase/supabase-js"),
  createClient: (
    supabaseUrl: string,
    supabaseKey: string,
    options?: Parameters<typeof SupabaseJs.createClient>[2],
  ) => mockCreateSupabaseClient(supabaseUrl, supabaseKey, options),
}));

mockInstallReactNativeHooks();
