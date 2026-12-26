import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import {
  getSupabaseClient,
  getSupabaseStorageKey,
  hasPersistedSupabaseSession,
} from "../../src/services/supabase";
import {
  getFakeBackendState,
  resetFakeBackend,
  seedEquipment,
  seedNotifications,
  seedUsers,
} from "./fakeBackend";
import {
  getFileSystemPreviews,
  getHapticCalls,
  getSecureStoreMap,
  resetFakeDevice,
  setPlatformOS,
  triggerAppStateChange,
  triggerNotificationResponse,
} from "./fakeDevice";
import {
  act,
  fireEvent,
  loginWithCredentials,
  navigateHomeFeature,
  renderFidesApp,
  scanEquipmentAndSubmitLoan,
  screen,
  waitFor,
} from "./renderApp";

interface FakeNotificationsTableClient {
  from(table: "user_notifications"): {
    select(columns: string): {
      gte(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): Promise<{
          data: { id: string; created_at: string }[] | null;
          error: unknown;
        }>;
      };
    };
    insert(row: {
      recipient_id: string;
      event_type: string;
      title: string;
      body: string;
      data: { screen: string };
    }): {
      select(columns: string): {
        single(): Promise<{
          data: { id: string; data: { screen: string } | null } | null;
          error: unknown;
        }>;
      };
    };
  };
}

describe("E2E-1 Stateful Harness Sanity", () => {
  beforeEach(() => {
    resetFakeBackend();
    resetFakeDevice();
  });

  it("isolates web-first getSupabaseClient() from native SecureStore and clears persisted sessions on resetFakeBackend()", async () => {
    seedUsers([
      {
        email: "web-first@kampus.ac.id",
        password: "Password123!",
        fullName: "Web First User",
      },
    ]);

    setPlatformOS("web");
    const client = getSupabaseClient();
    const webSignIn = await client.auth.signInWithPassword({
      email: "web-first@kampus.ac.id",
      password: "Password123!",
    });
    expect(webSignIn.error).toBeNull();
    expect(await hasPersistedSupabaseSession()).toBe(true);
    expect(getSecureStoreMap().size).toBe(0);

    // Switch back to native iOS without resetting the module-scoped supabase.ts client.
    resetFakeDevice();
    expect(Platform.OS).toBe("ios");
    const iosSignIn = await client.auth.signInWithPassword({
      email: "web-first@kampus.ac.id",
      password: "Password123!",
    });
    expect(iosSignIn.error).toBeNull();
    expect(await hasPersistedSupabaseSession()).toBe(true);
    const storageKey = getSupabaseStorageKey();
    expect(storageKey).toBeTruthy();
    expect(globalThis.localStorage.getItem(storageKey ?? "")).toBeNull();

    // resetFakeBackend() alone (without resetFakeDevice()) must clear persisted auth keys.
    resetFakeBackend();
    expect(await hasPersistedSupabaseSession()).toBe(false);
  });

  it("persists session synchronously on seedUsers({ active: true }) and records signOutCalls", async () => {
    seedUsers([
      {
        email: "active@kampus.ac.id",
        password: "Password123!",
        fullName: "Active Seeded",
        active: true,
      },
    ]);

    getSupabaseClient();
    expect(await hasPersistedSupabaseSession()).toBe(true);

    const signOutResult = await getSupabaseClient().auth.signOut({ scope: "local" });
    expect(signOutResult.error).toBeNull();
    expect(await hasPersistedSupabaseSession()).toBe(false);

    const state = getFakeBackendState();
    expect(state.signOutCalls).toHaveLength(1);
    expect(state.signOutCalls[0].scope).toBe("local");
    expect(typeof state.signOutCalls[0].calledAt).toBe("string");
  });

  it("preserves file:/// scheme in Paths.join, supports File.canPreview/preview, and enforces idempotent downloads", async () => {
    const joinedUri = Paths.join(Paths.document, "sop.pdf");
    const targetFile = new File(Paths.document, "sop.pdf");

    expect(joinedUri).toBe("file:///fake-documents/sop.pdf");
    expect(joinedUri).toBe(targetFile.uri);
    expect(await File.canPreview(targetFile)).toBe(false);

    const downloaded = await File.downloadFileAsync(
      "https://fides-e2e.supabase.co/storage/v1/object/public/lab-documents/sop.pdf",
      targetFile,
    );
    expect(downloaded.exists).toBe(true);
    expect(await File.canPreview(downloaded)).toBe(true);

    await File.preview(downloaded, { title: "SOP Lab", mimeType: "application/pdf" });
    const previews = getFileSystemPreviews();
    expect(previews).toEqual([
      {
        uris: ["file:///fake-documents/sop.pdf"],
        title: "SOP Lab",
        mimeType: "application/pdf",
      },
    ]);

    await expect(
      File.downloadFileAsync(
        "https://fides-e2e.supabase.co/storage/v1/object/public/lab-documents/sop.pdf",
        targetFile,
      ),
    ).rejects.toThrow(/DestinationAlreadyExists/);

    const overwritten = await File.downloadFileAsync(
      "https://fides-e2e.supabase.co/storage/v1/object/public/lab-documents/sop.pdf",
      targetFile,
      { idempotent: true },
    );
    expect(overwritten.uri).toBe("file:///fake-documents/sop.pdf");
  });

  it("orders ISO timestamps chronologically, projects without leaking relation columns, deep-clones inserts, and validates refresh_token in setSession", async () => {
    const [borrower] = seedUsers([
      {
        email: "query-edge@kampus.ac.id",
        password: "Password123!",
        fullName: "Query Edge",
      },
    ]);
    const [equipment] = seedEquipment([
      {
        asset_code: "EQ-EDGE-1",
        name: "Spektrofotometer",
        status: "available",
      },
    ]);

    const client = getSupabaseClient();
    const signInRes = await client.auth.signInWithPassword({
      email: "query-edge@kampus.ac.id",
      password: "Password123!",
    });
    expect(signInRes.error).toBeNull();
    const validAccessToken = signInRes.data.session?.access_token ?? "";
    expect(validAccessToken).toBeTruthy();

    // Unrecognized refresh_token must be rejected even when access_token is valid.
    const badSetSession = await client.auth.setSession({
      access_token: validAccessToken,
      refresh_token: "garbage-nonexistent-refresh-token",
    });
    expect(badSetSession.error).not.toBeNull();

    // Chronological ISO ordering across "Z" and ".500Z".
    seedNotifications([
      {
        id: "n2",
        recipient_id: borrower.id,
        created_at: "2026-12-25T10:00:00.500Z",
      },
      {
        id: "n3",
        recipient_id: borrower.id,
        created_at: "2026-12-25T09:59:59.000Z",
      },
      {
        id: "n1",
        recipient_id: borrower.id,
        created_at: "2026-12-25T10:00:00Z",
      },
    ]);

    const notificationsClient = client as unknown as FakeNotificationsTableClient;
    const orderedNotifs = await notificationsClient
      .from("user_notifications")
      .select("id, created_at")
      .gte("created_at", "2026-12-25T10:00:00.000Z")
      .order("created_at", { ascending: true });
    expect(orderedNotifs.error).toBeNull();
    expect(orderedNotifs.data?.map((item) => item.id)).toEqual(["n1", "n2"]);

    // Relation embed columns inside parentheses must not leak into outer row keys.
    await client.rpc("request_equipment_loan", { p_asset_code: equipment.asset_code });
    const projectedLoans = await client
      .from("equipment_loans")
      .select("id, equipment(id, status, name)");
    expect(projectedLoans.error).toBeNull();
    expect(projectedLoans.data).toHaveLength(1);
    expect(Object.keys(projectedLoans.data?.[0] ?? {})).toEqual(["id"]);

    // Insert must deep-clone nested objects so caller mutations cannot corrupt stored rows.
    const insertPayload = {
      recipient_id: borrower.id,
      event_type: "loan_approved",
      title: "Mutate Check",
      body: "Body",
      data: { screen: "/loans" },
    };
    const insertedNotif = await notificationsClient
      .from("user_notifications")
      .insert(insertPayload)
      .select("*")
      .single();
    expect(insertedNotif.error).toBeNull();
    insertPayload.data.screen = "/mutated";

    const storedNotif = getFakeBackendState().tables.user_notifications.find(
      (item) => item.id === insertedNotif.data?.id,
    );
    expect(storedNotif?.data).toEqual({ screen: "/loans" });
  });

  it("boots real _layout.tsx, signs in, persists Supabase session, and locks on background", async () => {
    seedUsers([
      {
        email: "mahasiswa@kampus.ac.id",
        password: "Password123!",
        fullName: "Mahasiswa Lab",
      },
    ]);

    const app = await renderFidesApp();
    expect(await screen.findByText("Selamat datang")).toBeTruthy();

    await loginWithCredentials("mahasiswa@kampus.ac.id", "Password123!");

    expect(await screen.findByText("Halo, Mahasiswa Lab.")).toBeTruthy();
    expect(app.getPathname()).toBe("/home");
    expect(await hasPersistedSupabaseSession()).toBe(true);

    // Enable biometric protection on Profile screen so background lock activates.
    await navigateHomeFeature("Token aman");
    expect(await screen.findByText("Token aman")).toBeTruthy();
    await app.unmount();

    // Re-verify AuthContext AppState background lock when biometricLoginEnabled is active.
    const appWithBio = await renderFidesApp();
    expect(await screen.findByText("Halo, Mahasiswa Lab.")).toBeTruthy();
    await navigateHomeFeature("Token aman");
    const unlockButton = await screen.findByRole("button", {
      name: "Buka dengan biometrik",
    });
    await fireEvent.press(unlockButton);

    const bioSwitch = await screen.findByRole("switch", {
      name: "Proteksi biometrik",
    });
    await fireEvent(bioSwitch, "valueChange", true);
    expect(
      await screen.findByText("Proteksi biometrik diaktifkan untuk sesi ini."),
    ).toBeTruthy();

    await act(async () => {
      triggerAppStateChange("background");
    });
    expect(await screen.findByText("Selamat datang")).toBeTruthy();
    await appWithBio.unmount();
  });

  it("switches Platform.OS across ios, android, and web and resets back to ios", async () => {
    expect(Platform.OS).toBe("ios");
    expect(Platform.select({ ios: "i", android: "a", web: "w" })).toBe("i");

    setPlatformOS("android");
    expect(Platform.OS).toBe("android");
    expect(Platform.select({ ios: "i", android: "a", web: "w" })).toBe("a");

    setPlatformOS("web");
    expect(Platform.OS).toBe("web");
    expect(Platform.select({ ios: "i", android: "a", web: "w" })).toBe("w");

    resetFakeDevice();
    expect(Platform.OS).toBe("ios");
  });

  it("drives camera barcode scan to equipment lookup, loan RPC, and notification deep-link", async () => {
    const [borrower] = seedUsers([
      {
        email: "peminjam@kampus.ac.id",
        password: "Password123!",
        fullName: "Peminjam Satu",
        active: true,
      },
      {
        email: "fo@kampus.ac.id",
        password: "Password123!",
        fullName: "Admin",
        role: "admin",
      },
    ]);
    seedEquipment([
      {
        asset_code: "OSC-001",
        name: "Osiloskop Digital",
        category: "Elektronika",
        status: "available",
      },
    ]);

    const app = await renderFidesApp();
    expect(await screen.findByText("Halo, Peminjam Satu.")).toBeTruthy();

    await navigateHomeFeature("Pindai alat");
    expect(await screen.findByText("Arahkan kamera ke QR atau barcode alat.")).toBeTruthy();

    await scanEquipmentAndSubmitLoan("OSC-001");

    expect(
      await screen.findByText("Permintaan terkirim. Tunggu persetujuan Admin."),
    ).toBeTruthy();

    const state = getFakeBackendState();
    expect(state.tables.equipment_loans).toHaveLength(1);
    expect(state.tables.equipment_loans[0].borrower_id).toBe(borrower.id);
    expect(state.tables.user_notifications).toHaveLength(1);
    expect(getHapticCalls().length).toBeGreaterThanOrEqual(2);

    // Trigger notification response deep-link to /loans.
    await act(async () => {
      triggerNotificationResponse({ screen: "/loans" });
    });
    await waitFor(() => {
      expect(app.getPathname()).toBe("/loans");
    });
    expect(await screen.findByText("Peminjaman saya")).toBeTruthy();
  });
});
