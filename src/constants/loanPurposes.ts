export const MAX_EQUIPMENT_LOAN_DAYS = 2;

export const LOAN_PURPOSE_OPTIONS = [
  "Sempro",
  "Workshop",
  "Demo Susulan",
  "Belajar",
  "Kelas Pengganti",
  "Praktikum Pengganti",
  "Ujian Skripsi",
  "Semhas",
  "Riset",
  "Gathering",
  "Koordinasi Lab",
  "Ujian Susulan",
  "Sertifikasi LSP",
  "Game Jam",
  "Sertifikasi",
  "Rapat",
  "Mengerjakan Skripsi",
  "UTBK",
  "UTS",
  "Demo Tugas",
  "PKM",
  "TAEP",
  "Lomba",
  "Syuting Video",
  "Open Rekrutmen",
  "Maintenance",
  "UAS",
  "Ujian",
] as const;

export type LoanPurpose = (typeof LOAN_PURPOSE_OPTIONS)[number];

export interface LabRoomDefinition {
  id: "lab-ab" | "lab-cd" | "lab-ef";
  label: string;
}

export const LAB_ROOMS: readonly LabRoomDefinition[] = [
  { id: "lab-ab", label: "LAB A/B" },
  { id: "lab-cd", label: "LAB C/D" },
  { id: "lab-ef", label: "LAB E/F" },
] as const;

export const LAB_TIME_SLOTS = [
  "07:00-07:50",
  "07:50-08:40",
  "08:40-09:30",
  "09:30-10:20",
  "10:20-11:10",
  "11:10-12:00",
  "13:00-13:50",
  "13:50-14:40",
  "15:15-16:05",
  "16:05-16:55",
  "16:55-17:45",
  "18:15-19:05",
  "19:05-19:55",
  "19:55-20:45",
] as const;

const INDONESIAN_DAY_TO_JS_DAY: Record<string, number> = {
  minggu: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
};

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats a Date as YYYY-MM-DD in local timezone. */
export function formatIsoDateLocal(date: Date): string {
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
}

/** Returns the nearest upcoming YYYY-MM-DD matching an Indonesian weekday name. */
export function getNextDateForDayName(dayName: string, from: Date = new Date()): string {
  const targetDay = INDONESIAN_DAY_TO_JS_DAY[dayName.trim().toLowerCase()];
  const result = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  if (targetDay === undefined) {
    return formatIsoDateLocal(result);
  }
  const offset = (targetDay - result.getDay() + 7) % 7;
  result.setDate(result.getDate() + offset);
  return formatIsoDateLocal(result);
}

/** Returns equipment return date options capped at MAX_EQUIPMENT_LOAN_DAYS. */
export function getReturnDateOptions(
  from: Date = new Date(),
): { label: string; iso: string; dateLabel: string }[] {
  const labels = ["Hari ini", "Besok (+1 hari)", "Lusa (+2 hari)"];
  return Array.from({ length: MAX_EQUIPMENT_LOAN_DAYS + 1 }, (_, offset) => {
    const candidate = new Date(
      from.getFullYear(),
      from.getMonth(),
      from.getDate() + offset,
      23,
      59,
      0,
      0,
    );
    return {
      label: labels[offset] ?? `+${offset} hari`,
      iso: candidate.toISOString(),
      dateLabel: candidate.toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    };
  });
}

/** Returns upcoming dates for the lab booking form selector. */
export function getUpcomingLabDates(
  from: Date = new Date(),
  count = 14,
): { value: string; label: string }[] {
  return Array.from({ length: count }, (_, offset) => {
    const candidate = new Date(
      from.getFullYear(),
      from.getMonth(),
      from.getDate() + offset,
    );
    return {
      value: formatIsoDateLocal(candidate),
      label: candidate.toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    };
  });
}

/** Splits a slot string like "07:00-07:50" into start and end HH:MM strings. */
export function splitLabSlot(slot: string): { startTime: string; endTime: string } {
  const [startTime = "07:00", endTime = "07:50"] = slot.split("-");
  return { startTime: startTime.trim(), endTime: endTime.trim() };
}

export interface LabTimeRange {
  startTime: string;
  endTime: string;
}

/** Checks whether two half-open [start, end) HH:MM time ranges overlap. */
export function rangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA < endB && endA > startB;
}

/** Checks whether a HH:MM-HH:MM slot overlaps a [startTime, endTime) booking. */
export function slotOverlapsBooking(
  slot: string,
  startTime: string,
  endTime: string,
): boolean {
  const { startTime: slotStart, endTime: slotEnd } = splitLabSlot(slot);
  return rangesOverlap(slotStart, slotEnd, startTime, endTime);
}

/** Returns true when the slot starting at startTime overlaps any approved booking. */
export function isStartTimeBooked(
  startTime: string,
  bookings: readonly LabTimeRange[],
): boolean {
  const matchingSlot = LAB_TIME_SLOTS.find(
    (slot) => splitLabSlot(slot).startTime === startTime,
  );
  if (!matchingSlot) return false;
  return bookings.some((booking) =>
    slotOverlapsBooking(matchingSlot, booking.startTime, booking.endTime),
  );
}

/** Returns true when [startTime, endTime) is valid and does not overlap any booking. */
export function isEndTimeAvailable(
  startTime: string,
  endTime: string,
  bookings: readonly LabTimeRange[],
): boolean {
  if (!startTime || endTime <= startTime) return false;
  return !bookings.some((booking) =>
    rangesOverlap(startTime, endTime, booking.startTime, booking.endTime),
  );
}

/** Finds the first single LAB time slot that does not overlap any approved booking. */
export function findFirstAvailableLabRange(
  bookings: readonly LabTimeRange[],
): LabTimeRange | null {
  const freeSlot = LAB_TIME_SLOTS.find(
    (slot) =>
      !bookings.some((booking) =>
        slotOverlapsBooking(slot, booking.startTime, booking.endTime),
      ),
  );
  return freeSlot ? splitLabSlot(freeSlot) : null;
}
