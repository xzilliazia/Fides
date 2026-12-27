import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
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
import { COLORS, SIZES } from "../constants/theme";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import type { LabDocumentCategory, LabDocumentRow } from "../services/database.types";
import {
  fetchLabDocumentsAsync,
  formatFileSize,
  LAB_DOCUMENT_CATEGORIES,
  openLabDocumentAsync,
} from "../services/labDocuments";

type CategoryFilter = "all" | LabDocumentCategory;

const categoryLabels: Record<CategoryFilter, string> = {
  all: "Semua",
  sop: "SOP",
  panduan: "Panduan",
  praktikum: "Praktikum",
};

export default function DocumentsScreen() {
  const router = useRouter();
  const [documents, setDocuments] = useState<LabDocumentRow[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [openError, setOpenError] = useState("");

  const loadDocuments = useCallback(async (mode: "initial" | "refresh" | "silent" = "initial") => {
    if (mode === "refresh") {
      setRefreshing(true);
    } else if (mode === "initial") {
      setLoading(true);
    }
    setError("");
    setOpenError("");

    try {
      setDocuments(await fetchLabDocumentsAsync());
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Daftar dokumen laboratorium gagal dimuat.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDocuments("initial");
    }, [loadDocuments]),
  );

  useSupabaseRealtime({
    channelName: "user-lab-documents",
    tables: [{ table: "lab_documents" }],
    onSync: () => void loadDocuments("silent"),
  });

  async function handleOpenDocument(doc: LabDocumentRow) {
    setOpeningId(doc.id);
    setOpenError("");
    try {
      await openLabDocumentAsync(doc.file_url);
    } catch (reason) {
      setOpenError(
        reason instanceof Error
          ? reason.message
          : "Dokumen tidak dapat dibuka. Coba lagi.",
      );
    } finally {
      setOpeningId(null);
    }
  }

  const visibleDocuments =
    selectedCategory === "all"
      ? documents
      : documents.filter((doc) => doc.category === selectedCategory);

  const filterOptions: CategoryFilter[] = ["all", ...LAB_DOCUMENT_CATEGORIES];

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDocuments("refresh")}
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
          <Text style={styles.title}>Dokumen lab</Text>
          <Text style={styles.subtitle}>
            Panduan SOP alat dan dokumen praktikum resmi laboratorium.
          </Text>
        </View>

        <View style={styles.filterRow}>
          {filterOptions.map((category) => {
            const active = selectedCategory === category;
            return (
              <Pressable
                key={category}
                style={({ pressed }) => [
                  styles.filterButton,
                  active && styles.filterButtonActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedCategory(category)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {categoryLabels[category]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {openError ? <Text style={styles.openError}>{openError}</Text> : null}

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.stateText}>Memuat dokumen laboratorium...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={26} color="#B3261E" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              onPress={() => void loadDocuments("initial")}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Muat ulang</Text>
            </Pressable>
          </View>
        ) : visibleDocuments.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="document-text-outline" size={28} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>Belum ada dokumen</Text>
            <Text style={styles.stateText}>
              Belum ada dokumen laboratorium yang tersedia untuk kategori ini.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visibleDocuments.map((doc) => (
              <View key={doc.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{doc.title}</Text>
                  <Text style={styles.categoryTag}>{categoryLabels[doc.category]}</Text>
                </View>
                {doc.description ? (
                  <Text style={styles.description}>{doc.description}</Text>
                ) : null}
                <View style={styles.cardFooter}>
                  <Text style={styles.meta}>{formatFileSize(doc.file_size_bytes)}</Text>
                  <Pressable
                    style={({ pressed }) => [styles.openButton, pressed && styles.pressed]}
                    onPress={() => void handleOpenDocument(doc)}
                    disabled={openingId === doc.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Buka ${doc.title}`}
                  >
                    {openingId === doc.id ? (
                      <ActivityIndicator size="small" color={COLORS.card} />
                    ) : (
                      <>
                        <Ionicons name="open-outline" size={16} color={COLORS.card} />
                        <Text style={styles.openButtonText}>Buka / Unduh</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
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
    paddingHorizontal: 20,
    paddingTop: 12,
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
    marginBottom: 16,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 25,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  filterButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  filterButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  filterTextActive: {
    color: COLORS.card,
  },
  openError: {
    color: "#B3261E",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  stateCard: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  stateText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  errorText: {
    color: "#B3261E",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    justifyContent: "center",
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.primary,
    marginTop: 4,
  },
  retryText: {
    color: COLORS.card,
    fontSize: 14,
    fontWeight: "600",
  },
  list: {
    gap: 12,
  },
  card: {
    padding: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  categoryTag: {
    color: COLORS.primary,
    backgroundColor: "#EAF2FF",
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: SIZES.radius,
    overflow: "hidden",
  },
  description: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 2,
  },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  openButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.primary,
  },
  openButtonText: {
    color: COLORS.card,
    fontSize: 13,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
});
