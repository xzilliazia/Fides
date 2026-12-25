
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { COLORS, SIZES } from "../constants/theme";


export default function LocationScreen() {
  const [position, setPosition] = useState<Location.LocationObject | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("Lokasi belum diambil.");

  async function getCampusLocation() {
    setLoading(true);
    setMessage("");
    setPosition(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setMessage("Izin lokasi ditolak. Aktifkan izin di pengaturan perangkat untuk mencoba lagi.");
        return;
      }
      const currentPosition = await Location.getCurrentPositionAsync({});
      setPosition(currentPosition);
      setMessage("Lokasi berhasil diambil. Koordinat tidak disimpan.");
    } catch {
      setMessage("Lokasi tidak dapat diambil. Periksa layanan lokasi dan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.content}>
        <Text style={styles.title}>Lokasi kampus</Text>
        <Text style={styles.description}>Lihat koordinat perangkat untuk keperluan check-in. Lokasi hanya ditampilkan, tidak disimpan.</Text>
        <TouchableOpacity style={styles.button} onPress={() => void getCampusLocation()} disabled={loading} accessibilityRole="button">
          {loading ? <ActivityIndicator color={COLORS.card} /> : <Text style={styles.buttonText}>Ambil Lokasi Saat Ini</Text>}
        </TouchableOpacity>
        {!!message && <Text style={styles.message}>{message}</Text>}
        {position !== null && (
          <View style={styles.result}>
            <Text style={styles.resultText}>Latitude: {position.coords.latitude}</Text>
            <Text style={styles.resultText}>Longitude: {position.coords.longitude}</Text>
            <Text style={styles.resultText}>Akurasi: {position.coords.accuracy ?? "Tidak tersedia"} m</Text>
          </View>
        )}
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
  result: { marginTop: 16, padding: 16, backgroundColor: COLORS.card, borderRadius: SIZES.cardRadius, gap: 8 },
  resultText: { color: COLORS.textPrimary, fontSize: 15 },
});
