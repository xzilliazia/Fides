// Table of contents
// 1.1 Imports
// 1.2 Export default function
//   2.1 State
//   2.2 Functions
//   2.3 Main render
// 1.3 Stylesheet

// 1.1 Imports
import { useState } from "react";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CameraView, useCameraPermissions, type CameraType } from "expo-camera";
import { COLORS, SIZES } from "../constants/theme";

// 1.2 Export default function
export default function CameraScreen() {
  // 2.1 State
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [message, setMessage] = useState("");

  // 2.2 Functions
  function flipCamera() {
    setFacing((current) => current === "back" ? "front" : "back");
  }

  // 2.3 Main render
  if (!permission) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator color={COLORS.primary} />
        <Text style={styles.message}>Memeriksa izin kamera...</Text>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.title}>Kamera Lab</Text>
        <Text style={styles.description}>Izinkan akses kamera untuk melihat area atau peralatan lab.</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => {
            void requestPermission().then((result) => {
              if (!result.granted) setMessage("Izin kamera ditolak. Ubah izin di pengaturan perangkat untuk melanjutkan.");
            }).catch(() => setMessage("Permintaan izin kamera gagal. Silakan coba lagi."));
          }}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Izinkan Kamera</Text>
        </TouchableOpacity>
        {!!message && <Text style={styles.message}>{message}</Text>}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.cameraContainer}>
        <CameraView style={styles.camera} facing={facing} onCameraReady={() => setMessage("")} onMountError={() => setMessage("Kamera tidak dapat dimulai. Tutup aplikasi lain yang menggunakan kamera lalu coba lagi.")} />
      </View>
      <View style={styles.controls}>
        <Text style={styles.message}>{message || `Kamera ${facing === "back" ? "belakang" : "depan"} aktif.`}</Text>
        <TouchableOpacity style={styles.button} onPress={flipCamera} accessibilityRole="button">
          <Text style={styles.buttonText}>Balik Kamera</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// 1.3 Stylesheet
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  cameraContainer: { flex: 1, backgroundColor: "#000" },
  camera: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: COLORS.background },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700", marginBottom: 12 },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: 24 },
  controls: { padding: 20, gap: 12, backgroundColor: COLORS.card },
  button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.primary, borderRadius: SIZES.radius, paddingHorizontal: 18 },
  buttonText: { color: COLORS.card, fontSize: 16, fontWeight: "700" },
  message: { color: COLORS.textSecondary, fontSize: 14, textAlign: "center", marginTop: 12 },
});
