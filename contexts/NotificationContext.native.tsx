/**
 * Firebase Cloud Messaging (FCM) Push Notification Context
 *
 * Provides push notification management for Expo + React Native apps using FCM.
 * @react-native-firebase/app and @react-native-firebase/messaging handle the
 * native integration automatically via the google-services.json config file.
 *
 * Supports:
 * - Native iOS/Android via Firebase Messaging SDK
 * - Permission management
 * - Foreground notification handling
 * - User ID linking for targeted notifications
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { Platform } from "react-native";

import { useAuth } from "./AuthContext";
import { usePushNotifications } from "@/hooks/usePushNotifications";

const isWeb = Platform.OS === "web";

interface NotificationContextType {
  hasPermission: boolean;
  permissionDenied: boolean;
  loading: boolean;
  isWeb: boolean;
  requestPermission: () => Promise<boolean>;
  lastNotification: Record<string, unknown> | null;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined
);

interface NotificationProviderProps {
  children: ReactNode;
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const auth = useAuth() as Record<string, unknown> | null;
  const session = auth?.session as Record<string, unknown> | undefined;
  const user = (auth?.user ?? session?.user ?? null) as { id?: string } | null;

  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastNotification, setLastNotification] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (isWeb) {
      setLoading(false);
      return;
    }

    let unsubscribeForeground: (() => void) | undefined;

    const init = async () => {
      try {
        const messaging = (await import('@react-native-firebase/messaging')).default;

        const authStatus = await messaging().hasPermission();
        const currentlyEnabled =
          authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
          authStatus === messaging.AuthorizationStatus.PROVISIONAL;

        console.log('[FCM] Current permission status:', authStatus, '— enabled:', currentlyEnabled);
        setHasPermission(currentlyEnabled);

        if (!currentlyEnabled) {
          console.log('[FCM] Permission not granted — requesting automatically');
          try {
            const newStatus = await messaging().requestPermission();
            const granted =
              newStatus === messaging.AuthorizationStatus.AUTHORIZED ||
              newStatus === messaging.AuthorizationStatus.PROVISIONAL;
            console.log('[FCM] Permission request result:', newStatus, '— granted:', granted);
            setHasPermission(granted);
            setPermissionDenied(!granted);
          } catch (permErr) {
            console.error('[FCM] Auto permission request failed:', permErr);
          }
        }

        unsubscribeForeground = messaging().onMessage(async (remoteMessage) => {
          console.log('[FCM] Foreground message received:', remoteMessage.notification?.title);
          setLastNotification({
            title: remoteMessage.notification?.title,
            body: remoteMessage.notification?.body,
            data: remoteMessage.data,
          });
        });

        setLoading(false);
      } catch (error) {
        console.error('[FCM] Failed to initialize:', error);
        setLoading(false);
      }
    };

    init();

    return () => {
      unsubscribeForeground?.();
    };
  }, []);

  usePushNotifications(user?.id);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (isWeb) return false;

    console.log('[FCM] Manual permission request triggered');
    try {
      const messaging = (await import('@react-native-firebase/messaging')).default;
      const authStatus = await messaging().requestPermission();
      const granted =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;
      console.log('[FCM] Manual permission request result:', authStatus, '— granted:', granted);
      setHasPermission(granted);
      setPermissionDenied(!granted);
      return granted;
    } catch (error) {
      console.error('[FCM] Permission request failed:', error);
      return false;
    }
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        hasPermission,
        permissionDenied,
        loading,
        isWeb,
        requestPermission,
        lastNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }
  return context;
}
