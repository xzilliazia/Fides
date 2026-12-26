import type { Session } from "@supabase/supabase-js";
import type { EquipmentRow } from "../services/database.types";
import { getEquipmentCatalog, isAdmin } from "../services/loans";
import { getSupabaseClient } from "../services/supabase";

jest.mock("expo-notifications", () => ({}));

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

jest.mock("../services/notifications", () => ({
  requestNotificationPermissionAsync: jest.fn(),
  triggerLoanPushDispatchAsync: jest.fn(),
}));

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(),
}));

describe("getEquipmentCatalog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns available and on_loan equipment ordered by name ascending", async () => {
    const sampleRows: EquipmentRow[] = [
      {
        id: "eq-1",
        asset_code: "FDS-001",
        name: "Mikroskop Binokuler",
        category: "Optik",
        description: "Mikroskop laboratorium untuk pengamatan preparat.",
        image_url: "https://example.com/mikroskop.jpg",
        status: "available",
        created_at: "2026-12-20T08:00:00.000Z",
      },
      {
        id: "eq-2",
        asset_code: "FDS-002",
        name: "Osiloskop Digital",
        category: "Elektronika",
        description: "Osiloskop dua kanal 100 MHz.",
        image_url: null,
        status: "on_loan",
        created_at: "2026-12-21T09:00:00.000Z",
      },
    ];

    const order = jest.fn().mockResolvedValue({ data: sampleRows, error: null });
    const select = jest.fn().mockReturnValue({ order });
    const from = jest.fn().mockReturnValue({ select });
    (getSupabaseClient as jest.Mock).mockReturnValue({ from });

    const result = await getEquipmentCatalog();

    expect(from).toHaveBeenCalledWith("equipment");
    expect(select).toHaveBeenCalledWith(
      "id,asset_code,name,category,description,image_url,status,created_at",
    );
    expect(order).toHaveBeenCalledWith("name", { ascending: true });
    expect(result).toEqual(sampleRows);
  });

  it("propagates Supabase errors when loading the equipment catalog fails", async () => {
    const dbError = new Error("permission denied");
    const order = jest.fn().mockResolvedValue({ data: null, error: dbError });
    const select = jest.fn().mockReturnValue({ order });
    const from = jest.fn().mockReturnValue({ select });
    (getSupabaseClient as jest.Mock).mockReturnValue({ from });

    await expect(getEquipmentCatalog()).rejects.toThrow("permission denied");
  });
});

describe("isAdmin", () => {
  it("returns true only when app_metadata.role is admin", () => {
    const buildSession = (role?: string) =>
      ({ user: { app_metadata: role ? { role } : {} } }) as unknown as Session;

    expect(isAdmin(buildSession("admin"))).toBe(true);
    expect(isAdmin(buildSession("front_office"))).toBe(false);
    expect(isAdmin(buildSession())).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});
