import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { LabBookingRow } from "./database.types";
import {
  requestNotificationPermissionAsync,
  triggerLoanPushDispatchAsync,
} from "./notifications";
import { getSupabaseClient } from "./supabase";

const LAB_REMINDER_TYPE = "lab_booking_reminder";
const LAB_PRE_START_MS = 30 * 60 * 1000;

export interface RequestLabBookingInput {
  labId: "lab-ab" | "lab-cd" | "lab-ef";
  labLabel: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  purpose: string;
  notes?: string | null;
}

function parseLocalDateTime(dateStr: string, timeStr: string): Date | null {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return null;
  }
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

/** Submits a new laboratory room booking request for admin approval. */
export async function requestLabBooking(
  input: RequestLabBookingInput,
): Promise<LabBookingRow> {
  const { data, error } = await getSupabaseClient().rpc("request_lab_booking", {
    p_lab_id: input.labId,
    p_lab_label: input.labLabel,
    p_booking_date: input.bookingDate,
    p_start_time: input.startTime,
    p_end_time: input.endTime,
    p_purpose: input.purpose.trim(),
    p_notes: input.notes?.trim() || null,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({ event: "lab_requested" });
  return data;
}

/** Fetches the current borrower's lab bookings newest-first. */
export async function getMyLabBookings(userId: string): Promise<LabBookingRow[]> {
  const { data, error } = await getSupabaseClient()
    .from("lab_bookings")
    .select("*")
    .eq("borrower_id", userId)
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Fetches approved lab bookings for a specific YYYY-MM-DD date. */
export async function getApprovedLabBookingsByDate(
  bookingDate: string,
): Promise<LabBookingRow[]> {
  const { data, error } = await getSupabaseClient()
    .from("lab_bookings")
    .select("*")
    .eq("booking_date", bookingDate)
    .eq("status", "approved");
  if (error) throw error;
  return data ?? [];
}

/** Fetches all lab bookings newest-first for the admin approval panel. */
export async function getAllLabBookingsForAdmin(): Promise<LabBookingRow[]> {
  const { data, error } = await getSupabaseClient()
    .from("lab_bookings")
    .select("*")
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Approves or rejects a pending lab booking as admin. */
export async function decideLabBooking(
  bookingId: string,
  approve: boolean,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("decide_lab_booking", {
    p_booking_id: bookingId,
    p_approve: approve,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({
    event: approve ? "lab_approved" : "lab_rejected",
  });
}

/** Schedules local reminders 30 minutes before each approved lab booking. */
export async function syncLabBookingReminders(
  bookings: LabBookingRow[],
): Promise<void> {
  if (Platform.OS === "web") return;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  await requestNotificationPermissionAsync();

  const approvedBookings = new Map(
    bookings
      .filter((booking) => booking.status === "approved")
      .map((booking) => [booking.id, booking]),
  );

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existingIds = new Set<string>();

  for (const notification of scheduled) {
    const data = notification.content.data;
    if (data?.type !== LAB_REMINDER_TYPE || typeof data.bookingId !== "string") {
      continue;
    }
    if (approvedBookings.has(data.bookingId)) {
      existingIds.add(data.bookingId);
    } else {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }

  for (const [bookingId, booking] of approvedBookings) {
    if (existingIds.has(bookingId)) continue;
    const startDate = parseLocalDateTime(booking.booking_date, booking.start_time);
    if (!startDate) continue;
    const reminderMs = startDate.getTime() - LAB_PRE_START_MS;
    if (reminderMs <= Date.now()) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Jadwal LAB 30 menit lagi",
        body: `${booking.lab_label} dimulai pukul ${booking.start_time} (${booking.purpose}).`,
        data: {
          type: LAB_REMINDER_TYPE,
          screen: "/loans",
          tab: "lab",
          bookingId,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(reminderMs),
      },
    });
  }
}
