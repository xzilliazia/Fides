export const EQUIPMENT_CATEGORIES = [
  { label: "Jaringan", prefix: "NET" },
  { label: "Daya & Kabel", prefix: "PWR" },
  { label: "Periferal", prefix: "PER" },
  { label: "Display", prefix: "DSP" },
  { label: "Penyimpanan", prefix: "STR" },
  { label: "Elektronika", prefix: "ELK" },
  { label: "Lainnya", prefix: "OTH" },
] as const;

export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number]["label"];

export const DEFAULT_EQUIPMENT_CATEGORY: EquipmentCategory = "Jaringan";

export const EQUIPMENT_CATEGORY_OPTIONS: {
  value: EquipmentCategory;
  label: EquipmentCategory;
}[] = EQUIPMENT_CATEGORIES.map((item) => ({
  value: item.label,
  label: item.label,
}));

const PREFIX_BY_CATEGORY = new Map<string, string>(
  EQUIPMENT_CATEGORIES.map((item) => [item.label.toLowerCase(), item.prefix]),
);

const KNOWN_CATEGORY_BY_LOWER = new Map<string, EquipmentCategory>(
  EQUIPMENT_CATEGORIES.map((item) => [item.label.toLowerCase(), item.label]),
);

/** Returns the 3-letter asset code prefix for a category, falling back to OTH. */
export function getCategoryPrefix(category: string | null | undefined): string {
  const normalized = category?.trim().toLowerCase() ?? "";
  return PREFIX_BY_CATEGORY.get(normalized) ?? "OTH";
}

/** Maps a stored category string to a known category option or Lainnya. */
export function normalizeEquipmentCategory(
  category: string | null | undefined,
): EquipmentCategory {
  const normalized = category?.trim().toLowerCase() ?? "";
  return KNOWN_CATEGORY_BY_LOWER.get(normalized) ?? "Lainnya";
}

/**
 * Generates the next sequential asset code using the FIDES-<PREFIX>-<NNN> pattern.
 */
export function generateNextAssetCode(
  category: string | null | undefined,
  existingCodes: readonly string[],
): string {
  const prefix = getCategoryPrefix(category);
  const pattern = new RegExp(`^FIDES-${prefix}-(\\d+)$`, "i");
  let maxNumber = 0;

  for (const code of existingCodes) {
    const match = pattern.exec(code.trim());
    if (!match) continue;
    const numeric = Number.parseInt(match[1], 10);
    if (Number.isFinite(numeric) && numeric > maxNumber) {
      maxNumber = numeric;
    }
  }

  return `FIDES-${prefix}-${String(maxNumber + 1).padStart(3, "0")}`;
}
