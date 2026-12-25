import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { COLORS, SIZES } from "../constants/theme";

export default function HapticsScreen() {
  const [message, setMessage] = useState("Uji getaran perangkat Anda.");

  async function confirmCheckIn() {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMessage("Umpan balik haptik berhasil diputar.");
    } catch {
      setMessage("Umpan balik haptik tidak tersedia di perangkat ini.");
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.content}>
        <Text style={styles.title}>Uji haptik</Text>
        <Text style={styles.description}>Getaran singkat memberi konfirmasi saat fitur check-in digunakan.</Text>
        <TouchableOpacity style={styles.button} onPress={() => void confirmCheckIn()} accessibilityRole="button">
          <Text style={styles.buttonText}>Uji getaran</Text>
        </TouchableOpacity>
        <Text style={styles.message}>{message}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, padding: 24, justifyContent: "center" },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700", marginBottom: 12 },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 24 },
  button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.primary, borderRadius: SIZES.radius },
  buttonText: { color: COLORS.card, fontSize: 16, fontWeight: "700" },
  message: { marginTop: 18, color: COLORS.textSecondary, fontSize: 14 },
});
