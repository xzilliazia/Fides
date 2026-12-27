import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Alert, Platform } from "react-native";
import {
  DEFAULT_EQUIPMENT_CATEGORY,
  generateNextAssetCode,
} from "../constants/equipmentCategories";
import type {
  EquipmentRow,
  EquipmentStatus,
  LabDocumentCategory,
  LabDocumentRow,
} from "./database.types";
import { addEquipmentDetails, type LoanWithEquipment } from "./loans";
import { runWithBackgroundLockSuspended } from "./sessionLockGuard";
import { getSupabaseClient } from "./supabase";
import { decodeBase64ToBytes } from "./userProfile";

const EQUIPMENT_IMAGES_BUCKET = "equipment-images";
const LAB_DOCUMENTS_BUCKET = "lab-documents";
const IMAGE_UPLOAD_QUALITY = 0.8;

const PENDING_LOAN_STATUSES = new Set(["pending", "return_pending"]);
const ACTIVE_LOAN_STATUSES = new Set([
  "approved",
  "return_pending",
  "return_rejected",
]);
const BLOCKING_DELETE_LOAN_STATUSES = [
  "pending",
  "approved",
  "return_pending",
  "return_rejected",
] as const;

export interface AdminDashboardStats {
  pendingRequests: number;
  activeLoans: number;
  totalEquipment: number;
  totalDocuments: number;
}

export interface EquipmentFormInput {
  asset_code: string;
  name: string;
  category: string | null;
  description: string | null;
  image_url: string | null;
  status: EquipmentStatus;
}

export interface LabDocumentFormInput {
  title: string;
  category: LabDocumentCategory;
  description: string | null;
  file_url: string;
  file_size_bytes: number | null;
}

export interface UploadedLabDocumentFile {
  fileUrl: string;
  fileSizeBytes: number;
  fileName: string;
}

function sanitizeFileSegment(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "item";
}

function resolveImageExtension(mimeType: string | undefined): "png" | "webp" | "jpeg" {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpeg";
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function isForeignKeyError(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "23503" ||
    /foreign key|equipment_loans/i.test(error.message ?? "")
  );
}

function validateEquipmentInput(input: EquipmentFormInput): EquipmentFormInput {
  const assetCode = input.asset_code.trim();
  const name = input.name.trim();
  if (!assetCode) {
    throw new Error("Kode alat wajib diisi.");
  }
  if (!name) {
    throw new Error("Nama alat wajib diisi.");
  }
  return {
    asset_code: assetCode,
    name,
    category: normalizeOptionalText(input.category),
    description: normalizeOptionalText(input.description),
    image_url: normalizeOptionalText(input.image_url),
    status: input.status,
  };
}

function validateLabDocumentInput(input: LabDocumentFormInput): LabDocumentFormInput {
  const title = input.title.trim();
  const fileUrl = input.file_url.trim();
  if (!title) {
    throw new Error("Judul dokumen wajib diisi.");
  }
  if (!/^https?:\/\//i.test(fileUrl)) {
    throw new Error("Silakan upload file dokumen terlebih dahulu.");
  }
  return {
    title,
    category: input.category,
    description: normalizeOptionalText(input.description),
    file_url: fileUrl,
    file_size_bytes: input.file_size_bytes,
  };
}

/** Shows a cross-platform confirmation dialog on native and web. */
export function confirmAdminAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
): void {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: "Batal", style: "cancel" },
    { text: confirmLabel, style: "destructive", onPress: onConfirm },
  ]);
}

/** Aggregates summary counters for the admin dashboard. */
export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const client = getSupabaseClient();
  const [equipmentResult, loansResult, documentsResult, labBookingsResult] =
    await Promise.all([
      client.from("equipment").select("status"),
      client.from("equipment_loans").select("status"),
      client.from("lab_documents").select("id"),
      client.from("lab_bookings").select("status"),
    ]);

  if (equipmentResult.error) throw equipmentResult.error;
  if (loansResult.error) throw loansResult.error;
  if (documentsResult.error) throw documentsResult.error;

  const loans = loansResult.data ?? [];
  const pendingLabBookings = labBookingsResult.error
    ? 0
    : (labBookingsResult.data ?? []).filter((booking) => booking.status === "pending")
        .length;

  return {
    pendingRequests:
      loans.filter((loan) => PENDING_LOAN_STATUSES.has(loan.status)).length +
      pendingLabBookings,
    activeLoans: loans.filter((loan) => ACTIVE_LOAN_STATUSES.has(loan.status)).length,
    totalEquipment: (equipmentResult.data ?? []).length,
    totalDocuments: (documentsResult.data ?? []).length,
  };
}

/** Fetches all equipment loans ordered newest-first with equipment metadata. */
export async function getAllLoansForAdmin(): Promise<LoanWithEquipment[]> {
  const { data, error } = await getSupabaseClient()
    .from("equipment_loans")
    .select("*")
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return addEquipmentDetails(data ?? []);
}

/** Picks a square-cropped equipment photo and uploads it to Supabase Storage. */
export async function pickAndUploadEquipmentImage(
  assetCode: string,
): Promise<string | null> {
  if (Platform.OS !== "web") {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error("Izin galeri ditolak. Aktifkan izin foto di pengaturan perangkat.");
    }
  }

  const result = await runWithBackgroundLockSuspended(() =>
    ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: IMAGE_UPLOAD_QUALITY,
      base64: true,
      exif: false,
    }),
  );

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const extension = resolveImageExtension(asset.mimeType);
  const contentType = asset.mimeType ?? `image/${extension}`;
  const filePath = `${sanitizeFileSegment(assetCode)}-${Date.now()}.${extension}`;

  let fileBytes: Uint8Array;
  if (asset.base64) {
    fileBytes = decodeBase64ToBytes(asset.base64);
  } else {
    const response = await fetch(asset.uri);
    fileBytes = new Uint8Array(await response.arrayBuffer());
  }

  if (fileBytes.byteLength === 0) {
    throw new Error("File gambar kosong. Pilih foto lain.");
  }

  const client = getSupabaseClient();
  const { error: uploadError } = await client.storage
    .from(EQUIPMENT_IMAGES_BUCKET)
    .upload(filePath, fileBytes, { contentType, upsert: false });
  if (uploadError) throw uploadError;

  const { data } = client.storage
    .from(EQUIPMENT_IMAGES_BUCKET)
    .getPublicUrl(filePath);
  return `${data.publicUrl}?v=${Date.now()}`;
}

/** Creates a new equipment record in Supabase, retrying once on asset_code collision. */
export async function createEquipment(
  input: EquipmentFormInput,
): Promise<EquipmentRow> {
  const payload = validateEquipmentInput(input);
  const client = getSupabaseClient();
  const { data, error } = await client
    .from("equipment")
    .insert(payload)
    .select("*")
    .single();

  if (!error) {
    return data;
  }

  if (error.code !== "23505") {
    throw error;
  }

  const { data: existingRows, error: listError } = await client
    .from("equipment")
    .select("asset_code");
  if (listError) throw error;

  const regeneratedCode = generateNextAssetCode(
    payload.category ?? DEFAULT_EQUIPMENT_CATEGORY,
    (existingRows ?? []).map((row) => row.asset_code),
  );
  const { data: retriedData, error: retryError } = await client
    .from("equipment")
    .insert({ ...payload, asset_code: regeneratedCode })
    .select("*")
    .single();
  if (retryError) throw retryError;
  return retriedData;
}

/** Updates an existing equipment record by id. */
export async function updateEquipment(
  id: string,
  input: EquipmentFormInput,
): Promise<EquipmentRow> {
  const payload = validateEquipmentInput(input);
  const { data, error } = await getSupabaseClient()
    .from("equipment")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/**
 * Deletes an unused equipment row, or archives it as retired when loan history exists.
 */
export async function deleteOrArchiveEquipment(
  id: string,
): Promise<"deleted" | "archived"> {
  const client = getSupabaseClient();
  const { data: activeLoans, error: activeLoanError } = await client
    .from("equipment_loans")
    .select("id,status")
    .eq("equipment_id", id)
    .in("status", [...BLOCKING_DELETE_LOAN_STATUSES])
    .limit(1);
  if (activeLoanError) throw activeLoanError;
  if ((activeLoans ?? []).length > 0) {
    throw new Error(
      "Alat sedang dipinjam atau masih memiliki pengajuan aktif. Selesaikan peminjaman/pengembalian terlebih dahulu sebelum menghapus.",
    );
  }

  const { error: deleteError } = await client.from("equipment").delete().eq("id", id);
  if (!deleteError) {
    return "deleted";
  }

  if (!isForeignKeyError(deleteError)) {
    throw deleteError;
  }

  const { error: archiveError } = await client
    .from("equipment")
    .update({ status: "retired" })
    .eq("id", id);
  if (archiveError) throw archiveError;
  return "archived";
}

/** Picks a PDF, DOCX, or image document and uploads it to lab-documents storage. */
export async function pickAndUploadLabDocument(): Promise<UploadedLabDocumentFile | null> {
  const result = await runWithBackgroundLockSuspended(() =>
    DocumentPicker.getDocumentAsync({
      type: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "image/jpeg",
        "image/png",
      ],
      copyToCacheDirectory: true,
    }),
  );

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const response = await fetch(asset.uri);
  const fileBytes = new Uint8Array(await response.arrayBuffer());
  if (fileBytes.byteLength === 0) {
    throw new Error("File dokumen kosong. Pilih file lain.");
  }

  const safeName = sanitizeFileSegment(asset.name || "dokumen");
  const filePath = `${Date.now()}-${safeName}`;
  const contentType = asset.mimeType ?? "application/octet-stream";

  const client = getSupabaseClient();
  const { error: uploadError } = await client.storage
    .from(LAB_DOCUMENTS_BUCKET)
    .upload(filePath, fileBytes, { contentType, upsert: false });
  if (uploadError) throw uploadError;

  const { data } = client.storage
    .from(LAB_DOCUMENTS_BUCKET)
    .getPublicUrl(filePath);

  return {
    fileUrl: data.publicUrl,
    fileSizeBytes: asset.size ?? fileBytes.byteLength,
    fileName: asset.name,
  };
}

/** Creates a new laboratory document metadata row. */
export async function createLabDocument(
  input: LabDocumentFormInput,
): Promise<LabDocumentRow> {
  const payload = validateLabDocumentInput(input);
  const { data, error } = await getSupabaseClient()
    .from("lab_documents")
    .insert({ ...payload, updated_at: new Date().toISOString() })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** Updates an existing laboratory document metadata row. */
export async function updateLabDocument(
  id: string,
  input: LabDocumentFormInput,
): Promise<LabDocumentRow> {
  const payload = validateLabDocumentInput(input);
  const { data, error } = await getSupabaseClient()
    .from("lab_documents")
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** Deletes a laboratory document metadata row by id. */
export async function deleteLabDocument(id: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("lab_documents")
    .delete()
    .eq("id", id);
  if (error) throw error;
}
