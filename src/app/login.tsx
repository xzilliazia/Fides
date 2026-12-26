import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { triggerErrorHaptic } from "../services/haptics";

const quickLinks: {
  id: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
}[] = [
  {
    id: "reservation-guide",
    title: "Panduan reservasi",
    description: "Informasi layanan laboratorium",
    icon: "calendar-outline",
    href: "/reservation-guide",
  },
  {
    id: "contact-fo",
    title: "Hubungi Front Office",
    description: "Minta bantuan tim laboratorium",
    icon: "chatbubble-ellipses-outline",
    href: "/contact-fo",
  },
];

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const {
    session,
    locked,
    biometricLoginEnabled,
    loading: authLoading,
    configError,
    signIn,
    signInWithBiometric,
    hasStoredSession,
  } = useAuth();

  useEffect(() => {
    let active = true;
    void hasStoredSession()
      .then((available) => {
        if (active) setBiometricAvailable(available);
      })
      .catch(() => {
        if (active) setBiometricAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [session, locked, biometricLoginEnabled, hasStoredSession]);

  const handleBiometricLogin = async () => {
    setNotice("");
    setBusy(true);
    try {
      await signInWithBiometric();
      setNotice("Berhasil masuk.");
      setNoticeIsError(false);
    } catch (error) {
      void triggerErrorHaptic();
      setNotice(error instanceof Error ? error.message : "Autentikasi biometrik gagal.");
      setNoticeIsError(true);
      const stillAvailable = await hasStoredSession();
      setBiometricAvailable(stillAvailable);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    setNotice("");
    if (!email.trim() || !password) {
      void triggerErrorHaptic();
      setNotice("Masukkan email dan kata sandi.");
      setNoticeIsError(true);
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      setNotice("Berhasil masuk.");
      setNoticeIsError(false);
    } catch (error) {
      void triggerErrorHaptic();
      setNotice(error instanceof Error ? error.message : "Gagal masuk.");
      setNoticeIsError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerWrapper}>
          <Image
            source={require("../../assets/images/lab-bg.jpg")}
            style={styles.backgroundImage}
            resizeMode="cover"
          />
          <View style={styles.headerOverlay}>
            <Image
              source={require("../../assets/images/logo-fides.png")}
              style={styles.logoImage}
              resizeMode="contain"
              accessibilityLabel="Logo Fides"
            />
            <View>
              <Text style={styles.logoText}>Fides</Text>
            </View>
          </View>
        </View>

        <View style={styles.cardContainer}>
          <Text style={styles.title}>Selamat datang</Text>
          <Text style={styles.subtitle}>
            Masuk untuk mengakses alat dan layanan laboratorium.
          </Text>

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
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            isPassword
            autoCapitalize="none"
            autoCorrect={false}
          />

          {authLoading ? (
            <ActivityIndicator color={COLORS.primary} style={styles.authLoading} />
          ) : (
            <>
              <PrimaryButton title="Masuk" onPress={handleLogin} isLoading={busy} />
              {biometricAvailable ? (
                <TouchableOpacity
                  style={styles.biometricButton}
                  onPress={() => void handleBiometricLogin()}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Masuk dengan biometrik"
                >
                  <Ionicons name="finger-print-outline" size={20} color={COLORS.primary} />
                  <Text style={styles.biometricText}>Masuk dengan biometrik</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.signupLink}
                onPress={() => {
                  setNotice("");
                  router.push("/register" as Href);
                }}
                accessibilityRole="button"
              >
                <Text style={styles.signupLinkText}>
                  Belum punya akun? <Text style={styles.signupLinkEmphasis}>Daftar</Text>
                </Text>
              </TouchableOpacity>
            </>
          )}
          {configError ? <Text style={styles.errorText}>{configError}</Text> : null}
          {notice ? (
            <Text style={noticeIsError ? styles.errorText : styles.successText}>{notice}</Text>
          ) : null}

          <View style={styles.helpSection}>
            <Text style={styles.helpHeading}>Bantuan &amp; panduan</Text>
            <TouchableOpacity
              style={styles.contactHelp}
              onPress={() => router.push("/contact-fo")}
              accessibilityRole="link"
            >
              <Text style={styles.contactHelpText}>Lupa kata sandi? Hubungi Front Office</Text>
            </TouchableOpacity>
            {quickLinks.map((link) => (
              <TouchableOpacity
                key={link.id}
                style={styles.helpLink}
                onPress={() => router.push(link.href)}
                accessibilityRole="link"
              >
                <View style={styles.helpIconContainer}>
                  <Ionicons name={link.icon} size={19} color={COLORS.primary} />
                </View>
                <View style={styles.helpLinkText}>
                  <Text style={styles.helpLinkTitle}>{link.title}</Text>
                  <Text style={styles.helpLinkDescription}>{link.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.icon} />
              </TouchableOpacity>
            ))}
          </View>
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
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  headerWrapper: {
    height: 300,
    width: "100%",
    overflow: "hidden",
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  backgroundImage: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  headerOverlay: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.overlay,
  },
  logoImage: {
    width: 90,
    height: 90,
    marginBottom: 10,
  },
  logoText: {
    fontFamily: "MontserratAlternates_600SemiBold",
    fontSize: 48,
    color: COLORS.card,
    letterSpacing: -0.85,
  },
  cardContainer: {
    backgroundColor: COLORS.card,
    marginHorizontal: 20,
    marginTop: -68,
    borderRadius: SIZES.cardRadius,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.textPrimary,
    textAlign: "left",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "left",
    marginBottom: 24,
    lineHeight: 20,
  },
  signupLink: {
    alignSelf: "center",
    paddingVertical: 16,
    minHeight: 48,
    justifyContent: "center",
  },
  biometricButton: {
    minHeight: 48,
    marginTop: 12,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  biometricText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "700",
  },
  signupLinkText: { color: COLORS.textSecondary, fontSize: 14 },
  signupLinkEmphasis: { color: COLORS.primary, fontWeight: "700" },
  authLoading: { marginVertical: 16 },
  successText: { color: "#188038", textAlign: "center", marginTop: 12 },
  errorText: { color: "#B3261E", textAlign: "center", marginTop: 12 },
  helpSection: {
    marginTop: 8,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  helpHeading: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 8,
  },
  contactHelp: {
    minHeight: 44,
    justifyContent: "center",
  },
  contactHelpText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  helpLink: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  helpIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EAF2FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  helpLinkText: {
    flex: 1,
    paddingRight: 8,
  },
  helpLinkTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  helpLinkDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
});
