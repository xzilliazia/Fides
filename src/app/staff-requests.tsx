import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateSinceFilterModal from "../components/DateSinceFilterModal";
import FilterDropdownModal, {
  type FilterDropdownOption,
} from "../components/FilterDropdownModal";
import PrimaryButton from "../components/PrimaryButton";
import SearchBar from "../components/SearchBar";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { getAllLoansForAdmin } from "../services/admin";
import type {
  EquipmentLoanStatus,
  LabBookingRow,
  LabBookingStatus,
} from "../services/database.types";
import {
  triggerErrorHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from "../services/haptics";
import {
  decideLabBooking,
  getAllLabBookingsForAdmin,
} from "../services/labBookings";
import { authenticateLocally } from "../services/localAuthentication";
import {
  decideEquipmentLoan,
  decideEquipmentReturn,
  isAdmin,
  type LoanWithEquipment,
} from "../services/loans";
import { getSupabaseClient } from "../services/supabase";
import {
  type DateFilterValue,
  createDefaultDateFilter,
  matchesDateSinceFilter,
} from "../utils/dateFilter";

type AdminTab = "equipment" | "lab";
type LoanFilter = "action" | "active" | "completed" | "all";

const STATUS_FILTER_OPTIONS: FilterDropdownOption<LoanFilter>[] = [
  { value: "action", label: "Perlu Tindakan" },
  { value: "active", label: "Aktif" },
  { value: "completed", label: "Selesai" },
  { value: "all", label: "Semua" },
];

const STATUS_LABELS: Record<EquipmentLoanStatus, string> = {
  pending: "Menunggu persetujuan",
  approved: "Sedang dipinjam",
  rejected: "Ditolak",
  return_pending: "Menunggu konfirmasi kembali",
  return_rejected: "Pengembalian ditolak",
  returned: "Sudah dikembalikan",
};

const LAB_STATUS_LABELS: Record<LabBookingStatus, string> = {
  pending: "Menunggu persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

function matchesEquipmentFilter(status: EquipmentLoanStatus, filter: LoanFilter): boolean {
  if (filter === "all") return true;
  if (filter === "action") return status === "pending" || status === "return_pending";
  if (filter === "active") return status === "approved" || status === "return_rejected";
  return status === "returned" || status === "rejected";
}

function matchesLabFilter(status: LabBookingStatus, filter: LoanFilter): boolean {
  if (filter === "all") return true;
  if (filter === "action") return status === "pending";
  if (filter === "active") return status === "approved";
  return status === "rejected" || status === "cancelled";
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function StaffRequestsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const { session } = useAuth();
  const authorized = isAdmin(session);
  const routeTab: AdminTab | null = (() => {
    const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
    if (requestedTab === "lab") return "lab";
    if (requestedTab === "equipment") return "equipment";
    return null;
  })();
  const [manualTab, setManualTab] = useState<AdminTab | null>(null);
  const activeTab: AdminTab = manualTab ?? routeTab ?? "equipment";
  const setActiveTab = setManualTab;
  const [loans, setLoans] = useState<LoanWithEquipment[]>([]);
  const [labBookings, setLabBookings] = useState<LabBookingRow[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<LoanFilter>("action");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(() =>
    createDefaultDateFilter(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const reload = useCallback(
    async (isRefresh = false) => {
      if (!authorized) {
        setLoading(false);
        return;
      }
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");
      try {
        const [allLoans, allBookings] = await Promise.all([
          getAllLoansForAdmin(),
          getAllLabBookingsForAdmin().catch(() => [] as LabBookingRow[]),
        ]);
        setLoans(allLoans);
        setLabBookings(allBookings);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Data peminjaman gagal dimuat.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authorized],
  );

  useFocusEffect(
    useCallback(() => {
      void reload(false);
    }, [reload]),
  );

  useEffect(() => {
    if (!authorized) return;

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void reload(false);
      }
    });

    let client;
    try {
      client = getSupabaseClient();
    } catch {
      return () => appStateSub.remove();
    }

    const channel = client
      .channel("admin-staff-requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "equipment_loans" },
        () => void reload(false),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lab_bookings" },
        () => void reload(false),
      )
      .subscribe();

    return () => {
      appStateSub.remove();
      void client.removeChannel(channel);
    };
  }, [authorized, reload]);

  async function handleEquipmentDecision(loan: LoanWithEquipment, accept: boolean) {
    setBusyId(loan.id);
    setError("");
    setMessage("");
    try {
      await authenticateLocally(
        loan.status === "pending"
          ? accept
            ? "Setujui peminjaman alat"
            : "Tolak permintaan peminjaman"
          : accept
            ? "Konfirmasi penerimaan alat"
            : "Tolak pengembalian alat",
      );
      if (loan.status === "pending") {
        await decideEquipmentLoan(loan.id, accept);
      } else {
        await decideEquipmentReturn(loan.id, accept);
      }
      void (accept ? triggerSuccessHaptic() : triggerWarningHaptic());
      setMessage(
        loan.status === "pending"
          ? accept
            ? "Peminjaman disetujui."
            : "Permintaan peminjaman ditolak."
          : accept
            ? "Pengembalian dikonfirmasi. Alat tersedia kembali."
            : "Pengembalian ditolak. Peminjam perlu mengajukan ulang.",
      );
      await reload(false);
    } catch (reason) {
      void triggerErrorHaptic();
      setError(reason instanceof Error ? reason.message : "Perubahan status gagal.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleLabDecision(booking: LabBookingRow, accept: boolean) {
    setBusyId(booking.id);
    setError("");
    setMessage("");
    try {
      await authenticateLocally(
        accept ? "Setujui peminjaman LAB" : "Tolak peminjaman LAB",
      );
      await decideLabBooking(booking.id, accept);
      void (accept ? triggerSuccessHaptic() : triggerWarningHaptic());
      setMessage(
        accept
          ? `Peminjaman ${booking.lab_label} disetujui.`
          : `Peminjaman ${booking.lab_label} ditolak.`,
      );
      await reload(false);
    } catch (reason) {
      void triggerErrorHaptic();
      setError(reason instanceof Error ? reason.message : "Perubahan status gagal.");
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleLoans = loans.filter((loan) => {
    if (!matchesEquipmentFilter(loan.status, selectedFilter)) return false;
    if (!matchesDateSinceFilter(loan.requested_at, dateFilter)) return false;
    if (!normalizedQuery) return true;
    return [
      loan.equipment?.name,
      loan.equipment?.asset_code,
      loan.borrower_email,
      loan.borrower_id,
      loan.purpose,
    ].some((field) => field?.toLowerCase().includes(normalizedQuery));
  });

  const visibleBookings = labBookings.filter((booking) => {
    if (!matchesLabFilter(booking.status, selectedFilter)) return false;
    if (!matchesDateSinceFilter(booking.booking_date, dateFilter)) return false;
    if (!normalizedQuery) return true;
    return [
      booking.lab_label,
      booking.purpose,
      booking.notes,
      booking.borrower_email,
      booking.booking_date,
    ].some((field) => field?.toLowerCase().includes(normalizedQuery));
  });

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void reload(true)}
            tintColor={COLORS.primary}
          />
        }
      >
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.title}>Persetujuan & Riwayat</Text>
          <Text style={styles.subtitle}>
            Tinjau permintaan pinjam alat maupun ruang lab serta pantau seluruh riwayat.
          </Text>
        </View>

        {!authorized ? (
          <Text style={styles.error}>Akses hanya untuk akun Admin.</Text>
        ) : (
          <>
            <View style={styles.tabRow}>
              <Pressable
                style={[styles.tabButton, activeTab === "equipment" && styles.tabButtonActive]}
                onPress={() => setActiveTab("equipment")}
                accessibilityRole="button"
                accessibilityState={{ selected: activeTab === "equipment" }}
              >
                <Text style={[styles.tabText, activeTab === "equipment" && styles.tabTextActive]}>
                  Alat
                </Text>
              </Pressable>
              <Pressable
                style={[styles.tabButton, activeTab === "lab" && styles.tabButtonActive]}
                onPress={() => setActiveTab("lab")}
                accessibilityRole="button"
                accessibilityState={{ selected: activeTab === "lab" }}
              >
                <Text style={[styles.tabText, activeTab === "lab" && styles.tabTextActive]}>
                  Ruang Lab
                </Text>
              </Pressable>
            </View>

            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                activeTab === "equipment"
                  ? "Cari nama alat, kode, keperluan, atau email..."
                  : "Cari ruang lab, alasan, tanggal, atau email..."
              }
            />

            <View style={styles.dropdownRow}>
              <FilterDropdownModal
                label="Status"
                modalTitle="Filter Status"
                value={selectedFilter}
                options={STATUS_FILTER_OPTIONS}
                onChange={setSelectedFilter}
              />
              <DateSinceFilterModal
                value={dateFilter}
                onChange={setDateFilter}
              />
            </View>
          </>
        )}

        {loading && authorized ? (
          <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {authorized && activeTab === "equipment" ? (
          <>
            {!loading && visibleLoans.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  Tidak ada data peminjaman alat pada filter ini.
                </Text>
              </View>
            ) : null}

            {visibleLoans.map((loan) => {
              const needsAction =
                loan.status === "pending" || loan.status === "return_pending";
              return (
                <View key={loan.id} style={styles.requestCard}>
                  <Text style={styles.equipmentName}>
                    {loan.equipment?.name ?? "Alat laboratorium"}
                  </Text>
                  <Text style={styles.meta}>
                    Kode: {loan.equipment?.asset_code ?? loan.equipment_id}
                  </Text>
                  <Text style={styles.meta}>
                    Peminjam: {loan.borrower_email ?? loan.borrower_id}
                  </Text>
                  {loan.purpose ? (
                    <Text style={styles.meta}>Keperluan: {loan.purpose}</Text>
                  ) : null}
                  {loan.notes ? (
                    <Text style={styles.meta}>Catatan: {loan.notes}</Text>
                  ) : null}
                  {loan.planned_return_at ? (
                    <Text style={styles.meta}>
                      Rencana kembali: {formatDate(loan.planned_return_at)}
                    </Text>
                  ) : null}
                  <Text style={styles.meta}>
                    Diminta:{" "}
                    {formatDate(
                      loan.status === "return_pending"
                        ? loan.return_requested_at ?? loan.requested_at
                        : loan.requested_at,
                    )}
                  </Text>
                  {loan.due_at ? (
                    <Text style={styles.meta}>Tenggat: {formatDate(loan.due_at)}</Text>
                  ) : null}
                  {loan.returned_at ? (
                    <Text style={styles.meta}>
                      Dikembalikan: {formatDate(loan.returned_at)}
                    </Text>
                  ) : null}
                  <Text style={styles.requestType}>{STATUS_LABELS[loan.status]}</Text>
                  {needsAction ? (
                    <View style={styles.actions}>
                      <PrimaryButton
                        title={
                          busyId === loan.id
                            ? "Memproses..."
                            : loan.status === "pending"
                              ? "Setujui"
                              : "Terima alat"
                        }
                        onPress={() => void handleEquipmentDecision(loan, true)}
                        disabled={busyId !== null}
                        isLoading={busyId === loan.id}
                        style={styles.acceptButton}
                      />
                      <PrimaryButton
                        title={loan.status === "pending" ? "Tolak" : "Belum diterima"}
                        onPress={() => void handleEquipmentDecision(loan, false)}
                        disabled={busyId !== null}
                        style={styles.rejectButton}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}

        {authorized && activeTab === "lab" ? (
          <>
            {!loading && visibleBookings.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  Tidak ada data peminjaman ruang lab pada filter ini.
                </Text>
              </View>
            ) : null}

            {visibleBookings.map((booking) => (
              <View key={booking.id} style={styles.requestCard}>
                <Text style={styles.equipmentName}>{booking.lab_label}</Text>
                <Text style={styles.meta}>
                  Jadwal: {booking.booking_date} · {booking.start_time} - {booking.end_time}
                </Text>
                <Text style={styles.meta}>
                  Peminjam: {booking.borrower_email ?? booking.borrower_id}
                </Text>
                <Text style={styles.meta}>Alasan: {booking.purpose}</Text>
                {booking.notes ? (
                  <Text style={styles.meta}>Catatan: {booking.notes}</Text>
                ) : null}
                <Text style={styles.requestType}>{LAB_STATUS_LABELS[booking.status]}</Text>
                {booking.status === "pending" ? (
                  <View style={styles.actions}>
                    <PrimaryButton
                      title={busyId === booking.id ? "Memproses..." : "Setujui"}
                      onPress={() => void handleLabDecision(booking, true)}
                      disabled={busyId !== null}
                      isLoading={busyId === booking.id}
                      style={styles.acceptButton}
                    />
                    <PrimaryButton
                      title="Tolak"
                      onPress={() => void handleLabDecision(booking, false)}
                      disabled={busyId !== null}
                      style={styles.rejectButton}
                    />
                  </View>
                ) : null}
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: {
    flexGrow: 1,
    padding: 20,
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
  title: { color: COLORS.textPrimary, fontSize: 23, fontWeight: "700" },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  tabRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  tabButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  tabButtonActive: { backgroundColor: "#101827", borderColor: "#101827" },
  tabText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: COLORS.card },
  dropdownRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  spinner: { marginTop: 20 },
  requestCard: {
    padding: 16,
    marginTop: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  equipmentName: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "700" },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  requestType: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
  },
  actions: { gap: 10, marginTop: 14 },
  acceptButton: { backgroundColor: COLORS.primary },
  rejectButton: { backgroundColor: "#697586" },
  emptyCard: {
    padding: 20,
    marginTop: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  emptyText: { color: COLORS.textSecondary, fontSize: 14, textAlign: "center" },
  error: { color: "#B3261E", fontSize: 14, lineHeight: 20, marginTop: 12 },
  message: { color: COLORS.primary, fontSize: 14, lineHeight: 20, marginTop: 12 },
  pressed: { opacity: 0.75 },
});
