import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { isBiometricAvailable } from "../services/localAuthentication";
import { syncUserPushTokenDetailedAsync } from "../services/notifications";
import {
  AVATAR_COOLDOWN_DAYS,
  getAvatarCooldownStatus,
  getUserAvatarUrl,
  getUserDisplayName,
  pickAndUploadProfileAvatar,
} from "../services/userProfile";

export default function ProfileScreen() {
  const router = useRouter();
  const { session, biometricLoginEnabled, setBiometricLoginEnabled } = useAuth();
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState("");
  const [avatarNoticeIsError, setAvatarNoticeIsError] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [hardwareSupported, setHardwareSupported] = useState<boolean | null>(
    Platform.OS === "web" ? false : null,
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState("");
  const [pushNoticeIsError, setPushNoticeIsError] = useState(false);
  const [error, setError] = useState("");

  const displayName = getUserDisplayName(session);
  const avatarUrl = getUserAvatarUrl(session);
  const showAvatarImage = Boolean(avatarUrl) && failedAvatarUrl !== avatarUrl;
  const { canChange, daysRemaining } = getAvatarCooldownStatus(session);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    void isBiometricAvailable()
      .then((supported) => {
        if (active) setHardwareSupported(supported);
      })
      .catch(() => {
        if (active) setHardwareSupported(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleAvatarPress() {
    setAvatarNotice("");
    if (!canChange) {
      setAvatarNotice(
        `Foto profil hanya dapat diganti setiap ${AVATAR_COOLDOWN_DAYS} hari. Tersisa ${daysRemaining} hari lagi.`,
      );
      setAvatarNoticeIsError(false);
      return;
    }
    if (!session?.user.id) {
      setAvatarNotice("Sesi tidak ditemukan. Masuk ulang untuk mengganti foto profil.");
      setAvatarNoticeIsError(true);
      return;
    }

    setAvatarBusy(true);
    try {
      const uploadedUrl = await pickAndUploadProfileAvatar(session.user.id);
      if (uploadedUrl) {
        setAvatarNotice("Foto profil berhasil diperbarui.");
        setAvatarNoticeIsError(false);
      }
    } catch (reason) {
      setAvatarNotice(
        reason instanceof Error ? reason.message : "Foto profil gagal diperbarui.",
      );
      setAvatarNoticeIsError(true);
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleBiometricChange(enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      await setBiometricLoginEnabled(enabled);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Pengaturan biometrik gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncPush() {
    if (!session?.user.id) {
      setPushNotice("Sesi tidak ditemukan. Masuk ulang terlebih dahulu.");
      setPushNoticeIsError(true);
      return;
    }
    setPushBusy(true);
    setPushNotice("");
    try {
      const status = await syncUserPushTokenDetailedAsync(session.user.id);
      setPushNotice(status.message);
      setPushNoticeIsError(!status.ok);
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>

        <Text style={styles.title}>My Profile</Text>

        <View style={styles.accountCard}>
          <Pressable
            style={({ pressed }) => [styles.avatarButton, pressed && styles.pressed]}
            onPress={() => void handleAvatarPress()}
            disabled={avatarBusy}
            accessibilityRole="button"
            accessibilityLabel={
              canChange
                ? "Ganti foto profil"
                : `Foto profil dapat diganti dalam ${daysRemaining} hari`
            }
          >
            <View style={styles.avatar}>
              {showAvatarImage && avatarUrl ? (
                <Image
                  key={avatarUrl}
                  source={{ uri: avatarUrl }}
                  style={styles.avatarImage}
                  contentFit="cover"
                  cachePolicy="none"
                  onError={() => {
                    setFailedAvatarUrl(avatarUrl);
                    setAvatarNotice(
                      "Foto profil gagal dimuat. Pastikan bucket avatars bersifat public di Supabase.",
                    );
                    setAvatarNoticeIsError(true);
                  }}
                />
              ) : (
                <Ionicons name="person-outline" size={34} color={COLORS.primary} />
              )}
              {avatarBusy ? (
                <View style={styles.avatarOverlay}>
                  <ActivityIndicator color={COLORS.card} />
                </View>
              ) : null}
            </View>
            <View
              style={[
                styles.editBadge,
                canChange ? styles.editBadgeActive : styles.editBadgeLocked,
              ]}
            >
              <Ionicons
                name={canChange ? "camera-outline" : "time-outline"}
                size={15}
                color={canChange ? COLORS.card : COLORS.textSecondary}
              />
            </View>
          </Pressable>

          <Text style={canChange ? styles.avatarActionText : styles.avatarCooldownText}>
            {canChange
              ? "Ketuk foto untuk mengganti"
              : `Dapat diganti dalam ${daysRemaining} hari`}
          </Text>

          <Text style={styles.name}>{displayName}</Text>
          {session?.user.email ? (
            <Text style={styles.email}>{session.user.email}</Text>
          ) : null}
          {avatarNotice ? (
            <Text style={avatarNoticeIsError ? styles.avatarError : styles.avatarNotice}>
              {avatarNotice}
            </Text>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>Keamanan</Text>
        <View style={styles.settingCard}>
          <View style={styles.settingIcon}>
            <Ionicons name="finger-print-outline" size={22} color={COLORS.primary} />
          </View>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Login biometrik</Text>
            <Text style={styles.settingDescription}>
              Minta sidik jari atau Face ID saat membuka kembali Fides.
            </Text>
          </View>
          {busy ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : (
            <Switch
              value={biometricLoginEnabled}
              onValueChange={(enabled) => void handleBiometricChange(enabled)}
              disabled={Platform.OS === "web" || busy}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
              thumbColor={COLORS.card}
              accessibilityRole="switch"
              accessibilityLabel="Login biometrik"
              accessibilityState={{
                checked: biometricLoginEnabled,
                disabled: Platform.OS === "web" || busy,
              }}
            />
          )}
        </View>
        {Platform.OS === "web" ? (
          <Text style={styles.hint}>Login biometrik hanya tersedia di iOS dan Android.</Text>
        ) : hardwareSupported === false ? (
          <Text style={styles.hint}>
            Aktifkan sidik jari atau Face ID di pengaturan perangkat untuk menggunakan fitur ini.
          </Text>
        ) : null}
        <Text style={styles.hint}>
          Saat aktif, Anda dapat masuk kembali dari halaman Login menggunakan sidik jari atau Face
          ID. Nonaktifkan pengaturan ini untuk menghapus sesi biometrik tersimpan.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.sectionTitle}>Notifikasi Push</Text>
        <View style={styles.pushCard}>
          <Text style={styles.settingDescription}>
            Sinkronkan token perangkat agar notifikasi peminjaman tetap masuk saat aplikasi ditutup.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.pushButton,
              pushBusy && styles.pushButtonDisabled,
              pressed && !pushBusy && styles.pressed,
            ]}
            onPress={() => void handleSyncPush()}
            disabled={pushBusy}
            accessibilityRole="button"
            accessibilityLabel="Aktifkan atau sinkronkan push notification"
          >
            {pushBusy ? (
              <ActivityIndicator color={COLORS.card} size="small" />
            ) : (
              <Ionicons name="notifications-outline" size={18} color={COLORS.card} />
            )}
            <Text style={styles.pushButtonText}>
              {pushBusy ? "Menyinkronkan..." : "Aktifkan / Sinkronkan Push"}
            </Text>
          </Pressable>
          {pushNotice ? (
            <Text style={pushNoticeIsError ? styles.pushError : styles.pushSuccess}>
              {pushNotice}
            </Text>
          ) : null}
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
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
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
  title: {
    color: COLORS.textPrimary,
    fontSize: 25,
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 20,
  },
  accountCard: {
    alignItems: "center",
    padding: 24,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  avatarButton: {
    position: "relative",
    width: 88,
    height: 88,
    marginBottom: 8,
  },
  avatar: {
    width: 88,
    height: 88,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 44,
    backgroundColor: "#EAF2FF",
    borderWidth: 2,
    borderColor: COLORS.primary,
    overflow: "hidden",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(15, 32, 60, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  editBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
  },
  editBadgeActive: {
    backgroundColor: COLORS.primary,
  },
  editBadgeLocked: {
    backgroundColor: COLORS.background,
  },
  avatarActionText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 14,
  },
  avatarCooldownText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginBottom: 14,
  },
  avatarNotice: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 10,
  },
  avatarError: {
    color: "#B3261E",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 10,
  },
  name: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  email: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 4,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 28,
    marginBottom: 12,
  },
  settingCard: {
    minHeight: 92,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  settingIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#EAF2FF",
  },
  settingCopy: {
    flex: 1,
    gap: 4,
  },
  settingTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  settingDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  hint: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
    paddingHorizontal: 2,
  },
  error: {
    color: "#B3261E",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 16,
  },
  pushCard: {
    padding: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
    gap: 12,
  },
  pushButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: SIZES.radius,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
  },
  pushButtonDisabled: {
    opacity: 0.6,
  },
  pushButtonText: {
    color: COLORS.card,
    fontSize: 14,
    fontWeight: "600",
  },
  pushSuccess: {
    color: "#1B5E20",
    fontSize: 13,
    lineHeight: 18,
  },
  pushError: {
    color: "#B3261E",
    fontSize: 13,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.75,
  },
});
