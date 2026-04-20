
import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Image,
  Dimensions,
  Platform,
} from "react-native";
import ZoomableImage from "@/components/ZoomableImage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";


type Vehicle = Tables<'vehicles'>;
type TheftReport = Tables<'theft_reports'>;

export default function VehicleDetailScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [theftReports, setTheftReports] = useState<TheftReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasFoundReport, setHasFoundReport] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [showFoundModal, setShowFoundModal] = useState(false);
  const [showVinInfoModal, setShowVinInfoModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<{
    uri: string;
    name: string;
    mimeType: string;
  } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [description, setDescription] = useState("");
  const loadVehicleData = useCallback(async () => {
    if (!id) return;

    console.log('[VehicleDetail] Loading vehicle:', id);
    setIsLoading(true);

    try {
      // Step 1: Load vehicle and theft reports in parallel
      const [vehicleResult, reportsResult] = await Promise.all([
        supabase.from('vehicles').select('*').eq('id', id).single(),
        supabase.from('theft_reports').select('*').eq('vehicle_id', id).order('reported_at', { ascending: false }),
      ]);

      if (vehicleResult.error) throw vehicleResult.error;
      setVehicle(vehicleResult.data);

      if (reportsResult.error) throw reportsResult.error;
      const reports = reportsResult.data || [];
      setTheftReports(reports);

      // Step 2: Find the active (unresolved) theft report to scope found reports
      const activeTheftReport = reports.find((r) => !r.resolved_at);

      let hasLocation = false;

      if (activeTheftReport) {
        // Only fetch found_vehicle_reports created AFTER the active theft report started
        console.log('[VehicleDetail] Scoping found reports after:', activeTheftReport.reported_at);
        const foundReportsResult = await supabase
          .from('found_vehicle_reports')
          .select('id, finder_latitude, finder_longitude')
          .eq('vehicle_id', id)
          .gt('created_at', activeTheftReport.reported_at)
          .order('created_at', { ascending: false })
          .limit(1);

        if (foundReportsResult.error) throw foundReportsResult.error;

        const foundReports = foundReportsResult.data || [];
        hasLocation = foundReports.length > 0 &&
          foundReports[0].finder_latitude != null &&
          foundReports[0].finder_longitude != null;
      } else {
        // No active theft report — no location should be shown
        console.log('[VehicleDetail] No active theft report, skipping found reports query');
      }

      setHasFoundReport(hasLocation);

      console.log('[VehicleDetail] Data loaded, hasFoundReport:', hasLocation);
    } catch (error) {
      console.error('[VehicleDetail] Error loading:', error);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadVehicleData();
  }, [loadVehicleData]);

  const handleTakeComplaintPhoto = async () => {
    console.log('[VehicleDetail] User pressed: take photo for complaint');
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      alert(t('permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets.length > 0) {
      console.log('[VehicleDetail] Complaint photo taken:', result.assets[0].uri);
      setSelectedComplaint({
        uri: result.assets[0].uri,
        name: 'plainte_photo.jpg',
        mimeType: 'image/jpeg',
      });
    }
  };

  const handlePickComplaint = async () => {
    console.log('[VehicleDetail] User pressed: Choisir un fichier for complaint');

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        console.log('[VehicleDetail] Document picker canceled');
        return;
      }

      const asset = result.assets[0];
      console.log('[VehicleDetail] Complaint selected:', asset.name);

      setSelectedComplaint({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType || 'application/octet-stream',
      });
    } catch (error) {
      console.error('[VehicleDetail] Error picking complaint:', error);
    }
  };

  const notifyFriendsOfStolenVehicle = async (vehicleId: string, licensePlate: string) => {
    try {
      console.log('[VehicleDetail] Notifying friends of stolen vehicle');

      // Get all friends who have this vehicle shared with them
      const { data: shares, error: sharesError } = await supabase
        .from('vehicle_alert_shares')
        .select('shared_with_user_id')
        .eq('vehicle_id', vehicleId)
        .eq('owner_user_id', user?.id);

      if (sharesError) {
        console.error('[VehicleDetail] Error fetching vehicle shares:', sharesError);
        return;
      }

      if (!shares || shares.length === 0) {
        console.log('[VehicleDetail] No friends have access to this vehicle');
        return;
      }

      console.log('[VehicleDetail] Found', shares.length, 'friends to notify');

      // Create notifications for each friend
      const friendNotifications = shares.map((share) => ({
        user_id: share.shared_with_user_id,
        type: 'friend_vehicle_stolen',
        title: 'Véhicule d\'un ami volé',
        message: `Le véhicule ${licensePlate} de votre ami a été signalé volé.`,
        metadata: {
          vehicle_id: vehicleId,
          license_plate: licensePlate,
          owner_user_id: user?.id,
        },
        related_entity_id: vehicleId,
        related_entity_type: 'vehicle',
      }));

      const { error: friendNotifError } = await supabase
        .from('notifications')
        .insert(friendNotifications);

      if (friendNotifError) {
        console.error('[VehicleDetail] Error creating friend notifications:', friendNotifError);
      } else {
        console.log('[VehicleDetail] Friend notifications created successfully');
      }

      // Send push notifications to friends via Edge Function
      const friendUserIds = shares.map((s) => s.shared_with_user_id);
      
      console.log('[VehicleDetail] Sending push notifications to friends via Edge Function');
      
      const { data: pushResult, error: pushError } = await supabase.functions.invoke('send-push-notification', {
        body: {
          userIds: friendUserIds,
          title: 'Véhicule d\'un ami volé !',
          message: `Le véhicule ${licensePlate} de votre ami a été signalé volé.`,
          data: {
            type: 'friend_vehicle_stolen',
            vehicleId: vehicleId,
            ownerId: user?.id,
            licensePlate: licensePlate,
          },
        },
      });

      if (pushError) {
        console.error('[VehicleDetail] Error sending push notifications:', pushError);
      } else {
        console.log('[VehicleDetail] Push notifications sent:', pushResult);
      }
    } catch (error) {
      console.error('[VehicleDetail] Error notifying friends of stolen vehicle:', error);
    }
  };

  const notifyFriendsOfFoundVehicle = async (vehicleId: string, licensePlate: string) => {
    try {
      console.log('[VehicleDetail] Notifying friends of found vehicle');

      // Get all friends who have this vehicle shared with them
      const { data: shares, error: sharesError } = await supabase
        .from('vehicle_alert_shares')
        .select('shared_with_user_id')
        .eq('vehicle_id', vehicleId)
        .eq('owner_user_id', user?.id);

      if (sharesError) {
        console.error('[VehicleDetail] Error fetching vehicle shares:', sharesError);
        return;
      }

      if (!shares || shares.length === 0) {
        console.log('[VehicleDetail] No friends have access to this vehicle');
        return;
      }

      console.log('[VehicleDetail] Found', shares.length, 'friends to notify');

      // Create notifications for each friend
      const friendNotifications = shares.map((share) => ({
        user_id: share.shared_with_user_id,
        type: 'friend_vehicle_found',
        title: 'Véhicule d\'un ami retrouvé',
        message: `Le véhicule ${licensePlate} de votre ami a été retrouvé.`,
        metadata: {
          vehicle_id: vehicleId,
          license_plate: licensePlate,
          owner_user_id: user?.id,
        },
        related_entity_id: vehicleId,
        related_entity_type: 'vehicle',
      }));

      const { error: friendNotifError } = await supabase
        .from('notifications')
        .insert(friendNotifications);

      if (friendNotifError) {
        console.error('[VehicleDetail] Error creating friend notifications:', friendNotifError);
      } else {
        console.log('[VehicleDetail] Friend notifications created successfully');
      }

      // Send push notifications to friends via Edge Function
      const friendUserIds = shares.map((s) => s.shared_with_user_id);
      
      console.log('[VehicleDetail] Sending push notifications to friends via Edge Function');
      
      const { data: pushResult, error: pushError } = await supabase.functions.invoke('send-push-notification', {
        body: {
          userIds: friendUserIds,
          title: 'Véhicule d\'un ami retrouvé !',
          message: `Le véhicule ${licensePlate} de votre ami a été retrouvé.`,
          data: {
            type: 'friend_vehicle_found',
            vehicleId: vehicleId,
            ownerId: user?.id,
            licensePlate: licensePlate,
          },
        },
      });

      if (pushError) {
        console.error('[VehicleDetail] Error sending push notifications:', pushError);
      } else {
        console.log('[VehicleDetail] Push notifications sent:', pushResult);
      }
    } catch (error) {
      console.error('[VehicleDetail] Error notifying friends of found vehicle:', error);
    }
  };

  const handleReportStolenClick = () => {
    console.log('[VehicleDetail] User clicked report stolen button');
    
    if (!vehicle) {
      console.log('[VehicleDetail] No vehicle data');
      return;
    }

    // Check if vehicle is validated
    if (!vehicle.is_registration_validated) {
      console.log('[VehicleDetail] Vehicle not validated');
      alert(t('vehicleNotValidatedAlert'));
      return;
    }

    console.log('[VehicleDetail] Opening report modal');
    setShowReportModal(true);
  };

  const handleReportStolen = async () => {
    if (!vehicle || !selectedComplaint) {
      console.log('[VehicleDetail] Missing vehicle or complaint');
      return;
    }

    console.log('[VehicleDetail] Reporting stolen with complaint');
    setIsUploading(true);

    try {
      const fileName = selectedComplaint.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `${user?.id}/${vehicle.id}/police_complaint/${Date.now()}-${fileName}`;

      console.log('[VehicleDetail] Uploading complaint to storage:', filePath);

      let uploadData;
      let uploadError;

      if (Platform.OS === 'web') {
        // For web, fetch the file as a blob
        console.log('[VehicleDetail] Web platform - fetching as blob');
        const response = await fetch(selectedComplaint.uri);
        const blob = await response.blob();

        const result = await supabase.storage
          .from('vehicle-documents')
          .upload(filePath, blob, {
            contentType: selectedComplaint.mimeType,
            upsert: false,
          });

        uploadData = result.data;
        uploadError = result.error;
      } else {
        // For native platforms, read as base64 and convert to Uint8Array
        console.log('[VehicleDetail] Native platform - reading as base64');
        const base64 = await FileSystem.readAsStringAsync(selectedComplaint.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        // Convert base64 to Uint8Array
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        const result = await supabase.storage
          .from('vehicle-documents')
          .upload(filePath, bytes, {
            contentType: selectedComplaint.mimeType,
            upsert: false,
          });

        uploadData = result.data;
        uploadError = result.error;
      }

      if (uploadError) {
        console.error('[VehicleDetail] Upload error:', uploadError);
        throw uploadError;
      }

      console.log('[VehicleDetail] Complaint uploaded successfully');

      // Create theft report with police complaint (pending validation)
      // DO NOT update vehicle status to 'stolen' yet - wait for admin validation
      const { error: reportError } = await supabase
        .from('theft_reports')
        .insert({
          vehicle_id: vehicle.id,
          reported_by_user_id: user?.id,
          reported_at: new Date().toISOString(),
          description: description || null,
          police_complaint_key: filePath,
          police_complaint_status: 'pending',
          is_validated: false,
        });

      if (reportError) throw reportError;

      console.log('[VehicleDetail] Theft report created with pending status');

      // Clear any previous found_vehicle_reports so the map is blank for this new theft
      console.log('[VehicleDetail] Clearing found_vehicle_reports for re-stolen vehicle:', vehicle.id);
      const { error: clearFoundError } = await supabase
        .from('found_vehicle_reports')
        .delete()
        .eq('vehicle_id', vehicle.id);
      if (clearFoundError) {
        console.error('[VehicleDetail] Error clearing found_vehicle_reports on re-stolen:', clearFoundError);
      }

      alert(t('reportRegisteredMessage'));

      setShowComplaintModal(false);
      setShowReportModal(false);
      setSelectedComplaint(null);
      setDescription("");
      loadVehicleData();
    } catch (error) {
      console.error('[VehicleDetail] Error reporting stolen:', error);
      alert(`${t('error')} — ${t('retry')}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleMarkFound = async (reportId: string) => {
    console.log('[VehicleDetail] Marking as found, reportId:', reportId);

    try {
      // Update vehicle status
      const { error: updateError } = await supabase
        .from('vehicles')
        .update({ status: 'found' })
        .eq('id', vehicle?.id)
        .eq('user_id', user?.id);

      if (updateError) throw updateError;

      // Update theft report
      const { error: reportError } = await supabase
        .from('theft_reports')
        .update({
          resolved_at: new Date().toISOString(),
          found_by_user_id: user?.id,
        })
        .eq('id', reportId);

      if (reportError) throw reportError;

      // Clear found_vehicle_reports so the map shows a blank state if re-stolen later
      if (vehicle?.id) {
        console.log('[VehicleDetail] Clearing found_vehicle_reports for vehicle:', vehicle.id);
        const { error: clearError } = await supabase
          .from('found_vehicle_reports')
          .delete()
          .eq('vehicle_id', vehicle.id);
        if (clearError) {
          console.error('[VehicleDetail] Error clearing found_vehicle_reports:', clearError);
        }
      }

      // Hide the found vehicle map button once owner confirms recovery
      setHasFoundReport(false);

      console.log('[VehicleDetail] Marked as found');

      // Notify friends that the vehicle has been found
      if (vehicle) {
        await notifyFriendsOfFoundVehicle(vehicle.id, vehicle.license_plate);
      }

      alert(t('vehicleMarkedFoundSuccess'));

      setShowFoundModal(false);
      loadVehicleData();
    } catch (error) {
      console.error('[VehicleDetail] Error marking found:', error);
      alert(`${t('error')} — ${t('retry')}`);
    }
  };

  const handleDeleteVehicle = () => {
    console.log('[VehicleDetail] User clicked delete vehicle button');
    setShowDeleteModal(true);
  };

  const confirmDeleteVehicle = async () => {
    if (!vehicle) return;

    console.log('[VehicleDetail] User confirmed delete vehicle:', vehicle.id);
    setShowDeleteModal(false);

    try {
      const { error } = await supabase
        .from('vehicles')
        .delete()
        .eq('id', vehicle.id)
        .eq('user_id', user?.id);

      if (error) {
        console.error('[VehicleDetail] Error deleting vehicle:', error);
        throw error;
      }

      console.log('[VehicleDetail] Vehicle deleted successfully');
      alert(t('vehicleDeletedSuccess'));
      router.back();
    } catch (error) {
      console.error('[VehicleDetail] Exception deleting vehicle:', error);
      alert(t('vehicleDeleteError'));
    }
  };

  const getVehicleIcon = (type: string) => {
    switch (type) {
      case 'car':
        return 'directions-car';
      case 'motorcycle':
        return 'two-wheeler';
      case 'truck':
        return 'local-shipping';
      case 'bus':
        return 'directions-bus';
      case 'electric_scooter':
        return 'electric-scooter';
      default:
        return 'directions-car';
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator style={styles.loader} size="large" />
      </SafeAreaView>
    );
  }

  if (!vehicle) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>
          {t('vehicleNotFoundError')}
        </Text>
      </SafeAreaView>
    );
  }

  const activeReport = theftReports.find((r) => !r.resolved_at);
  // Only show "Report Stolen" button if vehicle is validated and there's no active report
  const canReportStolen = vehicle.is_registration_validated && !activeReport;
  // Vehicle is only considered stolen if complaint is approved
  const isStolen = vehicle.status === 'stolen' && activeReport?.police_complaint_status === 'approved';
  // Show map button only if a third-party user has reported finding this vehicle with a location,
  // and the owner has not yet confirmed recovery (hasFoundReport is reset to false after confirmation)
  const showFoundVehicleMapButton = hasFoundReport && isStolen;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>
        <View style={[styles.vehicleCard, { backgroundColor: colors.card }]}>
          <View style={styles.vehicleIcon}>
            <IconSymbol
              ios_icon_name="car.fill"
              android_material_icon_name={getVehicleIcon(vehicle.type)}
              size={48}
              color={colors.text}
            />
          </View>
          <Text style={[styles.licensePlate, { color: colors.text }]}>
            {vehicle.license_plate}
          </Text>
          <Text style={[styles.vehicleType, { color: colors.text + "80" }]}>
            {t(vehicle.type)}
          </Text>

          {vehicle.vin && (
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.text + "80" }]}>
                VIN:
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {vehicle.vin}
              </Text>
              <TouchableOpacity
                style={styles.vinInfoButton}
                onPress={() => setShowVinInfoModal(true)}
              >
                <IconSymbol
                  ios_icon_name="questionmark.circle"
                  android_material_icon_name="help"
                  size={20}
                  color="#007AFF"
                />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.statusContainer}>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    isStolen
                      ? "#FF3B3020"
                      : vehicle.is_registration_validated
                      ? "#34C75920"
                      : "#FF950020",
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      isStolen
                        ? "#FF3B30"
                        : vehicle.is_registration_validated
                        ? "#34C759"
                        : "#FF9500",
                  },
                ]}
              >
                {isStolen
                  ? t('vehicleStatusStolen')
                  : vehicle.is_registration_validated
                  ? t('vehicleStatusValidated')
                  : t('vehicleStatusPendingValidation')}
              </Text>
            </View>
          </View>
        </View>

        {!vehicle.is_registration_validated && !isStolen && (
          <View style={[styles.warningCard, { backgroundColor: '#FF950020' }]}>
            <IconSymbol
              ios_icon_name="exclamationmark.triangle.fill"
              android_material_icon_name="warning"
              size={24}
              color="#FF9500"
            />
            <Text style={[styles.warningText, { color: '#FF9500' }]}>
              {t('vehicleNotValidatedWarning')}
            </Text>
          </View>
        )}

        {canReportStolen && (
          <TouchableOpacity
            style={styles.reportButton}
            onPress={handleReportStolenClick}
            activeOpacity={0.7}
          >
            <IconSymbol
              ios_icon_name="exclamationmark.triangle.fill"
              android_material_icon_name="warning"
              size={20}
              color="#fff"
              style={styles.buttonIcon}
            />
            <Text style={styles.reportButtonText}>{t("reportStolen")}</Text>
          </TouchableOpacity>
        )}

        {isStolen && activeReport && (
          <TouchableOpacity
            style={styles.foundButton}
            onPress={() => {
              console.log('[VehicleDetail] User tapped mark found button');
              setShowFoundModal(true);
            }}
            activeOpacity={0.7}
          >
            <IconSymbol
              ios_icon_name="checkmark.circle.fill"
              android_material_icon_name="check-circle"
              size={20}
              color="#fff"
              style={styles.buttonIcon}
            />
            <Text style={styles.foundButtonText}>{t("markFound")}</Text>
          </TouchableOpacity>
        )}

        {showFoundVehicleMapButton && (
          <TouchableOpacity
            style={styles.mapButton}
            onPress={() => {
              console.log('[VehicleDetail] User tapped view found vehicle map button');
              router.push({
                pathname: '/found-vehicle-map',
                params: {
                  vehicleId: vehicle.id,
                  licensePlate: vehicle.license_plate,
                },
              });
            }}
            activeOpacity={0.7}
          >
            <IconSymbol
              ios_icon_name="map.fill"
              android_material_icon_name="map"
              size={20}
              color="#fff"
              style={styles.buttonIcon}
            />
            <Text style={styles.mapButtonText}>{t('foundVehicleMap')}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={handleDeleteVehicle}
          activeOpacity={0.7}
        >
          <IconSymbol
            ios_icon_name="trash.fill"
            android_material_icon_name="delete"
            size={20}
            color="#fff"
            style={styles.buttonIcon}
          />
          <Text style={styles.deleteButtonText}>{t('deleteVehicle')}</Text>
        </TouchableOpacity>

        {activeReport && (
          <View style={[styles.activeReportCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.activeReportTitle, { color: colors.text }]}>
              {t('activeReport')}
            </Text>
            <View style={styles.activeReportRow}>
              <Text style={[styles.activeReportLabel, { color: colors.text + '80' }]}>
                {t('statusLabel')}:
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: '#FF3B3020',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    {
                      color: '#FF3B30',
                    },
                  ]}
                >
                  {t('vehicleStatusStolen')}
                </Text>
              </View>
            </View>
            <View style={styles.activeReportRow}>
              <Text style={[styles.activeReportLabel, { color: colors.text + '80' }]}>
                {t('complaintStatusLabel')}:
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor:
                      activeReport.police_complaint_status === 'approved'
                        ? '#34C75920'
                        : activeReport.police_complaint_status === 'rejected'
                        ? '#FF3B3020'
                        : '#FF950020',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    {
                      color:
                        activeReport.police_complaint_status === 'approved'
                          ? '#34C759'
                          : activeReport.police_complaint_status === 'rejected'
                          ? '#FF3B30'
                          : '#FF9500',
                    },
                  ]}
                >
                  {activeReport.police_complaint_status === 'approved'
                    ? t('complaintValidated')
                    : activeReport.police_complaint_status === 'rejected'
                    ? t('complaintRejected')
                    : t('complaintPending')}
                </Text>
              </View>
            </View>
            {activeReport.police_complaint_rejection_reason && (
              <Text style={[styles.rejectionReason, { color: '#FF3B30' }]}>
                {t('rejectionReasonLabel')}: {activeReport.police_complaint_rejection_reason}
              </Text>
            )}
          </View>
        )}

        {theftReports.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('reportHistory')}
            </Text>
            {theftReports.map((report) => {
              const reportDate = new Date(report.reported_at).toLocaleDateString();
              const resolvedDate = report.resolved_at ? new Date(report.resolved_at).toLocaleDateString() : null;
              
              return (
                <View
                  key={report.id}
                  style={[styles.reportCard, { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.reportDate, { color: colors.text }]}>
                    {t('reportedOn')} {reportDate}
                  </Text>
                  {resolvedDate && (
                    <Text style={[styles.reportResolved, { color: "#34C759" }]}>
                      {t('foundOn')} {resolvedDate}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Initial warning modal */}
      <Modal
        visible={showReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="exclamationmark.triangle.fill"
              android_material_icon_name="warning"
              size={64}
              color="#FF3B30"
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('warningReportTitle')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
              {t('warningReportMessage1')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
              {t('warningReportMessage2')}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowReportModal(false)}
              >
                <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.confirmButton]}
                onPress={() => {
                  setShowReportModal(false);
                  setShowComplaintModal(true);
                }}
              >
                <Text style={styles.confirmButtonText}>{t('continueBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Complaint upload modal */}
      <Modal
        visible={showComplaintModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowComplaintModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.centeredModalContainer}>
            <View style={[styles.complaintModalContent, { backgroundColor: colors.card }]}>
              <IconSymbol
                ios_icon_name="doc.text.fill"
                android_material_icon_name="description"
                size={64}
                color="#007AFF"
              />
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t('uploadComplaint')}
              </Text>
              <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
                {t('uploadComplaintMessage')}
              </Text>

              <TextInput
                style={[styles.descriptionInput, { backgroundColor: colors.background, color: colors.text }]}
                placeholder={t('descriptionOptional')}
                placeholderTextColor={colors.text + '80'}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
              />

              {selectedComplaint && (
                <View style={styles.selectedFile}>
                  <IconSymbol
                    ios_icon_name="checkmark.circle.fill"
                    android_material_icon_name="check-circle"
                    size={24}
                    color="#34C759"
                  />
                  <Text style={[styles.selectedFileName, { color: colors.text }]}>
                    {selectedComplaint.name}
                  </Text>
                </View>
              )}

              <View style={styles.pickButtonRow}>
                <TouchableOpacity
                  style={[styles.pickButton, styles.pickButtonHalf, { backgroundColor: colors.background }]}
                  onPress={handleTakeComplaintPhoto}
                >
                  <IconSymbol
                    ios_icon_name="camera.fill"
                    android_material_icon_name="camera-alt"
                    size={20}
                    color={colors.text}
                    style={styles.buttonIcon}
                  />
                  <Text style={[styles.pickButtonText, { color: colors.text }]}>
                    {t('takePhotoBtn')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pickButton, styles.pickButtonHalf, { backgroundColor: colors.background }]}
                  onPress={handlePickComplaint}
                >
                  <IconSymbol
                    ios_icon_name="folder.fill"
                    android_material_icon_name="folder"
                    size={20}
                    color={colors.text}
                    style={styles.buttonIcon}
                  />
                  <Text style={[styles.pickButtonText, { color: colors.text }]}>
                    {t('chooseFileBtn')}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => {
                    setShowComplaintModal(false);
                    setSelectedComplaint(null);
                    setDescription("");
                  }}
                >
                  <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalButton,
                    styles.confirmButton,
                    (!selectedComplaint || isUploading) && styles.buttonDisabled,
                  ]}
                  onPress={handleReportStolen}
                  disabled={!selectedComplaint || isUploading}
                >
                  {isUploading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.confirmButtonText}>{t('reportBtn')}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Found confirmation modal */}
      <Modal
        visible={showFoundModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFoundModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="checkmark.circle.fill"
              android_material_icon_name="check-circle"
              size={64}
              color="#34C759"
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('markFoundConfirmTitle')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
              {t('markFoundConfirmMessage')}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowFoundModal(false)}
              >
                <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.confirmButton]}
                onPress={() => activeReport && handleMarkFound(activeReport.id)}
              >
                <Text style={styles.confirmButtonText}>{t('confirm')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="trash.fill"
              android_material_icon_name="delete"
              size={64}
              color="#FF3B30"
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('deleteVehicle')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
              {t('confirmDeleteMessage')}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.confirmButton]}
                onPress={confirmDeleteVehicle}
              >
                <Text style={styles.confirmButtonText}>{t('delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* VIN Info Modal */}
      <Modal
        visible={showVinInfoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVinInfoModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.centeredModalContainer}>
            <View style={[styles.infoModalContent, { backgroundColor: colors.card }]}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowVinInfoModal(false)}
              >
                <IconSymbol
                  ios_icon_name="xmark.circle.fill"
                  android_material_icon_name="close"
                  size={32}
                  color={colors.text}
                />
              </TouchableOpacity>
              <ScrollView 
                contentContainerStyle={styles.infoModalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.infoModalTitle, { color: colors.text }]}>
                  {t('vinInfoTitle')}
                </Text>
                <Text style={[styles.infoModalDescription, { color: colors.text + "80" }]}>
                  {t('vinInfoDescription')}
                </Text>
                <ZoomableImage
                  uri={require('@/assets/images/c5659f80-fd92-4efb-ad81-a2527af32322.webp')}
                  style={styles.infoImage}
                  resizeMode="contain"
                />
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  loader: {
    marginTop: 40,
  },
  errorText: {
    textAlign: "center",
    marginTop: 40,
    fontSize: 16,
  },
  vehicleCard: {
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 20,
  },
  vehicleIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#007AFF20",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  licensePlate: {
    fontSize: 32,
    fontWeight: "bold",
    marginBottom: 8,
  },
  vehicleType: {
    fontSize: 18,
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 8,
  },
  infoLabel: {
    fontSize: 14,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  vinInfoButton: {
    padding: 4,
  },
  statusContainer: {
    marginTop: 16,
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 14,
    fontWeight: "600",
  },
  warningCard: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    gap: 12,
    alignItems: 'center',
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  reportButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF3B30",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  foundButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#34C759",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  mapButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#007AFF",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  mapButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF3B30",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  buttonIcon: {
    marginRight: 8,
  },
  reportButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  foundButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  activeReportCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 20,
  },
  activeReportTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  activeReportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  activeReportLabel: {
    fontSize: 14,
  },
  rejectionReason: {
    fontSize: 14,
    marginTop: 8,
  },
  section: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 16,
  },
  reportCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  reportDate: {
    fontSize: 14,
    marginBottom: 4,
  },
  reportResolved: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: SCREEN_WIDTH * 0.85,
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 12,
    textAlign: "center",
  },
  modalMessage: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 16,
    lineHeight: 24,
  },
  descriptionInput: {
    width: '100%',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  selectedFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  selectedFileName: {
    fontSize: 14,
    flex: 1,
  },
  pickButtonRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
    width: '100%',
  },
  pickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
  },
  pickButtonHalf: {
    flex: 1,
  },
  pickButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  cancelButton: {
    backgroundColor: "#8E8E9320",
  },
  cancelButtonText: {
    color: "#8E8E93",
    fontSize: 16,
    fontWeight: "600",
  },
  confirmButton: {
    backgroundColor: "#007AFF",
  },
  confirmButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  centeredModalContainer: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 500,
    maxHeight: SCREEN_HEIGHT * 0.8,
    alignSelf: 'center',
  },
  complaintModalContent: {
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
  },
  infoModalContent: {
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxHeight: SCREEN_HEIGHT * 0.8,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
  },
  infoModalScrollContent: {
    paddingTop: 48,
    paddingBottom: 16,
  },
  infoModalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 16,
    textAlign: "center",
  },
  infoModalDescription: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 24,
    textAlign: "center",
  },
  infoImage: {
    width: '100%',
    height: SCREEN_HEIGHT * 0.35,
    borderRadius: 12,
  },

});
