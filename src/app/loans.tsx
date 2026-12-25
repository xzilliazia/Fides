import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { authenticateLocally } from "../services/localAuthentication";
import {
  enableLoanDueReminders,
  getMyLoans,
  requestEquipmentReturn,
  syncLoanDueReminders,
  type LoanWithEquipment,
} from "../services/loans";

const statusLabels: Record<LoanWithEquipment["status"], string> = {
  pending: "Menunggu persetujuan",
  approved: "Sedang dipinjam",
  rejected: "Permintaan ditolak",
  return_pending: "Menunggu konfirmasi pengembalian",
  return_rejected: "Pengembalian perlu dikonfirmasi ulang",
  returned: "Sudah dikembalikan",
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
  const { session } = useAuth();
  const userId = session?.user.id;
  const [loans, setLoans] = useState<LoanWithEquipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyLoanId, setBusyLoanId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reminderError, setReminderError] = useState("");

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");
    setReminderError("");
    try {
      const rows = await getMyLoans(userId);
      setLoans(rows);
      try {
        await syncLoanDueReminders(rows);
      } catch (reason) {
        setReminderError(
          reason instanceof Error ? reason.message : "Pengingat jatuh tempo gagal disinkronkan.",
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Data peminjaman gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function handleReturnRequest(loan: LoanWithEquipment) {
    setBusyLoanId(loan.id);
    setError("");
    setMessage("");
    try {
      await authenticateLocally("Konfirmasi permintaan pengembalian");
      await requestEquipmentReturn(loan.id);
      setMessage("Permintaan terkirim. Front Office perlu memeriksa alat.");
      await reload();
    } catch (reason) {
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
      const hasFutureDueDate = activeLoans.some(
        (loan) => loan.due_at && new Date(loan.due_at).getTime() > Date.now(),
      );
      setMessage(
        hasFutureDueDate
          ? "Pengingat jatuh tempo berhasil diaktifkan."
          : "Izin aktif, tetapi semua tenggat peminjaman sudah lewat.",
      );
    } catch (reason) {
      setReminderError(reason instanceof Error ? reason.message : "Pengingat gagal diaktifkan.");
    } finally {
      setBusyLoanId(null);
    }
  }

  const activeLoans = loans.filter((loan) => isActiveLoan(loan.status));

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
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
          <Text style={styles.subtitle}>Status alat dan tenggat pengembalian.</Text>
        </View>

        {activeLoans.length > 0 ? (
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

        {!loading && !error && loans.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="file-tray-outline" size={28} color={COLORS.primary} />
            <Text style={styles.emptyText}>Belum ada permintaan peminjaman.</Text>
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
            <Text style={styles.meta}>Diminta: {formatDate(loan.requested_at)}</Text>
            {loan.due_at ? (
              <Text style={styles.dueDate}>Tenggat: {formatDate(loan.due_at)}</Text>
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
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
  backText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "600",
  },
  heading: {
    marginTop: 16,
    marginBottom: 20,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 6,
  },
  reminderCard: {
    padding: 16,
    marginBottom: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  reminderText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  reminderButton: {
    marginTop: 12,
  },
  spinner: {
    marginTop: 20,
  },
  loanCard: {
    padding: 16,
    marginTop: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  cardHeading: {
    gap: 6,
  },
  equipmentName: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
  },
  status: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 8,
  },
  dueDate: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 10,
  },
  returnButton: {
    marginTop: 14,
  },
  emptyCard: {
    minHeight: 120,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
  error: {
    color: "#B3261E",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  message: {
    color: COLORS.primary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  pressed: {
    opacity: 0.75,
  },
});
