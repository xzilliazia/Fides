import {
  createEquipment,
  deleteOrArchiveEquipment,
  getAdminDashboardStats,
} from "../services/admin";
import { getSupabaseClient } from "../services/supabase";

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(),
}));

jest.mock("../services/loans", () => ({
  addEquipmentDetails: jest.fn(async (loans) => loans),
}));

const mockedGetSupabaseClient = getSupabaseClient as jest.Mock;

describe("admin service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects empty asset_code or name in createEquipment", async () => {
    await expect(
      createEquipment({
        asset_code: "  ",
        name: "MikroTik",
        category: null,
        description: null,
        image_url: null,
        status: "available",
      }),
    ).rejects.toThrow("Kode alat wajib diisi.");

    await expect(
      createEquipment({
        asset_code: "FIDES-NET-009",
        name: " ",
        category: null,
        description: null,
        image_url: null,
        status: "available",
      }),
    ).rejects.toThrow("Nama alat wajib diisi.");
  });

  it("deletes unused equipment directly", async () => {
    const limit = jest.fn().mockResolvedValue({ data: [], error: null });
    const inFilter = jest.fn().mockReturnValue({ limit });
    const loanEq = jest.fn().mockReturnValue({ in: inFilter });
    const eq = jest.fn().mockResolvedValue({ error: null });
    const del = jest.fn().mockReturnValue({ eq });
    mockedGetSupabaseClient.mockReturnValue({
      from: jest.fn((table: string) => {
        if (table === "equipment_loans") {
          return { select: jest.fn().mockReturnValue({ eq: loanEq }) };
        }
        return { delete: del };
      }),
    });

    await expect(deleteOrArchiveEquipment("eq-1")).resolves.toBe("deleted");
    expect(eq).toHaveBeenCalledWith("id", "eq-1");
  });

  it("blocks deleting equipment while an active loan exists", async () => {
    const limit = jest
      .fn()
      .mockResolvedValue({ data: [{ id: "loan-1", status: "return_pending" }], error: null });
    const inFilter = jest.fn().mockReturnValue({ limit });
    const loanEq = jest.fn().mockReturnValue({ in: inFilter });
    const del = jest.fn();
    const update = jest.fn();

    mockedGetSupabaseClient.mockReturnValue({
      from: jest.fn((table: string) => {
        if (table === "equipment_loans") {
          return { select: jest.fn().mockReturnValue({ eq: loanEq }) };
        }
        return { delete: del, update };
      }),
    });

    await expect(deleteOrArchiveEquipment("eq-active")).rejects.toThrow(
      "Alat sedang dipinjam atau masih memiliki pengajuan aktif.",
    );
    expect(del).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("archives equipment as retired on foreign-key constraint violation", async () => {
    const limit = jest.fn().mockResolvedValue({ data: [], error: null });
    const inFilter = jest.fn().mockReturnValue({ limit });
    const loanEq = jest.fn().mockReturnValue({ in: inFilter });
    const deleteEq = jest
      .fn()
      .mockResolvedValue({ error: { code: "23503", message: "foreign key" } });
    const updateEq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq: updateEq });

    mockedGetSupabaseClient.mockReturnValue({
      from: jest.fn((table: string) => {
        if (table === "equipment_loans") {
          return { select: jest.fn().mockReturnValue({ eq: loanEq }) };
        }
        return {
          delete: jest.fn().mockReturnValue({ eq: deleteEq }),
          update,
        };
      }),
    });

    await expect(deleteOrArchiveEquipment("eq-2")).resolves.toBe("archived");
    expect(update).toHaveBeenCalledWith({ status: "retired" });
    expect(updateEq).toHaveBeenCalledWith("id", "eq-2");
  });

  it("aggregates dashboard KPI counts accurately", async () => {
    mockedGetSupabaseClient.mockReturnValue({
      from: jest.fn((table: string) => {
        if (table === "equipment") {
          return {
            select: jest.fn().mockResolvedValue({
              data: [{ status: "available" }, { status: "on_loan" }],
              error: null,
            }),
          };
        }
        if (table === "equipment_loans") {
          return {
            select: jest.fn().mockResolvedValue({
              data: [
                { status: "pending" },
                { status: "return_pending" },
                { status: "approved" },
                { status: "returned" },
              ],
              error: null,
            }),
          };
        }
        if (table === "lab_bookings") {
          return {
            select: jest.fn().mockResolvedValue({
              data: [{ status: "pending" }, { status: "approved" }],
              error: null,
            }),
          };
        }
        return {
          select: jest.fn().mockResolvedValue({
            data: [{ id: "d1" }, { id: "d2" }, { id: "d3" }],
            error: null,
          }),
        };
      }),
    });

    await expect(getAdminDashboardStats()).resolves.toEqual({
      pendingRequests: 3,
      activeLoans: 2,
      totalEquipment: 2,
      totalDocuments: 3,
    });
  });
});
