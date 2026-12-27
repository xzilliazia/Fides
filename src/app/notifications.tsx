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
import { useAuth } from "../context/AuthContext";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import type { NotificationRow } from "../services/database.types";
import {
  fetchRecentNotificationsAsync,
  getNotificationRoute,
  markNotificationsReadAsync,
  NOTIFICATION_HISTORY_WINDOW_HOURS,
} from "../services/notifications";

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(
    async (mode: "initial" | "refresh" | "silent" = "initial") => {
      if (!userId) {
        setItems([]);
        setLoading(false);
        return;
      }

      if (mode === "refresh") {
        setRefreshing(true);
      } else if (mode === "initial") {
        setLoading(true);
      }
      setError("");

      try {
        const rows = await fetchRecentNotificationsAsync(userId);
        setItems(rows);
        if (rows.some((row) => !row.read_at)) {
          void markNotificationsReadAsync(userId).catch(() => undefined);
        }
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Riwayat notifikasi gagal dimuat.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadNotifications("initial");
    }, [loadNotifications]),
  );

  useSupabaseRealtime({
    channelName: `user-notifications-${userId ?? "anon"}`,
    enabled: Boolean(userId),
    tables: userId
      ? [{ table: "notifications", filter: `user_id=eq.${userId}` }]
      : [],
    onSync: () => void loadNotifications("silent"),
  });

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNotifications("refresh")}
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
          <Text style={styles.title}>Notifikasi</Text>
          <Text style={styles.subtitle}>
            Riwayat notifikasi dalam {NOTIFICATION_HISTORY_WINDOW_HOURS} jam terakhir.
          </Text>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.stateText}>Memuat riwayat notifikasi...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={26} color="#B3261E" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              onPress={() => void loadNotifications("initial")}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Coba lagi</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateCard}>
            <Ionicons name="notifications-off-outline" size={28} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>Belum ada notifikasi</Text>
            <Text style={styles.stateText}>
              Notifikasi peminjaman dan pengembalian dalam 24 jam terakhir akan muncul di sini.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((item) => (
              <Pressable
                key={item.id}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={() => router.push(getNotificationRoute(item.data))}
                accessibilityRole="button"
              >
                <View style={styles.cardHeader}>
                  <View style={styles.titleRow}>
                    {!item.read_at ? <View style={styles.unreadDot} /> : null}
                    <Text style={styles.cardTitle}>{item.title}</Text>
                  </View>
                  <Text style={styles.timestamp}>{formatTimestamp(item.created_at)}</Text>
                </View>
                <Text style={styles.cardBody}>{item.body}</Text>
              </Pressable>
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
    marginBottom: 20,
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
    gap: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  cardTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  timestamp: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  cardBody: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.75,
  },
});
