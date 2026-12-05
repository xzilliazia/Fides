// Table of contents
// 1.1 Imports
// 1.2 Export default function
//   2.1 State
//   2.2 Functions
//   2.3 Main render
// 1.3 Stylesheet

// 1.1 Imports
import { useState } from "react";
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, SIZES } from "../constants/theme";

// 1.2 Export default function
export default function HapticsScreen() {
  // 2.1 State
  const [message, setMessage] = useState("Siap untuk mengonfirmasi check-in.");

  // 2.2 Functions
  async function confirmCheckIn() {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMessage("Check-in dikonfirmasi. Anda merasakan getaran saat perangkat mendukung haptik.");
    } catch {
      setMessage("Check-in dikonfirmasi, tetapi umpan balik getaran tidak tersedia di perangkat ini.");
    }
  }

  // 2.3 Main render
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Konfirmasi Check-in</Text>
        <Text style={styles.description}>Getaran singkat memberi konfirmasi taktil setelah check-in lab.</Text>
        <TouchableOpacity style={styles.button} onPress={() => void confirmCheckIn()} accessibilityRole="button">
          <Text style={styles.buttonText}>Konfirmasi Check-in</Text>
        </TouchableOpacity>
        <Text style={styles.message}>{message}</Text>
      </View>
    </SafeAreaView>
  );
}

// 1.3 Stylesheet
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, padding: 24, justifyContent: "center" },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700", marginBottom: 12 },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 24 },
  button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.primary, borderRadius: SIZES.radius },
  buttonText: { color: COLORS.card, fontSize: 16, fontWeight: "700" },
  message: { marginTop: 18, color: COLORS.textSecondary, fontSize: 14 },
});
