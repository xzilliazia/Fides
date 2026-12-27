import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS, SIZES } from "../constants/theme";
import {
  type DateFilterPreset,
  type DateFilterValue,
  INDONESIAN_MONTHS,
  clampDayForMonth,
  formatDateFilterSummary,
  getDaysInMonth,
} from "../utils/dateFilter";
import PrimaryButton from "./PrimaryButton";

const PRESET_OPTIONS: { value: Exclude<DateFilterPreset, "custom">; label: string }[] = [
  { value: "all", label: "Semua Tanggal" },
  { value: "today", label: "Hari ini" },
  { value: "7d", label: "7 hari terakhir" },
  { value: "30d", label: "30 hari terakhir" },
];

export interface DateSinceFilterModalProps {
  value: DateFilterValue;
  onChange: (nextValue: DateFilterValue) => void;
}

/** Dropdown filter supporting quick date presets and custom Tahun/Bulan/Tanggal selection. */
export default function DateSinceFilterModal({
  value,
  onChange,
}: DateSinceFilterModalProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateFilterValue>(value);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(
    () => [currentYear - 2, currentYear - 1, currentYear, currentYear + 1],
    [currentYear],
  );
  const dayOptions = useMemo(() => {
    const totalDays = getDaysInMonth(draft.year, draft.month);
    return Array.from({ length: totalDays }, (_, index) => index + 1);
  }, [draft.year, draft.month]);

  function openModal() {
    setDraft(value);
    setOpen(true);
  }

  function applyPreset(preset: Exclude<DateFilterPreset, "custom">) {
    onChange({ ...value, preset });
    setOpen(false);
  }

  function applyCustom() {
    const safeDay = clampDayForMonth(draft.year, draft.month, draft.day);
    onChange({
      preset: "custom",
      year: draft.year,
      month: draft.month,
      day: safeDay,
    });
    setOpen(false);
  }

  const summary = formatDateFilterSummary(value);

  return (
    <>
      <Pressable
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        onPress={openModal}
        accessibilityRole="button"
        accessibilityLabel={`Filter tanggal: ${summary}`}
      >
        <View style={styles.triggerTextWrap}>
          <Text style={styles.triggerLabel}>Tanggal</Text>
          <Text style={styles.triggerValue} numberOfLines={1}>
            {summary}
          </Text>
        </View>
        <Ionicons name="calendar-outline" size={18} color={COLORS.textSecondary} />
      </Pressable>

      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter Sejak Tanggal</Text>
              <Pressable
                style={styles.closeButton}
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Tutup filter tanggal"
              >
                <Ionicons name="close" size={22} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.sheetBody}>
              <Text style={styles.sectionLabel}>Pilihan cepat</Text>
              <View style={styles.wrapRow}>
                {PRESET_OPTIONS.map((preset) => {
                  const active = value.preset === preset.value;
                  return (
                    <Pressable
                      key={preset.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => applyPreset(preset.value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <Text style={styles.sectionLabel}>Atau pilih sejak tanggal</Text>

              <Text style={styles.fieldLabel}>Tahun</Text>
              <View style={styles.wrapRow}>
                {yearOptions.map((year) => {
                  const active = draft.year === year;
                  return (
                    <Pressable
                      key={year}
                      style={[styles.chip, active && styles.chipDark]}
                      onPress={() =>
                        setDraft((prev) => ({
                          ...prev,
                          preset: "custom",
                          year,
                          day: clampDayForMonth(year, prev.month, prev.day),
                        }))
                      }
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {year}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Bulan</Text>
              <View style={styles.wrapRow}>
                {INDONESIAN_MONTHS.map((monthName, index) => {
                  const monthNumber = index + 1;
                  const active = draft.month === monthNumber;
                  return (
                    <Pressable
                      key={monthName}
                      style={[styles.chip, active && styles.chipDark]}
                      onPress={() =>
                        setDraft((prev) => ({
                          ...prev,
                          preset: "custom",
                          month: monthNumber,
                          day: clampDayForMonth(prev.year, monthNumber, prev.day),
                        }))
                      }
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {monthName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Tanggal</Text>
              <View style={styles.dayGrid}>
                {dayOptions.map((dayNumber) => {
                  const active = draft.day === dayNumber;
                  return (
                    <Pressable
                      key={dayNumber}
                      style={[styles.dayCell, active && styles.chipDark]}
                      onPress={() =>
                        setDraft((prev) => ({
                          ...prev,
                          preset: "custom",
                          day: dayNumber,
                        }))
                      }
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {dayNumber}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <PrimaryButton
                title="Terapkan Tanggal"
                onPress={applyCustom}
                style={styles.applyButton}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  triggerTextWrap: {
    flex: 1,
  },
  triggerLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  triggerValue: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(16, 24, 39, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "88%",
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sheetTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBody: {
    paddingBottom: 16,
  },
  sectionLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 10,
    marginBottom: 6,
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  dayGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  dayCell: {
    minWidth: 42,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipDark: {
    backgroundColor: "#101827",
    borderColor: "#101827",
  },
  chipText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  chipTextActive: {
    color: COLORS.card,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  applyButton: {
    marginTop: 18,
  },
  pressed: {
    opacity: 0.75,
  },
});
