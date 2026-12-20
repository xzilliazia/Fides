import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import {
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { isFrontOffice } from "../services/loans";

const utilityLinks: {
  id: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
}[] = [
  {
    id: "push",
    title: "Uji push notification",
    description: "Daftarkan perangkat dan kirim notifikasi uji",
    icon: "paper-plane-outline",
    href: "/push",
  },
  {
    id: "location",
    title: "Lokasi kampus",
    description: "Ambil koordinat perangkat",
    icon: "location-outline",
    href: "/location",
  },
  {
    id: "documents",
    title: "Dokumen lab",
    description: "Pilih panduan dari perangkat",
    icon: "document-text-outline",
    href: "/documents",
  },
  {
    id: "haptics",
    title: "Umpan balik check-in",
    description: "Uji getaran konfirmasi",
    icon: "radio-button-on-outline",
    href: "/haptics",
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const frontOffice = isFrontOffice(session);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [error, setError] = useState("");

  const metadataName = [
    session?.user.user_metadata?.full_name,
    session?.user.user_metadata?.name,
  ].find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
  const emailName = session?.user.email?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
  const displayName = metadataName?.trim() || emailName || "Pengguna";

  async function handleSignOut() {
    setSignOutBusy(true);
    setError("");
    try {
      await signOut();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal keluar dari akun.");
    } finally {
      setSignOutBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Image
            source={require("../../assets/images/logo-fides.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Logo Fides"
          />
          <Pressable
            style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}
            onPress={() => void handleSignOut()}
            disabled={signOutBusy}
            accessibilityRole="button"
            accessibilityLabel="Keluar dari akun"
          >
            <Ionicons name="log-out-outline" size={20} color={COLORS.primary} />
            <Text style={styles.signOutText}>{signOutBusy ? "Keluar..." : "Keluar"}</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text style={styles.greeting}>Halo, {displayName}.</Text>
          <Text style={styles.heroSubtitle}>Alat dan layanan laboratorium dalam satu tempat.</Text>
        </View>

        <View style={styles.contentBody}>
          <Text style={styles.sectionTitle}>Fitur utama</Text>

          <Pressable
            style={({ pressed }) => [styles.scanCard, pressed && styles.pressed]}
            onPress={() => router.push("/camera")}
            accessibilityRole="button"
          >
            <View style={styles.scanIcon}>
              <Ionicons name="scan-outline" size={24} color={COLORS.primary} />
            </View>
            <View style={styles.featureText}>
              <Text style={styles.scanTitle}>Pindai alat</Text>
              <Text style={styles.scanDescription}>Baca QR atau barcode alat</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.card} />
          </Pressable>

          <FeatureRow
            icon="briefcase-outline"
            title="Peminjaman saya"
            description="Lihat status dan tenggat alat"
            onPress={() => router.push("/loans")}
          />
          {frontOffice ? (
            <FeatureRow
              icon="clipboard-outline"
              title="Persetujuan Front Office"
              description="Tinjau pinjaman dan pengembalian"
              onPress={() => router.push("/staff-requests")}
            />
          ) : null}
          <FeatureRow
            icon="notifications-outline"
            title="Notifikasi"
            description="Atur dan lihat pengingat"
            onPress={() => router.push("/local")}
          />
          <FeatureRow
            icon="lock-closed-outline"
            title="Token aman"
            description="Buka dengan autentikasi perangkat"
            onPress={() => router.push("/token-storage")}
          />

          <Pressable
            style={({ pressed }) => [styles.toolsToggle, pressed && styles.pressed]}
            onPress={() => setToolsOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: toolsOpen }}
          >
            <Text style={styles.toolsTitle}>Fitur lainnya</Text>
            <Ionicons
              name={toolsOpen ? "chevron-up" : "chevron-down"}
              size={20}
              color={COLORS.primary}
            />
          </Pressable>

          {toolsOpen ? (
            <View style={styles.toolsCard}>
              {utilityLinks.map((link) => (
                <Pressable
                  key={link.id}
                  style={({ pressed }) => [styles.toolRow, pressed && styles.pressed]}
                  onPress={() => router.push(link.href)}
                  accessibilityRole="button"
                >
                  <Ionicons name={link.icon} size={21} color={COLORS.primary} />
                  <View style={styles.toolText}>
                    <Text style={styles.toolTitle}>{link.title}</Text>
                    <Text style={styles.toolDescription}>{link.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.icon} />
                </Pressable>
              ))}
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureRow({
  icon,
  title,
  description,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.featureRow, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={styles.featureIcon}>
        <Ionicons name={icon} size={22} color={COLORS.primary} />
      </View>
      <View style={styles.featureText}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={COLORS.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flexGrow: 1,
    paddingBottom: 24,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  topBar: {
    height: 64,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.card,
  },
  logo: {
    width: 40,
    height: 40,
  },
  signOutButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  signOutText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  hero: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 32,
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  greeting: {
    color: COLORS.card,
    fontSize: 23,
    fontWeight: "700",
  },
  heroSubtitle: {
    color: COLORS.card,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    opacity: 0.9,
  },
  contentBody: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  scanCard: {
    minHeight: 82,
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.cardRadius,
  },
  scanIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    marginRight: 14,
  },
  featureText: {
    flex: 1,
    gap: 4,
  },
  scanTitle: {
    color: COLORS.card,
    fontSize: 16,
    fontWeight: "700",
  },
  scanDescription: {
    color: COLORS.card,
    fontSize: 13,
    opacity: 0.9,
  },
  featureRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    marginTop: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  featureIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#EAF2FF",
  },
  featureTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  featureDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  toolsToggle: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    paddingHorizontal: 4,
  },
  toolsTitle: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  toolsCard: {
    paddingHorizontal: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.cardRadius,
  },
  toolRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  toolText: {
    flex: 1,
    gap: 3,
  },
  toolTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  toolDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  error: {
    color: "#B3261E",
    marginTop: 12,
  },
  pressed: {
    opacity: 0.78,
  },
});
