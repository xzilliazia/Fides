import { useEffect, useState } from "react";
import {
  Platform,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { registerForPushNotificationsAsync } from "../services/notifications";

const pushToolUrl = "https://expo.dev/notifications";

export default function PushNotificationsScreen() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [lastNotification, setLastNotification] = useState<Notifications.Notification | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    const subscription = Notifications.addNotificationReceivedListener(setLastNotification);
    return () => subscription.remove();
  }, []);

  async function registerToken() {
    setBusy(true);
    setToken("");
    setMessage("");
    setError("");

    try {
      setToken(await registerForPushNotificationsAsync());
      setMessage("Expo Push Token berhasil dibuat.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Token push gagal dibuat.");
    } finally {
      setBusy(false);
    }
  }

  async function copyToken() {
    setMessage("");
    setError("");

    try {
      await Clipboard.setStringAsync(token);
      setMessage("Token disalin. Tempelkan ke Expo Push Tool.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Token gagal disalin.");
    }
  }

  async function openPushTool() {
    setMessage("");
    setError("");

    try {
      await Linking.openURL(pushToolUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Expo Push Tool tidak dapat dibuka.");
    }
  }

  const notificationContent = lastNotification?.request.content;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.back}>‹ Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Uji push notification</Text>
        <Text style={styles.description}>
          Daftarkan perangkat, salin token, lalu kirim notifikasi uji dari Expo Push Tool.
        </Text>

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Perlu development build</Text>
          <Text style={styles.noticeText}>
            Push remote tidak tersedia di Expo Go pada Android. Gunakan perangkat fisik dengan
            projectId dan kredensial push yang sudah dikonfigurasi.
          </Text>
        </View>

        <PrimaryButton
          title="Daftarkan perangkat"
          onPress={() => void registerToken()}
          disabled={busy}
          isLoading={busy}
        />

        {token ? (
          <View style={styles.tokenCard}>
            <Text style={styles.label}>Expo Push Token</Text>
            <Text selectable style={styles.token}>{token}</Text>
            <PrimaryButton title="Salin token" onPress={() => void copyToken()} />
          </View>
        ) : null}

        <PrimaryButton
          title="Buka Expo Push Tool"
          onPress={() => void openPushTool()}
          style={styles.secondaryButton}
        />
        <Text style={styles.testPayload}>
          Payload uji: {"{\"screen\":\"/local\",\"module\":\"module6\"}"}
        </Text>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.notificationCard}>
          <Text style={styles.sectionTitle}>Notifikasi saat aplikasi terbuka</Text>
          {notificationContent ? (
            <>
              <Text style={styles.notificationText}>
                Judul: {notificationContent.title || "—"}
              </Text>
              <Text style={styles.notificationText}>
                Isi: {notificationContent.body || "—"}
              </Text>
              <Text selectable style={styles.notificationText}>
                Data: {JSON.stringify(notificationContent.data)}
              </Text>
            </>
          ) : (
            <Text style={styles.empty}>Belum ada notifikasi masuk.</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, padding: 24 },
  back: { color: COLORS.primary, fontSize: 16, marginBottom: 24 },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700" },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 10, marginBottom: 22 },
  notice: {
    padding: 16,
    marginBottom: 20,
    backgroundColor: "#EAF2FF",
    borderRadius: SIZES.cardRadius,
  },
  noticeTitle: { color: COLORS.textPrimary, fontWeight: "700", marginBottom: 6 },
  noticeText: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20 },
  tokenCard: {
    gap: 12,
    padding: 16,
    marginTop: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  label: { color: COLORS.textSecondary, fontSize: 13, fontWeight: "600" },
  token: { color: COLORS.textPrimary, fontSize: 13, lineHeight: 20 },
  secondaryButton: { marginTop: 12 },
  testPayload: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  message: { color: COLORS.primary, textAlign: "center", marginTop: 16 },
  error: { color: "#B42318", textAlign: "center", marginTop: 16 },
  notificationCard: {
    gap: 10,
    padding: 16,
    marginTop: 28,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  notificationText: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20 },
  empty: { color: COLORS.textSecondary, fontSize: 14 },
});
