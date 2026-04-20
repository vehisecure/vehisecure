
import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Modal,
  Alert,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import ZoomableImage from "@/components/ZoomableImage";
import Constants from "expo-constants";

const SUPABASE_URL = 'https://vidgdwhshnqwgwuqhhmh.supabase.co';

const APP_CONFIG_URL = 'https://vidgdwhshnqwgwuqhhmh.supabase.co/functions/v1/app-config';

type Vehicle = Tables<'vehicles'>;
type TheftReport = Tables<'theft_reports'>;
type User = Tables<'users'>;
type VehicleDocument = Tables<'vehicle_documents'>;

type PendingItem = {
  id: string;
  type: 'vehicle' | 'vehicle_document' | 'theft' | 'identity';
  vehicle?: Vehicle;
  theftReport?: TheftReport;
  user?: User;
  vehicleDocument?: VehicleDocument;
  documentUrl?: string;
};

export default function AdminScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, session } = useAuth();
  const { t } = useLanguage();

  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<PendingItem | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLoadingDocument, setIsLoadingDocument] = useState(false);
  const [vehicleReportCount, setVehicleReportCount] = useState<{ count: number; dates: string[] } | null>(null);
  const [loadingReportCount, setLoadingReportCount] = useState(false);

  // Version management state
  const currentAppVersion = Constants.expoConfig?.version ?? '0.0.0';
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [requiredVersionInput, setRequiredVersionInput] = useState('');
  const [isFetchingVersion, setIsFetchingVersion] = useState(false);
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [versionSaveMessage, setVersionSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchRequiredVersion = useCallback(async () => {
    console.log('[Admin] Fetching required version from app-config');
    setIsFetchingVersion(true);
    try {
      const response = await fetch(APP_CONFIG_URL);
      if (!response.ok) {
        const text = await response.text();
        console.error('[Admin] app-config fetch failed:', response.status, text);
        return;
      }
      const data = await response.json();
      console.log('[Admin] Required version fetched:', data.required_version);
      setRequiredVersionInput(data.required_version ?? '');
    } catch (error) {
      console.error('[Admin] Exception fetching required version:', error);
    } finally {
      setIsFetchingVersion(false);
    }
  }, []);

  const handleOpenVersionModal = () => {
    console.log('[Admin] User tapped Version button');
    setVersionSaveMessage(null);
    setShowVersionModal(true);
    fetchRequiredVersion();
  };

  const handleSaveRequiredVersion = async () => {
    const trimmedVersion = requiredVersionInput.trim();
    console.log('[Admin] User tapped Enregistrer version, new value:', trimmedVersion);
    if (!trimmedVersion) {
      setVersionSaveMessage({ type: 'error', text: t('error') });
      return;
    }
    setIsSavingVersion(true);
    setVersionSaveMessage(null);
    try {
      // Prefer token from AuthContext (already refreshed); fall back to getSession()
      let token = session?.access_token;
      if (!token) {
        console.log('[Admin] No token in AuthContext, calling supabase.auth.getSession()');
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          console.error('[Admin] getSession error:', sessionError);
        }
        token = sessionData?.session?.access_token;
      }
      if (!token) {
        console.error('[Admin] No access token available — cannot PUT app-config');
        setVersionSaveMessage({ type: 'error', text: t('permissionDenied') });
        return;
      }
      console.log('[Admin] PUT app-config — required_version:', trimmedVersion);
      const response = await fetch(APP_CONFIG_URL, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ required_version: trimmedVersion }),
      });
      const responseText = await response.text();
      console.log('[Admin] PUT app-config response status:', response.status, '— body:', responseText);
      if (!response.ok) {
        console.error('[Admin] PUT app-config failed:', response.status, responseText);
        setVersionSaveMessage({ type: 'error', text: `${t('error')} ${response.status}: ${responseText}` });
        return;
      }
      // Update local state to reflect the saved value
      setRequiredVersionInput(trimmedVersion);
      console.log('[Admin] Required version saved successfully:', trimmedVersion);
      setVersionSaveMessage({ type: 'success', text: `${t('success')}: ${trimmedVersion}` });
    } catch (error: any) {
      console.error('[Admin] Exception saving required version:', error);
      setVersionSaveMessage({ type: 'error', text: error?.message || t('error') });
    } finally {
      setIsSavingVersion(false);
    }
  };

  const loadPendingItems = useCallback(async () => {

    try {
      const items: PendingItem[] = [];

      // Load pending vehicle registrations from vehicles table.
      // Vehicles with a registration document (cars, motos, etc.) have registration_document_key set.
      // Chassis-type vehicles (bikes, electric scooters, etc.) have chassis_photo_key set instead.
      // Both must appear in the admin validation list.
      console.log('[Admin] Fetching pending vehicles (registration_document_key OR chassis_photo_key)');
      const { data: vehicles, error: vehiclesError } = await supabase
        .from('vehicles')
        .select('*, ww_validity_month, ww_validity_year, ww_no_expiry, vehicle_photo_url')
        .eq('is_registration_validated', false)
        .or('registration_document_key.not.is.null,chassis_photo_key.not.is.null');

      if (vehiclesError) {
        console.error('[Admin] Error fetching vehicles:', vehiclesError);
      } else {
        for (const vehicle of vehicles || []) {
          items.push({
            id: `vehicle-${vehicle.id}`,
            type: 'vehicle',
            vehicle,
          });
        }
      }

      // Load pending documents from vehicle_documents table
      const { data: vehicleDocuments, error: vehicleDocsError } = await supabase
        .from('vehicle_documents')
        .select('*, vehicles(*)')
        .eq('status', 'pending');

      if (vehicleDocsError) {
        console.error('[Admin] Error fetching vehicle_documents:', vehicleDocsError);
      } else {
        for (const doc of vehicleDocuments || []) {
          items.push({
            id: `vehicle-doc-${doc.id}`,
            type: 'vehicle_document',
            vehicleDocument: doc,
          });
        }
      }

      // Load pending theft reports (police complaints)
      const { data: theftReports, error: theftError } = await supabase
        .from('theft_reports')
        .select('*, vehicles(*)')
        .eq('police_complaint_status', 'pending')
        .not('police_complaint_key', 'is', null);

      if (theftError) {
        console.error('[Admin] Error fetching theft reports:', theftError);
      } else {
        for (const report of theftReports || []) {
          items.push({
            id: `theft-${report.id}`,
            type: 'theft',
            theftReport: report,
          });
        }
      }

      // Load pending identity verifications
      const { data: users, error: usersError } = await supabase
        .from('users')
        .select('*')
        .eq('identity_validation_status', 'pending')
        .not('identity_document_path', 'is', null);

      if (usersError) {
        console.error('[Admin] Error fetching users:', usersError);
      } else {
        for (const userItem of users || []) {
          items.push({
            id: `identity-${userItem.id}`,
            type: 'identity',
            user: userItem,
          });
        }
      }

      setPendingItems(items);
    } catch (error) {
      console.error('[Admin] Error loading:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Auto-refresh every 30 seconds (invisible to user - no loading indicator)
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (user?.id && (user.role === 'admin' || user.role === 'moderator')) {
        loadPendingItems();
      }
    }, 30000);

    return () => clearInterval(intervalId);
  }, [user?.id, user?.role, loadPendingItems]);

  useEffect(() => {
    // Check if user is admin or moderator
    if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
      console.log('[Admin] Access denied, redirecting. User role:', user?.role);
      router.replace('/(tabs)/(home)');
      return;
    }

    console.log('[Admin] User is authorized. Role:', user.role);
    loadPendingItems();
  }, [user, router, loadPendingItems]);

  const getDocumentUrl = async (documentKey: string, bucketName: string = 'vehicle-documents'): Promise<string | null> => {
    try {
      console.log('[Admin] Getting document URL for:', documentKey, 'from bucket:', bucketName);
      const { data, error } = await supabase.storage
        .from(bucketName)
        .createSignedUrl(documentKey, 60 * 60);

      if (error) {
        console.error('[Admin] Error getting document URL:', error);
        return null;
      }

      console.log('[Admin] Document URL generated successfully');
      return data.signedUrl;
    } catch (error) {
      console.error('[Admin] Error getting document URL:', error);
      return null;
    }
  };

  const fetchVehicleReportCount = async (vehicleId: string) => {
    if (!session?.access_token) return;
    console.log('[Admin] Fetching report count for vehicle:', vehicleId);
    setLoadingReportCount(true);
    setVehicleReportCount(null);
    try {
      const url = `${SUPABASE_URL}/functions/v1/admin-vehicle-reports/${vehicleId}/reports-count`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) {
        const text = await res.text();
        console.error('[Admin] Error fetching report count:', res.status, text);
        return;
      }
      const data = await res.json();
      console.log('[Admin] Report count fetched:', data);
      setVehicleReportCount({ count: data.report_count ?? 0, dates: data.report_dates ?? [] });
    } catch (e) {
      console.error('[Admin] Exception fetching report count:', e);
    } finally {
      setLoadingReportCount(false);
    }
  };

  const handleReview = async (item: PendingItem) => {
    console.log('[Admin] Reviewing item:', item.id, 'Type:', item.type);
    setIsLoadingDocument(true);
    setVehicleReportCount(null);
    
    // Get document URL if needed
    let documentUrl: string | null = null;
    
    if (item.type === 'vehicle' && item.vehicle?.registration_document_key) {
      documentUrl = await getDocumentUrl(item.vehicle.registration_document_key, 'vehicle-documents');
    } else if (item.type === 'vehicle' && (item.vehicle as any)?.chassis_photo_key) {
      documentUrl = await getDocumentUrl((item.vehicle as any).chassis_photo_key, 'vehicle-documents');
    } else if (item.type === 'vehicle_document' && item.vehicleDocument?.document_key) {
      documentUrl = await getDocumentUrl(item.vehicleDocument.document_key, 'vehicle-documents');
    } else if (item.type === 'theft' && item.theftReport?.police_complaint_key) {
      documentUrl = await getDocumentUrl(item.theftReport.police_complaint_key, 'vehicle-documents');
    } else if (item.type === 'identity' && item.user?.identity_document_path) {
      documentUrl = await getDocumentUrl(item.user.identity_document_path, 'identity-documents');
    }
    
    setIsLoadingDocument(false);
    setSelectedItem({ ...item, documentUrl: documentUrl || undefined });
    setShowReviewModal(true);

    // Fetch report count for vehicle items
    if (item.type === 'vehicle' && item.vehicle?.id) {
      fetchVehicleReportCount(item.vehicle.id);
    } else if (item.type === 'theft' && item.theftReport?.vehicle_id) {
      fetchVehicleReportCount(item.theftReport.vehicle_id);
    }
  };

  const handleApprove = async () => {
    if (!selectedItem || !user) {
      console.log('[Admin] Cannot approve: missing selectedItem or user');
      return;
    }

    console.log('[Admin] Approving item:', selectedItem.id);
    setIsProcessing(true);

    try {
      if (selectedItem.type === 'vehicle' && selectedItem.vehicle) {
        // Approve vehicle registration
        const { error } = await supabase
          .from('vehicles')
          .update({ is_registration_validated: true })
          .eq('id', selectedItem.vehicle.id);

        if (error) throw error;

        // Delete registration document after approval
        if (selectedItem.vehicle.registration_document_key) {
          await supabase.storage
            .from('vehicle-documents')
            .remove([selectedItem.vehicle.registration_document_key]);
        }

        // Create notification for owner
        await supabase.from('notifications').insert({
          user_id: selectedItem.vehicle.user_id,
          type: 'document_validation',
          title: 'Véhicule validé',
          message: `Votre véhicule ${selectedItem.vehicle.license_plate} a été validé par l'administration.`,
          metadata: { vehicle_id: selectedItem.vehicle.id },
          related_entity_id: selectedItem.vehicle.id,
          related_entity_type: 'vehicle',
        });
      } else if (selectedItem.type === 'vehicle_document' && selectedItem.vehicleDocument) {
        // Approve vehicle document
        const { error } = await supabase
          .from('vehicle_documents')
          .update({
            status: 'approved',
            reviewed_by_user_id: user.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', selectedItem.vehicleDocument.id);

        if (error) throw error;

        // Delete document after approval
        if (selectedItem.vehicleDocument.document_key) {
          await supabase.storage
            .from('vehicle-documents')
            .remove([selectedItem.vehicleDocument.document_key]);
        }

        // Get vehicle info for notification
        const vehicleInfo = (selectedItem.vehicleDocument as any).vehicles;
        const vehicleId = selectedItem.vehicleDocument.vehicle_id;

        // Create notification for owner
        await supabase.from('notifications').insert({
          user_id: vehicleInfo?.user_id,
          type: 'document_validation',
          title: 'Document validé',
          message: `Votre document (${selectedItem.vehicleDocument.document_type}) pour le véhicule ${vehicleInfo?.license_plate || 'N/A'} a été validé.`,
          metadata: { vehicle_document_id: selectedItem.vehicleDocument.id },
          related_entity_id: vehicleId,
          related_entity_type: 'vehicle',
        });
      } else if (selectedItem.type === 'theft' && selectedItem.theftReport) {
        // Approve theft report
        const { error } = await supabase
          .from('theft_reports')
          .update({
            police_complaint_status: 'approved',
            police_complaint_verified_at: new Date().toISOString(),
            police_complaint_verified_by_user_id: user.id,
            is_validated: true,
          })
          .eq('id', selectedItem.theftReport.id);

        if (error) throw error;

        // Update vehicle status to stolen
        const { error: vehicleError } = await supabase
          .from('vehicles')
          .update({ status: 'stolen' })
          .eq('id', selectedItem.theftReport.vehicle_id);

        if (vehicleError) throw vehicleError;

        // Get vehicle info for notification
        const vehicleInfo = (selectedItem.theftReport as any).vehicles;

        // Create notification for owner
        await supabase.from('notifications').insert({
          user_id: selectedItem.theftReport.reported_by_user_id,
          type: 'document_validation',
          title: 'Signalement validé',
          message: `Votre signalement de vol pour le véhicule ${vehicleInfo?.license_plate || 'N/A'} a été validé par l'administration. Le véhicule est maintenant marqué comme volé.`,
          metadata: { theft_report_id: selectedItem.theftReport.id },
          related_entity_id: selectedItem.theftReport.vehicle_id,
          related_entity_type: 'vehicle',
        });

        // Notify friends
        const { data: shares } = await supabase
          .from('vehicle_alert_shares')
          .select('shared_with_user_id')
          .eq('vehicle_id', selectedItem.theftReport.vehicle_id)
          .eq('owner_user_id', selectedItem.theftReport.reported_by_user_id);

        if (shares && shares.length > 0) {
          const friendNotifications = shares.map((share) => ({
            user_id: share.shared_with_user_id,
            type: 'friend_vehicle_stolen',
            title: 'Véhicule d\'un ami volé',
            message: `Le véhicule ${vehicleInfo.license_plate} de votre ami a été signalé volé.`,
            metadata: {
              vehicle_id: selectedItem.theftReport.vehicle_id,
              license_plate: vehicleInfo.license_plate,
              owner_user_id: selectedItem.theftReport.reported_by_user_id,
            },
            related_entity_id: selectedItem.theftReport.vehicle_id,
            related_entity_type: 'vehicle',
          }));

          await supabase.from('notifications').insert(friendNotifications);
        }
      } else if (selectedItem.type === 'identity' && selectedItem.user) {
        // Approve identity verification
        const documentPath = selectedItem.user.identity_document_path;
        
        const { error } = await supabase
          .from('users')
          .update({
            identity_validation_status: 'approved',
            identity_verified_at: new Date().toISOString(),
            identity_verified_by_user_id: user.id,
          })
          .eq('id', selectedItem.user.id);

        if (error) throw error;

        // Delete the identity document from storage
        if (documentPath) {
          try {
            await supabase.functions.invoke('delete-identity-document', {
              body: {
                userId: selectedItem.user.id,
                documentPath: documentPath,
              },
            });
          } catch (deleteError) {
            console.error('[Admin] Document deletion failed:', deleteError);
          }
        }

        // Send email
        try {
          await supabase.functions.invoke('send-identity-verification-email', {
            body: {
              userId: selectedItem.user.id,
              userEmail: selectedItem.user.email,
              userName: selectedItem.user.name,
              status: 'approved',
            },
          });
        } catch (emailError) {
          console.error('[Admin] Email sending failed:', emailError);
        }
      }

      setShowReviewModal(false);
      setSelectedItem(null);
      setRejectionReason("");
      loadPendingItems();
    } catch (error) {
      console.error('[Admin] Error approving:', error);
      Alert.alert(t('error'), t('retry'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedItem || !user) {
      Alert.alert(t('error'), t('retry'));
      return;
    }

    const finalReason = rejectionReason.trim() || 'Aucune raison spécifiée';
    console.log('[Admin] Rejecting item:', selectedItem.id, 'Type:', selectedItem.type, 'Reason:', finalReason);
    setIsProcessing(true);

    try {
      if (selectedItem.type === 'vehicle' && selectedItem.vehicle) {
        // Create notification before deleting
        await supabase.from('notifications').insert({
          user_id: selectedItem.vehicle.user_id,
          type: 'document_validation',
          title: 'Véhicule rejeté',
          message: `Votre véhicule ${selectedItem.vehicle.license_plate} a été rejeté et supprimé. Raison: ${finalReason}. Veuillez créer un nouveau véhicule avec des documents valides.`,
          metadata: { 
            vehicle_id: selectedItem.vehicle.id, 
            rejection_reason: finalReason,
            license_plate: selectedItem.vehicle.license_plate 
          },
          related_entity_id: selectedItem.vehicle.id,
          related_entity_type: 'vehicle',
        });

        // Delete the vehicle
        const { error } = await supabase
          .from('vehicles')
          .delete()
          .eq('id', selectedItem.vehicle.id);

        if (error) throw error;
      } else if (selectedItem.type === 'vehicle_document' && selectedItem.vehicleDocument) {
        const { error } = await supabase
          .from('vehicle_documents')
          .update({
            status: 'rejected',
            rejection_reason: finalReason,
            reviewed_by_user_id: user.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', selectedItem.vehicleDocument.id);

        if (error) throw error;

        const vehicleInfo = (selectedItem.vehicleDocument as any).vehicles;
        const vehicleId = selectedItem.vehicleDocument.vehicle_id;

        await supabase.from('notifications').insert({
          user_id: vehicleInfo?.user_id,
          type: 'document_validation',
          title: 'Document rejeté',
          message: `Votre document (${selectedItem.vehicleDocument.document_type}) pour le véhicule ${vehicleInfo?.license_plate || 'N/A'} a été rejeté. Raison: ${finalReason}`,
          metadata: { vehicle_document_id: selectedItem.vehicleDocument.id, rejection_reason: finalReason },
          related_entity_id: vehicleId,
          related_entity_type: 'vehicle',
        });
      } else if (selectedItem.type === 'theft' && selectedItem.theftReport) {
        const { error } = await supabase
          .from('theft_reports')
          .update({
            police_complaint_status: 'rejected',
            police_complaint_rejection_reason: finalReason,
            police_complaint_verified_at: new Date().toISOString(),
            police_complaint_verified_by_user_id: user.id,
          })
          .eq('id', selectedItem.theftReport.id);

        if (error) throw error;

        // Ensure vehicle is not marked as stolen
        await supabase
          .from('vehicles')
          .update({ status: 'active' })
          .eq('id', selectedItem.theftReport.vehicle_id);

        const vehicleInfo = (selectedItem.theftReport as any).vehicles;

        await supabase.from('notifications').insert({
          user_id: selectedItem.theftReport.reported_by_user_id,
          type: 'document_validation',
          title: 'Signalement rejeté',
          message: `Votre signalement de vol pour le véhicule ${vehicleInfo?.license_plate || 'N/A'} a été rejeté. Raison: ${finalReason}. Veuillez soumettre une plainte valide si le véhicule est réellement volé.`,
          metadata: { theft_report_id: selectedItem.theftReport.id, rejection_reason: finalReason },
          related_entity_id: selectedItem.theftReport.vehicle_id,
          related_entity_type: 'vehicle',
        });
      } else if (selectedItem.type === 'identity' && selectedItem.user) {
        const { error } = await supabase
          .from('users')
          .update({
            identity_validation_status: 'rejected',
            identity_rejection_reason: finalReason,
            identity_verified_at: new Date().toISOString(),
            identity_verified_by_user_id: user.id,
          })
          .eq('id', selectedItem.user.id);

        if (error) throw error;

        // Send rejection email
        try {
          await supabase.functions.invoke('send-identity-verification-email', {
            body: {
              userId: selectedItem.user.id,
              userEmail: selectedItem.user.email,
              userName: selectedItem.user.name,
              status: 'rejected',
              rejectionReason: finalReason,
            },
          });
        } catch (emailError) {
          console.error('[Admin] Email sending failed:', emailError);
        }
      }

      setShowReviewModal(false);
      setSelectedItem(null);
      setRejectionReason("");
      await loadPendingItems();
    } catch (error) {
      console.error('[Admin] Error rejecting:', error);
      Alert.alert(t('error'), t('retry'));
    } finally {
      setIsProcessing(false);
    }
  };

  const getItemTitle = (item: PendingItem): string => {
    if (item.type === 'vehicle' && item.vehicle) {
      return `${t('adminVehicles')}: ${item.vehicle.license_plate}`;
    } else if (item.type === 'vehicle_document' && item.vehicleDocument) {
      const vehicleInfo = (item.vehicleDocument as any).vehicles;
      const licensePlate = vehicleInfo?.license_plate || 'N/A';
      return `${t('identityDocument')}: ${licensePlate}`;
    } else if (item.type === 'theft' && item.theftReport) {
      const vehicle = (item.theftReport as any).vehicles;
      return `${t('reportStolen')}: ${vehicle?.license_plate || 'N/A'}`;
    } else if (item.type === 'identity' && item.user) {
      return `${t('identityDocument')}: ${item.user.name}`;
    }
    return t('noResults');
  };

  const getItemSubtitle = (item: PendingItem): string => {
    if (item.type === 'vehicle' && item.vehicle) {
      const vehicleType = item.vehicle.type || 'N/A';
      const vin = item.vehicle.vin || 'N/A';
      return `${t('vehicleType')}: ${vehicleType} | VIN: ${vin}`;
    } else if (item.type === 'vehicle_document' && item.vehicleDocument) {
      const docType = item.vehicleDocument.document_type || t('identityDocument');
      return `${t('vehicleType')}: ${docType}`;
    } else if (item.type === 'theft' && item.theftReport) {
      const reportDate = new Date(item.theftReport.reported_at).toLocaleDateString();
      return `${t('reportedAt')} ${reportDate}`;
    } else if (item.type === 'identity' && item.user) {
      return item.user.email;
    }
    return '';
  };

  const getItemIcon = (item: PendingItem): string => {
    if (item.type === 'vehicle' || item.type === 'vehicle_document') return 'directions-car';
    if (item.type === 'theft') return 'warning';
    if (item.type === 'identity') return 'badge';
    return 'help';
  };

  const handleSendUpdatePush = () => {
    console.log('[Admin] User tapped Push mise à jour button');
    Alert.alert(
      t('info'),
      t('info'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('confirm'),
          style: 'default',
          onPress: async () => {
            console.log('[Admin] User confirmed sending update push notification to all users');
            try {
              console.log('[Admin] Sending update push to all users via Edge Function');
              const { data: pushResult, error: pushError } = await supabase.functions.invoke('send-push-notification', {
                body: {
                  sendToAll: true,
                  title: '🔄 Mise à jour disponible',
                  message: 'Une nouvelle version de Vehi-Secure est disponible sur le store. Mettez à jour dès maintenant !',
                  data: { type: 'app_update' },
                },
              });

              if (pushError) {
                console.error('[Admin] ❌ Error sending update push notification:', pushError);
                Alert.alert(t('error'), t('retry'));
              } else {
                console.log('[Admin] ✅ Update push notification sent to all users:', pushResult);
                Alert.alert(t('success'), t('info'));
              }
            } catch (err) {
              console.error('[Admin] ❌ Exception sending update push:', err);
              Alert.alert(t('error'), t('retry'));
            }
          },
        },
      ]
    );
  };

  if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>
          {t('permissionDenied')}
        </Text>
      </SafeAreaView>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator style={styles.loader} size="large" />
      </SafeAreaView>
    );
  }

  const vehicleCount = pendingItems.filter(i => i.type === 'vehicle' || i.type === 'vehicle_document').length;
  const theftCount = pendingItems.filter(i => i.type === 'theft').length;
  const identityCount = pendingItems.filter(i => i.type === 'identity').length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            {t('adminPanel')}
          </Text>
          <View style={[styles.badge, { backgroundColor: '#007AFF20' }]}>
            <Text style={[styles.badgeText, { color: '#007AFF' }]}>
              {user.role === 'admin' ? t('roleAdmin') : t('makeAdmin')}
            </Text>
          </View>
        </View>

        <View style={[styles.statsCard, { backgroundColor: colors.card }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {pendingItems.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('pending')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {vehicleCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('adminVehicles')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {theftCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('reportStolen')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {identityCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('identityDocument')}
            </Text>
          </View>
        </View>

        {(user.role === 'admin' || user.role === 'moderator') && (
          <View style={styles.adminActions}>
            <TouchableOpacity
              style={[styles.adminButton, { backgroundColor: '#007AFF' }]}
              onPress={() => {
                console.log('[Admin] User tapped Gérer les utilisateurs button');
                router.push('/admin-users');
              }}
            >
              <IconSymbol
                ios_icon_name="person.3.fill"
                android_material_icon_name="group"
                size={24}
                color="#FFFFFF"
              />
              <Text style={styles.adminButtonText}>
                {t('adminUsers')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.adminButton, { backgroundColor: '#34C759' }]}
              onPress={() => {
                console.log('[Admin] User tapped Gérer les véhicules button');
                router.push('/admin-vehicles');
              }}
            >
              <IconSymbol
                ios_icon_name="car.fill"
                android_material_icon_name="directions-car"
                size={24}
                color="#FFFFFF"
              />
              <Text style={styles.adminButtonText}>
                {t('adminVehicles')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.adminButton, { backgroundColor: '#30D158' }]}
              onPress={() => {
                console.log('[Admin] User tapped Véhicules retrouvés button');
                router.push('/admin-found-vehicles');
              }}
            >
              <IconSymbol
                ios_icon_name="checkmark.seal.fill"
                android_material_icon_name="verified"
                size={24}
                color="#FFFFFF"
              />
              <Text style={styles.adminButtonText}>
                {t('adminFoundVehicles')}
              </Text>
            </TouchableOpacity>



            {user.role === 'admin' && (
              <>
                <TouchableOpacity
                  style={[styles.adminButton, { backgroundColor: '#FF3B30' }]}
                  onPress={() => {
                    console.log('[Admin] User tapped Maintenance button');
                    router.push('/admin-maintenance');
                  }}
                >
                  <IconSymbol
                    ios_icon_name="wrench.and.screwdriver.fill"
                    android_material_icon_name="build"
                    size={24}
                    color="#FFFFFF"
                  />
                  <Text style={styles.adminButtonText}>
                    {t('admin_maintenance')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.adminButton, { backgroundColor: '#5856D6' }]}
                  onPress={handleSendUpdatePush}
                >
                  <Text style={styles.adminButtonEmoji}>📲</Text>
                  <Text style={styles.adminButtonText}>
                    {t('pushUpdateLabel')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.adminButton, { backgroundColor: '#1C1C1E' }]}
                  onPress={handleOpenVersionModal}
                >
                  <Text style={styles.adminButtonEmoji}>🔢</Text>
                  <Text style={styles.adminButtonText}>
                    {t('version')}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {pendingItems.length === 0 ? (
          <View style={styles.emptyState}>
            <IconSymbol
              ios_icon_name="checkmark.circle.fill"
              android_material_icon_name="check-circle"
              size={64}
              color={colors.text + '40'}
            />
            <Text style={[styles.emptyText, { color: colors.text + '80' }]}>
              {t('noResults')}
            </Text>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('pendingValidations')}
            </Text>
            {pendingItems.map((item) => {
              const itemTitle = getItemTitle(item);
              const itemSubtitle = getItemSubtitle(item);
              const itemIcon = getItemIcon(item);
              
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.itemCard, { backgroundColor: colors.card }]}
                  onPress={() => handleReview(item)}
                >
                  <View style={[
                    styles.itemIcon,
                    { backgroundColor: item.type === 'identity' ? '#34C75920' : '#007AFF20' }
                  ]}>
                    <IconSymbol
                      ios_icon_name="doc.fill"
                      android_material_icon_name={itemIcon}
                      size={32}
                      color={item.type === 'identity' ? '#34C759' : colors.text}
                    />
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>
                      {itemTitle}
                    </Text>
                    <Text style={[styles.itemSubtitle, { color: colors.text + '80' }]}>
                      {itemSubtitle}
                    </Text>
                  </View>
                  <IconSymbol
                    ios_icon_name="chevron.right"
                    android_material_icon_name="chevron-right"
                    size={20}
                    color={colors.text + '40'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Version management modal */}
      <Modal
        visible={showVersionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVersionModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('version')}
            </Text>

            <View style={[styles.versionRow, { backgroundColor: colors.background }]}>
              <Text style={[styles.versionLabel, { color: colors.text + '80' }]}>
                {t('versionCurrentLabel')}
              </Text>
              <Text style={[styles.versionValue, { color: colors.text }]}>
                {currentAppVersion}
              </Text>
            </View>

            <Text style={[styles.versionInputLabel, { color: colors.text + '80' }]}>
              {t('versionRequiredInputLabel')}
            </Text>
            {isFetchingVersion ? (
              <ActivityIndicator size="small" color={colors.text} style={{ marginBottom: 16 }} />
            ) : (
              <TextInput
                style={[styles.rejectionInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20', minHeight: 44 }]}
                placeholder="ex: 1.0.8"
                placeholderTextColor={colors.text + '60'}
                value={requiredVersionInput}
                onChangeText={setRequiredVersionInput}
                autoCapitalize="none"
                keyboardType="default"
              />
            )}

            {versionSaveMessage && (
              <Text style={[styles.versionMessage, { color: versionSaveMessage.type === 'success' ? '#34C759' : '#FF3B30' }]}>
                {versionSaveMessage.text}
              </Text>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.rejectButton]}
                onPress={() => {
                  console.log('[Admin] User closed version modal');
                  setShowVersionModal(false);
                  setVersionSaveMessage(null);
                }}
              >
                <Text style={styles.rejectButtonText}>{t('close')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.approveButton]}
                onPress={handleSaveRequiredVersion}
                disabled={isSavingVersion || isFetchingVersion}
              >
                {isSavingVersion ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.approveButtonText}>{t('save')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Review modal */}
      <Modal
        visible={showReviewModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowReviewModal(false);
          setSelectedItem(null);
          setRejectionReason("");
        }}
      >
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
              {selectedItem && (
                <>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    {getItemTitle(selectedItem)}
                  </Text>
                  <Text style={[styles.modalSubtitle, { color: colors.text + '80' }]}>
                    {getItemSubtitle(selectedItem)}
                  </Text>

                  {/* Vehicle report count (signalements) */}
                  {(selectedItem.type === 'vehicle' || selectedItem.type === 'theft') && (
                    <View style={[styles.reportCountBox, { backgroundColor: colors.background }]}>
                      {loadingReportCount ? (
                        <ActivityIndicator size="small" color={colors.text} />
                      ) : vehicleReportCount !== null ? (
                        <>
                          <Text style={[styles.reportCountTitle, { color: colors.text }]}>
                            {vehicleReportCount.count} {t('reportStolen')}
                          </Text>
                          {vehicleReportCount.dates.length > 0 && vehicleReportCount.dates.map((d, i) => {
                            const dateStr = new Date(d).toLocaleDateString('fr-FR');
                            return (
                              <Text key={i} style={[styles.reportCountDate, { color: colors.text + '80' }]}>
                                {dateStr}
                              </Text>
                            );
                          })}
                        </>
                      ) : null}
                    </View>
                  )}

                  {/* Vehicle photo preview (for vehicle type items) */}
                  {selectedItem.type === 'vehicle' && selectedItem.vehicle?.vehicle_photo_url ? (
                    <View style={styles.photoBlock}>
                      <Text style={[styles.documentSectionLabel, { color: colors.text + '80' }]}>
                        {t('chassisPhotoMotorized')}
                      </Text>
                      <ZoomableImage
                        uri={selectedItem.vehicle.vehicle_photo_url}
                        style={styles.documentImage}
                        resizeMode="cover"
                      />
                    </View>
                  ) : null}

                  {/* WW validity info */}
                  {selectedItem.type === 'vehicle' && selectedItem.vehicle?.license_plate?.toUpperCase().startsWith('WW') ? (
                    <View style={[styles.wwValidityBox, { backgroundColor: colors.background }]}>
                      <Text style={[styles.wwValidityLabel, { color: colors.text + '80' }]}>
                        WW:
                      </Text>
                      <Text style={[styles.wwValidityValue, { color: colors.text }]}>
                        {selectedItem.vehicle.ww_no_expiry
                          ? t('notAvailable')
                          : selectedItem.vehicle.ww_validity_month && selectedItem.vehicle.ww_validity_year
                            ? `${String(selectedItem.vehicle.ww_validity_month).padStart(2, '0')}/${selectedItem.vehicle.ww_validity_year}`
                            : t('notAvailable')}
                      </Text>
                    </View>
                  ) : null}

                  {/* Registration document / identity document preview */}
                  {isLoadingDocument ? (
                    <View style={styles.photoBlock}>
                      <ActivityIndicator size="large" color={colors.text} />
                      <Text style={[styles.loadingText, { color: colors.text }]}>
                        {t('loading')}
                      </Text>
                    </View>
                  ) : selectedItem.documentUrl ? (
                    <View style={styles.photoBlock}>
                      <Text style={[styles.documentSectionLabel, { color: colors.text + '80' }]}>
                        {selectedItem.type === 'vehicle'
                          ? ((selectedItem.vehicle as any)?.chassis_photo_key ? t('chassisPhoto') : t('registrationCertificate'))
                          : selectedItem.type === 'identity'
                          ? t('identityDocument')
                          : t('identityDocument')}
                      </Text>
                      <ZoomableImage
                        uri={selectedItem.documentUrl}
                        style={styles.documentImage}
                        resizeMode="contain"
                      />
                    </View>
                  ) : (
                    <View style={[styles.photoBlock, styles.noDocumentContainer]}>
                      <IconSymbol
                        ios_icon_name="doc.fill"
                        android_material_icon_name="description"
                        size={48}
                        color={colors.text + '40'}
                      />
                      <Text style={[styles.noDocumentText, { color: colors.text + '80' }]}>
                        {t('notAvailable')}
                      </Text>
                    </View>
                  )}

                  <TextInput
                    style={[styles.rejectionInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                    placeholder={t('reason')}
                    placeholderTextColor={colors.text + '80'}
                    value={rejectionReason}
                    onChangeText={setRejectionReason}
                    multiline
                    numberOfLines={3}
                  />

                  <View style={styles.modalButtons}>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.rejectButton]}
                      onPress={handleReject}
                      disabled={isProcessing}
                    >
                      {isProcessing ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <>
                          <IconSymbol
                            ios_icon_name="xmark.circle.fill"
                            android_material_icon_name="cancel"
                            size={20}
                            color="#fff"
                            style={styles.buttonIcon}
                          />
                          <Text style={styles.rejectButtonText}>{t('reject')}</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.approveButton]}
                      onPress={handleApprove}
                      disabled={isProcessing}
                    >
                      {isProcessing ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <>
                          <IconSymbol
                            ios_icon_name="checkmark.circle.fill"
                            android_material_icon_name="check-circle"
                            size={20}
                            color="#fff"
                            style={styles.buttonIcon}
                          />
                          <Text style={styles.approveButtonText}>{t('approve')}</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => {
                      setShowReviewModal(false);
                      setSelectedItem(null);
                      setRejectionReason("");
                    }}
                  >
                    <Text style={[styles.cancelButtonText, { color: colors.text + '80' }]}>
                      {t('cancel')}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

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
    textAlign: 'center',
    marginTop: 40,
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statsCard: {
    flexDirection: 'row',
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    backgroundColor: '#8E8E9340',
    marginHorizontal: 8,
  },
  adminActions: {
    marginBottom: 24,
  },
  adminButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  adminButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  adminButtonEmoji: {
    fontSize: 20,
    marginRight: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  itemIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  itemInfo: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  itemSubtitle: {
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalContent: {
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    width: '100%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    marginBottom: 20,
    textAlign: 'center',
  },
  documentPreview: {
    width: '100%',
    height: 300,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 20,
    backgroundColor: '#00000010',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBlock: {
    width: '100%',
    marginBottom: 20,
  },
  documentImage: {
    width: '100%',
    height: 280,
    borderRadius: 12,
    overflow: 'hidden',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  noDocumentContainer: {
    height: 160,
    borderRadius: 12,
    backgroundColor: '#00000010',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noDocumentText: {
    marginTop: 12,
    fontSize: 14,
  },
  rejectionInput: {
    width: '100%',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    minHeight: 80,
    textAlignVertical: 'top',
    borderWidth: 1,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 12,
  },
  modalButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
  rejectButton: {
    backgroundColor: '#FF3B30',
  },
  rejectButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  approveButton: {
    backgroundColor: '#34C759',
  },
  approveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonIcon: {
    marginRight: 8,
  },
  cancelButton: {
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  wwValidityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
    gap: 8,
  },
  wwValidityLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  wwValidityValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  documentSectionLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  versionRow: {
    width: '100%',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  versionLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  versionValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  versionInputLabel: {
    fontSize: 13,
    fontWeight: '500',
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  versionMessage: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
    fontWeight: '500',
  },
  reportCountBox: {
    width: '100%',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
  },
  reportCountTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  reportCountDate: {
    fontSize: 13,
    marginTop: 2,
  },
});
