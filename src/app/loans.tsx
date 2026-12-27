import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import type { LabBookingRow, LabBookingStatus } from "../services/database.types";
import {
  triggerErrorHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from "../services/haptics";
import {
  getMyLabBookings,
  syncLabBookingReminders,
} from "../services/labBookings";
import { authenticateLocally } from "../services/localAuthentication";
import {
  enableLoanDueReminders,
  getMyLoans,
  requestEquipmentReturn,
  syncLoanDueReminders,
  type LoanWithEquipment,
} from "../services/loans";

type LoansTab = "equipment" | "lab";

const statusLabels: Record<LoanWithEquipment["status"], string> = {
  pending: "Menunggu persetujuan",
  approved: "Sedang dipinjam",
  rejected: "Permintaan ditolak",
  return_pending: "Menunggu konfirmasi pengembalian",
  return_rejected: "Pengembalian perlu dikonfirmasi ulang",
  returned: "Sudah dikembalikan",
};

const labStatusLabels: Record<LabBookingStatus, string> = {
  pending: "Menunggu persetujuan",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

function isActiveLoan(status: LoanWithEquipment["status"]) {
  return ["approved", "return_pending", "return_rejected"].includes(status);
}

function formatDate(value: string | null) {
  if (!value) return "Belum ditentukan";
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function LoansScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const routeTab: LoansTab | null = (() => {
    const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
    if (requestedTab === "lab") return "lab";
    if (requestedTab === "equipment") return "equipment";
    return null;
  })();
  const [manualTab, setManualTab] = useState<LoansTab | null>(null);
  const activeTab: LoansTab = manualTab ?? routeTab ?? "equipment";
  const setActiveTab = setManualTab;
  const [loans, setLoans] = useState<LoanWithEquipment[]>([]);
  const [labBookings, setLabBookings] = useState<LabBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyLoanId, setBusyLoanId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reminderError, setReminderError] = useState("");

  const reload = useCallback(async (mode: "initial" | "refresh" | "silent" = "initial") => {
    if (!userId) return;
    if (mode === "refresh") {
      setRefreshing(true);
    } else if (mode === "initial") {
      setLoading(true);
    }
    setError("");
    setReminderError("");
    try {
      const [rows, bookings] = await Promise.all([
        getMyLoans(userId),
        getMyLabBookings(userId).catch(() => [] as LabBookingRow[]),
      ]);
      setLoans(rows);
      setLabBookings(bookings);
      try {
        await Promise.all([
          syncLoanDueReminders(rows),
          syncLabBookingReminders(bookings),
        ]);
      } catch (reason) {
        setReminderError(
          reason instanceof Error ? reason.message : "Pengingat jatuh tempo gagal disinkronkan.",
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Data peminjaman gagal dimuat.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void reload("initial");
    }, [reload]),
  );

  useSupabaseRealtime({
    channelName: `user-loans-${userId ?? "anon"}`,
    enabled: Boolean(userId),
    tables: userId
      ? [
          { table: "equipment_loans", filter: `borrower_id=eq.${userId}` },
          { table: "lab_bookings", filter: `borrower_id=eq.${userId}` },
          { table: "equipment" },
        ]
      : [],
    onSync: () => void reload("silent"),
  });

  async function handleReturnRequest(loan: LoanWithEquipment) {
    setBusyLoanId(loan.id);
    setError("");
    setMessage("");
    try {
      await authenticateLocally("Konfirmasi permintaan pengembalian");
      await requestEquipmentReturn(loan.id);
      void triggerSuccessHaptic();
      setMessage("Permintaan terkirim. Admin perlu memeriksa alat.");
      await reload("silent");
    } catch (reason) {
      void triggerErrorHaptic();
      setError(reason instanceof Error ? reason.message : "Permintaan pengembalian gagal.");
    } finally {
      setBusyLoanId(null);
    }
  }

  async function handleEnableReminders() {
    setBusyLoanId("reminders");
    setReminderError("");
    setMessage("");
    try {
      await enableLoanDueReminders(loans);
      await syncLabBookingReminders(labBookings);
      void triggerSelectionHaptic();
      const hasFutureDueDate = activeLoans.some(
        (loan) => loan.due_at && new Date(loan.due_at).getTime() > Date.now(),
      );
      setMessage(
        hasFutureDueDate
          ? "Pengingat jatuh tempo berhasil diaktifkan."
          : "Izin aktif, tetapi semua tenggat peminjaman sudah lewat.",
      );
    } catch (reason) {
      void triggerErrorHaptic();
      setReminderError(reason instanceof Error ? reason.message : "Pengingat gagal diaktifkan.");
    } finally {
      setBusyLoanId(null);
    }
  }

  const activeLoans = loans.filter((loan) => isActiveLoan(loan.status));

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void reload("refresh")}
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
          <Text style={styles.title}>Peminjaman saya</Text>
          <Text style={styles.subtitle}>Status alat, ruang lab, dan tenggat pengembalian.</Text>
        </View>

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

        {activeTab === "equipment" && activeLoans.length > 0 ? (
          <View style={styles.reminderCard}>
            <Text style={styles.reminderText}>Ingatkan saya saat tenggat pengembalian.</Text>
            <PrimaryButton
              title={busyLoanId === "reminders" ? "Mengatur..." : "Aktifkan pengingat"}
              onPress={() => void handleEnableReminders()}
              disabled={busyLoanId !== null}
              isLoading={busyLoanId === "reminders"}
              style={styles.reminderButton}
            />
          </View>
        ) : null}

        {loading ? <ActivityIndicator color={COLORS.primary} style={styles.spinner} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {reminderError ? <Text style={styles.error}>{reminderError}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {activeTab === "equipment" ? (
          <>
            {!loading && !error && loans.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="file-tray-outline" size={28} color={COLORS.primary} />
                <Text style={styles.emptyText}>Belum ada permintaan peminjaman alat.</Text>
              </View>
            ) : null}

            {loans.map((loan) => (
              <View key={loan.id} style={styles.loanCard}>
                <View style={styles.cardHeading}>
                  <Text style={styles.equipmentName}>
                    {loan.equipment?.name ?? "Alat laboratorium"}
                  </Text>
                  <Text style={styles.status}>{statusLabels[loan.status]}</Text>
                </View>
                <Text style={styles.meta}>
                  Kode: {loan.equipment?.asset_code ?? loan.equipment_id}
                </Text>
                {loan.purpose ? (
                  <Text style={styles.meta}>Keperluan: {loan.purpose}</Text>
                ) : null}
                {loan.notes ? (
                  <Text style={styles.meta}>Catatan: {loan.notes}</Text>
                ) : null}
                <Text style={styles.meta}>Diminta: {formatDate(loan.requested_at)}</Text>
                {loan.due_at ? (
                  <Text style={styles.dueDate}>Tenggat: {formatDate(loan.due_at)}</Text>
                ) : loan.planned_return_at ? (
                  <Text style={styles.meta}>
                    Rencana kembali: {formatDate(loan.planned_return_at)}
                  </Text>
                ) : null}

                {loan.status === "approved" || loan.status === "return_rejected" ? (
                  <PrimaryButton
                    title={
                      busyLoanId === loan.id
                        ? "Mengirim..."
                        : loan.status === "return_rejected"
                          ? "Ajukan pengembalian ulang"
                          : "Ajukan pengembalian"
                    }
                    onPress={() => void handleReturnRequest(loan)}
                    disabled={busyLoanId !== null}
                    isLoading={busyLoanId === loan.id}
                    style={styles.returnButton}
                  />
                ) : null}
              </View>
            ))}
          </>
        ) : (
          <>
            {!loading && labBookings.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="business-outline" size={28} color={COLORS.primary} />
                <Text style={styles.emptyText}>Belum ada pengajuan peminjaman ruang lab.</Text>
              </View>
            ) : null}

            {labBookings.map((booking) => (
              <View key={booking.id} style={styles.loanCard}>
                <View style={styles.cardHeading}>
                  <Text style={styles.equipmentName}>{booking.lab_label}</Text>
                  <Text style={styles.status}>{labStatusLabels[booking.status]}</Text>
                </View>
                <Text style={styles.meta}>
                  Jadwal: {booking.booking_date} · {booking.start_time} - {booking.end_time}
                </Text>
                <Text style={styles.meta}>Alasan: {booking.purpose}</Text>
                {booking.notes ? (
                  <Text style={styles.meta}>Catatan: {booking.notes}</Text>
                ) : null}
              </View>
            ))}
          </>
        )}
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
  tabRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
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
  tabButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tabText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: COLORS.card },
  reminderCard: {
    padding: 16,
    marginBottom: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    gap: 12,
  },
  reminderText: { color: COLORS.textPrimary, fontSize: 14, lineHeight: 20 },
  reminderButton: { marginTop: 0 },
  spinner: { marginTop: 20 },
  loanCard: {
    padding: 16,
    marginTop: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  cardHeading: { gap: 4 },
  equipmentName: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "700" },
  status: { color: COLORS.primary, fontSize: 13, fontWeight: "700" },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  dueDate: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 8,
  },
  returnButton: { marginTop: 14 },
  emptyCard: {
    alignItems: "center",
    gap: 10,
    padding: 24,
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
