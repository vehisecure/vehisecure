
import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";

const MAINTENANCE_URL =
  "https://vidgdwhshnqwgwuqhhmh.supabase.co/functions/v1/settings-maintenance";

export default function AdminMaintenanceScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { t } = useLanguage();

  const [active, setActive] = useState(false);
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(new Date(Date.now() + 3600000));
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isNotifying, setIsNotifying] = useState(false);

  // DateTimePicker visibility
  const [showStartDate, setShowStartDate] = useState(false);
  const [showStartTime, setShowStartTime] = useState(false);
  const [showEndDate, setShowEndDate] = useState(false);
  const [showEndTime, setShowEndTime] = useState(false);

  const fetchSettings = useCallback(async () => {
    console.log("[AdminMaintenance] Fetching maintenance settings");
    setIsLoading(true);
    try {
      const response = await fetch(MAINTENANCE_URL);
      if (!response.ok) {
        const text = await response.text();
        console.error("[AdminMaintenance] Fetch error:", response.status, text);
        return;
      }
      const data = await response.json();
      console.log("[AdminMaintenance] Settings loaded:", data);
      setActive(!!data.active);
      if (data.start) setStartDate(new Date(data.start));
      if (data.end) setEndDate(new Date(data.end));
      if (data.message) setMessage(data.message);
    } catch (err) {
      console.error("[AdminMaintenance] Exception fetching settings:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const getToken = async (): Promise<string | null> => {
    let token = session?.access_token;
    if (!token) {
      const { data } = await supabase.auth.getSession();
      token = data?.session?.access_token;
    }
    return token || null;
  };

  const handleSave = async () => {
    console.log("[AdminMaintenance] User pressed: Sauvegarder", {
      active,
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      message,
    });
    const token = await getToken();
    if (!token) {
      Alert.alert(t("error"), t("permissionDenied"));
      return;
    }
    setIsSaving(true);
    try {
      const body = {
        active,
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        message: message.trim() || null,
      };
      console.log("[AdminMaintenance] PUT maintenance settings:", body);
      const response = await fetch(MAINTENANCE_URL, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const text = await response.text();
        console.error("[AdminMaintenance] Save error:", response.status, text);
        Alert.alert(t("error"), `${response.status}: ${text}`);
        return;
      }
      const result = await response.json();
      console.log("[AdminMaintenance] Settings saved successfully:", result);
      Alert.alert(t("success"), t("admin_maintenance_save"));
    } catch (err: any) {
      console.error("[AdminMaintenance] Exception saving settings:", err);
      Alert.alert(t("error"), err?.message || t("error"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleNotifyUsers = async () => {
    console.log("[AdminMaintenance] User pressed: Notifier les utilisateurs");
    Alert.alert(
      t("admin_maintenance_notify"),
      t("admin_maintenance_notify"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("confirm"),
          onPress: async () => {
            console.log("[AdminMaintenance] User confirmed: send maintenance push to all users");
            setIsNotifying(true);
            try {
              const { data, error } = await supabase.functions.invoke(
                "send-push-notification",
                {
                  body: {
                    sendToAll: true,
                    title: t("maintenance_title"),
                    message: message.trim() || t("maintenance_message"),
                    data: { type: "maintenance" },
                  },
                }
              );
              if (error) {
                console.error("[AdminMaintenance] Push notification error:", error);
                Alert.alert(t("error"), error.message || t("error"));
              } else {
                console.log("[AdminMaintenance] Push notification sent:", data);
                Alert.alert(t("success"), t("admin_maintenance_notify"));
              }
            } catch (err: any) {
              console.error("[AdminMaintenance] Exception sending push:", err);
              Alert.alert(t("error"), err?.message || t("error"));
            } finally {
              setIsNotifying(false);
            }
          },
        },
      ]
    );
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      </SafeAreaView>
    );
  }

  const startFormatted = formatDate(startDate);
  const endFormatted = formatDate(endDate);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>

        {/* Active toggle */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                {t("admin_maintenance_active")}
              </Text>
              <Text style={[styles.rowSubtitle, { color: colors.text + "60" }]}>
                {active ? "ON" : "OFF"}
              </Text>
            </View>
            <Switch
              value={active}
              onValueChange={(val) => {
                console.log("[AdminMaintenance] User toggled maintenance active:", val);
                setActive(val);
              }}
              trackColor={{ false: "#767577", true: "#007AFF" }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Schedule section */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {t("admin_maintenance_schedule")}
        </Text>

        {/* Start date/time */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.fieldLabel, { color: colors.text + "80" }]}>
            {t("maintenance_start")}
          </Text>
          <Text style={[styles.dateDisplay, { color: colors.text }]}>
            {startFormatted}
          </Text>
          <View style={styles.dateButtons}>
            <TouchableOpacity
              style={[styles.dateButton, { backgroundColor: "#007AFF20" }]}
              onPress={() => {
                console.log("[AdminMaintenance] User pressed: change start date");
                setShowStartDate(true);
              }}
            >
              <Text style={styles.dateButtonText}>
                {t("maintenance_start")} — {t("maintenanceDateLabel")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dateButton, { backgroundColor: "#007AFF20" }]}
              onPress={() => {
                console.log("[AdminMaintenance] User pressed: change start time");
                setShowStartTime(true);
              }}
            >
              <Text style={styles.dateButtonText}>
                {t("maintenance_start")} — {t("maintenanceTimeLabel")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* End date/time */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.fieldLabel, { color: colors.text + "80" }]}>
            {t("maintenance_end")}
          </Text>
          <Text style={[styles.dateDisplay, { color: colors.text }]}>
            {endFormatted}
          </Text>
          <View style={styles.dateButtons}>
            <TouchableOpacity
              style={[styles.dateButton, { backgroundColor: "#34C75920" }]}
              onPress={() => {
                console.log("[AdminMaintenance] User pressed: change end date");
                setShowEndDate(true);
              }}
            >
              <Text style={[styles.dateButtonText, { color: "#34C759" }]}>
                {t("maintenance_end")} — {t("maintenanceDateLabel")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dateButton, { backgroundColor: "#34C75920" }]}
              onPress={() => {
                console.log("[AdminMaintenance] User pressed: change end time");
                setShowEndTime(true);
              }}
            >
              <Text style={[styles.dateButtonText, { color: "#34C759" }]}>
                {t("maintenance_end")} — {t("maintenanceTimeLabel")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Message */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {t("maintenance_message")}
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <TextInput
            style={[styles.messageInput, { color: colors.text, borderColor: colors.text + "20" }]}
            placeholder={t("maintenance_message")}
            placeholderTextColor={colors.text + "50"}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>
              {t("admin_maintenance_save")}
            </Text>
          )}
        </TouchableOpacity>

        {/* Notify button */}
        <TouchableOpacity
          style={[styles.notifyButton, isNotifying && styles.buttonDisabled]}
          onPress={handleNotifyUsers}
          disabled={isNotifying}
        >
          {isNotifying ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.notifyButtonText}>
              {t("admin_maintenance_notify")}
            </Text>
          )}
        </TouchableOpacity>

      </ScrollView>

      {/* DateTimePickers */}
      {showStartDate && (
        <DateTimePicker
          value={startDate}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_, date) => {
            setShowStartDate(false);
            if (date) {
              console.log("[AdminMaintenance] Start date changed:", date.toISOString());
              const updated = new Date(startDate);
              updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
              setStartDate(updated);
            }
          }}
        />
      )}
      {showStartTime && (
        <DateTimePicker
          value={startDate}
          mode="time"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_, date) => {
            setShowStartTime(false);
            if (date) {
              console.log("[AdminMaintenance] Start time changed:", date.toISOString());
              const updated = new Date(startDate);
              updated.setHours(date.getHours(), date.getMinutes());
              setStartDate(updated);
            }
          }}
        />
      )}
      {showEndDate && (
        <DateTimePicker
          value={endDate}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_, date) => {
            setShowEndDate(false);
            if (date) {
              console.log("[AdminMaintenance] End date changed:", date.toISOString());
              const updated = new Date(endDate);
              updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
              setEndDate(updated);
            }
          }}
        />
      )}
      {showEndTime && (
        <DateTimePicker
          value={endDate}
          mode="time"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_, date) => {
            setShowEndTime(false);
            if (date) {
              console.log("[AdminMaintenance] End time changed:", date.toISOString());
              const updated = new Date(endDate);
              updated.setHours(date.getHours(), date.getMinutes());
              setEndDate(updated);
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 40 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
    marginTop: 8,
  },
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLeft: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSubtitle: { fontSize: 13, marginTop: 2 },
  fieldLabel: { fontSize: 13, fontWeight: "500", marginBottom: 6 },
  dateDisplay: { fontSize: 16, fontWeight: "600", marginBottom: 12 },
  dateButtons: { flexDirection: "row", gap: 8 },
  dateButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  dateButtonText: { fontSize: 13, fontWeight: "600", color: "#007AFF" },
  messageInput: {
    fontSize: 15,
    minHeight: 100,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  saveButton: {
    backgroundColor: "#007AFF",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  saveButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  notifyButton: {
    backgroundColor: "#FF9500",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  notifyButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  buttonDisabled: { opacity: 0.6 },
});
