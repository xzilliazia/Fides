import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hasHardware && isEnrolled;
}

export async function authenticateLocally(promptMessage: string): Promise<void> {
  if (Platform.OS === "web") {
    throw new Error("Autentikasi biometrik hanya tersedia di iOS dan Android.");
  }
  if (!(await LocalAuthentication.hasHardwareAsync())) {
    throw new Error("Perangkat tidak memiliki sensor biometrik.");
  }
  if (!(await LocalAuthentication.isEnrolledAsync())) {
    throw new Error("Daftarkan sidik jari atau Face ID di pengaturan perangkat.");
  }

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: "Batal",
    fallbackLabel: "Gunakan kode perangkat",
  });
  if (result.success) return;
  throw new Error(
    result.error === "user_cancel"
      ? "Verifikasi dibatalkan."
      : "Verifikasi gagal. Coba lagi.",
  );
}
