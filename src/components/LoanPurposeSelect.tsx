import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LOAN_PURPOSE_OPTIONS } from "../constants/loanPurposes";
import { COLORS, SIZES } from "../constants/theme";
import SearchBar from "./SearchBar";

export interface LoanPurposeSelectProps {
  value: string;
  onChange: (purpose: string) => void;
  label?: string;
}

/** Accessible searchable dropdown modal containing the 28 loan purpose options. */
export default function LoanPurposeSelect({
  value,
  onChange,
  label = "Keperluan / Alasan *",
}: LoanPurposeSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? LOAN_PURPOSE_OPTIONS.filter((option) =>
        option.toLowerCase().includes(normalizedQuery),
      )
    : LOAN_PURPOSE_OPTIONS;

  function handleSelect(option: string) {
    onChange(option);
    setSearchQuery("");
    setOpen(false);
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Pilih keperluan peminjaman"
      >
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {value || "Pilih keperluan..."}
        </Text>
        <Ionicons name="chevron-down" size={20} color={COLORS.textSecondary} />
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
              <Text style={styles.sheetTitle}>Pilih Keperluan</Text>
              <Pressable
                style={styles.closeButton}
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Tutup pilihan"
              >
                <Ionicons name="close" size={22} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Cari alasan atau keperluan..."
            />

            <ScrollView style={styles.optionsList}>
              {filteredOptions.length === 0 ? (
                <Text style={styles.emptyText}>Tidak ada pilihan yang cocok.</Text>
              ) : (
                filteredOptions.map((option) => {
                  const selected = value === option;
                  return (
                    <Pressable
                      key={option}
                      style={({ pressed }) => [
                        styles.optionRow,
                        selected && styles.optionRowSelected,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => handleSelect(option)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          selected && styles.optionTextSelected,
                        ]}
                      >
                        {option}
                      </Text>
                      {selected ? (
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color={COLORS.primary}
                        />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  label: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
  },
  trigger: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.card,
  },
  triggerText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  placeholder: {
    color: COLORS.textSecondary,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(16, 24, 39, 0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "82%",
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
    marginBottom: 12,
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
  optionsList: {
    maxHeight: 420,
  },
  optionRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  optionRowSelected: {
    backgroundColor: "#EAF2FF",
    borderRadius: SIZES.radius,
  },
  optionText: {
    color: COLORS.textPrimary,
    fontSize: 15,
  },
  optionTextSelected: {
    color: COLORS.primary,
    fontWeight: "600",
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 20,
  },
  pressed: {
    opacity: 0.75,
  },
});
