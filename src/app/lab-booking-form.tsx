import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import {
  LAB_TIME_SLOTS,
  type LabTimeRange,
  findFirstAvailableLabRange,
  getUpcomingLabDates,
  isEndTimeAvailable,
  isStartTimeBooked,
  splitLabSlot,
} from "../constants/loanPurposes";
import { COLORS, SIZES } from "../constants/theme";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import {
  triggerErrorHaptic,
  triggerSuccessHaptic,
} from "../services/haptics";
import {
  getApprovedLabBookingsByDate,
  requestLabBooking,
} from "../services/labBookings";
import { authenticateLocally } from "../services/localAuthentication";
import { sendInstantLocalNotificationAsync } from "../services/notifications";

function readParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function normalizeLabId(raw: string): "lab-ab" | "lab-cd" | "lab-ef" {
  if (raw === "lab-cd" || raw === "lab-ef") return raw;
  return "lab-ab";
}

export default function LabBookingFormScreen() {
  const router = useRouter();
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const params = useLocalSearchParams<{
    day?: string | string[];
    date?: string | string[];
    labId?: string | string[];
    labLabel?: string | string[];
    slot?: string | string[];
  }>();

  const labId = normalizeLabId(readParam(params.labId));
  const labLabel = readParam(params.labLabel) || "LAB A/B";
  const initialSlot = readParam(params.slot) || LAB_TIME_SLOTS[0];
  const { startTime: initialStart, endTime: initialEnd } =
    splitLabSlot(initialSlot);

  const dateOptions = useMemo(() => getUpcomingLabDates(), []);
  const paramDate = readParam(params.date);
  const [selectedDate, setSelectedDate] = useState(
    paramDate || dateOptions[0]?.value || "",
  );
  const [startTime, setStartTime] = useState(initialStart);
  const [endTime, setEndTime] = useState(initialEnd);
  const [bookedRanges, setBookedRanges] = useState<LabTimeRange[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const startTimeChoices = useMemo(
    () => LAB_TIME_SLOTS.map((slot) => splitLabSlot(slot).startTime),
    [],
  );
  const endTimeChoices = useMemo(
    () =>
      LAB_TIME_SLOTS.map((slot) => splitLabSlot(slot).endTime).filter(
        (candidate) => candidate > startTime,
      ),
    [startTime],
  );
  const allEndTimes = useMemo(
    () => LAB_TIME_SLOTS.map((slot) => splitLabSlot(slot).endTime),
    [],
  );

  const refreshBookedRanges = useCallback(
    async (silent: boolean, isActive: () => boolean = () => true) => {
      if (!selectedDate) {
        if (isActive()) {
          setBookedRanges([]);
          setLoadingSchedule(false);
        }
        return;
      }

      if (!silent) {
        setLoadingSchedule(true);
      }
      try {
        const rows = await getApprovedLabBookingsByDate(selectedDate);
        if (!isActive()) return;
        const ranges = rows
          .filter((row) => row.lab_id === labId)
          .map((row) => ({ startTime: row.start_time, endTime: row.end_time }));
        setBookedRanges(ranges);

        setStartTime((prevStart) => {
          const fallback = findFirstAvailableLabRange(ranges);
          if (!prevStart || isStartTimeBooked(prevStart, ranges)) {
            setEndTime(fallback?.endTime ?? "");
            return fallback?.startTime ?? "";
          }
          setEndTime((prevEnd) => {
            if (isEndTimeAvailable(prevStart, prevEnd, ranges)) {
              return prevEnd;
            }
            const nextValidEnd = allEndTimes.find((candidate) =>
              isEndTimeAvailable(prevStart, candidate, ranges),
            );
            return nextValidEnd ?? "";
          });
          return prevStart;
        });
      } catch {
        if (isActive() && !silent) {
          setBookedRanges([]);
        }
      } finally {
        if (isActive() && !silent) {
          setLoadingSchedule(false);
        }
      }
    },
    [selectedDate, labId, allEndTimes],
  );

  useEffect(() => {
    let active = true;
    const task = setTimeout(() => {
      void refreshBookedRanges(false, () => active);
    }, 0);
    return () => {
      active = false;
      clearTimeout(task);
    };
  }, [refreshBookedRanges]);

  useSupabaseRealtime({
    channelName: `lab-form-${labId}-${selectedDate || "none"}`,
    enabled: Boolean(selectedDate),
    tables: [{ table: "lab_bookings" }],
    onSync: () => void refreshBookedRanges(true),
  });

  const allSlotsBooked =
    !loadingSchedule && findFirstAvailableLabRange(bookedRanges) === null;

  function handleSelectStartTime(nextStart: string) {
    if (isStartTimeBooked(nextStart, bookedRanges)) {
      return;
    }
    setStartTime(nextStart);
    if (!isEndTimeAvailable(nextStart, endTime, bookedRanges)) {
      const nextValidEnd = allEndTimes.find((candidate) =>
        isEndTimeAvailable(nextStart, candidate, bookedRanges),
      );
      setEndTime(nextValidEnd ?? "");
    }
  }

  async function handleSubmit() {
    if (!selectedDate) {
      setError("Silakan pilih tanggal peminjaman.");
      return;
    }
    if (!startTime || !endTime || allSlotsBooked) {
      setError("Tidak ada slot jam tersedia pada tanggal yang dipilih.");
      return;
    }
    if (!isEndTimeAvailable(startTime, endTime, bookedRanges)) {
      setError("Rentang jam yang dipilih bentrok dengan jadwal terpinjam.");
      return;
    }
    if (!purpose.trim()) {
      setError("Silakan pilih alasan / keperluan peminjaman LAB.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await authenticateLocally("Konfirmasi peminjaman laboratorium");
      await requestLabBooking({
        labId,
        labLabel,
        bookingDate: selectedDate,
        startTime,
        endTime,
        purpose,
        notes,
      });
      void triggerSuccessHaptic();
      void sendInstantLocalNotificationAsync({
        title: "Pengajuan LAB terkirim",
        body: `${labLabel} (${selectedDate} ${startTime}-${endTime}) menunggu persetujuan Admin.`,
        data: { screen: "/loans", tab: "lab" },
      });
      router.replace("/loans?tab=lab");
    } catch (reason) {
      const errorMessage =
        reason instanceof Error
          ? reason.message
          : "Pengajuan peminjaman laboratorium gagal.";
      void triggerErrorHaptic();
      void sendInstantLocalNotificationAsync({
        title: "Pengajuan LAB gagal",
        body: errorMessage,
        data: { screen: "/loans", tab: "lab" },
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
            <Text style={styles.title}>Form Pinjam LAB</Text>
            <Text style={styles.subtitle}>
              Isi alasan, tanggal, serta jam mulai sampai selesai.
            </Text>
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryName}>{labLabel}</Text>
            <Text style={styles.summaryMeta}>
              {selectedDate} ·{" "}
              {startTime && endTime ? `${startTime} - ${endTime}` : "Slot penuh"}
            </Text>
          </View>

          <Text style={styles.label}>Tanggal Peminjaman *</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChips}
          >
            {dateOptions.map((option) => {
              const active = selectedDate === option.value;
              return (
                <Pressable
                  key={option.value}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setSelectedDate(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {loadingSchedule ? (
            <View style={styles.scheduleStatus}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.scheduleStatusText}>
                Memeriksa ketersediaan jadwal...
              </Text>
            </View>
          ) : allSlotsBooked ? (
            <View style={styles.scheduleWarning}>
              <Ionicons name="alert-circle-outline" size={18} color="#B3261E" />
              <Text style={styles.scheduleWarningText}>
                Semua jadwal LAB pada tanggal ini sudah terpinjam. Silakan pilih
                tanggal lain.
              </Text>
            </View>
          ) : null}

          <Text style={styles.label}>Jam Mulai *</Text>
          <View style={styles.wrapChips}>
            {startTimeChoices.map((time) => {
              const booked = isStartTimeBooked(time, bookedRanges);
              const active = !booked && startTime === time;
              return (
                <Pressable
                  key={`start-${time}`}
                  style={[
                    styles.timeChip,
                    active && styles.chipActive,
                    booked && styles.timeChipDisabled,
                  ]}
                  onPress={() => handleSelectStartTime(time)}
                  disabled={booked}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: booked }}
                  accessibilityLabel={
                    booked ? `${time} sudah terpinjam` : `Jam mulai ${time}`
                  }
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextActive,
                      booked && styles.chipTextDisabled,
                    ]}
                  >
                    {time}
                  </Text>
                  {booked ? (
                    <Text style={styles.bookedTag}>Terpinjam</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Jam Selesai *</Text>
          <View style={styles.wrapChips}>
            {endTimeChoices.map((time) => {
              const disabled =
                !startTime || !isEndTimeAvailable(startTime, time, bookedRanges);
              const active = !disabled && endTime === time;
              return (
                <Pressable
                  key={`end-${time}`}
                  style={[
                    styles.timeChip,
                    active && styles.chipActive,
                    disabled && styles.timeChipDisabled,
                  ]}
                  onPress={() => setEndTime(time)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled }}
                  accessibilityLabel={
                    disabled ? `${time} bentrok dengan jadwal terpinjam` : `Jam selesai ${time}`
                  }
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && styles.chipTextActive,
                      disabled && styles.chipTextDisabled,
                    ]}
                  >
                    {time}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <LoanPurposeSelect
            value={purpose}
            onChange={setPurpose}
            label="Alasan / Keperluan (Loan For) *"
          />

          <Text style={styles.label}>Catatan / Detail Kegiatan (Opsional)</Text>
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
            placeholder="Contoh: Praktikum pengganti Pemrograman Mobile kelas A"
            placeholderTextColor={COLORS.textSecondary}
            multiline
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <PrimaryButton
            title={submitting ? "Mengirim..." : "Kirim Pengajuan LAB"}
            onPress={() => void handleSubmit()}
            disabled={
              submitting || loadingSchedule || allSlotsBooked || !startTime || !endTime
            }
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
  summaryName: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "700" },
  summaryMeta: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
  scheduleStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  scheduleStatusText: { color: COLORS.textSecondary, fontSize: 13 },
  scheduleWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    marginBottom: 14,
  },
  scheduleWarningText: { flex: 1, color: "#B3261E", fontSize: 13, lineHeight: 18 },
  label: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  horizontalChips: { gap: 8, paddingBottom: 14 },
  wrapChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  timeChip: {
    minHeight: 44,
    minWidth: 74,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  timeChipDisabled: {
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: COLORS.card },
  chipTextDisabled: {
    color: "#94A3B8",
    textDecorationLine: "line-through",
  },
  bookedTag: {
    color: "#B3261E",
    fontSize: 10,
    fontWeight: "600",
    marginTop: 2,
  },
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
