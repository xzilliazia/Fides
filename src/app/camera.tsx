import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SIZES } from "../constants/theme";
import PrimaryButton from "../components/PrimaryButton";
import { useAuth } from "../context/AuthContext";
import { authenticateLocally } from "../services/localAuthentication";
import { getEquipmentByCode, requestEquipmentLoan } from "../services/loans";
import type { EquipmentRow } from "../services/database.types";

type ScannedCode = Pick<BarcodeScanningResult, "data" | "type">;

export default function CameraScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanResult, setScanResult] = useState<ScannedCode | null>(null);
  const [equipment, setEquipment] = useState<EquipmentRow | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [loanBusy, setLoanBusy] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const scanLocked = useRef(false);
  const lookupAttempt = useRef(0);

  useFocusEffect(
    useCallback(() => {
      setCameraActive(true);
      return () => {
        setCameraActive(false);
        setCameraReady(false);
        setTorchEnabled(false);
      };
    }, []),
  );

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanLocked.current || !result.data.trim()) return;
    scanLocked.current = true;
    const attempt = lookupAttempt.current + 1;
    lookupAttempt.current = attempt;
    setScanResult({ data: result.data, type: result.type });
    setEquipment(null);
    setLookupBusy(true);
    setError("");
    setMessage("");
    void lookupScannedEquipment(result.data, attempt);
  }

  async function lookupScannedEquipment(code: string, attempt: number) {
    try {
      const result = await getEquipmentByCode(code);
      if (lookupAttempt.current !== attempt) return;
      setEquipment(result);
      if (!result) setMessage("Kode ini belum terdaftar sebagai alat.");
    } catch (reason) {
      if (lookupAttempt.current === attempt) {
        setError(reason instanceof Error ? reason.message : "Data alat gagal dimuat.");
      }
    } finally {
      if (lookupAttempt.current === attempt) setLookupBusy(false);
    }
  }

  function scanAgain() {
    lookupAttempt.current += 1;
    scanLocked.current = false;
    setScanResult(null);
    setEquipment(null);
    setLookupBusy(false);
    setMessage("");
    setError("");
  }

  async function handleLoanRequest() {
    if (!equipment || !session) return;
    setLoanBusy(true);
    setError("");
    setMessage("");
    try {
      await authenticateLocally("Konfirmasi permintaan peminjaman");
      await requestEquipmentLoan(equipment.asset_code);
      setMessage("Permintaan terkirim. Tunggu persetujuan Front Office.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Permintaan peminjaman gagal.");
    } finally {
      setLoanBusy(false);
    }
  }

  async function enableCamera() {
    setError("");
    try {
      const result = await requestPermission();
      if (!result.granted) {
        setError(
          result.canAskAgain
            ? "Izin kamera belum diberikan."
            : "Buka pengaturan perangkat untuk mengizinkan kamera.",
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Izin kamera gagal diminta.");
    }
  }

  async function copyCode() {
    if (!scanResult) return;
    setMessage("");
    try {
      await Clipboard.setStringAsync(scanResult.data);
      setMessage("Kode berhasil disalin.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Kode gagal disalin.");
    }
  }

  if (!permission) {
    return (
      <SafeAreaView style={styles.centered} edges={["top", "left", "right"]}>
        <ActivityIndicator color={COLORS.primary} />
        <Text style={styles.permissionText}>Memeriksa izin kamera...</Text>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.centered} edges={["top", "left", "right"]}>
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
        </Pressable>
        <View style={styles.permissionIcon}>
          <Ionicons name="scan-outline" size={30} color={COLORS.primary} />
        </View>
        <Text style={styles.permissionTitle}>Izinkan akses kamera</Text>
        <Text style={styles.permissionText}>
          Kamera diperlukan untuk membaca QR atau barcode alat.
        </Text>
        <PrimaryButton
          title={permission.canAskAgain ? "Izinkan kamera" : "Buka pengaturan"}
          onPress={() => {
            if (permission.canAskAgain) {
              void enableCamera();
            } else {
              void Linking.openSettings().catch((reason: unknown) =>
                setError(reason instanceof Error ? reason.message : "Pengaturan tidak dapat dibuka."),
              );
            }
          }}
          style={styles.permissionButton}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.card} />
        </Pressable>
        <Text style={styles.headerTitle}>Pindai alat</Text>
        <Pressable
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          onPress={() => setTorchEnabled((enabled) => !enabled)}
          accessibilityRole="button"
          accessibilityLabel={torchEnabled ? "Matikan lampu" : "Nyalakan lampu"}
          accessibilityState={{ selected: torchEnabled, disabled: !cameraReady }}
          disabled={!cameraReady}
        >
          <Ionicons
            name={torchEnabled ? "flashlight" : "flashlight-outline"}
            size={22}
            color={cameraReady ? COLORS.card : COLORS.icon}
          />
        </Pressable>
      </View>

      <View style={styles.cameraArea}>
        {cameraActive ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torchEnabled}
            onCameraReady={() => setCameraReady(true)}
            onMountError={(event) => setError(event.message)}
            barcodeScannerSettings={{
              barcodeTypes: ["qr", "ean13", "ean8", "upc_a", "upc_e", "code128", "code39"],
            }}
            onBarcodeScanned={scanResult ? undefined : handleBarcodeScanned}
          />
        ) : null}
        <View pointerEvents="none" style={styles.scanFrame} />
        {!cameraReady ? (
          <View pointerEvents="none" style={styles.cameraLoading}>
            <ActivityIndicator color={COLORS.card} />
          </View>
        ) : null}
      </View>

      <ScrollView style={styles.resultArea} contentContainerStyle={styles.resultContent}>
        {scanResult ? (
          <View style={styles.resultCard}>
            <Text style={styles.resultEyebrow}>Kode terdeteksi · {scanResult.type}</Text>
            <Text selectable style={styles.codeValue} numberOfLines={6}>
              {scanResult.data}
            </Text>
            <View style={styles.resultActions}>
              <Pressable
                style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}
                onPress={() => void copyCode()}
                accessibilityRole="button"
              >
                <Ionicons name="copy-outline" size={18} color={COLORS.primary} />
                <Text style={styles.copyText}>Salin kode</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.rescanButton, pressed && styles.pressed]}
                onPress={scanAgain}
                accessibilityRole="button"
              >
                <Text style={styles.rescanText}>Pindai lagi</Text>
              </Pressable>
            </View>
            {lookupBusy ? (
              <ActivityIndicator color={COLORS.primary} style={styles.lookupSpinner} />
            ) : null}
            {equipment ? (
              <View style={styles.equipmentDetails}>
                <Text style={styles.equipmentName}>{equipment.name}</Text>
                <Text style={styles.equipmentCode}>Kode alat: {equipment.asset_code}</Text>
                {equipment.category ? (
                  <Text style={styles.equipmentMeta}>{equipment.category}</Text>
                ) : null}
                {equipment.description ? (
                  <Text style={styles.equipmentMeta}>{equipment.description}</Text>
                ) : null}
                <Text style={styles.equipmentStatus}>
                  {equipment.status === "available"
                    ? "Tersedia"
                    : equipment.status === "on_loan"
                      ? "Sedang dipinjam"
                      : equipment.status === "maintenance"
                        ? "Dalam perawatan"
                        : "Tidak tersedia"}
                </Text>
                {equipment.status === "available" ? (
                  <PrimaryButton
                    title={loanBusy ? "Mengirim permintaan..." : "Ajukan peminjaman"}
                    onPress={() => void handleLoanRequest()}
                    disabled={loanBusy}
                    isLoading={loanBusy}
                    style={styles.loanButton}
                  />
                ) : null}
                <Pressable
                  style={({ pressed }) => [styles.loansLink, pressed && styles.pressed]}
                  onPress={() => router.push("/loans")}
                  accessibilityRole="button"
                >
                  <Text style={styles.loansLinkText}>Lihat peminjaman saya</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={styles.scanHint}>
            Arahkan kamera ke QR atau barcode alat.
          </Text>
        )}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.privacyNote}>Tautan dari kode tidak dibuka otomatis.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#101827",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: COLORS.background,
  },
  backButton: {
    position: "absolute",
    top: 16,
    left: 20,
    minWidth: 48,
    minHeight: 48,
    justifyContent: "center",
  },
  permissionIcon: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 32,
    backgroundColor: "#EAF2FF",
  },
  permissionTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "700",
    marginTop: 20,
  },
  permissionText: {
    color: COLORS.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
  permissionButton: {
    marginTop: 24,
  },
  header: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  headerButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
  headerTitle: {
    color: COLORS.card,
    fontSize: 17,
    fontWeight: "700",
  },
  cameraArea: {
    flex: 1,
    minHeight: 260,
    margin: 16,
    overflow: "hidden",
    borderRadius: 20,
    backgroundColor: "#000",
  },
  scanFrame: {
    position: "absolute",
    width: 250,
    height: 190,
    alignSelf: "center",
    top: "50%",
    marginTop: -95,
    borderWidth: 2,
    borderColor: COLORS.card,
    borderRadius: 18,
  },
  cameraLoading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  resultArea: {
    maxHeight: 260,
    backgroundColor: "#101827",
  },
  resultContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  scanHint: {
    color: COLORS.card,
    fontSize: 15,
    textAlign: "center",
    paddingVertical: 8,
  },
  resultCard: {
    padding: 16,
    backgroundColor: COLORS.card,
    borderRadius: SIZES.cardRadius,
  },
  resultEyebrow: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  codeValue: {
    maxHeight: 112,
    color: COLORS.textPrimary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  resultActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  lookupSpinner: {
    marginTop: 16,
  },
  equipmentDetails: {
    paddingTop: 16,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  equipmentName: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
  },
  equipmentCode: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 5,
  },
  equipmentMeta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  equipmentStatus: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 12,
  },
  loanButton: {
    marginTop: 12,
  },
  loansLink: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  loansLinkText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  copyButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  copyText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  rescanButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  rescanText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  message: {
    color: "#A7F3D0",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },
  error: {
    color: "#FCA5A5",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },
  privacyNote: {
    color: "#AAB4C3",
    fontSize: 12,
    textAlign: "center",
    marginTop: 12,
  },
  pressed: {
    opacity: 0.75,
  },
});
