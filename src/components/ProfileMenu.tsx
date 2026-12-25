import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS, SIZES } from "../constants/theme";

const MENU_WIDTH = 196;
const MENU_RIGHT_INSET = 20;

type ProfileMenuProps = {
  visible: boolean;
  topOffset: number;
  loggingOut: boolean;
  logoutError: string;
  onClose: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
};

/** In-tree rectangular popover anchored directly below the Home Profile button. */
export default function ProfileMenu({
  visible,
  topOffset,
  loggingOut,
  logoutError,
  onClose,
  onOpenProfile,
  onLogout,
}: ProfileMenuProps) {
  useEffect(() => {
    if (!visible || Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Tutup menu Profile"
      />
      <View style={[styles.menu, { top: topOffset }]}>
        <Pressable
          style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
          onPress={onOpenProfile}
          accessibilityRole="button"
          accessibilityLabel="Buka My Profile"
        >
          <Ionicons name="person-outline" size={19} color={COLORS.primary} />
          <Text style={styles.itemTitle}>My Profile</Text>
        </Pressable>

        <View style={styles.divider} />

        {logoutError ? <Text style={styles.errorText}>{logoutError}</Text> : null}

        <Pressable
          style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
          onPress={onLogout}
          disabled={loggingOut}
          accessibilityRole="button"
          accessibilityLabel="Logout"
        >
          {loggingOut ? (
            <ActivityIndicator size="small" color="#B3261E" />
          ) : (
            <Ionicons name="log-out-outline" size={19} color="#B3261E" />
          )}
          <Text style={styles.logoutText}>{loggingOut ? "Keluar..." : "Logout"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
    elevation: 12,
  },
  menu: {
    position: "absolute",
    right: MENU_RIGHT_INSET,
    width: MENU_WIDTH,
    backgroundColor: COLORS.card,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 12,
    overflow: "hidden",
  },
  menuItem: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  itemTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.border,
  },
  errorText: {
    color: "#B3261E",
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  logoutText: {
    color: "#B3261E",
    fontSize: 14,
    fontWeight: "600",
  },
  pressed: {
    backgroundColor: COLORS.background,
  },
});
