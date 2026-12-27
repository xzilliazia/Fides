import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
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
import SearchBar from "../components/SearchBar";
import { COLORS, SIZES } from "../constants/theme";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import type { EquipmentRow, EquipmentStatus } from "../services/database.types";
import { getEquipmentCatalog } from "../services/loans";

type CatalogFilter = "all" | "available" | "on_loan";

const FILTER_OPTIONS: CatalogFilter[] = ["all", "available", "on_loan"];

const FILTER_LABELS: Record<CatalogFilter, string> = {
  all: "Semua",
  available: "Tersedia",
  on_loan: "Dipinjam",
};

const UNAVAILABLE_STATUS_LABELS: Record<
  Exclude<EquipmentStatus, "available" | "on_loan">,
  string
> = {
  maintenance: "Perawatan",
  retired: "Tidak aktif",
};

const THUMBNAIL_SIZE = 76;

function EquipmentThumbnail({
  imageUrl,
  name,
}: {
  imageUrl: string | null;
  name: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const shouldShowImage = Boolean(imageUrl) && failedUrl !== imageUrl;

  if (shouldShowImage && imageUrl) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={styles.thumbnail}
        contentFit="cover"
        accessibilityLabel={`Foto ${name}`}
        onError={() => setFailedUrl(imageUrl)}
      />
    );
  }

  return (
    <View style={styles.thumbnailFallback} accessible={false}>
      <Ionicons name="hardware-chip-outline" size={28} color={COLORS.primary} />
    </View>
  );
}

function EquipmentAction({
  item,
  onBorrow,
}: {
  item: EquipmentRow;
  onBorrow: () => void;
}) {
  if (item.status === "available") {
    return (
      <Pressable
        style={({ pressed }) => [styles.borrowButton, pressed && styles.pressed]}
        onPress={onBorrow}
        accessibilityRole="button"
        accessibilityLabel={`Pinjam ${item.name}`}
      >
        <Text style={styles.borrowButtonText}>Pinjam</Text>
      </Pressable>
    );
  }

  if (item.status === "on_loan") {
    return (
      <Pressable
        style={styles.disabledButton}
        disabled
        accessibilityRole="button"
        accessibilityState={{ disabled: true }}
        accessibilityLabel={`${item.name} sedang dipinjam`}
      >
        <Text style={styles.disabledButtonText}>Dipinjam</Text>
      </Pressable>
    );
  }

  const label = UNAVAILABLE_STATUS_LABELS[item.status];
  return (
    <View
      style={styles.statusBadge}
      accessibilityRole="text"
      accessibilityState={{ disabled: true }}
    >
      <Text style={styles.statusBadgeText}>{label}</Text>
    </View>
  );
}

function EquipmentCatalogCard({
  item,
  onBorrow,
}: {
  item: EquipmentRow;
  onBorrow: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        <EquipmentThumbnail imageUrl={item.image_url} name={item.name} />
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>{item.name}</Text>
          {item.category ? (
            <Text style={styles.categoryTag}>{item.category}</Text>
          ) : null}
          {item.description ? (
            <Text style={styles.description}>{item.description}</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.cardFooter}>
        <EquipmentAction item={item} onBorrow={onBorrow} />
      </View>
    </View>
  );
}

export default function EquipmentCatalogScreen() {
  const router = useRouter();
  const [items, setItems] = useState<EquipmentRow[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadCatalog = useCallback(async (mode: "initial" | "refresh" | "silent" = "initial") => {
    if (mode === "refresh") {
      setRefreshing(true);
    } else if (mode === "initial") {
      setLoading(true);
    }
    setError("");

    try {
      setItems(await getEquipmentCatalog());
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Daftar alat laboratorium gagal dimuat.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCatalog("initial");
    }, [loadCatalog]),
  );

  useSupabaseRealtime({
    channelName: "user-equipment-catalog",
    tables: [{ table: "equipment" }],
    onSync: () => void loadCatalog("silent"),
  });

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (selectedFilter !== "all" && item.status !== selectedFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return [item.name, item.category, item.description].some((field) =>
      field?.toLowerCase().includes(normalizedQuery),
    );
  });

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadCatalog("refresh")}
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
          <Text style={styles.title}>Daftar Alat</Text>
          <Text style={styles.subtitle}>
            Lihat ketersediaan peralatan laboratorium sebelum memindai QR peminjaman.
          </Text>
        </View>

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Cari nama atau kategori alat..."
        />

        <View style={styles.filterRow}>
          {FILTER_OPTIONS.map((filter) => {
            const active = selectedFilter === filter;
            return (
              <Pressable
                key={filter}
                style={({ pressed }) => [
                  styles.filterButton,
                  active && styles.filterButtonActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedFilter(filter)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {FILTER_LABELS[filter]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.stateText}>Memuat daftar alat laboratorium...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={26} color="#B3261E" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              onPress={() => void loadCatalog("initial")}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Muat ulang</Text>
            </Pressable>
          </View>
        ) : visibleItems.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="cube-outline" size={28} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>Belum ada alat</Text>
            <Text style={styles.stateText}>
              Belum ada peralatan laboratorium yang sesuai dengan filter ini.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visibleItems.map((item) => (
              <EquipmentCatalogCard
                key={item.id}
                item={item}
                onBorrow={() => router.push("/camera")}
              />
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
    gap: 12,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: SIZES.radius,
    backgroundColor: "#EAF2FF",
  },
  thumbnailFallback: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: SIZES.radius,
    backgroundColor: "#EAF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: {
    flex: 1,
    gap: 6,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  categoryTag: {
    alignSelf: "flex-start",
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
    justifyContent: "flex-end",
  },
  borrowButton: {
    minHeight: 44,
    minWidth: 104,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.primary,
  },
  borrowButtonText: {
    color: COLORS.card,
    fontSize: 14,
    fontWeight: "600",
  },
  disabledButton: {
    minHeight: 44,
    minWidth: 104,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  disabledButtonText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  statusBadge: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusBadgeText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
});
