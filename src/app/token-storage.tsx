import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { authenticateLocally } from "../services/localAuthentication";
import { loadTokens, saveTokens, wipeTokens } from "../services/tokenStorage";

export default function TokenStorageScreen() {
  const router = useRouter();
  const [unlocked, setUnlocked] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const previousAppState = useRef(AppState.currentState);
  const authenticationAttempt = useRef(0);

  useFocusEffect(
    useCallback(() => {
      return () => {
        authenticationAttempt.current += 1;
        setUnlocked(false);
        setCheckingAccess(false);
        setAccessError("");
      };
    }, []),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (previousAppState.current === "active" && nextState === "background" && unlocked) {
        authenticationAttempt.current += 1;
        setUnlocked(false);
        setCheckingAccess(false);
        setAccessError("Verifikasi ulang untuk membuka token.");
      }
      previousAppState.current = nextState;
    });

    return () => subscription.remove();
  }, [unlocked]);

  async function retryUnlock() {
    const attempt = authenticationAttempt.current + 1;
    authenticationAttempt.current = attempt;
    setCheckingAccess(true);
    setAccessError("");
    try {
      await authenticateLocally("Buka penyimpanan token Fides");
      if (authenticationAttempt.current !== attempt) return;
      setUnlocked(true);
    } catch (reason) {
      if (authenticationAttempt.current !== attempt) return;
      setAccessError(reason instanceof Error ? reason.message : "Verifikasi gagal.");
    } finally {
      if (authenticationAttempt.current === attempt) setCheckingAccess(false);
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Operasi penyimpanan gagal.");
    } finally {
      setBusy(false);
    }
  }

  function handleSave() {
    return run(async () => {
      const access = accessToken.trim();
      const refresh = refreshToken.trim();
      if (!access || !refresh) {
        throw new Error("Isi access token dan refresh token sebelum menyimpan.");
      }
      await saveTokens({ accessToken: access, refreshToken: refresh });
      setMessage("Token disimpan dengan aman di perangkat ini.");
    });
  }

  function handleLoad() {
    return run(async () => {
      const tokens = await loadTokens();
      if (!tokens) {
        setAccessToken("");
        setRefreshToken("");
        setMessage("Belum ada token tersimpan.");
        return;
      }
      setAccessToken(tokens.accessToken);
      setRefreshToken(tokens.refreshToken);
      setMessage("Token dimuat dan tetap disamarkan.");
    });
  }

  function handleWipe() {
    Alert.alert(
      "Hapus token tersimpan?",
      "Tindakan ini tidak dapat dibatalkan.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void run(async () => {
              await wipeTokens();
              setAccessToken("");
              setRefreshToken("");
              setMessage("Token tersimpan telah dihapus.");
            });
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
          <Text style={styles.back}>Kembali</Text>
        </Pressable>

        {!unlocked ? (
          <View style={styles.lockedCard}>
            <View style={styles.lockIcon}>
              <Ionicons name="finger-print-outline" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.title}>Token aman</Text>
            <Text style={styles.subtitle}>
              Verifikasi dengan sidik jari atau Face ID untuk membuka penyimpanan token.
            </Text>
            {checkingAccess ? (
              <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
            ) : (
              <>
                {accessError ? <Text style={styles.error}>{accessError}</Text> : null}
                <PrimaryButton title="Buka dengan biometrik" onPress={() => void retryUnlock()} />
              </>
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title}>Token aman</Text>
            <Text style={styles.subtitle}>
              Token disimpan di secure storage perangkat dan disamarkan di layar.
            </Text>

            <Text style={styles.label}>Access token</Text>
            <TextInput
              value={accessToken}
              onChangeText={setAccessToken}
              placeholder="Masukkan access token"
              placeholderTextColor={COLORS.textHint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              accessibilityLabel="Access token"
              style={styles.input}
            />
            <Text style={styles.label}>Refresh token</Text>
            <TextInput
              value={refreshToken}
              onChangeText={setRefreshToken}
              placeholder="Masukkan refresh token"
              placeholderTextColor={COLORS.textHint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              accessibilityLabel="Refresh token"
              style={styles.input}
            />

            <View style={styles.actions}>
              <PrimaryButton
                title="Simpan token"
                onPress={() => void handleSave()}
                disabled={busy}
                isLoading={busy}
              />
              <PrimaryButton
                title="Muat token tersimpan"
                onPress={() => void handleLoad()}
                disabled={busy}
                style={styles.secondaryButton}
              />
              <PrimaryButton
                title="Hapus token"
                onPress={handleWipe}
                disabled={busy}
                style={styles.dangerButton}
              />
            </View>
            {message ? <Text style={styles.message}>{message}</Text> : null}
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
    padding: 20,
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
  back: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "600",
  },
  card: {
    padding: 22,
    marginTop: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  lockedCard: {
    alignItems: "center",
    padding: 24,
    marginTop: 24,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  lockIcon: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 32,
    backgroundColor: "#EAF2FF",
    marginBottom: 16,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 23,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 20,
  },
  label: {
    color: COLORS.textPrimary,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    paddingHorizontal: 12,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.card,
  },
  actions: {
    gap: 12,
    marginTop: 24,
  },
  secondaryButton: {
    backgroundColor: COLORS.primaryDark,
  },
  dangerButton: {
    backgroundColor: "#B3261E",
  },
  spinner: {
    marginVertical: 16,
  },
  message: {
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 16,
  },
  error: {
    color: "#B3261E",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 16,
  },
  pressed: {
    opacity: 0.75,
  },
});
