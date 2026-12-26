import { Ionicons } from "@expo/vector-icons";
import { type Href, useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SIZES } from "../constants/theme";

const WEEK_DAYS = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

const BACK_BUTTON_MIN_HEIGHT = 48;
const DAY_ROW_MIN_HEIGHT = 56;
const CONTENT_MAX_WIDTH = 560;
const ICON_SIZE_BACK = 22;
const ICON_SIZE_CHEVRON = 20;

interface DayRowProps {
  day: string;
  onSelect: (day: string) => void;
}

/**
 * Renders a single tappable day option that navigates to the lab schedule screen.
 */
function DayRow({ day, onSelect }: DayRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Lihat jadwal lab hari ${day}`}
      onPress={() => onSelect(day)}
      style={({ pressed }) => [styles.dayRow, pressed && styles.pressed]}
    >
      <Text style={styles.dayLabel}>{day}</Text>
      <Ionicons
        name="chevron-forward"
        size={ICON_SIZE_CHEVRON}
        color={COLORS.icon}
      />
    </Pressable>
  );
}

/**
 * Step 1 lab booking screen allowing users to choose a day of the week.
 */
export default function LabDaysScreen() {
  const router = useRouter();

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/home" as Href);
  }

  function handleSelectDay(day: string) {
    router.push({ pathname: "/lab-booking", params: { day } } as Href);
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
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
          <Text style={styles.title}>Pinjam Lab</Text>
          <Text style={styles.subtitle}>
            Pilih hari untuk melihat jadwal laboratorium.
          </Text>
        </View>

        <View style={styles.dayList}>
          {WEEK_DAYS.map((day) => (
            <DayRow key={day} day={day} onSelect={handleSelectDay} />
          ))}
        </View>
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
    lineHeight: 20,
    marginTop: 6,
  },
  dayList: {
    gap: 10,
  },
  dayRow: {
    minHeight: DAY_ROW_MIN_HEIGHT,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dayLabel: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
});
