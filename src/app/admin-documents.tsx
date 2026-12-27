import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import {
  confirmAdminAction,
  createLabDocument,
  deleteLabDocument,
  pickAndUploadLabDocument,
  updateLabDocument,
} from "../services/admin";
import type { LabDocumentCategory, LabDocumentRow } from "../services/database.types";
import {
  fetchLabDocumentsAsync,
  formatFileSize,
  LAB_DOCUMENT_CATEGORIES,
  openLabDocumentAsync,
} from "../services/labDocuments";
import { isAdmin } from "../services/loans";

type CategoryFilter = "all" | LabDocumentCategory;

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: "Semua",
  sop: "SOP",
  panduan: "Panduan",
  praktikum: "Praktikum",
};

export default function AdminDocumentsScreen() {
  const router = useRouter();
  const modalScrollRef = useRef<ScrollViewInstance>(null);
  const { session } = useAuth();
  const authorized = isAdmin(session);

  const [documents, setDocuments] = useState<LabDocumentRow[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [loading, setLoading] = useState(authorized);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LabDocumentRow | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<LabDocumentCategory>("sop");
  const [description, setDescription] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadDocuments = useCallback(
    async (mode: "initial" | "refresh" | "silent" = "initial") => {
      if (!authorized) {
        setLoading(false);
        return;
      }
      if (mode === "refresh") {
        setRefreshing(true);
      } else if (mode === "initial") {
        setLoading(true);
      }
      setError("");
      try {
        setDocuments(await fetchLabDocumentsAsync());
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : "Dokumen gagal dimuat.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authorized],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDocuments("initial");
    }, [loadDocuments]),
  );

  useSupabaseRealtime({
    channelName: "admin-lab-documents",
    enabled: authorized,
    tables: [{ table: "lab_documents" }],
    onSync: () => void loadDocuments("silent"),
  });

  function openCreateModal() {
    setEditingDoc(null);
    setTitle("");
    setCategory("sop");
    setDescription("");
    setFileUrl("");
    setFileSizeBytes(null);
    setUploadedFileName("");
    setFormError("");
    setModalVisible(true);
  }

  function openEditModal(doc: LabDocumentRow) {
    setEditingDoc(doc);
    setTitle(doc.title);
    setCategory(doc.category);
    setDescription(doc.description ?? "");
    setFileUrl(doc.file_url);
    setFileSizeBytes(doc.file_size_bytes);
    setUploadedFileName("");
    setFormError("");
    setModalVisible(true);
  }

  async function handleUploadFile() {
    setUploadingFile(true);
    setFormError("");
    try {
      const uploaded = await pickAndUploadLabDocument();
      if (uploaded) {
        setFileUrl(uploaded.fileUrl);
        setFileSizeBytes(uploaded.fileSizeBytes);
        setUploadedFileName(uploaded.fileName);
        if (!title.trim()) {
          setTitle(uploaded.fileName.replace(/\.[^.]+$/, ""));
        }
      }
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Upload dokumen gagal.",
      );
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setFormError("");
    setMessage("");
    try {
      const payload = {
        title,
        category,
        description: description || null,
        file_url: fileUrl,
        file_size_bytes: fileSizeBytes,
      };
      if (editingDoc) {
        await updateLabDocument(editingDoc.id, payload);
        setMessage("Dokumen berhasil diperbarui.");
      } else {
        await createLabDocument(payload);
        setMessage("Dokumen baru berhasil ditambahkan.");
      }
      setModalVisible(false);
      await loadDocuments("silent");
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Gagal menyimpan dokumen.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(doc: LabDocumentRow) {
    confirmAdminAction(
      "Hapus Dokumen",
      `Hapus "${doc.title}" dari daftar dokumen laboratorium?`,
      "Hapus",
      () => {
        void (async () => {
          setBusyId(doc.id);
          setError("");
          setMessage("");
          try {
            await deleteLabDocument(doc.id);
            setMessage("Dokumen berhasil dihapus.");
            await loadDocuments("silent");
          } catch (reason) {
            setError(
              reason instanceof Error ? reason.message : "Gagal menghapus dokumen.",
            );
          } finally {
            setBusyId(null);
          }
        })();
      },
    );
  }

  async function handleOpen(doc: LabDocumentRow) {
    setError("");
    try {
      await openLabDocumentAsync(doc.file_url);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Dokumen tidak dapat dibuka.",
      );
    }
  }

  if (!authorized) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
        <View style={styles.content}>
          <Pressable
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            onPress={() => router.back()}
            accessibilityRole="button"
          >
            <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
            <Text style={styles.backText}>Kembali</Text>
          </Pressable>
          <View style={styles.stateCard}>
            <Ionicons name="lock-closed-outline" size={28} color={COLORS.primary} />
            <Text style={styles.stateTitle}>Akses khusus admin</Text>
            <Text style={styles.stateText}>
              Hanya admin yang dapat mengelola dokumen laboratorium.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const filterOptions: CategoryFilter[] = ["all", ...LAB_DOCUMENT_CATEGORIES];
  const visibleDocuments =
    selectedCategory === "all"
      ? documents
      : documents.filter((doc) => doc.category === selectedCategory);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDocuments("refresh")}
            tintColor={COLORS.primary}
          />
        }
      >
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.title}>Kelola Dokumen Lab</Text>
          <Text style={styles.subtitle}>
            Upload, perbarui, atau hapus SOP dan panduan praktikum.
          </Text>
        </View>

        <PrimaryButton
          title="Tambah Dokumen"
          onPress={openCreateModal}
          style={styles.addButton}
        />

        <View style={styles.filterRow}>
          {filterOptions.map((option) => {
            const active = selectedCategory === option;
            return (
              <Pressable
                key={option}
                style={({ pressed }) => [
                  styles.filterChip,
                  active && styles.filterChipActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedCategory(option)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {CATEGORY_LABELS[option]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.stateText}>Memuat dokumen laboratorium...</Text>
          </View>
        ) : visibleDocuments.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="document-text-outline"
              size={28}
              color={COLORS.primary}
            />
            <Text style={styles.stateTitle}>Belum ada dokumen</Text>
            <Text style={styles.stateText}>
              Tekan Tambah Dokumen untuk mengunggah SOP atau panduan.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visibleDocuments.map((doc) => (
              <View key={doc.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{doc.title}</Text>
                  <Text style={styles.categoryTag}>
                    {CATEGORY_LABELS[doc.category]}
                  </Text>
                </View>
                {doc.description ? (
                  <Text style={styles.description}>{doc.description}</Text>
                ) : null}
                <Text style={styles.metaText}>
                  {formatFileSize(doc.file_size_bytes)}
                </Text>
                <View style={styles.cardActions}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryAction,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => void handleOpen(doc)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="open-outline"
                      size={16}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryActionText}>Buka</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryAction,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => openEditModal(doc)}
                    disabled={busyId !== null}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="create-outline"
                      size={16}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryActionText}>Edit</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.deleteAction,
                      busyId === doc.id && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => handleDelete(doc)}
                    disabled={busyId !== null}
                    accessibilityRole="button"
                  >
                    <Ionicons name="trash-outline" size={16} color="#B3261E" />
                    <Text style={styles.deleteActionText}>Hapus</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalSheet}>
            <ScrollView
              ref={modalScrollRef}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              <Text style={styles.modalTitle}>
                {editingDoc ? "Edit Dokumen" : "Tambah Dokumen"}
              </Text>

              <Pressable
                style={({ pressed }) => [
                  styles.uploadButton,
                  pressed && styles.pressed,
                ]}
                onPress={() => void handleUploadFile()}
                disabled={uploadingFile || saving}
                accessibilityRole="button"
              >
                <Ionicons
                  name="cloud-upload-outline"
                  size={18}
                  color={COLORS.primary}
                />
                <Text style={styles.uploadButtonText}>
                  {uploadingFile
                    ? "Mengunggah file..."
                    : fileUrl
                      ? "Ganti File Dokumen"
                      : "Upload File Dokumen"}
                </Text>
              </Pressable>
              {fileUrl ? (
                <Text style={styles.uploadedInfo}>
                  {uploadedFileName || "File tersimpan"} ·{" "}
                  {formatFileSize(fileSizeBytes)}
                </Text>
              ) : (
                <Text style={styles.uploadHint}>
                  Mendukung PDF, DOCX, JPG, atau PNG.
                </Text>
              )}

              <Text style={styles.label}>Judul Dokumen</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="SOP Penggunaan MikroTik"
              />

              <Text style={styles.label}>Kategori</Text>
              <View style={styles.filterRow}>
                {LAB_DOCUMENT_CATEGORIES.map((option) => {
                  const active = category === option;
                  return (
                    <Pressable
                      key={option}
                      style={[
                        styles.filterChip,
                        active && styles.filterChipActive,
                      ]}
                      onPress={() => setCategory(option)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          active && styles.filterTextActive,
                        ]}
                      >
                        {CATEGORY_LABELS[option]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Deskripsi</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                onFocus={() =>
                  setTimeout(
                    () => modalScrollRef.current?.scrollToEnd({ animated: true }),
                    150,
                  )
                }
                placeholder="Ringkasan singkat isi dokumen"
                multiline
              />

              {formError ? <Text style={styles.error}>{formError}</Text> : null}

              <View style={styles.modalButtons}>
                <PrimaryButton
                  title={saving ? "Menyimpan..." : "Simpan"}
                  onPress={() => void handleSave()}
                  disabled={saving || uploadingFile}
                  isLoading={saving}
                />
                <Pressable
                  style={({ pressed }) => [
                    styles.cancelButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => setModalVisible(false)}
                  disabled={saving}
                  accessibilityRole="button"
                >
                  <Text style={styles.cancelButtonText}>Batal</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  backButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
  },
  backText: { color: COLORS.primary, fontSize: 15, fontWeight: "600" },
  heading: { marginTop: 16, marginBottom: 16 },
  title: { color: COLORS.textPrimary, fontSize: 25, fontWeight: "700" },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  addButton: { marginBottom: 16 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  filterChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  filterChipActive: { backgroundColor: "#101827", borderColor: "#101827" },
  filterText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: "600" },
  filterTextActive: { color: COLORS.card },
  message: { color: "#1B5E20", fontSize: 14, marginBottom: 12 },
  error: { color: "#B3261E", fontSize: 14, marginBottom: 12 },
  stateCard: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  stateTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  stateText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  list: { gap: 12 },
  card: {
    padding: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    gap: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitle: { flex: 1, color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  categoryTag: {
    color: COLORS.primary,
    backgroundColor: "#EAF2FF",
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: SIZES.radius,
    overflow: "hidden",
  },
  description: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  metaText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  cardActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  secondaryAction: {
    minHeight: 44,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  secondaryActionText: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
  deleteAction: {
    minHeight: 44,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
  },
  deleteActionText: { color: "#B3261E", fontSize: 13, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(16, 24, 39, 0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    maxHeight: "92%",
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalContent: { padding: 20, paddingBottom: 32 },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 16,
  },
  uploadButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: "#EAF2FF",
  },
  uploadButtonText: { color: COLORS.primary, fontSize: 14, fontWeight: "600" },
  uploadedInfo: {
    color: "#1B5E20",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 6,
    marginBottom: 14,
  },
  uploadHint: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 6,
    marginBottom: 14,
  },
  label: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.background,
    marginBottom: 12,
    fontSize: 14,
  },
  textArea: { minHeight: 84, textAlignVertical: "top" },
  modalButtons: { gap: 10, marginTop: 8 },
  cancelButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cancelButtonText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
});
