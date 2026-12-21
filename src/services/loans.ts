import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { requestNotificationPermissionAsync } from "./notifications";
import { getSupabaseClient } from "./supabase";
import type { EquipmentLoanRow, EquipmentRow } from "./database.types";

export type LoanWithEquipment = EquipmentLoanRow & {
  equipment: Pick<EquipmentRow, "asset_code" | "name" | "category"> | null;
};

const equipmentFields = "id,asset_code,name,category,description,status,created_at";
const loanReminderType = "equipment_loan_due";

export function isFrontOffice(session: Session | null): boolean {
  return session?.user?.app_metadata?.role === "front_office";
}

async function addEquipmentDetails(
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

export async function getEquipmentByCode(assetCode: string) {
  const { data, error } = await getSupabaseClient()
    .from("equipment")
    .select(equipmentFields)
    .eq("asset_code", assetCode.trim())
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function requestEquipmentLoan(assetCode: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("request_equipment_loan", {
    p_asset_code: assetCode,
  });
  if (error) throw error;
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
}

export async function requestEquipmentReturn(loanId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("request_equipment_return", {
    p_loan_id: loanId,
  });
  if (error) throw error;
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
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existingLoanReminders = new Map<string, string>();

  for (const notification of scheduled) {
    const data = notification.content.data;
    if (data?.type !== loanReminderType || typeof data.loanId !== "string") continue;
    if (activeLoans.has(data.loanId)) {
      existingLoanReminders.set(data.loanId, notification.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }

  for (const [loanId, loan] of activeLoans) {
    if (existingLoanReminders.has(loanId) || !loan.due_at) continue;
    const dueDate = new Date(loan.due_at);
    if (dueDate.getTime() <= Date.now()) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Tenggat pengembalian alat",
        body: `${loan.equipment?.name ?? "Alat laboratorium"} harus dikembalikan hari ini.`,
        data: { type: loanReminderType, screen: "/loans", loanId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: dueDate,
      },
    });
  }
}
