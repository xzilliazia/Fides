import {
  LOAN_PURPOSE_OPTIONS,
  getReturnDateOptions,
  slotOverlapsBooking,
} from "../constants/loanPurposes";

describe("loanPurposes", () => {
  it("contains 28 unique purpose options matching the reference list", () => {
    expect(LOAN_PURPOSE_OPTIONS).toHaveLength(28);
    expect(new Set(LOAN_PURPOSE_OPTIONS).size).toBe(28);
    expect(LOAN_PURPOSE_OPTIONS).toContain("Sempro");
    expect(LOAN_PURPOSE_OPTIONS).toContain("Praktikum Pengganti");
    expect(LOAN_PURPOSE_OPTIONS).toContain("Game Jam");
    expect(LOAN_PURPOSE_OPTIONS).toContain("TAEP");
    expect(LOAN_PURPOSE_OPTIONS).toContain("Ujian");
  });

  it("caps equipment return date options at 2 days (3 choices)", () => {
    const options = getReturnDateOptions(new Date(2026, 11, 26));
    expect(options).toHaveLength(3);
    expect(options[0].label).toBe("Hari ini");
    expect(options[2].label).toBe("Lusa (+2 hari)");
  });

  it("detects overlapping and non-overlapping lab slots accurately", () => {
    expect(slotOverlapsBooking("07:00-07:50", "07:00", "08:40")).toBe(true);
    expect(slotOverlapsBooking("07:50-08:40", "07:00", "08:40")).toBe(true);
    expect(slotOverlapsBooking("08:40-09:30", "07:00", "08:40")).toBe(false);
    expect(slotOverlapsBooking("13:00-13:50", "07:00", "08:40")).toBe(false);
  });
});
