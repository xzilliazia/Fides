import {
  MontserratAlternates_600SemiBold,
  useFonts,
} from "@expo-google-fonts/montserrat-alternates";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { getNotificationRoute } from "../services/notifications";

void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.error("Could not keep the splash screen visible.", error);
});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    MontserratAlternates_600SemiBold,
  });
  useEffect(() => {
    if (!loaded && !error) {
      return;
    }

    void SplashScreen.hideAsync().catch((reason: unknown) => {
      console.error("Could not hide the splash screen.", reason);
    });
  }, [loaded, error]);

  if (!loaded && !error) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { session, locked, loading } = useAuth();
  const [pendingResponse, setPendingResponse] =
    useState<Notifications.NotificationResponse | null>(null);
  const routedResponseId = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    let active = true;
    const subscription = Notifications.addNotificationResponseReceivedListener(
      setPendingResponse,
    );

    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (active && response) {
          setPendingResponse(response);
        }
      })
      .catch((error: unknown) => {
        console.error("Could not read the initial notification response.", error);
      });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (loading || !session || locked || !pendingResponse) {
      return;
    }

    const { notification, actionIdentifier } = pendingResponse;
    const responseId = `${notification.request.identifier}:${actionIdentifier}`;

    if (routedResponseId.current === responseId) {
      return;
    }

    routedResponseId.current = responseId;
    router.push(getNotificationRoute(notification.request.content.data));

    void Notifications.clearLastNotificationResponseAsync().catch((error: unknown) => {
      console.error("Could not clear the handled notification response.", error);
    });
  }, [loading, session, locked, pendingResponse]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="reservation-guide" />
      <Stack.Screen name="contact-fo" />
      <Stack.Screen name="location" />
      <Stack.Screen name="haptics" />
      <Stack.Screen name="documents" />
      <Stack.Protected guard={!!session && !locked} redirectTo="login">
        <Stack.Screen name="home" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="camera" />
        <Stack.Screen name="token-storage" />
        <Stack.Screen name="local" />
        <Stack.Screen name="push" />
        <Stack.Screen name="loans" />
        <Stack.Screen name="staff-requests" />
      </Stack.Protected>
      <Stack.Protected guard={!session || locked} redirectTo="home">
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}
