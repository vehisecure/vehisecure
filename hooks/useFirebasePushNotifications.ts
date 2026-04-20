/**
 * Re-exports from usePushNotifications for backwards compatibility.
 * This hook now uses Firebase Cloud Messaging (FCM) directly.
 */
export { usePushNotifications as useFirebasePushNotifications } from './usePushNotifications';
