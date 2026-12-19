import { useRef, useState } from "react";
import { ActivityIndicator, Image, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CameraView, useCameraPermissions, type CameraType } from "expo-camera";
import { COLORS, SIZES } from "../constants/theme";

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [message, setMessage] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  function flipCamera() {
    setFacing((current) => (current === "back" ? "front" : "back"));
  }

  async function takePicture() {
    if (!cameraRef.current || !isReady || isCapturing) return;
    try {
      setIsCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (photo) setPhotoUri(photo.uri);
    } catch {
      setMessage("Gagal mengambil foto. Silakan coba lagi.");
    } finally {
      setIsCapturing(false);
    }
  }

  function retake() {
    setPhotoUri(null);
    setIsReady(false);
    setMessage("");
  }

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

  // Preview mode: show the captured photo
  if (photoUri) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.cameraContainer}>
          <Image source={{ uri: photoUri }} style={styles.camera} resizeMode="contain" />
        </View>
        <View style={styles.controls}>
          <Text style={styles.message}>Foto berhasil diambil.</Text>
          <TouchableOpacity style={styles.button} onPress={retake} accessibilityRole="button">
            <Text style={styles.buttonText}>Ambil Ulang</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Camera mode
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={facing}
          onCameraReady={() => {
            setIsReady(true);
            setMessage("");
          }}
          onMountError={() => setMessage("Kamera tidak dapat dimulai. Tutup aplikasi lain yang menggunakan kamera lalu coba lagi.")}
        />
      </View>
      <View style={styles.controls}>
        <Text style={styles.message}>{message || `Kamera ${facing === "back" ? "belakang" : "depan"} aktif.`}</Text>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.button, styles.secondary]} onPress={flipCamera} accessibilityRole="button">
            <Text style={styles.buttonText}>Balik Kamera</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.capture, (!isReady || isCapturing) && styles.disabled]}
            onPress={takePicture}
            disabled={!isReady || isCapturing}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{isCapturing ? "Memproses..." : "Ambil Foto"}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  cameraContainer: { flex: 1, backgroundColor: "#000" },
  camera: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: COLORS.background },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700", marginBottom: 12 },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: 24 },
  controls: { padding: 20, gap: 12, backgroundColor: COLORS.card },
  row: { flexDirection: "row", gap: 12 },
  button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.primary, borderRadius: SIZES.radius, paddingHorizontal: 18 },
  secondary: { flex: 1 },
  capture: { flex: 1 },
  disabled: { opacity: 0.5 },
  buttonText: { color: COLORS.card, fontSize: 16, fontWeight: "700" },
  message: { color: COLORS.textSecondary, fontSize: 14, textAlign: "center", marginTop: 12 },
});