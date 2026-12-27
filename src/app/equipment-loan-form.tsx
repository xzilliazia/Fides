import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import LoanPurposeSelect from "../components/LoanPurposeSelect";
import PrimaryButton from "../components/PrimaryButton";
import { getReturnDateOptions } from "../constants/loanPurposes";
import { COLORS, SIZES } from "../constants/theme";
import {
  triggerErrorHaptic,
  triggerSuccessHaptic,
} from "../services/haptics";
import { authenticateLocally } from "../services/localAuthentication";
import { requestEquipmentLoan } from "../services/loans";
import { sendInstantLocalNotificationAsync } from "../services/notifications";

function readParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default function EquipmentLoanFormScreen() {
  const router = useRouter();
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const params = useLocalSearchParams<{
    assetCode?: string | string[];
    name?: string | string[];
    category?: string | string[];
  }>();

  const assetCode = readParam(params.assetCode);
  const equipmentName = readParam(params.name) || "Alat laboratorium";
  const category = readParam(params.category);

  const returnOptions = useMemo(() => getReturnDateOptions(), []);
  const [purpose, setPurpose] = useState("");
  const [selectedReturnIso, setSelectedReturnIso] = useState(
    returnOptions[returnOptions.length - 1]?.iso ?? "",
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    if (!assetCode) {
      setError("Kode alat tidak ditemukan. Silakan pindai ulang QR alat.");
      return;
    }
    if (!purpose.trim()) {
      setError("Silakan pilih keperluan peminjaman terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await authenticateLocally("Konfirmasi permintaan peminjaman");
      await requestEquipmentLoan(assetCode, {
        purpose,
        notes,
        plannedReturnAt: selectedReturnIso || null,
      });
      void triggerSuccessHaptic();
      void sendInstantLocalNotificationAsync({
        title: "Pengajuan alat terkirim",
        body: `${equipmentName} menunggu persetujuan Admin.`,
        data: { screen: "/loans" },
      });
      router.replace("/loans");
    } catch (reason) {
      const errorMessage =
        reason instanceof Error
          ? reason.message
          : "Permintaan peminjaman gagal dikirim.";
      void triggerErrorHaptic();
      void sendInstantLocalNotificationAsync({
        title: "Pengajuan alat gagal",
        body: errorMessage,
        data: { screen: "/loans" },
      });
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 16 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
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
          <Text style={styles.title}>Form Peminjaman Alat</Text>
          <Text style={styles.subtitle}>
            Lengkapi keperluan dan rencana pengembalian (maksimal 2 hari).
          </Text>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryName}>{equipmentName}</Text>
          <Text style={styles.summaryCode}>Kode: {assetCode || "-"}</Text>
          {category ? <Text style={styles.summaryMeta}>{category}</Text> : null}
        </View>

        <LoanPurposeSelect
          value={purpose}
          onChange={setPurpose}
          label="Keperluan Peminjaman *"
        />

        <Text style={styles.label}>Rencana Tanggal Kembali (Maks. 2 Hari) *</Text>
        <View style={styles.dateOptions}>
          {returnOptions.map((option) => {
            const active = selectedReturnIso === option.iso;
            return (
              <Pressable
                key={option.iso}
                style={({ pressed }) => [
                  styles.dateCard,
                  active && styles.dateCardActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedReturnIso(option.iso)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[styles.dateTitle, active && styles.dateTitleActive]}
                >
                  {option.label}
                </Text>
                <Text
                  style={[
                    styles.dateSubtitle,
                    active && styles.dateSubtitleActive,
                  ]}
                >
                  {option.dateLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Catatan / Detail Kebutuhan (Opsional)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={notes}
          onChangeText={setNotes}
          onFocus={() =>
            setTimeout(
              () => scrollViewRef.current?.scrollToEnd({ animated: true }),
              150,
            )
          }
          placeholder="Contoh: Digunakan untuk demo praktikum jaringan di Lab A/B"
          placeholderTextColor={COLORS.textSecondary}
          multiline
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <PrimaryButton
          title={submitting ? "Mengirim..." : "Kirim Permintaan Pinjam"}
          onPress={() => void handleSubmit()}
          disabled={submitting}
          isLoading={submitting}
          style={styles.submitButton}
        />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 48,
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
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700" },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  summaryCard: {
    padding: 16,
    backgroundColor: "#EAF2FF",
    borderRadius: SIZES.cardRadius,
    marginBottom: 18,
    gap: 4,
  },
  summaryName: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  summaryCode: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
  summaryMeta: { color: COLORS.textSecondary, fontSize: 13 },
  label: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  dateOptions: { gap: 8, marginBottom: 16 },
  dateCard: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  dateCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  dateTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700" },
  dateTitleActive: { color: COLORS.card },
  dateSubtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  dateSubtitleActive: { color: "#E0ECFF" },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
    marginBottom: 14,
  },
  textArea: { minHeight: 92, textAlignVertical: "top" },
  error: { color: "#B3261E", fontSize: 14, marginBottom: 12 },
  submitButton: { marginTop: 4 },
  pressed: { opacity: 0.75 },
});
