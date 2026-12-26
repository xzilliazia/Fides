import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import {
  requestNotificationPermissionAsync,
  triggerLoanPushDispatchAsync,
} from "./notifications";
import { getSupabaseClient } from "./supabase";
import type { EquipmentLoanRow, EquipmentRow } from "./database.types";

export type LoanWithEquipment = EquipmentLoanRow & {
  equipment: Pick<EquipmentRow, "asset_code" | "name" | "category"> | null;
};

const equipmentFields =
  "id,asset_code,name,category,description,image_url,status,created_at";
const loanReminderType = "equipment_loan_due";

export function isAdmin(session: Session | null): boolean {
  return session?.user?.app_metadata?.role === "admin";
}

export async function addEquipmentDetails(
  loans: EquipmentLoanRow[],
): Promise<LoanWithEquipment[]> {
  if (loans.length === 0) return [];

  const client = getSupabaseClient();
  const equipmentIds = [...new Set(loans.map((loan) => loan.equipment_id))];
  const { data, error } = await client
    .from("equipment")
    .select("id,asset_code,name,category")
    .in("id", equipmentIds);
  if (error) throw error;

  const equipmentById = new Map(data.map((equipment) => [equipment.id, equipment]));
  return loans.map((loan) => ({
    ...loan,
    equipment: equipmentById.get(loan.equipment_id) ?? null,
  }));
}

export async function getEquipmentCatalog(): Promise<EquipmentRow[]> {
  const { data, error } = await getSupabaseClient()
    .from("equipment")
    .select(equipmentFields)
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

export async function getEquipmentByCode(assetCode: string) {
  const { data, error } = await getSupabaseClient()
    .from("equipment")
    .select(equipmentFields)
    .eq("asset_code", assetCode.trim())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export interface EquipmentLoanDetails {
  purpose: string;
  notes?: string | null;
  plannedReturnAt?: string | null;
}

export async function requestEquipmentLoan(
  assetCode: string,
  details?: EquipmentLoanDetails,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("request_equipment_loan", {
    p_asset_code: assetCode,
    p_purpose: details?.purpose?.trim() || null,
    p_notes: details?.notes?.trim() || null,
    p_planned_return_at: details?.plannedReturnAt ?? null,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({ assetCode, event: "loan_requested" });
}

export async function getMyLoans(userId: string): Promise<LoanWithEquipment[]> {
  const { data, error } = await getSupabaseClient()
    .from("equipment_loans")
    .select("*")
    .eq("borrower_id", userId)
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return addEquipmentDetails(data);
}

export async function getFrontOfficeQueue(): Promise<LoanWithEquipment[]> {
  const { data, error } = await getSupabaseClient()
    .from("equipment_loans")
    .select("*")
    .in("status", ["pending", "return_pending"])
    .order("requested_at", { ascending: true });
  if (error) throw error;
  return addEquipmentDetails(data);
}

export async function decideEquipmentLoan(
  loanId: string,
  approve: boolean,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("decide_equipment_loan", {
    p_loan_id: loanId,
    p_approve: approve,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({
    loanId,
    event: approve ? "loan_approved" : "loan_rejected",
  });
}

export async function requestEquipmentReturn(loanId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("request_equipment_return", {
    p_loan_id: loanId,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({ loanId, event: "return_requested" });
}

export async function decideEquipmentReturn(
  loanId: string,
  accept: boolean,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("decide_equipment_return", {
    p_loan_id: loanId,
    p_accept: accept,
  });
  if (error) throw error;
  void triggerLoanPushDispatchAsync({
    loanId,
    event: accept ? "loan_returned" : "return_rejected",
  });
}

export async function enableLoanDueReminders(
  loans: LoanWithEquipment[],
): Promise<void> {
  if (Platform.OS === "web") {
    throw new Error("Pengingat perangkat hanya tersedia di iOS dan Android.");
  }

  await requestNotificationPermissionAsync();
  await syncLoanDueReminders(loans);
}

export async function syncLoanDueReminders(
  loans: LoanWithEquipment[],
): Promise<void> {
  if (Platform.OS === "web") return;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  await requestNotificationPermissionAsync();

  const activeLoans = new Map(
    loans
      .filter(
        (loan) =>
          ["approved", "return_pending", "return_rejected"].includes(loan.status) &&
          loan.due_at,
      )
      .map((loan) => [loan.id, loan]),
  );
  const PRE_DUE_OFFSET_MS = 3 * 60 * 60 * 1000;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existingKeys = new Set<string>();

  for (const notification of scheduled) {
    const data = notification.content.data;
    if (data?.type !== loanReminderType || typeof data.loanId !== "string") continue;
    if (!activeLoans.has(data.loanId)) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      continue;
    }
    const slot = data.slot === "pre_due" ? "pre_due" : "due";
    existingKeys.add(`${data.loanId}:${slot}`);
  }

  for (const [loanId, loan] of activeLoans) {
    if (!loan.due_at) continue;
    const dueMs = new Date(loan.due_at).getTime();
    if (!Number.isFinite(dueMs)) continue;

    const equipmentName = loan.equipment?.name ?? "Alat laboratorium";
    const reminders: {
      slot: "pre_due" | "due";
      triggerMs: number;
      title: string;
      body: string;
    }[] = [
      {
        slot: "pre_due",
        triggerMs: dueMs - PRE_DUE_OFFSET_MS,
        title: "Pengingat 3 jam sebelum tenggat",
        body: `${equipmentName} harus dikembalikan dalam 3 jam.`,
      },
      {
        slot: "due",
        triggerMs: dueMs,
        title: "Tenggat pengembalian alat",
        body: `${equipmentName} harus dikembalikan hari ini.`,
      },
    ];

    for (const reminder of reminders) {
      const key = `${loanId}:${reminder.slot}`;
      if (existingKeys.has(key) || reminder.triggerMs <= Date.now()) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body: reminder.body,
          data: {
            type: loanReminderType,
            screen: "/loans",
            loanId,
            slot: reminder.slot,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(reminder.triggerMs),
        },
      });
    }
  }
}
