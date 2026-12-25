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
  decideEquipmentLoan,
  decideEquipmentReturn,
  getFrontOfficeQueue,
  isFrontOffice,
  type LoanWithEquipment,
} from "../services/loans";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function StaffRequestsScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const authorized = isFrontOffice(session);
  const [requests, setRequests] = useState<LoanWithEquipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setRequests(await getFrontOfficeQueue());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Permintaan gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function handleDecision(loan: LoanWithEquipment, accept: boolean) {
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
      setMessage(
        loan.status === "pending"
          ? accept
            ? "Peminjaman disetujui."
            : "Permintaan peminjaman ditolak."
          : accept
            ? "Pengembalian dikonfirmasi. Alat tersedia kembali."
            : "Pengembalian ditolak. Peminjam perlu mengajukan ulang.",
      );
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Perubahan status gagal.");
    } finally {
      setBusyId(null);
    }
  }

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
          <Text style={styles.title}>Persetujuan Front Office</Text>
          <Text style={styles.subtitle}>Tinjau permintaan pinjam dan pengembalian alat.</Text>
        </View>

        {!authorized ? (
          <Text style={styles.error}>Akses hanya untuk akun Front Office.</Text>
        ) : null}
        {loading && authorized ? (
          <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {!loading && authorized && requests.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Tidak ada permintaan yang menunggu.</Text>
          </View>
        ) : null}

        {requests.map((loan) => (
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
            <Text style={styles.meta}>
              Diminta:{" "}
              {formatDate(
                loan.status === "return_pending"
                  ? loan.return_requested_at ?? loan.requested_at
                  : loan.requested_at,
              )}
            </Text>
            <Text style={styles.requestType}>
              {loan.status === "pending"
                ? "Permintaan peminjaman"
                : "Pemeriksaan pengembalian"}
            </Text>
            <View style={styles.actions}>
              <PrimaryButton
                title={
                  busyId === loan.id
                    ? "Memproses..."
                    : loan.status === "pending"
                      ? "Setujui"
                      : "Terima alat"
                }
                onPress={() => void handleDecision(loan, true)}
                disabled={busyId !== null}
                isLoading={busyId === loan.id}
                style={styles.acceptButton}
              />
              <PrimaryButton
                title={loan.status === "pending" ? "Tolak" : "Belum diterima"}
                onPress={() => void handleDecision(loan, false)}
                disabled={busyId !== null}
                style={styles.rejectButton}
              />
            </View>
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
    fontSize: 23,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  spinner: {
    marginTop: 20,
  },
  requestCard: {
    padding: 16,
    marginTop: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  equipmentName: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
  },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
  },
  requestType: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
  },
  actions: {
    gap: 10,
    marginTop: 14,
  },
  acceptButton: {
    backgroundColor: COLORS.primary,
  },
  rejectButton: {
    backgroundColor: "#697586",
  },
  emptyCard: {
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
