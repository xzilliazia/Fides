import { Ionicons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileMenu from "../components/ProfileMenu";
import { COLORS, SIZES } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { isFrontOffice } from "../services/loans";
import { getUserAvatarUrl, getUserDisplayName } from "../services/userProfile";

const TOP_BAR_HEIGHT = 64;
const HEADER_EXTRA_TOP_PADDING = 8;
const MENU_ANCHOR_GAP = 4;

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
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const frontOffice = isFrontOffice(session);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const displayName = getUserDisplayName(session);
  const avatarUrl = getUserAvatarUrl(session);
  const showAvatarImage = Boolean(avatarUrl) && failedAvatarUrl !== avatarUrl;
  const menuTopOffset = insets.top + HEADER_EXTRA_TOP_PADDING + TOP_BAR_HEIGHT + MENU_ANCHOR_GAP;

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await signOut();
      setMenuOpen(false);
    } catch (reason) {
      setLogoutError(reason instanceof Error ? reason.message : "Gagal keluar dari akun.");
    } finally {
      setLoggingOut(false);
    }
  }

  function toggleProfileMenu() {
    setLogoutError("");
    setMenuOpen((open) => !open);
  }

  function handleOpenProfile() {
    setMenuOpen(false);
    router.push("/profile" as Href);
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.headerShell}>
        <View style={styles.topBar}>
          <Image
            source={require("../../assets/images/logo-fides.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Logo Fides"
          />
          <Pressable
            style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}
            onPress={toggleProfileMenu}
            accessibilityRole="button"
            accessibilityLabel="Buka menu Profile"
          >
            {showAvatarImage && avatarUrl ? (
              <ExpoImage
                key={avatarUrl}
                source={{ uri: avatarUrl }}
                style={styles.profileAvatar}
                contentFit="cover"
                cachePolicy="none"
                onError={() => setFailedAvatarUrl(avatarUrl)}
                accessibilityLabel="Foto profil"
              />
            ) : (
              <Ionicons name="person-circle-outline" size={24} color={COLORS.primary} />
            )}
            <Text style={styles.profileButtonText}>Profile</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>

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
        </View>
      </ScrollView>

      <ProfileMenu
        visible={menuOpen}
        topOffset={menuTopOffset}
        loggingOut={loggingOut}
        logoutError={logoutError}
        onClose={() => setMenuOpen(false)}
        onOpenProfile={handleOpenProfile}
        onLogout={() => void handleLogout()}
      />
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
  headerShell: {
    backgroundColor: COLORS.card,
    paddingTop: HEADER_EXTRA_TOP_PADDING,
  },
  topBar: {
    height: TOP_BAR_HEIGHT,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logo: {
    width: 40,
    height: 40,
  },
  profileButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  profileButtonText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  profileAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#EAF2FF",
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
  pressed: {
    opacity: 0.78,
  },
});
