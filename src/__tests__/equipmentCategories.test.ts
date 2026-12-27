import {
  EQUIPMENT_CATEGORIES,
  generateNextAssetCode,
  getCategoryPrefix,
  normalizeEquipmentCategory,
} from "../constants/equipmentCategories";

describe("equipmentCategories", () => {
  it("defines the 7 expected categories and prefixes", () => {
    expect(EQUIPMENT_CATEGORIES.map((c) => c.prefix)).toEqual([
      "NET",
      "PWR",
      "PER",
      "DSP",
      "STR",
      "ELK",
      "OTH",
    ]);
    expect(getCategoryPrefix("Jaringan")).toBe("NET");
    expect(getCategoryPrefix("Daya & Kabel")).toBe("PWR");
    expect(getCategoryPrefix("Kategori Asing")).toBe("OTH");
    expect(getCategoryPrefix(null)).toBe("OTH");
  });

  it("normalizes unknown or empty categories to Lainnya", () => {
    expect(normalizeEquipmentCategory("periferal")).toBe("Periferal");
    expect(normalizeEquipmentCategory("Unknown")).toBe("Lainnya");
    expect(normalizeEquipmentCategory(null)).toBe("Lainnya");
  });

  it("generates sequential asset codes per category handling gaps and casing", () => {
    expect(generateNextAssetCode("Jaringan", [])).toBe("FIDES-NET-001");
    expect(
      generateNextAssetCode("Jaringan", [
        "FIDES-NET-001",
        "fides-net-005",
        "FIDES-PWR-010",
      ]),
    ).toBe("FIDES-NET-006");
    expect(
      generateNextAssetCode("Elektronika", ["FIDES-NET-001", "CUSTOM-1"]),
    ).toBe("FIDES-ELK-001");
    expect(generateNextAssetCode("Tidak dikenal", ["FIDES-OTH-002"])).toBe(
      "FIDES-OTH-003",
    );
  });
});
