import {
  clampDayForMonth,
  formatDateFilterSummary,
  getDaysInMonth,
  matchesDateSinceFilter,
  resolveFilterStartMs,
} from "../utils/dateFilter";

describe("dateFilter", () => {
  const fixedNow = new Date(2026, 11, 27, 14, 30, 0, 0); // 27 Des 2026

  it("handles leap year and standard February day counts", () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(clampDayForMonth(2026, 2, 31)).toBe(28);
  });

  it("resolves preset start timestamps accurately", () => {
    expect(
      resolveFilterStartMs({ preset: "all", year: 2026, month: 12, day: 27 }, fixedNow),
    ).toBeNull();
    expect(
      resolveFilterStartMs({ preset: "today", year: 2026, month: 12, day: 27 }, fixedNow),
    ).toBe(new Date(2026, 11, 27, 0, 0, 0, 0).getTime());
    expect(
      resolveFilterStartMs({ preset: "7d", year: 2026, month: 12, day: 27 }, fixedNow),
    ).toBe(new Date(2026, 11, 21, 0, 0, 0, 0).getTime());
    expect(
      resolveFilterStartMs({ preset: "30d", year: 2026, month: 12, day: 27 }, fixedNow),
    ).toBe(new Date(2026, 10, 28, 0, 0, 0, 0).getTime());
  });

  it("matches YYYY-MM-DD and ISO timestamps against custom date filters", () => {
    const filter = { preset: "custom" as const, year: 2026, month: 12, day: 20 };
    expect(matchesDateSinceFilter("2026-12-20", filter, fixedNow)).toBe(true);
    expect(matchesDateSinceFilter("2026-12-19", filter, fixedNow)).toBe(false);
    expect(
      matchesDateSinceFilter(new Date(2026, 11, 25, 9, 0).toISOString(), filter, fixedNow),
    ).toBe(true);
    expect(
      matchesDateSinceFilter(new Date(2026, 11, 18, 23, 59).toISOString(), filter, fixedNow),
    ).toBe(false);
    expect(formatDateFilterSummary(filter)).toBe("Sejak 20 Des 2026");
  });
});
