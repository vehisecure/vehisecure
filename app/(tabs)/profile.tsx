
import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { IconSymbol } from "@/components/IconSymbol";
import { useLanguage, LANGUAGES } from "@/contexts/LanguageContext";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import type { Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useTheme } from "@react-navigation/native";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Platform,
  Linking,
} from "react-native";
import Constants from "expo-constants";

async function fetchFinderLocation(vehicleId: string): Promise<{ finder_latitude: number | null; finder_longitude: number | null } | null> {
  const { data, error } = await supabase
    .from('found_vehicle_reports')
    .select('finder_latitude, finder_longitude')
    .eq('vehicle_id', vehicleId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  const report = data[0];
  if (report.finder_latitude == null || report.finder_longitude == null) return null;
  return report;
}

async function clearFoundVehicleReports(vehicleId: string): Promise<void> {
  console.log('[Profile] Clearing found_vehicle_reports for vehicle:', vehicleId);
  const { error } = await supabase
    .from('found_vehicle_reports')
    .delete()
    .eq('vehicle_id', vehicleId);
  if (error) {
    console.error('[Profile] Error clearing found_vehicle_reports:', error);
  }
}

type Vehicle = Tables<"vehicles">;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    opacity: 0.7,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  card: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  vehicleCard: {
    flexDirection: "row",
    alignItems: "center",
  },
  vehicleIcon: {
    marginRight: 12,
  },
  vehicleInfo: {
    flex: 1,
  },
  vehiclePlate: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  vehicleType: {
    fontSize: 14,
    opacity: 0.7,
  },
  vehicleActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 2,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
  addButton: {
    backgroundColor: "#007AFF",
  },
  adminButton: {
    backgroundColor: "#FF9500",
  },
  diagnosticButton: {
    backgroundColor: "#5856D6",
  },
  dangerButton: {
    backgroundColor: "#FF3B30",
  },
  emptyState: {
    alignItems: "center",
    padding: 32,
  },
  emptyText: {
    fontSize: 16,
    opacity: 0.7,
    textAlign: "center",
    marginTop: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "80%",
    borderRadius: 12,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 16,
    textAlign: "center",
  },
  modalText: {
    fontSize: 16,
    marginBottom: 24,
    textAlign: "center",
  },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  modalButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    marginHorizontal: 6,
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
  },
  languageButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  languageButtonContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  languageButtonText: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
  legalButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  legalButtonContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  legalButtonText: {
    fontSize: 16,
    marginLeft: 8,
  },
  finderLocationButton: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
    backgroundColor: "#007AFF15",
    borderRadius: 8,
    alignSelf: "flex-start" as const,
  },
  finderLocationButtonText: {
    color: "#007AFF",
    fontSize: 13,
    fontWeight: "600" as const,
  },
});

const profileVersionStyle = {
  fontSize: 12,
  color: '#9CA3AF',
  textAlign: 'center' as const,
  marginBottom: 16,
  marginTop: 8,
};

export default function ProfileScreen() {
  const { colors } = useTheme();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingFoundId, setMarkingFoundId] = useState<string | null>(null);
  const [vehiclesWithFoundReports, setVehiclesWithFoundReports] = useState<Set<string>>(new Set());
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const loadVehicles = useCallback(async () => {
    if (!user?.id) {
      console.log("[Profile] No user ID, skipping vehicle load");
      return;
    }

    try {
      const { data, error } = await supabase
        .from("vehicles")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[Profile] Error loading vehicles:", error);
        throw error;
      }

      const vehicleList = data || [];
      setVehicles(vehicleList);

      // Fetch which stolen vehicles have a pending found report (fresh data, no stale cache)
      const stolenIds = vehicleList.filter((v) => v.status === 'stolen').map((v) => v.id);
      if (stolenIds.length > 0) {
        const { data: reports } = await supabase
          .from('found_vehicle_reports')
          .select('vehicle_id')
          .in('vehicle_id', stolenIds)
          .not('finder_latitude', 'is', null)
          .not('finder_longitude', 'is', null);
        const withReports = new Set<string>((reports || []).map((r: { vehicle_id: string }) => r.vehicle_id));
        setVehiclesWithFoundReports(withReports);
      } else {
        setVehiclesWithFoundReports(new Set());
      }
    } catch (error) {
      console.error("[Profile] Exception loading vehicles:", error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  // Auto-refresh every second (invisible to user)
  useEffect(() => {
    console.log("[Profile] Setting up auto-refresh every 1 second");
    const intervalId = setInterval(() => {
      if (user?.id) {
        loadVehicles();
      }
    }, 1000);

    return () => {
      console.log("[Profile] Cleaning up auto-refresh interval");
      clearInterval(intervalId);
    };
  }, [user?.id, loadVehicles]);

  useFocusEffect(
    useCallback(() => {
      loadVehicles();
    }, [loadVehicles])
  );

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles]);

  const handleSignOut = async () => {
    console.log("[Profile] User tapped Sign Out button");
    setShowSignOutModal(true);
  };

  const confirmSignOut = async () => {
    console.log("[Profile] User confirmed sign out");
    setShowSignOutModal(false);
    try {
      await signOut();
      console.log("[Profile] Sign out successful");
      router.replace("/auth");
    } catch (error) {
      console.error("[Profile] Error signing out:", error);
    }
  };

  const getVehicleIcon = (type: string) => {
    const iconMap: Record<string, { ios: string; android: string }> = {
      car: { ios: "car.fill", android: "directions-car" },
      motorcycle: { ios: "bicycle", android: "motorcycle" },
      truck: { ios: "truck.box.fill", android: "local-shipping" },
      bus: { ios: "bus.fill", android: "directions-bus" },
      electric_scooter: { ios: "scooter", android: "electric-scooter" },
      electric_bike: { ios: "bicycle", android: "electric-bike" },
    };

    const icon = iconMap[type] || iconMap.car;
    return icon;
  };

  const getStatusColor = (vehicle: Vehicle) => {
    const isValidated = vehicle.is_registration_validated;
    
    if (isValidated) {
      return "#34C759";
    }
    
    return "#FF9500";
  };

  const getStatusText = (vehicle: Vehicle) => {
    const isValidated = vehicle.is_registration_validated;
    
    if (isValidated) {
      return t('approved');
    }
    
    return t('pending');
  };

  const handleChangePassword = () => {
    console.log("[Profile] User tapped Change Password button");
    setShowPasswordModal(true);
  };

  const confirmChangePassword = async () => {
    console.log("[Profile] User confirmed password change");

    if (newPassword !== confirmPassword) {
      console.log("[Profile] Passwords do not match");
      Alert.alert(t('error'), t('passwordMismatch'));
      return;
    }

    if (newPassword.length < 6) {
      console.log("[Profile] Password too short");
      Alert.alert(t('error'), t('passwordTooShortProfile'));
      return;
    }

    setShowPasswordModal(false);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        console.error("[Profile] Error changing password:", error);
        throw error;
      }

      console.log("[Profile] Password changed successfully");
      Alert.alert(t('success'), t('passwordChanged'));
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      console.error("[Profile] Exception changing password:", error);
      Alert.alert(t('error'), t('errorChangingPassword'));
    }
  };

  const handleChangeEmail = () => {
    console.log("[Profile] User tapped Change Email button");
    setNewEmail(user?.email || "");
    setShowEmailModal(true);
  };

  const confirmChangeEmail = async () => {
    console.log("[Profile] User confirmed email change");

    if (!newEmail || !newEmail.includes("@")) {
      console.log("[Profile] Invalid email");
      Alert.alert(t('error'), t('invalidEmailProfile'));
      return;
    }

    setShowEmailModal(false);

    try {
      const { error } = await supabase.auth.updateUser({
        email: newEmail,
      });

      if (error) {
        console.error("[Profile] Error changing email:", error);
        throw error;
      }

      console.log("[Profile] Email changed successfully");
      Alert.alert(t('success'), t('emailChanged'));
      setNewEmail("");
    } catch (error) {
      console.error("[Profile] Exception changing email:", error);
      Alert.alert(t('error'), t('errorChangingEmail'));
    }
  };

  const handleChangePhone = () => {
    console.log("[Profile] User tapped Change Phone button");
    setNewPhone(user?.phone || "");
    setShowPhoneModal(true);
  };

  const confirmChangePhone = async () => {
    console.log("[Profile] User confirmed phone change");

    if (!newPhone) {
      console.log("[Profile] Invalid phone");
      Alert.alert(t('error'), t('invalidPhoneProfile'));
      return;
    }

    setShowPhoneModal(false);

    try {
      const { error } = await supabase
        .from("users")
        .update({ phone: newPhone })
        .eq("id", user?.id);

      if (error) {
        console.error("[Profile] Error changing phone:", error);
        throw error;
      }

      console.log("[Profile] Phone changed successfully");
      Alert.alert(t('success'), t('phoneChanged'));
      setNewPhone("");
    } catch (error) {
      console.error("[Profile] Exception changing phone:", error);
      Alert.alert(t('error'), t('errorChangingPhone'));
    }
  };

  const handleDeleteAccount = () => {
    console.log("[Profile] User tapped Delete Account button");
    setShowDeleteModal(true);
  };

  const confirmDeleteAccount = async () => {
    console.log("[Profile] User confirmed account deletion");
    setShowDeleteModal(false);

    try {
      if (!user?.id) return;

      const { error } = await supabase.from("users").delete().eq("id", user.id);

      if (error) {
        console.error("[Profile] Error deleting account:", error);
        throw error;
      }

      console.log("[Profile] Account deleted successfully");
      await signOut();
      router.replace("/auth");
    } catch (error) {
      console.error("[Profile] Exception deleting account:", error);
      Alert.alert(t('error'), t('errorDeletingAccount'));
    }
  };

  const handleMarkAsFound = async (vehicle: Vehicle) => {
    console.log('[Profile] User tapped Signaler comme retrouvé for vehicle:', vehicle.id);
    Alert.alert(
      t('markFoundConfirmTitle'),
      t('markFoundConfirmMessage'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('markFound'),
          style: 'default',
          onPress: async () => {
            console.log('[Profile] User confirmed mark as found for vehicle:', vehicle.id);
            setMarkingFoundId(vehicle.id);
            try {
              // Update vehicle status to found
              const { error: vehicleError } = await supabase
                .from('vehicles')
                .update({ status: 'found' })
                .eq('id', vehicle.id);
              if (vehicleError) {
                console.error('[Profile] Error updating vehicle status to found:', vehicleError);
                Alert.alert(t('error'), t('retry'));
                return;
              }
              // Resolve active theft report
              const { data: activeReport } = await supabase
                .from('theft_reports')
                .select('id')
                .eq('vehicle_id', vehicle.id)
                .is('resolved_at', null)
                .maybeSingle();
              if (activeReport?.id) {
                await supabase
                  .from('theft_reports')
                  .update({ resolved_at: new Date().toISOString(), found_by_user_id: user?.id })
                  .eq('id', activeReport.id);
              }
              // Clear found_vehicle_reports so map is blank
              await clearFoundVehicleReports(vehicle.id);
              console.log('[Profile] Vehicle marked as found and reports cleared for vehicle:', vehicle.id);
              Alert.alert(t('success'), t('vehicleMarkedFoundSuccess'));
              loadVehicles();
            } catch (err: any) {
              console.error('[Profile] Exception marking vehicle as found:', err?.message || err);
              Alert.alert(t('error'), t('retry'));
            } finally {
              setMarkingFoundId(null);
            }
          },
        },
      ]
    );
  };

  const handleOpenTerms = () => {
    console.log("[Profile] User tapped Terms of Service");
    router.push("/terms");
  };

  const handleOpenPrivacy = () => {
    console.log("[Profile] User tapped Privacy Policy");
    router.push("/privacy");
  };

  const handleOpenAdmin = () => {
    console.log("[Profile] User tapped Administration button");
    router.push("/admin");
  };

  const handleOpenFirebaseDiagnostic = () => {
    console.log("[Profile] User tapped Firebase Diagnostic button");
    router.push("/firebase-diagnostic");
  };

  const handleOpenDiscord = () => {
    console.log("[Profile] User tapped Discord link");
    Linking.openURL("https://discord.gg/uEaJCPg4Ph");
  };

  const handleOpenTikTok = () => {
    console.log("[Profile] User tapped TikTok link");
    Linking.openURL("https://www.tiktok.com/@vehisecure0");
  };

  const emailDisplay = user?.email || "";
  const nameDisplay = user?.name || "";
  const phoneDisplay = user?.phone || t('notProvided');
  const userRole = user?.role || "member";
  const isAdmin = userRole === "admin" || userRole === "moderator";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScrollView style={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>{t('profile')}</Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {nameDisplay}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {emailDisplay}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {phoneDisplay}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {t('myVehiclesSection')}
          </Text>

          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : vehicles.length === 0 ? (
            <View style={styles.emptyState}>
              <IconSymbol
                ios_icon_name="car.fill"
                android_material_icon_name="directions-car"
                size={48}
                color={colors.text}
              />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {t('noVehiclesRegistered')}
              </Text>
            </View>
          ) : (
            vehicles.map((vehicle) => {
              const icon = getVehicleIcon(vehicle.type);
              const statusColor = getStatusColor(vehicle);
              const statusTextValue = getStatusText(vehicle);
              
              return (
                <TouchableOpacity
                  key={vehicle.id}
                  style={[styles.card, { backgroundColor: colors.card }]}
                  onPress={() => router.push(`/vehicle-detail?id=${vehicle.id}`)}
                >
                  <View style={styles.vehicleCard}>
                    <View style={styles.vehicleIcon}>
                      <IconSymbol
                        ios_icon_name={icon.ios}
                        android_material_icon_name={icon.android}
                        size={32}
                        color={colors.text}
                      />
                    </View>
                    <View style={styles.vehicleInfo}>
                      <Text style={[styles.vehiclePlate, { color: colors.text }]}>
                        {vehicle.license_plate}
                      </Text>
                      <Text style={[styles.vehicleType, { color: colors.text }]}>
                        {vehicle.type}
                      </Text>
                    </View>
                    <View style={styles.vehicleActions}>
                      <View style={[styles.statusBadge, { borderColor: statusColor }]}>
                        <Text style={[styles.statusText, { color: statusColor }]}>
                          {statusTextValue}
                        </Text>
                      </View>
                      {vehicle.status === 'stolen' && (
                        <View style={[styles.statusBadge, { borderColor: '#FF3B30' }]}>
                          <Text style={[styles.statusText, { color: '#FF3B30' }]}>
                            {t('stolen')}
                          </Text>
                        </View>
                      )}
                      <IconSymbol
                        ios_icon_name="chevron.right"
                        android_material_icon_name="chevron-right"
                        size={20}
                        color={colors.text}
                      />
                    </View>
                  </View>
                  {vehicle.status === 'stolen' && (
                    <TouchableOpacity
                      style={[styles.finderLocationButton, { backgroundColor: '#34C75915' }]}
                      onPress={() => handleMarkAsFound(vehicle)}
                      disabled={markingFoundId === vehicle.id}
                    >
                      {markingFoundId === vehicle.id ? (
                        <ActivityIndicator size="small" color="#34C759" style={{ marginRight: 6 }} />
                      ) : (
                        <IconSymbol
                          ios_icon_name="checkmark.circle.fill"
                          android_material_icon_name="check-circle"
                          size={16}
                          color="#34C759"
                          style={{ marginRight: 6 }}
                        />
                      )}
                      <Text style={[styles.finderLocationButtonText, { color: '#34C759' }]}>
                        {t('mark_as_found')}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {vehicle.status === 'stolen' && vehiclesWithFoundReports.has(vehicle.id) && (
                    <TouchableOpacity
                      style={[styles.finderLocationButton]}
                      onPress={async () => {
                        console.log('[Profile] User tapped viewFinderLocation for vehicle:', vehicle.id);
                        const report = await fetchFinderLocation(vehicle.id);
                        if (!report || report.finder_latitude == null || report.finder_longitude == null) {
                          console.log('[Profile] No finder location available for vehicle:', vehicle.id);
                          Alert.alert(t('info'), t('noLocationAvailable'));
                          return;
                        }
                        console.log('[Profile] Navigating to found-vehicle-map with finder location:', report.finder_latitude, report.finder_longitude);
                        router.push({
                          pathname: '/found-vehicle-map',
                          params: {
                            finder_latitude: String(report.finder_latitude),
                            finder_longitude: String(report.finder_longitude),
                            licensePlate: vehicle.license_plate,
                            vehicleId: vehicle.id,
                          },
                        });
                      }}
                    >
                      <IconSymbol
                        ios_icon_name="location.fill"
                        android_material_icon_name="location-on"
                        size={16}
                        color="#007AFF"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.finderLocationButtonText}>
                        {t('viewFinderLocation')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              );
            })
          )}

          <TouchableOpacity
            style={[styles.button, styles.addButton]}
            onPress={() => {
              console.log("[Profile] User tapped Add Vehicle button");
              router.push("/add-vehicle");
            }}
          >
            <IconSymbol
              ios_icon_name="plus.circle.fill"
              android_material_icon_name="add-circle"
              size={24}
              color="#FFFFFF"
            />
            <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>
              {t('addVehicle')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.card }]}
            onPress={() => {
              console.log("[Profile] User tapped Transfer Request button");
              router.push("/transfer-requests");
            }}
          >
            <IconSymbol
              ios_icon_name="arrow.triangle.2.circlepath"
              android_material_icon_name="swap-horiz"
              size={24}
              color={colors.text}
            />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {t('transferRequest')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {t('settings')}
          </Text>

          {isAdmin && (
            <TouchableOpacity
              style={[styles.button, styles.adminButton]}
              onPress={handleOpenAdmin}
            >
              <IconSymbol
                ios_icon_name="shield.fill"
                android_material_icon_name="admin-panel-settings"
                size={24}
                color="#FFFFFF"
              />
              <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>
                {t('administration')}
              </Text>
            </TouchableOpacity>
          )}

          {userRole === "admin" && (
            <TouchableOpacity
              style={[styles.button, styles.diagnosticButton]}
              onPress={handleOpenFirebaseDiagnostic}
            >
              <IconSymbol
                ios_icon_name="wrench.and.screwdriver.fill"
                android_material_icon_name="build"
                size={24}
                color="#FFFFFF"
              />
              <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>
                {t('firebaseDiagnostic')}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.card }]}
            onPress={handleChangeEmail}
          >
            <IconSymbol
              ios_icon_name="envelope.fill"
              android_material_icon_name="email"
              size={24}
              color={colors.text}
            />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {t('changeEmail')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.card }]}
            onPress={handleChangePhone}
          >
            <IconSymbol
              ios_icon_name="phone.fill"
              android_material_icon_name="phone"
              size={24}
              color={colors.text}
            />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {t('changePhone')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.card }]}
            onPress={handleChangePassword}
          >
            <IconSymbol
              ios_icon_name="lock.fill"
              android_material_icon_name="lock"
              size={24}
              color={colors.text}
            />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {t('changePassword')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.languageButton, { borderColor: colors.border }]}
            onPress={() => {
              console.log('[Profile] User tapped language selector button');
              setShowLanguageModal(true);
            }}
          >
            <View style={styles.languageButtonContent}>
              <IconSymbol
                ios_icon_name="globe"
                android_material_icon_name="language"
                size={20}
                color={colors.text}
              />
              <Text style={[styles.languageButtonText, { color: colors.text }]}>
                {t('language')}
              </Text>
            </View>
            <Text style={{ fontSize: 18 }}>
              {LANGUAGES.find(l => l.code === language)?.flag ?? '🌐'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.legalButton, { borderColor: colors.border }]}
            onPress={handleOpenTerms}
          >
            <View style={styles.legalButtonContent}>
              <IconSymbol
                ios_icon_name="doc.text.fill"
                android_material_icon_name="description"
                size={20}
                color={colors.text}
              />
              <Text style={[styles.legalButtonText, { color: colors.text }]}>
                {t('termsOfUse')}
              </Text>
            </View>
            <IconSymbol
              ios_icon_name="chevron.right"
              android_material_icon_name="chevron-right"
              size={20}
              color={colors.text}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.legalButton, { borderColor: colors.border }]}
            onPress={handleOpenPrivacy}
          >
            <View style={styles.legalButtonContent}>
              <IconSymbol
                ios_icon_name="hand.raised.fill"
                android_material_icon_name="privacy-tip"
                size={20}
                color={colors.text}
              />
              <Text style={[styles.legalButtonText, { color: colors.text }]}>
                {t('privacyPolicy')}
              </Text>
            </View>
            <IconSymbol
              ios_icon_name="chevron.right"
              android_material_icon_name="chevron-right"
              size={20}
              color={colors.text}
            />
          </TouchableOpacity>

        </View>

        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.card }]}
            onPress={handleSignOut}
          >
            <IconSymbol
              ios_icon_name="arrow.right.square.fill"
              android_material_icon_name="logout"
              size={24}
              color={colors.text}
            />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {t('signOut')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.dangerButton]}
            onPress={handleDeleteAccount}
          >
            <IconSymbol
              ios_icon_name="trash.fill"
              android_material_icon_name="delete"
              size={24}
              color="#FFFFFF"
            />
            <Text style={[styles.buttonText, { color: "#FFFFFF" }]}>
              {t('deleteAccount')}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={profileVersionStyle}>
          {t('app_version').replace('{{version}}', Constants.expoConfig?.version ?? '0.0.0')}
        </Text>
      </ScrollView>

      <Modal
        visible={showSignOutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSignOutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('signOutConfirmTitle')}
            </Text>
            <Text style={[styles.modalText, { color: colors.text }]}>
              {t('confirmSignOut')}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => setShowSignOutModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  {t('cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: "#FF3B30" }]}
                onPress={confirmSignOut}
              >
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>
                  {t('signOut')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('deleteAccountTitle')}
            </Text>
            <Text style={[styles.modalText, { color: colors.text }]}>
              {t('confirmDeleteAccount')}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  {t('cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: "#FF3B30" }]}
                onPress={confirmDeleteAccount}
              >
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>
                  {t('delete')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showPasswordModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPasswordModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('changePassword')}
            </Text>
            <TextInput
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text },
              ]}
              placeholder={t('newPassword')}
              placeholderTextColor={colors.text + "80"}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
            />
            <TextInput
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text },
              ]}
              placeholder={t('confirmPassword')}
              placeholderTextColor={colors.text + "80"}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => {
                  setShowPasswordModal(false);
                  setNewPassword("");
                  setConfirmPassword("");
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  {t('cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: "#007AFF" }]}
                onPress={confirmChangePassword}
              >
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>
                  {t('confirm')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showEmailModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEmailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('changeEmail')}
            </Text>
            <TextInput
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text },
              ]}
              placeholder={t('newEmail')}
              placeholderTextColor={colors.text + "80"}
              value={newEmail}
              onChangeText={setNewEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => {
                  setShowEmailModal(false);
                  setNewEmail("");
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  {t('cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: "#007AFF" }]}
                onPress={confirmChangeEmail}
              >
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>
                  {t('confirm')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showPhoneModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhoneModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('changePhone')}
            </Text>
            <TextInput
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text },
              ]}
              placeholder={t('newNumber')}
              placeholderTextColor={colors.text + "80"}
              value={newPhone}
              onChangeText={setNewPhone}
              keyboardType="phone-pad"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: colors.border }]}
                onPress={() => {
                  setShowPhoneModal(false);
                  setNewPhone("");
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  {t('cancel')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: "#007AFF" }]}
                onPress={confirmChangePhone}
              >
                <Text style={[styles.modalButtonText, { color: "#FFFFFF" }]}>
                  {t('confirm')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Language picker modal */}
      <Modal
        visible={showLanguageModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, maxHeight: '75%' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('selectLanguage')}
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {LANGUAGES.map((item) => {
                const isSelected = item.code === language;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[
                      { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10, gap: 12 },
                      isSelected && { backgroundColor: '#007AFF20' },
                    ]}
                    onPress={() => {
                      console.log('[Profile] User selected language:', item.code);
                      setLanguage(item.code);
                      setShowLanguageModal(false);
                    }}
                  >
                    <Text style={{ fontSize: 24 }}>{item.flag}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[{ fontSize: 15, fontWeight: '600' }, { color: isSelected ? '#007AFF' : colors.text }]}>
                        {item.nativeName}
                      </Text>
                      <Text style={{ color: colors.text + '60', fontSize: 12, marginTop: 1 }}>{item.name}</Text>
                    </View>
                    {isSelected && <Text style={{ color: '#007AFF', fontSize: 18, fontWeight: '700' }}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.border, marginTop: 12 }]}
              onPress={() => {
                console.log('[Profile] User closed language modal');
                setShowLanguageModal(false);
              }}
            >
              <Text style={[styles.modalButtonText, { color: colors.text }]}>
                {t('cancel')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}
