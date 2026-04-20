import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Language } from "@/contexts/LanguageContext";

const SUPABASE_URL = "https://vidgdwhshnqwgwuqhhmh.supabase.co";

interface TransferRequest {
  id: string;
  vehicle_id: string;
  requester_id: string;
  current_owner_id: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  message: string | null;
  created_at: string;
  vehicle: {
    vin: string | null;
    brand: string | null;
    model: string | null;
    year: number | null;
  } | null;
}

const STATUS_CONFIG = {
  pending: { labelKey: "pendingTransfer", color: "#FF9F0A", bg: "#FF9F0A20" },
  approved: { labelKey: "transferAccepted", color: "#34C759", bg: "#34C75920" },
  rejected: { labelKey: "transferRejected", color: "#FF3B30", bg: "#FF3B3020" },
  cancelled: { labelKey: "cancel", color: "#8E8E93", bg: "#8E8E9320" },
};

export default function TransferRequestsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { t, language } = useLanguage();

  const [requests, setRequests] = useState<TransferRequest[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"incoming" | "outgoing">("incoming");

  const fetchRequests = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return;

      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      console.log("[TransferRequests] Fetching transfer requests list");
      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/vehicle-transfer-requests-list`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.error("[TransferRequests] Fetch error:", response.status, errText);
        return;
      }

      const data = await response.json();
      console.log("[TransferRequests] Fetched", (data.requests || []).length, "requests");
      setRequests(data.requests || []);
    } catch (err) {
      console.error("[TransferRequests] Unexpected error:", err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleAction = async (requestId: string, action: "approve" | "reject") => {
    // Edge function uses "accept"/"reject" — map "approve" -> "accept"
    const edgeAction: "accept" | "reject" = action === "approve" ? "accept" : "reject";
    Alert.alert(
      action === "approve" ? t('transferAccepted') : t('transferRejected'),
      action === "approve" ? t('transferAccepted') : t('transferRejected'),
      [
        { text: t('cancel'), style: "cancel" },
        {
          text: action === "approve" ? t('accept') : t('refuse'),
          style: action === "approve" ? "default" : "destructive",
          onPress: async () => {
            console.log(`[TransferRequests] User pressed: ${action} request`, requestId);
            setActionLoading(requestId);
            try {
              console.log(`[TransferRequests] Invoking respond-vehicle-transfer: action=${edgeAction}, transferRequestId=${requestId}`);
              const { data, error } = await supabase.functions.invoke("respond-vehicle-transfer", {
                body: { transferRequestId: requestId, action: edgeAction },
              });

              if (error) {
                console.error("[TransferRequests] respond-vehicle-transfer error:", error);
                throw new Error(error.message || t('error'));
              }

              if (data?.error) {
                console.error("[TransferRequests] respond-vehicle-transfer returned error:", data.error);
                throw new Error(data.error);
              }

              console.log(`[TransferRequests] Action ${edgeAction} succeeded for`, requestId, data);
              await fetchRequests(true);
            } catch (err: any) {
              Alert.alert(t('error'), err.message || t('error'));
            } finally {
              setActionLoading(null);
            }
          },
        },
      ]
    );
  };

  const incomingRequests = requests.filter((r) => r.current_owner_id === currentUserId);
  const outgoingRequests = requests.filter((r) => r.requester_id === currentUserId);
  const pendingIncomingCount = incomingRequests.filter((r) => r.status === "pending").length;
  const displayedRequests = activeTab === "incoming" ? incomingRequests : outgoingRequests;

  const renderItem = ({ item }: { item: TransferRequest }) => {
    const isOwner = item.current_owner_id === currentUserId;
    const statusCfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
    const vehicleLabel =
      [item.vehicle?.brand, item.vehicle?.model, item.vehicle?.year]
        .filter(Boolean)
        .join(" ") || t('noResults');

    return (
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {/* Header row */}
        <View style={styles.cardHeader}>
          <View style={styles.vehicleInfo}>
            <IconSymbol
              ios_icon_name="car.fill"
              android_material_icon_name="directions-car"
              size={20}
              color="#007AFF"
            />
            <Text style={[styles.vehicleLabel, { color: colors.text }]} numberOfLines={1}>
              {vehicleLabel}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusCfg.bg }]}>
            <Text style={[styles.statusText, { color: statusCfg.color }]}>
              {t(statusCfg.labelKey as Parameters<typeof t>[0])}
            </Text>
          </View>
        </View>

        {/* VIN */}
        {item.vehicle?.vin ? (
          <Text style={[styles.vinText, { color: colors.text + "80" }]}>
            VIN: {item.vehicle.vin}
          </Text>
        ) : null}

        {/* Message */}
        {item.message ? (
          <View style={[styles.messageBox, { backgroundColor: colors.background }]}>
            <Text style={[styles.messageLabel, { color: colors.text + "60" }]}>{t('transferVehicle')} :</Text>
            <Text style={[styles.messageText, { color: colors.text }]}>{item.message}</Text>
          </View>
        ) : null}

        {/* Date */}
        <Text style={[styles.dateText, { color: colors.text + "50" }]}>
          {new Date(item.created_at).toLocaleDateString(language, {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })}
        </Text>

        {/* Actions — only owner can act on pending incoming requests */}
        {isOwner && item.status === "pending" && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionButton, styles.rejectButton]}
              onPress={() => handleAction(item.id, "reject")}
              disabled={actionLoading === item.id}
            >
              {actionLoading === item.id ? (
                <ActivityIndicator size="small" color="#FF3B30" />
              ) : (
                <>
                  <IconSymbol
                    ios_icon_name="xmark"
                    android_material_icon_name="close"
                    size={16}
                    color="#FF3B30"
                  />
                  <Text style={styles.rejectButtonText}>{t('refuse')}</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.approveButton]}
              onPress={() => handleAction(item.id, "approve")}
              disabled={actionLoading === item.id}
            >
              {actionLoading === item.id ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <IconSymbol
                    ios_icon_name="checkmark"
                    android_material_icon_name="check"
                    size={16}
                    color="#fff"
                  />
                  <Text style={styles.approveButtonText}>{t('accept')}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const emptyLabel =
    activeTab === "incoming"
      ? t('noTransferRequests')
      : t('noTransferRequests');
  const emptySubtitle =
    activeTab === "incoming"
      ? t('transferRequests')
      : t('transferRequests');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            console.log("[TransferRequests] User pressed: back");
            router.back();
          }}
        >
          <IconSymbol
            ios_icon_name="chevron.left"
            android_material_icon_name="arrow-back"
            size={24}
            color={colors.text}
          />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {t('transferRequests')}
        </Text>
        <View style={styles.backButton} />
      </View>

      {/* Tab switcher */}
      <View style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "incoming" && styles.tabActive]}
          onPress={() => {
            console.log("[TransferRequests] User pressed: tab incoming");
            setActiveTab("incoming");
          }}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === "incoming" ? "#007AFF" : colors.text + "80" },
            ]}
          >
            {t('incomingTransfers')}
          </Text>
          {pendingIncomingCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingIncomingCount}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "outgoing" && styles.tabActive]}
          onPress={() => {
            console.log("[TransferRequests] User pressed: tab outgoing");
            setActiveTab("outgoing");
          }}
        >
          <Text
            style={[
              styles.tabText,
              { color: activeTab === "outgoing" ? "#007AFF" : colors.text + "80" },
            ]}
          >
            {t('outgoingTransfers')}
          </Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : displayedRequests.length === 0 ? (
        <View style={styles.centered}>
          <IconSymbol
            ios_icon_name="arrow.left.arrow.right.circle"
            android_material_icon_name="swap-horiz"
            size={64}
            color={colors.text + "30"}
          />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {emptyLabel}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.text + "60" }]}>
            {emptySubtitle}
          </Text>
        </View>
      ) : (
        <FlatList
          data={displayedRequests}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                console.log("[TransferRequests] User pulled to refresh");
                setIsRefreshing(true);
                fetchRequests(true);
              }}
              tintColor="#007AFF"
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: { width: 40 },
  headerTitle: { fontSize: 17, fontWeight: "600" },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 6,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: "#007AFF",
  },
  tabText: {
    fontSize: 15,
    fontWeight: "600",
  },
  badge: {
    backgroundColor: "#FF3B30",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  emptyTitle: { fontSize: 18, fontWeight: "600", textAlign: "center" },
  emptySubtitle: { fontSize: 14, textAlign: "center", lineHeight: 20 },
  list: { padding: 16, gap: 12 },
  card: {
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  vehicleInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  vehicleLabel: { fontSize: 15, fontWeight: "600", flex: 1 },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: { fontSize: 12, fontWeight: "600" },
  vinText: { fontSize: 13, fontFamily: "monospace" },
  messageBox: {
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  messageLabel: { fontSize: 11, fontWeight: "500" },
  messageText: { fontSize: 13, lineHeight: 18 },
  dateText: { fontSize: 12 },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  rejectButton: {
    borderWidth: 1.5,
    borderColor: "#FF3B30",
  },
  rejectButtonText: { color: "#FF3B30", fontWeight: "600", fontSize: 14 },
  approveButton: { backgroundColor: "#007AFF" },
  approveButtonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
});
