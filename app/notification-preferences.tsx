/**
 * Notification Preferences Screen
 *
 * Shows push notification permission status and allows the user
 * to enable or manage notifications.
 */

import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  Linking,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useNotifications } from "@/contexts/NotificationContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function NotificationPreferencesScreen() {
  const router = useRouter();
  const { hasPermission, permissionDenied, isWeb, requestPermission } =
    useNotifications();
  const { t } = useLanguage();

  const handleEnableNotifications = async () => {
    if (permissionDenied) {
      Alert.alert(
        t("pushNotifications"),
        Platform.OS === "ios"
          ? "Pour recevoir des notifications, activez-les dans les réglages de votre appareil."
          : "Pour recevoir des notifications, activez-les dans les paramètres de votre appareil.",
        [
          { text: t("cancel"), style: "cancel" },
          {
            text: "Ouvrir les réglages",
            onPress: () => {
              if (Platform.OS === "ios") {
                Linking.openURL("app-settings:");
              } else {
                Linking.openSettings();
              }
            },
          },
        ]
      );
      return;
    }

    await requestPermission();
  };

  if (isWeb) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backButton}>← {t("back")}</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{t("pushNotifications")}</Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={styles.centeredContent}>
          <Text style={styles.webMessage}>
            Les notifications push sont disponibles dans l'application mobile.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>← {t("back")}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t("pushNotifications")}</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.section}>
          <View style={styles.permissionCard}>
            <View style={styles.permissionHeader}>
              <Text style={styles.permissionIcon}>
                {hasPermission ? "🔔" : "🔕"}
              </Text>
              <View style={styles.permissionTextContainer}>
                <Text style={styles.permissionTitle}>
                  {hasPermission
                    ? "Notifications activées"
                    : "Notifications désactivées"}
                </Text>
                <Text style={styles.permissionDescription}>
                  {hasPermission
                    ? "Vous recevrez les notifications push"
                    : "Activez les notifications pour rester informé"}
                </Text>
              </View>
            </View>
            {!hasPermission && (
              <TouchableOpacity
                style={styles.enableButton}
                onPress={handleEnableNotifications}
              >
                <Text style={styles.enableButtonText}>
                  Activer les notifications
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F2F7",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5EA",
  },
  backButton: {
    fontSize: 16,
    color: "#007AFF",
    width: 60,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
  },
  content: {
    flex: 1,
  },
  centeredContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  webMessage: {
    fontSize: 16,
    color: "#8E8E93",
    textAlign: "center",
  },
  section: {
    marginTop: 24,
    marginHorizontal: 16,
  },
  permissionCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  permissionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  permissionIcon: {
    fontSize: 32,
  },
  permissionTextContainer: {
    flex: 1,
  },
  permissionTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
  },
  permissionDescription: {
    fontSize: 14,
    color: "#8E8E93",
    marginTop: 2,
  },
  enableButton: {
    marginTop: 16,
    backgroundColor: "#007AFF",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  enableButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
