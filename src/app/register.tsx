import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../components/CustomInput";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";

export default function RegisterScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const { signUp } = useAuth();

  const handleSignup = async () => {
    setNotice("");
    if (!fullName.trim() || !email.trim() || !password) {
      setNotice("Masukkan nama lengkap, email, dan kata sandi.");
      setNoticeIsError(true);
      return;
    }
    if (password.length < 6) {
      setNotice("Kata sandi minimal 6 karakter.");
      setNoticeIsError(true);
      return;
    }

    setBusy(true);
    try {
      const { needsEmailConfirmation } = await signUp(
        fullName.trim(),
        email.trim(),
        password,
      );
      setPassword("");
      setNotice(
        needsEmailConfirmation
          ? "Akun dibuat. Periksa email untuk konfirmasi sebelum masuk."
          : "Akun berhasil dibuat dan Anda sudah masuk.",
      );
      setNoticeIsError(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal membuat akun.");
      setNoticeIsError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
              <Text style={styles.backText}>Masuk</Text>
            </TouchableOpacity>
            <View style={styles.brand}>
              <Text style={styles.brandText}>Fides</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Buat akun</Text>
            <Text style={styles.subtitle}>
              Gunakan email kampus untuk membuat akun Fides.
            </Text>
            <CustomInput
              label="Nama lengkap"
              iconName="person-outline"
              placeholder="Nama lengkap Anda"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              autoCorrect={false}
            />
            <CustomInput
              label="Email kampus"
              iconName="mail-outline"
              placeholder="nama@kampus.ac.id"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <CustomInput
              label="Kata sandi"
              iconName="lock-closed-outline"
              placeholder="Minimal 6 karakter"
              value={password}
              onChangeText={setPassword}
              isPassword
              autoCapitalize="none"
              autoCorrect={false}
            />
            {notice ? (
              <Text style={noticeIsError ? styles.errorText : styles.successText}>
                {notice}
              </Text>
            ) : null}
            <PrimaryButton
              title="Buat akun"
              onPress={() => void handleSignup()}
              isLoading={busy}
              disabled={busy}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
    minHeight: "100%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  header: {
    minHeight: 110,
    paddingHorizontal: 20,
    paddingTop: 12,
    justifyContent: "space-between",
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
  brand: {
    alignItems: "center",
  },
  brandText: {
    fontFamily: "MontserratAlternates_600SemiBold",
    color: COLORS.primary,
    fontSize: 32,
  },
  card: {
    flex: 1,
    margin: 20,
    marginTop: 24,
    padding: 24,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "700",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 24,
  },
  successText: {
    color: "#188038",
    textAlign: "center",
    marginBottom: 12,
  },
  errorText: {
    color: "#B3261E",
    textAlign: "center",
    marginBottom: 12,
  },
});
