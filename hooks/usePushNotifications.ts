/**
 * usePushNotifications — Firebase Cloud Messaging (FCM) token registration hook.
 *
 * Retrieves the FCM registration token after the user logs in and saves it
 * to the `users` table (expo_push_token column) so the backend can target
 * this device when sending push notifications via FCM.
 *
 * Must be called inside a component that has access to AuthContext.
 */

import { useEffect } from 'react';
import { Platform } from 'react-native';
import { supabase } from '@/integrations/supabase/client';

export function usePushNotifications(userId?: string) {
  useEffect(() => {
    if (Platform.OS === 'web') {
      console.log('[FCM] Web platform — skipping FCM registration');
      return;
    }

    if (!userId) {
      console.log('[FCM] No user ID — skipping FCM token registration');
      return;
    }

    console.log('[FCM] Setting up FCM token registration for user:', userId.substring(0, 8) + '...');

    let isMounted = true;

    const registerToken = async () => {
      try {
        const messaging = (await import('@react-native-firebase/messaging')).default;

        // Request permission (required on iOS, good practice on Android 13+)
        const authStatus = await messaging().requestPermission();
        const enabled =
          authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
          authStatus === messaging.AuthorizationStatus.PROVISIONAL;

        if (!enabled) {
          console.log('[FCM] Permission not granted, authStatus:', authStatus);
          return;
        }

        console.log('[FCM] Permission granted, authStatus:', authStatus);

        const token = await messaging().getToken();
        console.log('[FCM] Token obtained (preview):', token ? token.substring(0, 20) + '...' : 'null');

        if (token && isMounted) {
          await saveFcmTokenToBackend(userId, token);
        }
      } catch (err: any) {
        console.error('[FCM] Failed to register token:', err?.message);
      }
    };

    registerToken();

    // Listen for token refresh
    let unsubscribeRefresh: (() => void) | undefined;
    (async () => {
      try {
        const messaging = (await import('@react-native-firebase/messaging')).default;
        unsubscribeRefresh = messaging().onTokenRefresh(async (newToken) => {
          console.log('[FCM] Token refreshed (preview):', newToken.substring(0, 20) + '...');
          if (isMounted) {
            await saveFcmTokenToBackend(userId, newToken);
          }
        });
      } catch (err: any) {
        console.error('[FCM] Failed to set up token refresh listener:', err?.message);
      }
    })();

    return () => {
      isMounted = false;
      unsubscribeRefresh?.();
      console.log('[FCM] Token refresh listener removed');
    };
  }, [userId]);
}

async function saveFcmTokenToBackend(userId: string, token: string): Promise<void> {
  try {
    console.log('[FCM] Saving FCM token to database...');
    console.log('[FCM] User ID:', userId.substring(0, 8) + '...');
    console.log('[FCM] Token (preview):', token.substring(0, 20) + '...');

    const { error } = await supabase
      .from('users')
      .update({
        expo_push_token: token,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      console.error('[FCM] Failed to save FCM token to DB:', error.message);
      console.error('[FCM] Error code:', error.code);
      return;
    }

    console.log('[FCM] FCM token saved successfully');
    console.log('[FCM] Device is now registered to receive push notifications');
  } catch (err: any) {
    console.error('[FCM] Exception saving FCM token:', err?.message);
  }
}

/**
 * Send a test notification via the backend edge function.
 */
export async function sendTestNotification(userId: string): Promise<{ success: boolean; message: string }> {
  try {
    console.log('[FCM] Sending test notification for user:', userId.substring(0, 8) + '...');

    const { data, error } = await supabase.functions.invoke('send-push-notification', {
      body: {
        user_id: userId,
        title: 'Test de notification',
        body: 'Ceci est une notification de test. Si vous la recevez, les notifications fonctionnent correctement!',
        data: {
          type: 'test',
          timestamp: new Date().toISOString(),
        },
      },
    });

    if (error) {
      console.error('[FCM] Error sending test notification:', error);
      return {
        success: false,
        message: `Erreur: ${error.message}`,
      };
    }

    console.log('[FCM] Test notification response:', data);

    if (data?.success === false) {
      return {
        success: false,
        message: data.error || 'Aucun token push enregistré. Veuillez activer les notifications.',
      };
    }

    return {
      success: true,
      message: 'Notification de test envoyée! Vérifiez votre appareil.',
    };
  } catch (err: any) {
    console.error('[FCM] Exception sending test notification:', err?.message);
    return {
      success: false,
      message: `Erreur: ${err?.message}`,
    };
  }
}

/**
 * Get the current FCM token for display/debug purposes.
 * Returns null on web or if not yet available.
 */
export async function getFcmToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const messaging = (await import('@react-native-firebase/messaging')).default;
    const token = await messaging().getToken();
    console.log('[FCM] Current token (preview):', token ? token.substring(0, 20) + '...' : 'not available');
    return token || null;
  } catch (err: any) {
    console.error('[FCM] Failed to get FCM token:', err?.message);
    return null;
  }
}
