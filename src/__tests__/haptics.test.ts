import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { createElement } from "react";
import { Platform } from "react-native";
import LoginScreen from "../app/login";
import {
  triggerErrorHaptic,
  triggerImpactHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from "../services/haptics";

const mockSignIn = jest.fn();
const mockSignInWithBiometric = jest.fn();
const mockHasStoredSession = jest.fn();
const mockRouterPush = jest.fn();

jest.mock("expo-haptics", () => ({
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
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    back: jest.fn(),
  }),
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    session: null,
    user: null,
    locked: false,
    biometricAvailable: true,
    biometricLoginEnabled: true,
    biometricSessionStored: true,
    loading: false,
    configError: null,
    signIn: mockSignIn,
    signInWithBiometric: mockSignInWithBiometric,
    hasStoredSession: mockHasStoredSession,
  }),
}));

jest.setTimeout(15000);

describe("haptics service", () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
  });

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
  });

  it("triggers matching native expo-haptics calls on iOS and Android", async () => {
    await triggerSuccessHaptic();
    await triggerWarningHaptic();
    await triggerErrorHaptic();
    await triggerSelectionHaptic();
    await triggerImpactHaptic();

    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(
      1,
      Haptics.NotificationFeedbackType.Success,
    );
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(
      2,
      Haptics.NotificationFeedbackType.Warning,
    );
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(
      3,
      Haptics.NotificationFeedbackType.Error,
    );
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);

    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    await triggerImpactHaptic(Haptics.ImpactFeedbackStyle.Heavy);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
  });

  it("acts as a strict no-op on web", async () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });

    await triggerSuccessHaptic();
    await triggerWarningHaptic();
    await triggerErrorHaptic();
    await triggerSelectionHaptic();
    await triggerImpactHaptic();

    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("swallows errors when device haptics reject", async () => {
    jest
      .mocked(Haptics.notificationAsync)
      .mockRejectedValueOnce(new Error("Haptics unavailable"));
    jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error("No vibrator"));
    jest.mocked(Haptics.impactAsync).mockRejectedValueOnce(new Error("Unsupported"));

    await expect(triggerErrorHaptic()).resolves.toBeUndefined();
    await expect(triggerSelectionHaptic()).resolves.toBeUndefined();
    await expect(triggerImpactHaptic()).resolves.toBeUndefined();
  });
});

describe("LoginScreen failure haptics", () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    mockHasStoredSession.mockResolvedValue(true);
  });

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
  });

  it("triggers error haptic when email or password is empty", async () => {
    const screen = await render(createElement(LoginScreen));
    await fireEvent.press(screen.getByText("Masuk"));

    await waitFor(() => {
      expect(screen.getByText("Masukkan email dan kata sandi.")).toBeTruthy();
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("triggers error haptic when signIn rejects credentials", async () => {
    mockSignIn.mockRejectedValueOnce(new Error("Invalid login credentials"));
    const screen = await render(createElement(LoginScreen));

    await fireEvent.changeText(
      screen.getByPlaceholderText("nama@kampus.ac.id"),
      "user@kampus.ac.id",
    );
    await fireEvent.changeText(screen.getByPlaceholderText("••••••••"), "wrongpass");
    await fireEvent.press(screen.getByText("Masuk"));

    await waitFor(() => {
      expect(screen.getByText("Invalid login credentials")).toBeTruthy();
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("triggers error haptic when biometric login fails", async () => {
    mockSignInWithBiometric.mockRejectedValueOnce(new Error("Verifikasi gagal. Coba lagi."));
    const screen = await render(createElement(LoginScreen));

    const biometricButton = await screen.findByLabelText("Masuk dengan biometrik");
    await fireEvent.press(biometricButton);

    await waitFor(() => {
      expect(screen.getByText("Verifikasi gagal. Coba lagi.")).toBeTruthy();
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});
