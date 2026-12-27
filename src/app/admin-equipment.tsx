import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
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
import FilterDropdownModal from "../components/FilterDropdownModal";
import PrimaryButton from "../components/PrimaryButton";
import QrCodeMatrix from "../components/QrCodeMatrix";
import SearchBar from "../components/SearchBar";
import {
  DEFAULT_EQUIPMENT_CATEGORY,
  EQUIPMENT_CATEGORY_OPTIONS,
  type EquipmentCategory,
  generateNextAssetCode,
  normalizeEquipmentCategory,
} from "../constants/equipmentCategories";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import {
  confirmAdminAction,
  createEquipment,
  deleteOrArchiveEquipment,
  pickAndUploadEquipmentImage,
  updateEquipment,
} from "../services/admin";
import type { EquipmentRow, EquipmentStatus } from "../services/database.types";
import { getEquipmentCatalog, isAdmin } from "../services/loans";
import { printEquipmentQrLabels } from "../services/qrLabels";

type StatusFilter = "all" | EquipmentStatus;

const STATUS_OPTIONS: EquipmentStatus[] = [
  "available",
  "on_loan",
  "maintenance",
  "retired",
];

const FILTER_OPTIONS: StatusFilter[] = ["all", ...STATUS_OPTIONS];

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "Semua",
  available: "Tersedia",
  on_loan: "Dipinjam",
  maintenance: "Perawatan",
  retired: "Tidak aktif",
};

const THUMBNAIL_SIZE = 72;
const QR_MODAL_SIZE = 168;

export default function AdminEquipmentScreen() {
  const router = useRouter();
  const modalScrollRef = useRef<ScrollViewInstance>(null);
  const { session } = useAuth();
  const authorized = isAdmin(session);

  const [items, setItems] = useState<EquipmentRow[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(authorized);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentRow | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<EquipmentCategory>(
    DEFAULT_EQUIPMENT_CATEGORY,
  );
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<EquipmentStatus>("available");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [qrItem, setQrItem] = useState<EquipmentRow | null>(null);
  const [printingQr, setPrintingQr] = useState(false);
  const [qrFeedback, setQrFeedback] = useState("");
  const [qrError, setQrError] = useState("");

  const loadCatalog = useCallback(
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
        setItems(await getEquipmentCatalog());
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : "Data alat gagal dimuat.",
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
      void loadCatalog("initial");
    }, [loadCatalog]),
  );

  useSupabaseRealtime({
    channelName: "admin-equipment-catalog",
    enabled: authorized,
    tables: [{ table: "equipment" }],
    onSync: () => void loadCatalog("silent"),
  });

  const effectiveAssetCode = editingItem
    ? editingItem.asset_code
    : generateNextAssetCode(
        category,
        items.map((item) => item.asset_code),
      );

  function openCreateModal() {
    setEditingItem(null);
    setName("");
    setCategory(DEFAULT_EQUIPMENT_CATEGORY);
    setDescription("");
    setImageUrl(null);
    setStatus("available");
    setFormError("");
    setModalVisible(true);
  }

  function openEditModal(item: EquipmentRow) {
    setEditingItem(item);
    setName(item.name);
    setCategory(normalizeEquipmentCategory(item.category));
    setDescription(item.description ?? "");
    setImageUrl(item.image_url);
    setStatus(item.status);
    setFormError("");
    setModalVisible(true);
  }

  async function handleUploadImage() {
    setUploadingImage(true);
    setFormError("");
    try {
      const uploadedUrl = await pickAndUploadEquipmentImage(
        effectiveAssetCode || "alat",
      );
      if (uploadedUrl) {
        setImageUrl(uploadedUrl);
      }
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Upload foto alat gagal.",
      );
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setFormError("");
    setMessage("");
    try {
      const payload = {
        asset_code: effectiveAssetCode,
        name,
        category,
        description: description || null,
        image_url: imageUrl,
        status,
      };
      if (editingItem) {
        await updateEquipment(editingItem.id, payload);
        setMessage("Data alat berhasil diperbarui.");
      } else {
        await createEquipment(payload);
        setMessage("Alat baru berhasil ditambahkan.");
      }
      setModalVisible(false);
      await loadCatalog("silent");
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Gagal menyimpan data alat.",
      );
    } finally {
      setSaving(false);
    }
  }

  function openQrModal(item: EquipmentRow) {
    setQrItem(item);
    setQrFeedback("");
    setQrError("");
  }

  async function handlePrintAllQr() {
    setPrintingQr(true);
    setError("");
    setMessage("");
    try {
      await printEquipmentQrLabels(items);
      setMessage("Dialog cetak untuk semua label QR telah dibuka.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Gagal mencetak label QR.",
      );
    } finally {
      setPrintingQr(false);
    }
  }

  async function handlePrintSingleQr(item: EquipmentRow) {
    setPrintingQr(true);
    setQrError("");
    setQrFeedback("");
    try {
      await printEquipmentQrLabels([item]);
      setQrFeedback(`Dialog cetak untuk ${item.name} telah dibuka.`);
    } catch (reason) {
      setQrError(
        reason instanceof Error ? reason.message : "Gagal mencetak label QR.",
      );
    } finally {
      setPrintingQr(false);
    }
  }

  async function handleCopyQrCode(assetCode: string) {
    setQrError("");
    setQrFeedback("");
    try {
      await Clipboard.setStringAsync(assetCode);
      setQrFeedback(`Kode ${assetCode} berhasil disalin.`);
    } catch (reason) {
      setQrError(
        reason instanceof Error ? reason.message : "Kode alat gagal disalin.",
      );
    }
  }

  function handleDelete(item: EquipmentRow) {
    confirmAdminAction(
      "Hapus atau Arsipkan Alat",
      `Hapus "${item.name}"? Jika alat sudah pernah dipinjam, status akan otomatis diubah menjadi Tidak aktif.`,
      "Lanjutkan",
      () => {
        void (async () => {
          setBusyId(item.id);
          setError("");
          setMessage("");
          try {
            const outcome = await deleteOrArchiveEquipment(item.id);
            setMessage(
              outcome === "deleted"
                ? "Alat berhasil dihapus."
                : "Alat memiliki riwayat pinjaman dan otomatis diarsipkan (Tidak aktif).",
            );
            await loadCatalog("silent");
          } catch (reason) {
            setError(
              reason instanceof Error ? reason.message : "Gagal menghapus alat.",
            );
          } finally {
            setBusyId(null);
          }
        })();
      },
    );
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
              Hanya admin yang dapat mengelola inventaris alat laboratorium.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (selectedFilter !== "all" && item.status !== selectedFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return [item.name, item.asset_code, item.category, item.description].some(
      (field) => field?.toLowerCase().includes(normalizedQuery),
    );
  });

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadCatalog("refresh")}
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
          <Text style={styles.title}>Kelola Alat</Text>
          <Text style={styles.subtitle}>
            Tambah, ubah, upload foto, atau arsipkan peralatan laboratorium.
          </Text>
        </View>

        <View style={styles.topActions}>
          <PrimaryButton
            title="Tambah Alat"
            onPress={openCreateModal}
            style={styles.topPrimaryButton}
          />
          <Pressable
            style={({ pressed }) => [
              styles.printAllButton,
              (items.length === 0 || printingQr) && styles.disabled,
              pressed && styles.pressed,
            ]}
            onPress={() => void handlePrintAllQr()}
            disabled={items.length === 0 || printingQr}
            accessibilityRole="button"
          >
            <Ionicons name="print-outline" size={18} color={COLORS.primary} />
            <Text style={styles.printAllButtonText}>
              {printingQr && !qrItem ? "Menyiapkan..." : "Cetak Semua QR"}
            </Text>
          </Pressable>
        </View>

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Cari nama, kode, atau kategori alat..."
        />

        <View style={styles.filterRow}>
          {FILTER_OPTIONS.map((filter) => {
            const active = selectedFilter === filter;
            return (
              <Pressable
                key={filter}
                style={({ pressed }) => [
                  styles.filterChip,
                  active && styles.filterChipActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedFilter(filter)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {STATUS_LABELS[filter]}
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
            <Text style={styles.stateText}>Memuat inventaris alat...</Text>
          </View>
        ) : visibleItems.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="construct-outline" size={28} color={COLORS.primary} />
            <Text style={styles.stateTitle}>Belum ada alat</Text>
            <Text style={styles.stateText}>
              Tekan Tambah Alat untuk menambahkan inventaris baru.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visibleItems.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardRow}>
                  {item.image_url ? (
                    <Image
                      source={{ uri: item.image_url }}
                      style={styles.thumbnail}
                      contentFit="cover"
                      accessibilityLabel={`Foto ${item.name}`}
                    />
                  ) : (
                    <View style={styles.thumbnailFallback}>
                      <Ionicons
                        name="hardware-chip-outline"
                        size={26}
                        color={COLORS.primary}
                      />
                    </View>
                  )}
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle}>{item.name}</Text>
                    <Text style={styles.assetCode}>{item.asset_code}</Text>
                    <Text style={styles.metaText}>
                      {[item.category, STATUS_LABELS[item.status]]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {item.description ? (
                      <Text style={styles.description}>{item.description}</Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryAction,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => openQrModal(item)}
                    disabled={busyId !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`Tampilkan QR ${item.name}`}
                  >
                    <Ionicons
                      name="qr-code-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryActionText}>QR</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryAction,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => openEditModal(item)}
                    disabled={busyId !== null}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="create-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryActionText}>Edit</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.deleteAction,
                      (busyId === item.id || item.status === "on_loan") &&
                        styles.disabled,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => handleDelete(item)}
                    disabled={busyId !== null || item.status === "on_loan"}
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: busyId !== null || item.status === "on_loan",
                    }}
                  >
                    <Ionicons name="trash-outline" size={18} color="#B3261E" />
                    <Text style={styles.deleteActionText}>
                      {busyId === item.id ? "Memproses..." : "Hapus"}
                    </Text>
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
                {editingItem ? "Edit Alat" : "Tambah Alat"}
              </Text>

              <View style={styles.uploadRow}>
                {imageUrl ? (
                  <Image
                    source={{ uri: imageUrl }}
                    style={styles.previewImage}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.previewPlaceholder}>
                    <Ionicons
                      name="image-outline"
                      size={28}
                      color={COLORS.textSecondary}
                    />
                  </View>
                )}
                <View style={styles.uploadControls}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.uploadButton,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => void handleUploadImage()}
                    disabled={uploadingImage || saving}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.uploadButtonText}>
                      {uploadingImage ? "Mengunggah..." : "Upload Foto Alat"}
                    </Text>
                  </Pressable>
                  {imageUrl ? (
                    <Pressable
                      style={styles.removeImageButton}
                      onPress={() => setImageUrl(null)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.removeImageText}>Hapus foto</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <Text style={styles.label}>Kode Alat (Otomatis)</Text>
              <View style={styles.generatedCodeBox}>
                <Text style={styles.generatedCodeValue}>
                  {effectiveAssetCode}
                </Text>
                <Text style={styles.generatedCodeHint}>
                  {editingItem
                    ? "Dipertahankan agar stiker QR tidak berubah."
                    : "Dibuat otomatis sesuai kategori yang dipilih."}
                </Text>
              </View>

              <Text style={styles.label}>Nama Alat</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Nama peralatan"
              />

              <View style={styles.dropdownField}>
                <FilterDropdownModal
                  label="Kategori"
                  modalTitle="Pilih Kategori Alat"
                  value={category}
                  options={EQUIPMENT_CATEGORY_OPTIONS}
                  onChange={setCategory}
                />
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
                placeholder="Keterangan singkat kondisi dan kegunaan alat"
                multiline
              />

              <Text style={styles.label}>Status</Text>
              <View style={styles.filterRow}>
                {STATUS_OPTIONS.map((option) => {
                  const active = status === option;
                  return (
                    <Pressable
                      key={option}
                      style={[
                        styles.filterChip,
                        active && styles.filterChipActive,
                      ]}
                      onPress={() => setStatus(option)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          active && styles.filterTextActive,
                        ]}
                      >
                        {STATUS_LABELS[option]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {formError ? <Text style={styles.error}>{formError}</Text> : null}

              <View style={styles.modalButtons}>
                <PrimaryButton
                  title={saving ? "Menyimpan..." : "Simpan"}
                  onPress={() => void handleSave()}
                  disabled={saving || uploadingImage}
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
      <Modal
        visible={qrItem !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setQrItem(null)}
      >
        <View style={styles.qrBackdrop}>
          <View style={styles.qrModalCard}>
            {qrItem ? (
              <>
                <Text style={styles.qrTitle}>{qrItem.name}</Text>
                {qrItem.category ? (
                  <Text style={styles.qrCategory}>{qrItem.category}</Text>
                ) : null}
                <View style={styles.qrMatrixWrap}>
                  <QrCodeMatrix value={qrItem.asset_code} size={QR_MODAL_SIZE} />
                </View>
                <Text selectable style={styles.qrCodeText}>
                  {qrItem.asset_code}
                </Text>

                {qrFeedback ? <Text style={styles.message}>{qrFeedback}</Text> : null}
                {qrError ? <Text style={styles.error}>{qrError}</Text> : null}

                <View style={styles.qrButtons}>
                  <PrimaryButton
                    title={printingQr ? "Menyiapkan..." : "Cetak Label QR"}
                    onPress={() => void handlePrintSingleQr(qrItem)}
                    disabled={printingQr}
                    isLoading={printingQr}
                  />
                  <Pressable
                    style={({ pressed }) => [
                      styles.qrCopyButton,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => void handleCopyQrCode(qrItem.asset_code)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="copy-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.secondaryActionText}>Salin kode</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.cancelButton,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => setQrItem(null)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.cancelButtonText}>Tutup</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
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
  topActions: { gap: 10, marginBottom: 16 },
  topPrimaryButton: { marginBottom: 0 },
  printAllButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: "#EAF2FF",
    paddingHorizontal: 16,
  },
  printAllButtonText: { color: COLORS.primary, fontSize: 14, fontWeight: "600" },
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
    gap: 12,
  },
  cardRow: { flexDirection: "row", gap: 12 },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: SIZES.radius,
    backgroundColor: "#EAF2FF",
  },
  thumbnailFallback: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: SIZES.radius,
    backgroundColor: "#EAF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  assetCode: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },
  metaText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  description: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  cardActions: { flexDirection: "row", gap: 10 },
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
  secondaryActionText: { color: COLORS.primary, fontSize: 14, fontWeight: "600" },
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
  deleteActionText: { color: "#B3261E", fontSize: 14, fontWeight: "600" },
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
  uploadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },
  previewImage: {
    width: 76,
    height: 76,
    borderRadius: SIZES.radius,
    backgroundColor: "#EAF2FF",
  },
  previewPlaceholder: {
    width: 76,
    height: 76,
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadControls: { flex: 1, gap: 6 },
  uploadButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: "#EAF2FF",
  },
  uploadButtonText: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
  removeImageButton: { alignSelf: "flex-start", paddingVertical: 4 },
  removeImageText: { color: "#B3261E", fontSize: 12, fontWeight: "600" },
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
  generatedCodeBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#EAF2FF",
    marginBottom: 12,
    gap: 2,
  },
  generatedCodeValue: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  generatedCodeHint: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  dropdownField: {
    marginBottom: 12,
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
  qrBackdrop: {
    flex: 1,
    backgroundColor: "rgba(16, 24, 39, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  qrModalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 22,
    alignItems: "center",
  },
  qrTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  qrCategory: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 4,
    textAlign: "center",
  },
  qrMatrixWrap: { marginTop: 16, marginBottom: 12 },
  qrCodeText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.4,
    marginBottom: 14,
  },
  qrButtons: { width: "100%", gap: 10 },
  qrCopyButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
});
