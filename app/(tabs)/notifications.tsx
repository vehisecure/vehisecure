
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
} from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Tables } from "@/integrations/supabase/types";
import { IconSymbol } from "@/components/IconSymbol";
import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "expo-router";
import { useTheme } from "@react-navigation/native";
import { useLanguage } from "@/contexts/LanguageContext";
import Constants from "expo-constants";

type Notification = Tables<"notifications">;

/**
 * Extract a vehicle identifier from a French notification body.
 * e.g. "Votre véhicule CC a été validé..." → "CC"
 */
function extractVehicleFromBody(body: string | null): string {
  if (!body) return '';
  // "pour le véhicule XYZ a été" or "véhicule XYZ a été"
  const match = body.match(/v[eé]hicule\s+(.+?)\s+(?:a\s+été|est\s+maintenant)/i);
  if (match) return match[1].trim();
  // "Votre véhicule XYZ a été validé"
  const match2 = body.match(/[Vv]otre\s+v[eé]hicule\s+(.+?)\s+a\s+été/i);
  if (match2) return match2[1].trim();
  return '';
}

/**
 * Detect notification type from stored title/body (French strings from DB)
 * and return translated title + body using the current language.
 */
function getTranslatedNotification(
  notification: Notification,
  t: (key: string) => string
): { title: string; body: string } {
  const rawTitle = notification.title || '';
  const rawBody = (notification as any).message || (notification as any).body || '';
  const meta = notification.metadata as any;

  // Try type field first (Approach A)
  const type = notification.type || '';

  // Extract vehicle from metadata or body
  const vehicleFromMeta =
    meta?.license_plate || meta?.licensePlate || meta?.vin || meta?.vehicle_name || '';
  const vehicleFromBody = extractVehicleFromBody(rawBody);
  const vehicle = vehicleFromMeta || vehicleFromBody || '';

  const applyVehicle = (str: string) => str.replace('{vehicle}', vehicle);

  // Map by type field
  if (type === 'theft_validated' || rawTitle.includes('Signalement validé')) {
    return {
      title: t('notifTheftValidatedTitle'),
      body: applyVehicle(t('notifTheftValidatedBody')),
    };
  }
  if (type === 'vehicle_validated' || rawTitle.includes('Véhicule validé')) {
    return {
      title: t('notifVehicleValidatedTitle'),
      body: applyVehicle(t('notifVehicleValidatedBody')),
    };
  }
  if (
    type === 'document_validated' ||
    rawTitle.includes('Document validé') ||
    rawTitle.includes('documents validé')
  ) {
    return {
      title: t('notifDocumentValidatedTitle'),
      body: applyVehicle(t('notifDocumentValidatedBody')),
    };
  }
  if (type === 'found_vehicle' || rawTitle.includes('Véhicule retrouvé')) {
    return {
      title: t('notifFoundVehicleTitle'),
      body: applyVehicle(t('notifFoundVehicleBody')),
    };
  }
  if (
    type === 'found_vehicle_confirmation' ||
    rawTitle.includes('repéré') ||
    rawTitle.includes('spotted') ||
    rawTitle.includes('gesichtet') ||
    rawTitle.includes('avistado') ||
    rawTitle.includes('avvistato')
  ) {
    return {
      title: t('notifVehicleSpottedTitle'),
      body: t('notifVehicleSpottedBody'),
    };
  }
  if (
    rawTitle.includes('localisé') ||
    rawTitle.includes('located') ||
    rawTitle.includes('lokalisiert') ||
    rawTitle.includes('localizado') ||
    rawTitle.includes('localizzato')
  ) {
    return {
      title: t('notifVehicleLocalizedTitle'),
      body: t('notifVehicleLocalizedBody'),
    };
  }
  if (
    type === 'document_sent' ||
    rawTitle.includes('Document envoyé') ||
    rawTitle.includes('Document sent') ||
    rawTitle.includes('Dokument zur Validierung')
  ) {
    return {
      title: t('notifDocumentSentTitle'),
      body: applyVehicle(t('notifDocumentSentBody')),
    };
  }

  // Fallback: return raw stored values
  return { title: rawTitle, body: rawBody };
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
  },
  markAllButton: {
    padding: 8,
  },
  notificationCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  unreadCard: {
    borderLeftWidth: 4,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  notificationMessage: {
    fontSize: 14,
    marginBottom: 8,
  },
  notificationTime: {
    fontSize: 12,
    opacity: 0.6,
  },
  actionButtons: {
    flexDirection: "row",
    marginTop: 12,
    gap: 8,
  },
  actionButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  deleteButton: {
    padding: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    opacity: 0.6,
    marginTop: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  transferInfoBox: {
    marginTop: 8,
    marginBottom: 4,
    gap: 4,
  },
  transferInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  transferInfoText: {
    fontSize: 13,
    color: "#8E8E93",
    fontWeight: "500",
  },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    paddingVertical: 6,
  },
  viewAllText: {
    fontSize: 13,
    color: "#007AFF",
    fontWeight: "500",
    flex: 1,
  },
  foundVehicleActionBlock: {
    marginTop: 8,
  },
  foundVehiclePhoto: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginBottom: 12,
  },
});

const notificationsVersionStyle = {
  fontSize: 12,
  color: '#9CA3AF',
  textAlign: 'center' as const,
  marginBottom: 16,
  marginTop: 8,
};

export default function NotificationsScreen() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [fullScreenPhoto, setFullScreenPhoto] = useState<string | null>(null);
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[Notifications] Error loading notifications:", error);
        return;
      }

      setNotifications(data || []);
    } catch (error) {
      console.error("[Notifications] Exception loading notifications:", error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  // Auto-refresh every 5 seconds
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (user?.id) {
        loadNotifications();
      }
    }, 5000);

    return () => clearInterval(intervalId);
  }, [user?.id, loadNotifications]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId);

      if (error) {
        console.error("[Notifications] Error marking as read:", error);
        return;
      }

      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
    } catch (error) {
      console.error("[Notifications] Exception marking as read:", error);
    }
  };

  const handleDeleteAllNotifications = async () => {
    if (!user?.id) return;

    try {
      const { error } = await supabase
        .from("notifications")
        .delete()
        .eq("user_id", user.id);

      if (error) {
        console.error("[Notifications] Error deleting notifications:", error);
        Alert.alert(t('error'), t('retry'));
        return;
      }

      setNotifications([]);
    } catch (error) {
      console.error("[Notifications] Exception deleting all notifications:", error);
      Alert.alert(t('error'), t('retry'));
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from("notifications")
        .delete()
        .eq("id", notificationId);

      if (error) {
        console.error("[Notifications] Error deleting notification:", error);
        return;
      }

      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    } catch (error) {
      console.error("[Notifications] Exception deleting notification:", error);
    }
  };

  const handleFindMyVehicle = (notification: Notification) => {
    const notificationMetadata = notification.metadata as any;
    const latitude = notificationMetadata?.latitude;
    const longitude = notificationMetadata?.longitude;
    const licensePlate = notificationMetadata?.license_plate || "N/A";

    if (latitude && longitude) {
      router.push(
        `/found-vehicle-map?latitude=${latitude}&longitude=${longitude}&licensePlate=${licensePlate}`
      );
    } else {
      Alert.alert(
        t('vehicleLocation'),
        t('noInternetMessage')
      );
    }
  };

  /**
   * "Oui" — transfer the vehicle to the finder.
   *
   * Calls the `transfer-vehicle` edge function (service-role key) which:
   *  1. Verifies the caller is the current vehicle owner (RLS-safe ownership check)
   *  2. Updates vehicles.user_id = new_owner_id
   *  3. Resets vehicles.status = 'active'
   *
   * A direct supabase.from('vehicles').update() would silently fail here because
   * the anon-client RLS policy `vehicles_update_own` checks user_id = auth.uid()
   * at the time of the update — once we change user_id the row disappears from
   * the caller's view and the with_check constraint rejects the write.
   */
  const handleTransferVehicle = async (notification: Notification) => {
    const metadata = notification.metadata as any;

    const vehicleId =
      metadata?.vehicle_id ||
      metadata?.vehicleId ||
      notification.related_entity_id;

    const newOwnerId =
      metadata?.new_owner_id ||
      metadata?.requester_id ||
      metadata?.attempted_by_user_id ||
      metadata?.user_id ||
      metadata?.requesterId;

    console.log("[Notifications] handleTransferVehicle", { vehicleId, newOwnerId, metadata });

    if (!vehicleId || !newOwnerId) {
      Alert.alert(
        t('error'),
        t('noResults') + ': ' + JSON.stringify({ vehicleId, newOwnerId })
      );
      return;
    }

    setActionLoading(notification.id + "_transfer");

    try {
      const { data, error } = await supabase.functions.invoke("transfer-vehicle", {
        body: {
          vehicle_id: vehicleId,
          new_owner_id: newOwnerId,
        },
      });

      if (error) {
        console.error("[Notifications] transfer-vehicle edge function error:", error);
        Alert.alert(t('error'), error.message);
        return;
      }

      if (data?.error) {
        console.error("[Notifications] transfer-vehicle returned error:", data.error);
        Alert.alert(t('error'), data.error);
        return;
      }

      console.log("[Notifications] Vehicle transfer successful:", data);
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("id", notification.id);
      if (deleteError) {
        console.error("[Notifications] Error deleting notification after transfer:", deleteError);
      } else {
        console.log("[Notifications] Notification deleted after transfer:", notification.id);
        setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
      }
      Alert.alert(t('success'), t('transferAccepted'));
    } catch (error: any) {
      console.error("[Notifications] Exception transferring vehicle:", error);
      Alert.alert(t('error'), error?.message || t('retry'));
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * "Non" — ban the user who falsely reported finding the vehicle.
   *
   * Calls the `ban-user` edge function (service-role key) which:
   *  1. Verifies the caller owns the referenced vehicle (or is admin)
   *  2. Sets users.is_banned = true on the target user
   *
   * A direct supabase.from('users').update({ is_banned: true }).eq('id', userId)
   * silently returns 0 rows updated because the RLS policy only allows a user
   * to UPDATE their own row (id = auth.uid()). The ban never actually applies.
   */
  const handleBanUser = async (notification: Notification) => {
    const metadata = notification.metadata as any;

    const userId =
      metadata?.new_owner_id ||
      metadata?.requester_id ||
      metadata?.attempted_by_user_id ||
      metadata?.user_id ||
      metadata?.requesterId;

    const vehicleId =
      metadata?.vehicle_id ||
      metadata?.vehicleId ||
      notification.related_entity_id;

    console.log("[Notifications] handleBanUser", { userId, vehicleId, metadata });

    if (!userId) {
      Alert.alert(
        t('error'),
        t('noResults') + ': ' + JSON.stringify(metadata)
      );
      return;
    }

    setActionLoading(notification.id + "_ban");

    try {
      const { data, error } = await supabase.functions.invoke("ban-user", {
        body: {
          user_id: userId,
          vehicle_id: vehicleId || null,
        },
      });

      if (error) {
        console.error("[Notifications] ban-user edge function error:", error);
        Alert.alert(t('error'), error.message);
        return;
      }

      if (data?.error) {
        console.error("[Notifications] ban-user returned error:", data.error);
        Alert.alert(t('error'), data.error);
        return;
      }

      console.log("[Notifications] User banned successfully:", data);
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("id", notification.id);
      if (deleteError) {
        console.error("[Notifications] Error deleting notification after ban:", deleteError);
      } else {
        console.log("[Notifications] Notification deleted after ban:", notification.id);
        setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
      }
      Alert.alert(t('success'), t('userBanned'));
    } catch (error: any) {
      console.error("[Notifications] Exception banning user:", error);
      Alert.alert(t('error'), error?.message || t('retry'));
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * Accept or reject a vehicle transfer request.
   *
   * Calls the `respond-vehicle-transfer` Supabase edge function which:
   *  1. Verifies the caller is the current_owner_id on the transfer request
   *  2. Updates the transfer request status to accepted/rejected
   *  3. On accept: transfers vehicles.user_id to the requester
   *  4. Notifies the requester of the outcome via in-app notification + push
   */
  const handleTransferRequest = async (notification: Notification, action: "accept" | "reject") => {
    const metadata = notification.metadata as any;
    const transferRequestId = metadata?.transfer_request_id;

    console.log(`[Notifications] handleTransferRequest action=${action}`, { transferRequestId, metadata });

    if (!transferRequestId) {
      Alert.alert(t('error'), t('noResults'));
      return;
    }

    const loadingKey = notification.id + "_transfer_" + action;
    setActionLoading(loadingKey);

    try {
      console.log(`[Notifications] Invoking respond-vehicle-transfer edge function`, { transferRequestId, action });

      const { data, error } = await supabase.functions.invoke("respond-vehicle-transfer", {
        body: { transferRequestId, action },
      });

      if (error) {
        console.error(`[Notifications] respond-vehicle-transfer error:`, error);
        Alert.alert(t('error'), error.message);
        return;
      }

      if (data?.error) {
        console.error(`[Notifications] respond-vehicle-transfer returned error:`, data.error);
        Alert.alert(t('error'), data.error);
        return;
      }

      console.log(`[Notifications] Transfer request ${action} successful:`, data);

      // Mark as read then remove from list immediately
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notification.id);

      setNotifications((prev) => prev.filter((n) => n.id !== notification.id));

      const successMessage = action === "accept" ? t('transferAccepted') : t('transferRejected');
      Alert.alert(t('success'), successMessage);
    } catch (error: any) {
      console.error("[Notifications] Exception handling transfer request:", error);
      Alert.alert(t('error'), error?.message || t('retry'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleFoundVehicleConfirm = async (notification: Notification) => {
    const source = notification.metadata as any;
    const reportId = source?.reportId || source?.report_id;
    const vehicleId = source?.vehicleId || source?.vehicle_id || notification.related_entity_id;

    console.log('[Notifications] User pressed: Oui, c\'est mon véhicule', { reportId, vehicleId });

    if (!reportId) {
      Alert.alert(t('error'), t('noResults'));
      return;
    }

    setActionLoading(notification.id + '_confirm_yes');

    try {
      const { error: updateError } = await supabase
        .from('found_vehicle_reports')
        .update({ confirmed_by_owner: true, owner_confirmed_at: new Date().toISOString() })
        .eq('id', reportId);

      if (updateError) {
        console.error('[Notifications] ❌ Error confirming report:', updateError);
        Alert.alert(t('error'), t('retry'));
        return;
      }

      console.log('[Notifications] ✅ Report confirmed by owner, fetching location');

      const { data: report, error: fetchError } = await supabase
        .from('found_vehicle_reports')
        .select('reporter_latitude, reporter_longitude')
        .eq('id', reportId)
        .single();

      if (fetchError || !report) {
        console.error('[Notifications] ❌ Error fetching report location:', fetchError);
        Alert.alert(t('success'), t('vehicleLocation'));
        return;
      }

      const lat = report.reporter_latitude;
      const lng = report.reporter_longitude;

      console.log('[Notifications] 📍 Location retrieved:', lat, lng);

      // Remove the original notification from the list
      const { error: deleteNotifError } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notification.id);

      if (deleteNotifError) {
        console.error('[Notifications] Error deleting notification after confirm:', deleteNotifError);
      } else {
        console.log('[Notifications] Original notification removed after confirm:', notification.id);
        setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
      }

      const licensePlate = source?.license_plate || source?.licensePlate || '';
      const vId = source?.vehicleId || source?.vehicle_id || vehicleId || '';

      if (lat && lng) {
        console.log('[Notifications] Navigating to found-vehicle-map with coords:', lat, lng);
        router.push(`/found-vehicle-map?latitude=${lat}&longitude=${lng}&licensePlate=${licensePlate}&vehicleId=${vId}`);
      } else {
        Alert.alert(t('vehicleLocation'), t('noInternetMessage'));
      }
    } catch (err: any) {
      console.error('[Notifications] ❌ Exception confirming found vehicle:', err);
      Alert.alert(t('error'), err?.message || t('retry'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleFoundVehicleReject = async (notification: Notification) => {
    const source = notification.metadata as any;
    const reportId = source?.reportId || source?.report_id;

    console.log('[Notifications] User pressed: Non, ce n\'est pas mon véhicule', { reportId });

    if (!reportId) {
      Alert.alert(t('error'), t('noResults'));
      return;
    }

    setActionLoading(notification.id + '_confirm_no');

    try {
      const { error: updateError } = await supabase
        .from('found_vehicle_reports')
        .update({ status: 'rejected' })
        .eq('id', reportId);

      if (updateError) {
        console.error('[Notifications] ❌ Error rejecting report:', updateError);
        Alert.alert(t('error'), t('retry'));
        return;
      }

      console.log('[Notifications] ✅ Report rejected by owner');

      await supabase.from('notifications').update({ is_read: true }).eq('id', notification.id);
      setNotifications((prev) => prev.map((n) => n.id === notification.id ? { ...n, is_read: true } : n));

      Alert.alert(t('success'), t('notMyVehicle'));
    } catch (err: any) {
      console.error('[Notifications] ❌ Exception rejecting found vehicle:', err);
      Alert.alert(t('error'), err?.message || t('retry'));
    } finally {
      setActionLoading(null);
    }
  };

  const getNotificationIcon = (type: string) => {
    const iconMap: Record<string, string> = {
      vehicle_found: "location-on",
      vehicle_registration_attempt: "warning",
      document_validation: "check-circle",
      document_rejected: "error",
      vehicle_transfer: "swap-horiz",
      transfer_request: "swap-horiz",
      friend_stolen_vehicle: "notifications",
      friend_found_vehicle: "check-circle",
    };

    return iconMap[type] || "notifications";
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            {t("notifications")}
            {unreadCount > 0 && ` (${unreadCount})`}
          </Text>
          {notifications.length > 0 && (
            <TouchableOpacity
              style={styles.markAllButton}
              onPress={handleDeleteAllNotifications}
            >
              <IconSymbol
                ios_icon_name="trash.fill"
                android_material_icon_name="delete"
                size={24}
                color={colors.primary}
              />
            </TouchableOpacity>
          )}
        </View>

        {notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <IconSymbol
              ios_icon_name="bell.slash"
              android_material_icon_name="notifications-off"
              size={64}
              color={colors.text}
            />
            <Text style={[styles.emptyText, { color: colors.text }]}>
              {t("noNotifications")}
            </Text>
          </View>
        ) : (
          notifications.map((notification) => {
            const isTransferLoading = actionLoading === notification.id + "_transfer";
            const isBanLoading = actionLoading === notification.id + "_ban";
            const isAnyActionLoading = isTransferLoading || isBanLoading;
            const isUnread = !notification.is_read;
            const translated = getTranslatedNotification(notification, t);

            return (
              <View
                key={notification.id}
                style={[
                  styles.notificationCard,
                  { backgroundColor: notification.type === 'found_vehicle_confirmation' ? '#FF950010' : colors.card },
                  isUnread && {
                    ...styles.unreadCard,
                    borderLeftColor: notification.type === 'found_vehicle_confirmation' ? '#FF9500' : colors.primary,
                  },
                  notification.type === 'found_vehicle_confirmation' && !isUnread && {
                    borderLeftWidth: 4,
                    borderLeftColor: '#FF9500',
                  },
                ]}
              >
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: colors.primary + "20" },
                  ]}
                >
                  <IconSymbol
                    ios_icon_name="bell.fill"
                    android_material_icon_name={getNotificationIcon(notification.type)}
                    size={20}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.notificationContent}>
                  <Text style={[styles.notificationTitle, { color: colors.text }]}>
                    {translated.title}
                  </Text>
                  <Text style={[styles.notificationMessage, { color: colors.text }]}>
                    {translated.body}
                  </Text>
                  <Text style={[styles.notificationTime, { color: colors.text }]}>
                    {new Date(notification.created_at).toLocaleString("fr-FR")}
                  </Text>

                  {notification.type === "found_vehicle_confirmation" && (() => {
                    const isConfirmYesLoading = actionLoading === notification.id + '_confirm_yes';
                    const isConfirmNoLoading = actionLoading === notification.id + '_confirm_no';
                    const isConfirmLoading = isConfirmYesLoading || isConfirmNoLoading;
                    const confirmMeta = notification.metadata as any;
                    const confirmPhotoUrl = confirmMeta?.photoUrl || null;
                    return (
                      <View style={styles.foundVehicleActionBlock}>
                        {confirmPhotoUrl ? (
                          <TouchableOpacity
                            onPress={() => {
                              console.log('[Notifications] User tapped photo to view full screen');
                              setFullScreenPhoto(confirmPhotoUrl);
                            }}
                            activeOpacity={0.9}
                          >
                            <Image
                              source={{ uri: confirmPhotoUrl }}
                              style={styles.foundVehiclePhoto}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        ) : null}
                        <View style={styles.actionButtons}>
                          <TouchableOpacity
                            style={[
                              styles.actionButton,
                              { backgroundColor: isConfirmYesLoading ? '#34C75980' : '#34C759', flex: 1 },
                            ]}
                            onPress={() => {
                              console.log('[Notifications] User pressed: Oui, c\'est mon véhicule', notification.id);
                              handleFoundVehicleConfirm(notification);
                            }}
                            disabled={isConfirmLoading}
                          >
                            {isConfirmYesLoading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <IconSymbol
                                ios_icon_name="checkmark"
                                android_material_icon_name="check"
                                size={16}
                                color="#FFFFFF"
                              />
                            )}
                            <Text style={[styles.actionButtonText, { color: '#FFFFFF' }]}>
                              {t('yesMyVehicle')}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.actionButton,
                              { backgroundColor: isConfirmNoLoading ? '#FF3B3080' : '#FF3B30', flex: 1 },
                            ]}
                            onPress={() => {
                              console.log('[Notifications] User pressed: Non, ce n\'est pas le mien', notification.id);
                              handleFoundVehicleReject(notification);
                            }}
                            disabled={isConfirmLoading}
                          >
                            {isConfirmNoLoading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <IconSymbol
                                ios_icon_name="xmark"
                                android_material_icon_name="close"
                                size={16}
                                color="#FFFFFF"
                              />
                            )}
                            <Text style={[styles.actionButtonText, { color: '#FFFFFF' }]}>
                              {t('notMyVehicle')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })()}

                  {notification.type === "vehicle_found" && (
                    <View style={styles.actionButtons}>
                      <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: colors.primary }]}
                        onPress={() => handleFindMyVehicle(notification)}
                      >
                        <IconSymbol
                          ios_icon_name="map"
                          android_material_icon_name="map"
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>
                          {t('viewOnMap')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {notification.type === "transfer_request" && (() => {
                    const transferMeta = notification.metadata as any;
                    const transferVin = transferMeta?.vin;
                    const transferPlate = transferMeta?.license_plate;
                    const transferRequester = transferMeta?.requester_name || transferMeta?.requester_email || transferMeta?.requester_id;
                    const vehicleLabel = transferPlate || transferVin;
                    const isAcceptLoading = actionLoading === notification.id + "_transfer_accept";
                    const isRejectLoading = actionLoading === notification.id + "_transfer_reject";
                    return (
                      <View>
                        {(vehicleLabel || transferRequester) && (
                          <View style={styles.transferInfoBox}>
                            {vehicleLabel && (
                              <View style={styles.transferInfoRow}>
                                <IconSymbol
                                  ios_icon_name="car.fill"
                                  android_material_icon_name="directions-car"
                                  size={14}
                                  color="#8E8E93"
                                />
                                <Text style={styles.transferInfoText}>
                                  {vehicleLabel}
                                </Text>
                              </View>
                            )}
                            {transferRequester && (
                              <View style={styles.transferInfoRow}>
                                <IconSymbol
                                  ios_icon_name="person.fill"
                                  android_material_icon_name="person"
                                  size={14}
                                  color="#8E8E93"
                                />
                                <Text style={styles.transferInfoText}>
                                  {transferRequester}
                                </Text>
                              </View>
                            )}
                          </View>
                        )}
                        <View style={styles.actionButtons}>
                          <TouchableOpacity
                            style={[
                              styles.actionButton,
                              { backgroundColor: isAcceptLoading ? "#34C75980" : "#34C759", flex: 1 },
                            ]}
                            onPress={() => {
                              console.log('[Notifications] User pressed: Accepter transfer request', notification.id);
                              handleTransferRequest(notification, "accept");
                            }}
                            disabled={actionLoading !== null}
                          >
                            {isAcceptLoading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <IconSymbol
                                ios_icon_name="checkmark"
                                android_material_icon_name="check"
                                size={16}
                                color="#FFFFFF"
                              />
                            )}
                            <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>
                              {t('accept')}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.actionButton,
                              { backgroundColor: isRejectLoading ? "#FF3B3080" : "#FF3B30", flex: 1 },
                            ]}
                            onPress={() => {
                              console.log('[Notifications] User pressed: Refuser transfer request', notification.id);
                              handleTransferRequest(notification, "reject");
                            }}
                            disabled={actionLoading !== null}
                          >
                            {isRejectLoading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <IconSymbol
                                ios_icon_name="xmark"
                                android_material_icon_name="close"
                                size={16}
                                color="#FFFFFF"
                              />
                            )}
                            <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>
                              {t('refuse')}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          style={styles.viewAllButton}
                          onPress={() => {
                            console.log('[Notifications] User pressed: Voir toutes les demandes de transfert');
                            router.push('/transfer-requests');
                          }}
                        >
                          <IconSymbol
                            ios_icon_name="arrow.left.arrow.right.circle"
                            android_material_icon_name="swap-horiz"
                            size={14}
                            color="#007AFF"
                          />
                          <Text style={styles.viewAllText}>
                            {t('viewAllRequests')}
                          </Text>
                          <IconSymbol
                            ios_icon_name="chevron.right"
                            android_material_icon_name="chevron-right"
                            size={12}
                            color="#007AFF"
                          />
                        </TouchableOpacity>
                      </View>
                    );
                  })()}

                  {notification.type === "vehicle_registration_attempt" && (
                    <View style={styles.actionButtons}>
                      {/* "Oui" — transfer vehicle to the finder via edge function */}
                      <TouchableOpacity
                        style={[
                          styles.actionButton,
                          { backgroundColor: isTransferLoading ? colors.primary + "80" : colors.primary },
                        ]}
                        onPress={() => handleTransferVehicle(notification)}
                        disabled={isAnyActionLoading}
                      >
                        {isTransferLoading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <IconSymbol
                            ios_icon_name="checkmark"
                            android_material_icon_name="check"
                            size={16}
                            color="#FFFFFF"
                          />
                        )}
                        <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>
                          {t('yesMyVehicle')}
                        </Text>
                      </TouchableOpacity>

                      {/* "Non" — ban the reporter via edge function */}
                      <TouchableOpacity
                        style={[
                          styles.actionButton,
                          { backgroundColor: isBanLoading ? "#FF3B3080" : "#FF3B30" },
                        ]}
                        onPress={() => handleBanUser(notification)}
                        disabled={isAnyActionLoading}
                      >
                        {isBanLoading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <IconSymbol
                            ios_icon_name="xmark"
                            android_material_icon_name="close"
                            size={16}
                            color="#FFFFFF"
                          />
                        )}
                        <Text style={[styles.actionButtonText, { color: "#FFFFFF" }]}>
                          {t('notMyVehicle')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {isUnread && (
                    <TouchableOpacity
                      style={styles.actionButtons}
                      onPress={() => handleMarkAsRead(notification.id)}
                    >
                      <View
                        style={[styles.actionButton, { backgroundColor: colors.border }]}
                      >
                        <IconSymbol
                          ios_icon_name="checkmark"
                          android_material_icon_name="check"
                          size={16}
                          color={colors.text}
                        />
                        <Text style={[styles.actionButtonText, { color: colors.text }]}>
                          {t('markAsRead')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDeleteNotification(notification.id)}
                >
                  <IconSymbol
                    ios_icon_name="trash"
                    android_material_icon_name="delete"
                    size={20}
                    color="#FF3B30"
                  />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>

      <Text style={notificationsVersionStyle}>
        {t('app_version').replace('{{version}}', Constants.expoConfig?.version ?? '0.0.0')}
      </Text>

      <Modal
        visible={!!fullScreenPhoto}
        transparent
        animationType="fade"
        onRequestClose={() => setFullScreenPhoto(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' }}>
          <TouchableOpacity
            style={{ position: 'absolute', top: 50, right: 20, zIndex: 10, padding: 8 }}
            onPress={() => {
              console.log('[Notifications] User closed full screen photo');
              setFullScreenPhoto(null);
            }}
          >
            <IconSymbol ios_icon_name="xmark.circle.fill" android_material_icon_name="cancel" size={32} color="#fff" />
          </TouchableOpacity>
          {fullScreenPhoto && (
            <Image
              source={{ uri: fullScreenPhoto }}
              style={{ width: '100%', height: '80%' }}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}
