import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

async function runSafeHaptic(action: () => Promise<void>): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }

  try {
    await action();
  } catch {
    // Ignore haptic failures on simulators or devices without haptic support.
  }
}

/** Triggers a success notification haptic on native platforms. */
export function triggerSuccessHaptic(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
}

/** Triggers a warning notification haptic on native platforms. */
export function triggerWarningHaptic(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  );
}

/** Triggers an error notification haptic on native platforms. */
export function triggerErrorHaptic(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  );
}

/** Triggers a selection-change haptic on native platforms. */
export function triggerSelectionHaptic(): Promise<void> {
  return runSafeHaptic(() => Haptics.selectionAsync());
}

/** Triggers an impact haptic on native platforms. */
export function triggerImpactHaptic(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium,
): Promise<void> {
  return runSafeHaptic(() => Haptics.impactAsync(style));
}
