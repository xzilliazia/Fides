import { Ionicons } from "@expo/vector-icons";
import {
  type Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import {
  LAB_ROOMS,
  LAB_TIME_SLOTS,
  type LabRoomDefinition,
  getNextDateForDayName,
  slotOverlapsBooking,
} from "../constants/loanPurposes";
import { COLORS, SIZES } from "../constants/theme";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import type { LabBookingRow } from "../services/database.types";
import { getApprovedLabBookingsByDate } from "../services/labBookings";

const DEFAULT_DAY = "Senin";
const BACK_BUTTON_MIN_HEIGHT = 48;
const ACCORDION_HEADER_MIN_HEIGHT = 56;
const SLOT_BUTTON_MIN_HEIGHT = 44;
const SLOT_BUTTON_MIN_WIDTH = 108;
const CONTENT_MAX_WIDTH = 560;
const ICON_SIZE_BACK = 22;
const ICON_SIZE_CHEVRON = 20;

function resolveSelectedDay(dayParam: string | string[] | undefined): string {
  const rawDay = Array.isArray(dayParam) ? dayParam[0] : dayParam;
  const trimmedDay = rawDay?.trim();
  return trimmedDay ? trimmedDay : DEFAULT_DAY;
}

interface TimeSlotRowProps {
  labLabel: string;
  slot: string;
  isBooked: boolean;
  isLast: boolean;
  onBorrow: () => void;
}

function TimeSlotRow({
  labLabel,
  slot,
  isBooked,
  isLast,
  onBorrow,
}: TimeSlotRowProps) {
  const actionLabel = isBooked ? "Terpinjam" : "Pinjam";

  return (
    <View style={[styles.slotRow, !isLast && styles.slotRowDivider]}>
      <Text style={styles.slotTime}>{slot}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isBooked, selected: isBooked }}
        accessibilityLabel={`${actionLabel} ${labLabel} jam ${slot}`}
        disabled={isBooked}
        onPress={onBorrow}
        style={({ pressed }) => [
          styles.slotButton,
          isBooked ? styles.slotButtonBooked : styles.slotButtonAvailable,
          pressed && !isBooked && styles.pressed,
        ]}
      >
        <Text
          style={[
            styles.slotButtonText,
            isBooked
              ? styles.slotButtonTextBooked
              : styles.slotButtonTextAvailable,
          ]}
        >
          {actionLabel}
        </Text>
      </Pressable>
    </View>
  );
}

interface LabAccordionCardProps {
  lab: LabRoomDefinition;
  isExpanded: boolean;
  approvedBookings: LabBookingRow[];
  onToggleExpand: (labId: string) => void;
  onBorrowSlot: (lab: LabRoomDefinition, slot: string) => void;
}

function LabAccordionCard({
  lab,
  isExpanded,
  approvedBookings,
  onToggleExpand,
  onBorrowSlot,
}: LabAccordionCardProps) {
  const labBookings = approvedBookings.filter((booking) => booking.lab_id === lab.id);

  return (
    <View style={styles.accordionCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        accessibilityLabel={`${isExpanded ? "Tutup" : "Buka"} jadwal ${lab.label}`}
        onPress={() => onToggleExpand(lab.id)}
        style={({ pressed }) => [
          styles.accordionHeader,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.accordionTitle}>{lab.label}</Text>
        <Ionicons
          name={isExpanded ? "chevron-up" : "chevron-down"}
          size={ICON_SIZE_CHEVRON}
          color={COLORS.icon}
        />
      </Pressable>

      {isExpanded ? (
        <View style={styles.slotList}>
          {LAB_TIME_SLOTS.map((slot, index) => {
            const isBooked = labBookings.some((booking) =>
              slotOverlapsBooking(slot, booking.start_time, booking.end_time),
            );
            return (
              <TimeSlotRow
                key={`${lab.id}:${slot}`}
                labLabel={lab.label}
                slot={slot}
                isBooked={isBooked}
                isLast={index === LAB_TIME_SLOTS.length - 1}
                onBorrow={() => onBorrowSlot(lab, slot)}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Step 2 lab booking screen showing approved slots and linking to the booking form. */
export default function LabBookingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string }>();
  const day = resolveSelectedDay(params.day);
  const bookingDate = useMemo(() => getNextDateForDayName(day), [day]);

  const [expandedLabs, setExpandedLabs] = useState<Record<string, boolean>>({
    [LAB_ROOMS[0].id]: true,
  });
  const [approvedBookings, setApprovedBookings] = useState<LabBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadBookings = useCallback(async (mode: "initial" | "refresh" | "silent" = "initial") => {
    if (mode === "refresh") {
      setRefreshing(true);
    } else if (mode === "initial") {
      setLoading(true);
    }
    setError("");
    try {
      setApprovedBookings(await getApprovedLabBookingsByDate(bookingDate));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Jadwal lab gagal dimuat.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [bookingDate]);

  useFocusEffect(
    useCallback(() => {
      void loadBookings("initial");
    }, [loadBookings]),
  );

  useSupabaseRealtime({
    channelName: `lab-booking-slots-${bookingDate}`,
    tables: [{ table: "lab_bookings" }],
    onSync: () => void loadBookings("silent"),
  });

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/lab-days" as Href);
  }

  function handleToggleLab(labId: string) {
    setExpandedLabs((current) => ({
      ...current,
      [labId]: !current[labId],
    }));
  }

  function handleBorrowSlot(lab: LabRoomDefinition, slot: string) {
    router.push({
      pathname: "/lab-booking-form",
      params: {
        day,
        date: bookingDate,
        labId: lab.id,
        labLabel: lab.label,
        slot,
      },
    } as unknown as Href);
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadBookings("refresh")}
            tintColor={COLORS.primary}
          />
        }
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={handleBackPress}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons
            name="arrow-back"
            size={ICON_SIZE_BACK}
            color={COLORS.primary}
          />
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.title}>{`Jadwal Lab - ${day}`}</Text>
          <Text style={styles.subtitle}>
            {`Tanggal ${bookingDate}. Pilih lab dan jam untuk mengisi form peminjaman.`}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.accordionList}>
          {LAB_ROOMS.map((lab) => (
            <LabAccordionCard
              key={lab.id}
              lab={lab}
              isExpanded={Boolean(expandedLabs[lab.id])}
              approvedBookings={approvedBookings}
              onToggleExpand={handleToggleLab}
              onBorrowSlot={handleBorrowSlot}
            />
          ))}
        </View>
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
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
  },
  backButton: {
    minHeight: BACK_BUTTON_MIN_HEIGHT,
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
  spinner: { marginBottom: 12 },
  error: { color: "#B3261E", fontSize: 13, marginBottom: 12 },
  accordionList: { gap: 12 },
  accordionCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    overflow: "hidden",
  },
  accordionHeader: {
    minHeight: ACCORDION_HEADER_MIN_HEIGHT,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  accordionTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  slotList: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
  },
  slotRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    gap: 12,
  },
  slotRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  slotTime: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  slotButton: {
    minHeight: SLOT_BUTTON_MIN_HEIGHT,
    minWidth: SLOT_BUTTON_MIN_WIDTH,
    paddingHorizontal: 14,
    borderRadius: SIZES.radius,
    alignItems: "center",
    justifyContent: "center",
  },
  slotButtonAvailable: { backgroundColor: COLORS.primary },
  slotButtonBooked: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotButtonText: { fontSize: 13, fontWeight: "700" },
  slotButtonTextAvailable: { color: COLORS.card },
  slotButtonTextBooked: { color: COLORS.textSecondary },
  pressed: { opacity: 0.78 },
});
