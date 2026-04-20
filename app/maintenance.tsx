
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "@/contexts/LanguageContext";

const MAINTENANCE_URL =
  "https://vidgdwhshnqwgwuqhhmh.supabase.co/functions/v1/settings-maintenance";

interface MaintenanceSettings {
  active: boolean;
  start: string | null;
  end: string | null;
  message: string | null;
}

export default function MaintenanceScreen() {
  const { t } = useLanguage();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";

  const bgColor = isDark ? "#000000" : "#FFFFFF";
  const textColor = isDark ? "#FFFFFF" : "#000000";
  const subTextColor = isDark ? "#9CA3AF" : "#6B7280";
  const cardColor = isDark ? "#1C1C1E" : "#F3F4F6";
  const borderColor = isDark ? "#2C2C2E" : "#E5E7EB";

  const [settings, setSettings] = useState<MaintenanceSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchMaintenance() {
      console.log("[Maintenance] Fetching maintenance settings");
      try {
        const response = await fetch(MAINTENANCE_URL);
        if (!response.ok) {
          const text = await response.text();
          console.error("[Maintenance] Fetch error:", response.status, text);
          setLoading(false);
          return;
        }
        const data = await response.json();
        console.log("[Maintenance] Settings loaded:", data);
        setSettings(data);
      } catch (err) {
        console.error("[Maintenance] Exception fetching settings:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchMaintenance();
  }, []);

  const formatDate = (iso: string | null | undefined): string => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const maintenanceMessage =
    settings?.message || t("maintenance_message");
  const startFormatted = formatDate(settings?.start);
  const endFormatted = formatDate(settings?.end);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color="#007AFF" />
        ) : (
          <>
            <Text style={styles.icon}>🔧</Text>

            <Text style={[styles.title, { color: textColor }]}>
              {t("maintenance_title")}
            </Text>

            <Text style={[styles.message, { color: subTextColor }]}>
              {maintenanceMessage}
            </Text>

            {(startFormatted || endFormatted) && (
              <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
                {startFormatted ? (
                  <View style={styles.row}>
                    <Text style={[styles.rowLabel, { color: subTextColor }]}>
                      {t("maintenance_start")}
                    </Text>
                    <Text style={[styles.rowValue, { color: textColor }]}>
                      {startFormatted}
                    </Text>
                  </View>
                ) : null}

                {startFormatted && endFormatted ? (
                  <View style={[styles.divider, { backgroundColor: borderColor }]} />
                ) : null}

                {endFormatted ? (
                  <View style={styles.row}>
                    <Text style={[styles.rowLabel, { color: subTextColor }]}>
                      {t("maintenance_end")}
                    </Text>
                    <Text style={[styles.rowValue, { color: textColor }]}>
                      {endFormatted}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}

            <Text style={[styles.backSoon, { color: subTextColor }]}>
              {t("maintenance_back_soon")}
            </Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  icon: {
    fontSize: 72,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 16,
  },
  message: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    marginBottom: 32,
  },
  card: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    marginBottom: 32,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  rowValue: {
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "right",
    marginLeft: 12,
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  backSoon: {
    fontSize: 14,
    textAlign: "center",
    fontStyle: "italic",
  },
});
