import { Camera } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { requestNotificationPermissionAsync } from "./notifications";
import { runWithBackgroundLockSuspended } from "./sessionLockGuard";

/**
 * Requests all runtime permissions required by Fides (Notifications, Camera, Gallery)
 * sequentially at app launch without triggering the background biometric lock.
 */
export async function requestStartupPermissionsAsync(): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }

  await runWithBackgroundLockSuspended(async () => {
    try {
      await requestNotificationPermissionAsync();
    } catch {
      // Continue asking remaining permissions even if notification permission is denied.
    }

    try {
      const cameraStatus = await Camera.getCameraPermissionsAsync();
      if (!cameraStatus.granted && cameraStatus.canAskAgain) {
        await Camera.requestCameraPermissionsAsync();
      }
    } catch {
      // Non-blocking: camera screen still handles denied permissions gracefully.
    }

    try {
      const mediaStatus = await ImagePicker.getMediaLibraryPermissionsAsync();
      if (!mediaStatus.granted && mediaStatus.canAskAgain) {
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      }
    } catch {
      // Non-blocking: upload actions still surface permission errors when invoked.
    }
  });
}
