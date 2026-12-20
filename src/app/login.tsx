import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import CustomInput from "../components/CustomInput";
import PrimaryButton from "../components/PrimaryButton";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";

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
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const { loading: authLoading, configError, signIn, signUp } = useAuth();

  const handleLogin = async () => {
    setNotice("");
    if (!email.trim() || !password) {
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
      setNotice(error instanceof Error ? error.message : "Gagal masuk.");
      setNoticeIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async () => {
    setNotice("");
    if (!signupEmail.trim() || !signupPassword) {
      setNotice("Masukkan email dan kata sandi untuk membuat akun.");
      setNoticeIsError(true);
      return;
    }
    if (signupPassword.length < 6) {
      setNotice("Kata sandi minimal 6 karakter.");
      setNoticeIsError(true);
      return;
    }
    setBusy(true);
    try {
      const { needsEmailConfirmation } = await signUp(signupEmail.trim(), signupPassword);
      setSignupOpen(false);
      setSignupPassword("");
      setNotice(needsEmailConfirmation
        ? "Akun dibuat. Periksa email untuk konfirmasi sebelum masuk."
        : "Akun berhasil dibuat dan Anda sudah masuk.");
      setNoticeIsError(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal membuat akun.");
      setNoticeIsError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <ImageBackground
          source={require("../../assets/images/lab-bg.jpg")}
          style={styles.headerWrapper}
          imageStyle={styles.backgroundImage}
        >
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
        </ImageBackground>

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
              <TouchableOpacity
                style={styles.signupLink}
                onPress={() => {
                  setNotice("");
                  setSignupOpen(true);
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

      <Modal
        visible={signupOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSignupOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Buat akun</Text>
              <Text style={styles.modalSubtitle}>
                Gunakan email kampus untuk membuat akun Fides.
              </Text>
              <CustomInput
                label="Email kampus"
                iconName="mail-outline"
                placeholder="nama@kampus.ac.id"
                value={signupEmail}
                onChangeText={setSignupEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <CustomInput
                label="Kata sandi"
                iconName="lock-closed-outline"
                placeholder="Minimal 6 karakter"
                value={signupPassword}
                onChangeText={setSignupPassword}
                isPassword
                autoCapitalize="none"
                autoCorrect={false}
              />
              {notice && noticeIsError ? <Text style={styles.errorText}>{notice}</Text> : null}
              <PrimaryButton title="Buat akun" onPress={handleSignup} isLoading={busy} />
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setSignupOpen(false)}
                disabled={busy}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Batal</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
    resizeMode: "cover",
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
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
    padding: 24,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center",
  },
  modalSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    marginTop: 4,
  },
  cancelText: { color: COLORS.textSecondary, fontWeight: "600" },
});
