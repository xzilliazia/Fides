import { Ionicons } from "@expo/vector-icons";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS, SIZES } from "../constants/theme";
import {
  type AdminDashboardStats,
  getAdminDashboardStats,
} from "../services/admin";
import { getSupabaseClient } from "../services/supabase";

const EMPTY_STATS: AdminDashboardStats = {
  pendingRequests: 0,
  activeLoans: 0,
  totalEquipment: 0,
  totalDocuments: 0,
};

interface AdminDashboardProps {
  displayName: string;
}

interface StatCardProps {
  label: string;
  value: number;
  highlight?: boolean;
}

function StatCard({ label, value, highlight = false }: StatCardProps) {
  return (
    <View style={[styles.statCard, highlight && styles.statCardHighlight]}>
      <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>
        {value}
      </Text>
      <Text style={[styles.statLabel, highlight && styles.statLabelHighlight]}>
        {label}
      </Text>
    </View>
  );
}

interface AdminMenuRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  badgeCount?: number;
  onPress: () => void;
}

function AdminMenuRow({
  icon,
  title,
  description,
  badgeCount = 0,
  onPress,
}: AdminMenuRowProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={22} color="#101827" />
      </View>
      <View style={styles.menuText}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuDescription}>{description}</Text>
      </View>
      {badgeCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badgeCount}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={20} color={COLORS.icon} />
    </Pressable>
  );
}

/** Dedicated administrator dashboard with KPI counters and management actions. */
export default function AdminDashboard({ displayName }: AdminDashboardProps) {
  const router = useRouter();
  const [stats, setStats] = useState<AdminDashboardStats>(EMPTY_STATS);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadStats = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }
    setError("");
    try {
      setStats(await getAdminDashboardStats());
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Ringkasan admin gagal dimuat.",
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStats(false);
    }, [loadStats]),
  );

  useEffect(() => {
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void loadStats(false);
      }
    });

    let client;
    try {
      client = getSupabaseClient();
    } catch {
      return () => appStateSub.remove();
    }

    const channel = client
      .channel("admin-dashboard-stats")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "equipment_loans" },
        () => void loadStats(false),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lab_bookings" },
        () => void loadStats(false),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "equipment" },
        () => void loadStats(false),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lab_documents" },
        () => void loadStats(false),
      )
      .subscribe();

    return () => {
      appStateSub.remove();
      void client.removeChannel(channel);
    };
  }, [loadStats]);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadStats(true)}
          tintColor="#101827"
        />
      }
    >
      <View style={styles.hero}>
        <View style={styles.adminBadge}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#101827" />
          <Text style={styles.adminBadgeText}>ADMIN</Text>
        </View>
        <Text style={styles.greeting}>Panel Admin, {displayName}.</Text>
        <Text style={styles.heroSubtitle}>
          Kelola inventaris alat, persetujuan pinjaman, dan dokumen lab.
        </Text>
      </View>

      <View style={styles.body}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleInline}>Ringkasan</Text>
          <Pressable
            style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}
            onPress={() => void loadStats(true)}
            disabled={refreshing}
            accessibilityRole="button"
            accessibilityLabel="Perbarui ringkasan admin"
          >
            <Ionicons name="refresh-outline" size={16} color={COLORS.primary} />
            <Text style={styles.refreshButtonText}>
              {refreshing ? "Memuat..." : "Perbarui"}
            </Text>
          </Pressable>
        </View>
        <View style={styles.statsGrid}>
          <StatCard
            label="Menunggu"
            value={stats.pendingRequests}
            highlight={stats.pendingRequests > 0}
          />
          <StatCard label="Dipinjam" value={stats.activeLoans} />
          <StatCard label="Total Alat" value={stats.totalEquipment} />
          <StatCard label="Dokumen Lab" value={stats.totalDocuments} />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={[styles.sectionTitle, styles.menuSectionTitle]}>
          Manajemen Laboratorium
        </Text>

        <AdminMenuRow
          icon="clipboard-outline"
          title="Persetujuan & Riwayat"
          description="Setujui atau tolak pinjaman dan pantau semua status"
          badgeCount={stats.pendingRequests}
          onPress={() => router.push("/staff-requests")}
        />
        <AdminMenuRow
          icon="construct-outline"
          title="Kelola Alat"
          description="Tambah, edit, upload foto, cetak QR, dan arsip alat"
          onPress={() => router.push("/admin-equipment" as Href)}
        />
        <AdminMenuRow
          icon="document-text-outline"
          title="Kelola Dokumen Lab"
          description="Upload, edit, dan hapus SOP serta panduan praktikum"
          onPress={() => router.push("/admin-documents" as Href)}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  hero: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 30,
    backgroundColor: "#101827",
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  adminBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#FDE68A",
    marginBottom: 14,
  },
  adminBadgeText: {
    color: "#101827",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  greeting: {
    color: COLORS.card,
    fontSize: 23,
    fontWeight: "700",
  },
  heroSubtitle: {
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitleInline: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  refreshButton: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  refreshButtonText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  menuSectionTitle: {
    marginTop: 24,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    width: "48%",
    flexGrow: 1,
    padding: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  statCardHighlight: {
    backgroundColor: "#FFFBEB",
    borderColor: "#F59E0B",
  },
  statValue: {
    color: COLORS.textPrimary,
    fontSize: 26,
    fontWeight: "700",
  },
  statValueHighlight: {
    color: "#92400E",
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },
  statLabelHighlight: {
    color: "#B45309",
  },
  error: {
    color: "#B3261E",
    fontSize: 13,
    marginTop: 12,
  },
  menuRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    marginBottom: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  menuIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#E2E8F0",
  },
  menuText: {
    flex: 1,
    gap: 4,
  },
  menuTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  menuDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D97706",
  },
  badgeText: {
    color: COLORS.card,
    fontSize: 12,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.78,
  },
});
