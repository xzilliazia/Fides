import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { requestNotificationPermissionAsync } from "../services/notifications";

const moduleTag = "module6";
const DEMO_DELAY_SECONDS = 10;
// Ubah jam (0-23) dan menit (0-59) di bawah ini untuk mengatur jadwal notifikasi
const SCHEDULED_HOUR = 8;
const SCHEDULED_MINUTE = 14;
const CLOCK_PAD_LENGTH = 2;

/** Memformat angka jam dan menit menjadi teks HH:mm. */
function formatClockTime(hour: number, minute: number): string {
  const paddedHour = String(hour).padStart(CLOCK_PAD_LENGTH, "0");
  const paddedMinute = String(minute).padStart(CLOCK_PAD_LENGTH, "0");
  return `${paddedHour}:${paddedMinute}`;
}

export default function LocalNotificationsScreen() {
  const router = useRouter();
  const [scheduled, setScheduled] = useState<
    Notifications.NotificationRequest[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const scheduledClockLabel = formatClockTime(SCHEDULED_HOUR, SCHEDULED_MINUTE);

  async function refreshScheduledNotifications() {
    try {
      const requests = await Notifications.getAllScheduledNotificationsAsync();
      setScheduled(
        requests.filter(
          (request) => request.content.data?.module === moduleTag,
        ),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Jadwal notifikasi gagal dimuat.",
      );
    }
  }

  useEffect(() => {
    let active = true;

    void Notifications.getAllScheduledNotificationsAsync()
      .then((requests) => {
        if (active) {
          setScheduled(
            requests.filter(
              (request) => request.content.data?.module === moduleTag,
            ),
          );
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Jadwal notifikasi gagal dimuat.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  /** Meminta izin, mengirim/menjadwalkan notifikasi lokal, lalu memuat ulang daftar jadwal. */
  async function submitNotificationSchedule(
    title: string,
    body: string,
    trigger: Notifications.NotificationTriggerInput,
    successMessage: string,
  ) {
    setBusy(true);
    setMessage("");
    setError("");

    try {
      await requestNotificationPermissionAsync();
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: "default",
          data: { module: moduleTag, screen: "/local" },
        },
        trigger,
      });
      setMessage(successMessage);
      await refreshScheduledNotifications();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Notifikasi gagal dijadwalkan.",
      );
    } finally {
      setBusy(false);
    }
  }

  /** Mengirim notifikasi lokal secara langsung tanpa penundaan. */
  function sendImmediateNotification() {
    return submitNotificationSchedule(
      "Fides siap digunakan",
      "Notifikasi lokal berhasil ditampilkan.",
      null,
      "Notifikasi langsung dikirim.",
    );
  }

  /** Menjadwalkan notifikasi lokal dengan jeda detik demo. */
  function scheduleIntervalNotification(delaySeconds: number) {
    return submitNotificationSchedule(
      "Pengingat Fides",
      "Ini pengingat terjadwal untuk demo Module 6.",
      {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delaySeconds,
      },
      "Pengingat dijadwalkan.",
    );
  }

  /** Menjadwalkan notifikasi lokal harian pada jam dan menit dari konstanta kode. */
  function scheduleConfiguredClockNotification() {
    return submitNotificationSchedule(
      `Pengingat Fides (${scheduledClockLabel})`,
      `Ini pengingat terjadwal setiap pukul ${scheduledClockLabel}.`,
      {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: SCHEDULED_HOUR,
        minute: SCHEDULED_MINUTE,
      },
      `Pengingat dijadwalkan pukul ${scheduledClockLabel}.`,
    );
  }

  async function cancelReminder(identifier: string) {
    setBusy(true);
    setMessage("");
    setError("");

    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
      setMessage("Pengingat dibatalkan.");
      await refreshScheduledNotifications();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Pengingat gagal dibatalkan.",
      );
    } finally {
      setBusy(false);
    }
  }

  function confirmCancelReminders() {
    Alert.alert(
      "Hapus pengingat demo?",
      "Hanya jadwal Module 6 yang akan dibatalkan.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void cancelDemoReminders();
          },
        },
      ],
    );
  }

  async function cancelDemoReminders() {
    setBusy(true);
    setMessage("");
    setError("");

    try {
      await Promise.all(
        scheduled.map((request) =>
          Notifications.cancelScheduledNotificationAsync(request.identifier),
        ),
      );
      setMessage(`${scheduled.length} pengingat demo dibatalkan.`);
      await refreshScheduledNotifications();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Pengingat gagal dibatalkan.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
        >
          <Text style={styles.back}>‹ Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Notifikasi Lokal</Text>
        <Text style={styles.description}>
          Uji notifikasi langsung, jadwalkan pengingat 10 detik, lalu batalkan
          berdasarkan ID.
        </Text>

        <View style={styles.actions}>
          <PrimaryButton
            title="Kirim sekarang"
            onPress={() => void sendImmediateNotification()}
            disabled={busy}
          />
          <PrimaryButton
            title={`Jadwalkan ${DEMO_DELAY_SECONDS} detik`}
            onPress={() =>
              void scheduleIntervalNotification(DEMO_DELAY_SECONDS)
            }
            disabled={busy}
          />
          <PrimaryButton
            title={`Jadwalkan pukul ${scheduledClockLabel}`}
            onPress={() => void scheduleConfiguredClockNotification()}
            disabled={busy}
          />
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pengingat terjadwal</Text>
          <TouchableOpacity
            onPress={() => void refreshScheduledNotifications()}
            accessibilityRole="button"
          >
            <Text style={styles.refresh}>Muat ulang</Text>
          </TouchableOpacity>
        </View>

        {scheduled.length === 0 ? (
          <Text style={styles.empty}>Belum ada pengingat demo.</Text>
        ) : (
          scheduled.map((request) => (
            <View key={request.identifier} style={styles.reminder}>
              <View style={styles.reminderDetails}>
                <Text style={styles.reminderTitle}>
                  {request.content.title || "Pengingat Fides"}
                </Text>
                <Text style={styles.reminderId}>ID: {request.identifier}</Text>
              </View>
              <TouchableOpacity
                onPress={() => void cancelReminder(request.identifier)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Batalkan ${request.content.title || "pengingat"}`}
              >
                <Text style={styles.cancel}>Batalkan</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        <PrimaryButton
          title="Batalkan semua pengingat demo"
          onPress={confirmCancelReminders}
          disabled={busy || scheduled.length === 0}
          style={styles.clearButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, padding: 24 },
  back: { color: COLORS.primary, fontSize: 16, marginBottom: 24 },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700" },
  description: {
    color: COLORS.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  actions: { gap: 12, marginTop: 24 },
  message: { color: COLORS.primary, textAlign: "center", marginTop: 16 },
  error: { color: "#B42318", textAlign: "center", marginTop: 16 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 32,
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "700" },
  refresh: { color: COLORS.primary, fontWeight: "600" },
  empty: { color: COLORS.textSecondary, paddingVertical: 16 },
  reminder: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 16,
    marginBottom: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  reminderDetails: { flex: 1, gap: 6 },
  reminderTitle: { color: COLORS.textPrimary, fontWeight: "600" },
  reminderId: { color: COLORS.textSecondary, fontSize: 12 },
  cancel: { color: "#B42318", fontWeight: "600" },
  clearButton: { marginTop: 20 },
});
