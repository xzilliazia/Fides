import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import type { LabDocumentCategory, LabDocumentRow } from "./database.types";
import { getSupabaseClient } from "./supabase";

export const LAB_DOCUMENT_CATEGORIES: readonly LabDocumentCategory[] = [
  "sop",
  "panduan",
  "praktikum",
];

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * 1024;

/** Formats byte counts into readable B, KB, or MB labels. */
export function formatFileSize(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) {
    return "Ukuran tidak tersedia";
  }
  if (bytes < BYTES_PER_KB) return `${bytes} B`;
  if (bytes < BYTES_PER_MB) return `${(bytes / BYTES_PER_KB).toFixed(1)} KB`;
  return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
}

/** Fetches official laboratory SOP, guide, and practicum documents from Supabase. */
export async function fetchLabDocumentsAsync(): Promise<LabDocumentRow[]> {
  const { data, error } = await getSupabaseClient()
    .from("lab_documents")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Opens or downloads a lab document URL after validating its HTTP(S) protocol. */
export async function openLabDocumentAsync(fileUrl: string): Promise<void> {
  const trimmedUrl = fileUrl.trim();
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    throw new Error("Tautan dokumen tidak valid.");
  }

  try {
    await WebBrowser.openBrowserAsync(trimmedUrl);
  } catch {
    await Linking.openURL(trimmedUrl);
  }
}
