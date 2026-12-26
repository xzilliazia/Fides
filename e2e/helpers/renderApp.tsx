import {
  act,
  fireEvent,
  renderRouter,
  screen,
  testRouter,
  waitFor,
  type RenderRouterResult,
} from "expo-router/testing-library";
import { triggerCameraBarcode } from "./fakeDevice";

const APP_ROUTES_DIR = "src/app";

export interface RenderFidesAppOptions {
  initialUrl?: string;
}

/** Boots the real Expo Router app (`src/app/_layout.tsx`) and waits for initial auth load. */
export async function renderFidesApp(
  options: RenderFidesAppOptions = {},
): Promise<RenderRouterResult> {
  const result = await renderRouter(APP_ROUTES_DIR, {
    initialUrl: options.initialUrl ?? "/",
  });

  await waitFor(() => {
    expect(result.getRouterState()).toBeDefined();
  });

  return result;
}

/** Fills the Login screen credentials and submits the primary Masuk button. */
export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<void> {
  const emailInput = await screen.findByLabelText("Email kampus");
  const passwordInput = screen.getByLabelText("Kata sandi");

  await fireEvent.changeText(emailInput, email);
  await fireEvent.changeText(passwordInput, password);
  await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));
}

/** Opens the Home screen Profile popover menu. */
export async function openProfileMenu(): Promise<void> {
  const profileButton = await screen.findByRole("button", {
    name: "Buka menu Profile",
  });
  await fireEvent.press(profileButton);
}

/** Opens the Profile popover menu and triggers Logout. */
export async function logoutViaProfileMenu(): Promise<void> {
  await openProfileMenu();
  const logoutButton = await screen.findByRole("button", { name: "Logout" });
  await fireEvent.press(logoutButton);
}

/** Presses a Home feature card or row by visible title text or pattern. */
export async function navigateHomeFeature(title: string | RegExp): Promise<void> {
  const feature = await screen.findByText(title);
  await fireEvent.press(feature);
}

/** Simulates scanning an equipment QR code and submitting a loan request. */
export async function scanEquipmentAndSubmitLoan(assetCode: string): Promise<void> {
  await waitFor(() => {
    expect(screen.getByLabelText("Kamera pemindai")).toBeTruthy();
  });

  await act(async () => {
    triggerCameraBarcode({ data: assetCode, type: "qr" });
  });

  const submitButton = await screen.findByRole("button", {
    name: "Ajukan peminjaman",
  });
  await fireEvent.press(submitButton);
}

export { act, fireEvent, screen, testRouter, waitFor };
