// Table of contents
// 1.1 Imports
// 1.2 Export default function
//   2.1 State
//   2.2 Functions
//   2.3 Main render
// 1.3 Stylesheet

// 1.1 Imports
import { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { COLORS, SIZES } from "../constants/theme";

// 1.2 Export default function
export default function DocumentsScreen() {
  // 2.1 State
  const [document, setDocument] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [message, setMessage] = useState("Belum ada dokumen yang dipilih.");
  const [loading, setLoading] = useState(false);

  // 2.2 Functions
  async function chooseDocument() {
    setLoading(true);
    setMessage("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (result.canceled) {
        setMessage("Pemilihan dokumen dibatalkan.");
        return;
      }
      const selectedDocument = result.assets[0];
      if (!selectedDocument) {
        setMessage("Dokumen tidak tersedia. Silakan pilih kembali.");
        return;
      }
      setDocument(selectedDocument);
      setMessage("Dokumen berhasil dipilih.");
    } catch {
      setMessage("Dokumen tidak dapat dibuka. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  // 2.3 Main render
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Dokumen Lab</Text>
        <Text style={styles.description}>Pilih dokumen panduan atau berkas praktikum dari perangkat Anda.</Text>
        <TouchableOpacity style={styles.button} onPress={() => void chooseDocument()} disabled={loading} accessibilityRole="button">
          <Text style={styles.buttonText}>{loading ? "Membuka..." : "Pilih Dokumen"}</Text>
        </TouchableOpacity>
        {!!message && <Text style={styles.message}>{message}</Text>}
        {document !== null && (
          <View style={styles.result}>
            <Text style={styles.resultText}>Nama: {document.name || "Tidak tersedia"}</Text>
            <Text style={styles.resultText}>Ukuran: {document.size != null ? `${document.size} byte` : "Tidak tersedia"}</Text>
            <Text style={styles.resultText}>Jenis: {document.mimeType || "Tidak tersedia"}</Text>
            <Text style={styles.resultText}>URI: {document.uri || "Tidak tersedia"}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// 1.3 Stylesheet
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, padding: 24, justifyContent: "center" },
  title: { color: COLORS.textPrimary, fontSize: 24, fontWeight: "700", marginBottom: 12 },
  description: { color: COLORS.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 24 },
  button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.primary, borderRadius: SIZES.radius },
  buttonText: { color: COLORS.card, fontSize: 16, fontWeight: "700" },
  message: { marginTop: 18, color: COLORS.textSecondary, fontSize: 14 },
  result: { marginTop: 16, padding: 16, backgroundColor: COLORS.card, borderRadius: SIZES.cardRadius, gap: 8 },
  resultText: { color: COLORS.textPrimary, fontSize: 14 },
});
