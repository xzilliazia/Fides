import {
  MontserratAlternates_600SemiBold,
  useFonts,
} from "@expo-google-fonts/montserrat-alternates";
import * as Notifications from "expo-notifications";
import { router, Stack, useRootNavigationState } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../context/AuthContext";
import {
  getNotificationRoute,
  sendInstantLocalNotificationAsync,
  syncUserPushTokenAsync,
} from "../services/notifications";
import { requestStartupPermissionsAsync } from "../services/permissions";
import { getSupabaseClient } from "../services/supabase";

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
  const navigationState = useRootNavigationState();
  const [pendingResponse, setPendingResponse] =
    useState<Notifications.NotificationResponse | null>(null);
  const routedResponseId = useRef<string | null>(null);
  const syncedPushUserId = useRef<string | null>(null);
  const startupPermissionsDoneRef = useRef(false);
  const [permissionsReady, setPermissionsReady] = useState(Platform.OS === "web");

  useEffect(() => {
    if (Platform.OS === "web" || startupPermissionsDoneRef.current) {
      return;
    }
    startupPermissionsDoneRef.current = true;
    let active = true;
    void requestStartupPermissionsAsync().finally(() => {
      if (active) setPermissionsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const userId = session?.user.id;
    if (!permissionsReady || loading || locked || !userId) {
      return;
    }

    let active = true;
    const attemptSync = () => {
      if (!active || syncedPushUserId.current === userId) {
        return;
      }
      void syncUserPushTokenAsync(userId)
        .then((token) => {
          // Mark synced only after a real token is saved so failed/denied attempts retry on foreground.
          if (active && token) {
            syncedPushUserId.current = userId;
          }
        })
        .catch(() => {
          if (active && syncedPushUserId.current === userId) {
            syncedPushUserId.current = null;
          }
        });
    };

    attemptSync();

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        attemptSync();
      }
    });

    return () => {
      active = false;
      appStateSub.remove();
    };
  }, [permissionsReady, loading, locked, session?.user.id]);

  useEffect(() => {
    const userId = session?.user.id;
    if (Platform.OS === "web" || loading || locked || !userId) {
      return;
    }

    let client;
    try {
      client = getSupabaseClient();
    } catch {
      return;
    }

    const channel = client
      .channel(`notifications-live-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as {
            title?: unknown;
            body?: unknown;
            data?: unknown;
          };
          if (typeof row.title !== "string" || typeof row.body !== "string") {
            return;
          }
          const data =
            row.data && typeof row.data === "object"
              ? (row.data as Record<string, unknown>)
              : {};
          void sendInstantLocalNotificationAsync({
            title: row.title,
            body: row.body,
            data,
          });
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [loading, locked, session?.user.id]);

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
    if (!navigationState?.key || loading || !session || locked || !pendingResponse) {
      return;
    }

    const { notification, actionIdentifier } = pendingResponse;
    const responseId = `${notification.request.identifier}:${actionIdentifier}`;

    if (routedResponseId.current === responseId) {
      return;
    }

    routedResponseId.current = responseId;
    const targetRoute = getNotificationRoute(notification.request.content.data);
    const timer = setTimeout(() => {
      try {
        router.push(targetRoute);
      } catch {
        router.replace("/home");
      }
      setPendingResponse(null);
      void Notifications.clearLastNotificationResponseAsync().catch((error: unknown) => {
        console.error("Could not clear the handled notification response.", error);
      });
    }, 0);

    return () => {
      clearTimeout(timer);
    };
  }, [navigationState?.key, loading, session, locked, pendingResponse]);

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
      <Stack.Protected guard={!!session && !locked} redirectTo="login">
        <Stack.Screen name="home" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="documents" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="camera" />
        <Stack.Screen name="loans" />
        <Stack.Screen name="staff-requests" />
        <Stack.Screen name="lab-days" />
        <Stack.Screen name="lab-booking" />
        <Stack.Screen name="equipment-catalog" />
        <Stack.Screen name="equipment-loan-form" />
        <Stack.Screen name="lab-booking-form" />
        <Stack.Screen name="admin-equipment" />
        <Stack.Screen name="admin-documents" />
      </Stack.Protected>
      <Stack.Protected guard={!session || locked} redirectTo="home">
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}
