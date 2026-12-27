export type DateFilterPreset = "all" | "today" | "7d" | "30d" | "custom";

export interface DateFilterValue {
  preset: DateFilterPreset;
  /** Full 4-digit year (e.g. 2026). */
  year: number;
  /** 1-indexed month (1 = Januari, 12 = Desember). */
  month: number;
  /** 1-indexed day of month (1..31). */
  day: number;
}

export const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

/** Creates the default "Semua Tanggal" filter anchored to the provided date. */
export function createDefaultDateFilter(now: Date = new Date()): DateFilterValue {
  return {
    preset: "all",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/** Returns the number of days in a 1-indexed month for a given year. */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Clamps day into the valid range for the given year and 1-indexed month. */
export function clampDayForMonth(year: number, month: number, day: number): number {
  const maxDay = getDaysInMonth(year, month);
  return Math.min(Math.max(1, day), maxDay);
}

/** Parses YYYY-MM-DD as local midnight or falls back to Date.parse for ISO timestamps. */
function parseRecordStartMs(value: string): number {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0).getTime();
  }
  return Date.parse(value);
}

/** Computes the inclusive local start-of-day timestamp for the given filter, or null for "all". */
export function resolveFilterStartMs(
  filter: DateFilterValue,
  now: Date = new Date(),
): number | null {
  if (filter.preset === "all") return null;

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  );

  if (filter.preset === "today") {
    return startOfToday.getTime();
  }
  if (filter.preset === "7d") {
    startOfToday.setDate(startOfToday.getDate() - 6);
    return startOfToday.getTime();
  }
  if (filter.preset === "30d") {
    startOfToday.setDate(startOfToday.getDate() - 29);
    return startOfToday.getTime();
  }

  const safeDay = clampDayForMonth(filter.year, filter.month, filter.day);
  return new Date(filter.year, filter.month - 1, safeDay, 0, 0, 0, 0).getTime();
}

/** Returns true when the given ISO timestamp or YYYY-MM-DD date is on or after the filter start. */
export function matchesDateSinceFilter(
  isoOrDate: string,
  filter: DateFilterValue,
  now: Date = new Date(),
): boolean {
  const startMs = resolveFilterStartMs(filter, now);
  if (startMs === null) return true;

  const recordMs = parseRecordStartMs(isoOrDate);
  if (!Number.isFinite(recordMs)) return false;
  return recordMs >= startMs;
}

/** Returns a concise Indonesian summary label for the active date filter. */
export function formatDateFilterSummary(filter: DateFilterValue): string {
  if (filter.preset === "all") return "Semua";
  if (filter.preset === "today") return "Hari ini";
  if (filter.preset === "7d") return "7 hari";
  if (filter.preset === "30d") return "30 hari";

  const safeDay = clampDayForMonth(filter.year, filter.month, filter.day);
  const monthShort = SHORT_MONTHS[filter.month - 1] ?? "";
  return `Sejak ${safeDay} ${monthShort} ${filter.year}`;
}
