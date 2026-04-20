
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
  Platform,
  Image,
  Dimensions,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import { decode } from "base64-arraybuffer";
import { useInterstitialAd } from "@/hooks/useInterstitialAd";

const VEHICLE_TYPE_DEFS = [
  { value: "car", translationKey: "car", icon: "directions-car", requiresVIN: true },
  { value: "motorcycle", translationKey: "motorcycle", icon: "two-wheeler", requiresVIN: true },
  { value: "motorcycle_offroad", translationKey: "vehicle_type_motorcycle_offroad", icon: "two-wheeler", requiresVINOnly: true },
  { value: "scooter", translationKey: "vehicle_type_scooter", icon: "two-wheeler", requiresVIN: true },
  { value: "truck", translationKey: "truck", icon: "local-shipping", requiresVIN: true },
  { value: "van", translationKey: "vehicle_type_van", icon: "local-shipping", requiresVIN: true },
  { value: "bus", translationKey: "bus", icon: "directions-bus", requiresVIN: true },
  { value: "campervan", translationKey: "vehicle_type_campervan", icon: "directions-car", requiresVIN: true },
  { value: "quad", translationKey: "quad", icon: "directions-car", requiresVIN: true },
  { value: "tractor", translationKey: "tractor", icon: "agriculture", requiresVIN: true },
  { value: "trailer", translationKey: "trailer", icon: "local-shipping", requiresVIN: true },
  { value: "electric_scooter", translationKey: "electric_scooter", icon: "electric-scooter", requiresChassis: true },
  { value: "electric_bike", translationKey: "electric_bike", icon: "directions-bike", requiresChassis: true },
  { value: "scooter_non_electric", translationKey: "vehicle_type_scooter_non_electric", icon: "electric-scooter", requiresChassis: true },
  { value: "bike_non_electric", translationKey: "vehicle_type_bike_non_electric", icon: "directions-bike", requiresChassis: true },
];

const MONTH_KEYS = [
  { value: 1, key: "month_jan" },
  { value: 2, key: "month_feb" },
  { value: 3, key: "month_mar" },
  { value: 4, key: "month_apr" },
  { value: 5, key: "month_may" },
  { value: 6, key: "month_jun" },
  { value: 7, key: "month_jul" },
  { value: 8, key: "month_aug" },
  { value: 9, key: "month_sep" },
  { value: 10, key: "month_oct" },
  { value: 11, key: "month_nov" },
  { value: 12, key: "month_dec" },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 11 }, (_, i) => CURRENT_YEAR + i);

export default function AddVehicleScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showAdThenAction } = useInterstitialAd();

  const [licensePlate, setLicensePlate] = useState("");
  const [vin, setVin] = useState("");
  const [chassisNumber, setChassisNumber] = useState("");
  const [selectedType, setSelectedType] = useState("car");
  const [registrationDocument, setRegistrationDocument] = useState<any>(null);
  const [chassisPhoto, setChassisPhoto] = useState<any>(null);
  const [vehiclePhoto, setVehiclePhoto] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [showVinInfoModal, setShowVinInfoModal] = useState(false);
  const [showChassisInfoModal, setShowChassisInfoModal] = useState(false);
  const [showTransferRequestModal, setShowTransferRequestModal] = useState(false);
  const [showDuplicateVinModal, setShowDuplicateVinModal] = useState(false);
  const [transferMessage, setTransferMessage] = useState('');
  const [isTransferLoading, setIsTransferLoading] = useState(false);
  const [duplicateVin, setDuplicateVin] = useState('');
  const [typeSearchQuery, setTypeSearchQuery] = useState('');



  // WW plate fields
  const [wwMonth, setWwMonth] = useState<number | null>(null);
  const [wwYear, setWwYear] = useState<number | null>(null);
  const [wwNoExpiry, setWwNoExpiry] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);

  const VEHICLE_TYPES = VEHICLE_TYPE_DEFS.map(v => ({
    ...v,
    label: t(v.translationKey as Parameters<typeof t>[0]),
  }));

  const MONTHS = MONTH_KEYS.map(m => ({
    value: m.value,
    label: t(m.key as Parameters<typeof t>[0]),
  }));

  const selectedVehicleType = VEHICLE_TYPES.find(v => v.value === selectedType);
  const isWWPlate = licensePlate.toUpperCase().startsWith("WW");

  const filteredVehicleTypes = typeSearchQuery.trim()
    ? VEHICLE_TYPES.filter(vt =>
        vt.label.toLowerCase().includes(typeSearchQuery.trim().toLowerCase())
      )
    : VEHICLE_TYPES;

  const requestCameraPermission = async (): Promise<boolean> => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      console.warn('[AddVehicle] Camera permission denied');
      setErrorMessage(t('permissionDenied'));
      setShowErrorModal(true);
      return false;
    }
    return true;
  };

  const handlePickRegistrationDocument = async () => {
    console.log('[AddVehicle] User pressed: take photo of registration document');

    const hasPermission = await requestCameraPermission();
    if (!hasPermission) return;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: "images",
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        // Wrap as a document-like object compatible with the upload logic
        setRegistrationDocument({
          uri: asset.uri,
          mimeType: asset.mimeType || 'image/jpeg',
          name: asset.fileName || 'registration-document.jpg',
        });
        console.log('[AddVehicle] Registration document photo taken');
      }
    } catch (error) {
      console.error('[AddVehicle] Error taking registration document photo:', error);
      setErrorMessage(t('permissionDenied'));
      setShowErrorModal(true);
    }
  };

  const handlePickChassisPhoto = async () => {
    console.log('[AddVehicle] User pressed: take chassis photo');

    const hasPermission = await requestCameraPermission();
    if (!hasPermission) return;

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: "images",
      allowsEditing: false,
      quality: 0.85,
    });

    if (!result.canceled && result.assets[0]) {
      setChassisPhoto(result.assets[0]);
      console.log('[AddVehicle] Chassis photo taken');
    }
  };

  const handlePickVehiclePhoto = async () => {
    console.log('[AddVehicle] User pressed: take vehicle photo');

    const hasPermission = await requestCameraPermission();
    if (!hasPermission) return;

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: "images",
      allowsEditing: false,
      quality: 0.85,
    });

    if (!result.canceled && result.assets[0]) {
      setVehiclePhoto(result.assets[0]);
      console.log('[AddVehicle] Vehicle photo taken');
    }
  };

  // Helper function to upload file to Supabase Storage
  const uploadFileToStorage = async (
    fileUri: string,
    userId: string,
    vehicleId: string,
    documentType: 'registration' | 'chassis_photo' | 'vehicle_photo',
    mimeType: string,
    fileName: string
  ): Promise<{ signedUrl: string; filePath: string } | null> => {
    try {
      console.log(`[AddVehicle] Uploading ${documentType} to Supabase Storage`);

      // Resize/compress image before upload to prevent large file failures
      let processedUri = fileUri;
      if (mimeType.startsWith('image/')) {
        console.log(`[AddVehicle] Compressing image for ${documentType}`);
        const manipulated = await ImageManipulator.manipulateAsync(
          fileUri,
          [{ resize: { width: 1200 } }],
          { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
        );
        processedUri = manipulated.uri;
        console.log(`[AddVehicle] Image compressed for ${documentType}`);
      }

      let arrayBuffer: ArrayBuffer;

      if (Platform.OS === 'web') {
        // On web, fetch the blob URI and convert to ArrayBuffer directly
        const response = await fetch(processedUri);
        arrayBuffer = await response.arrayBuffer();
      } else {
        // On native, read as base64 then decode
        const base64 = await FileSystem.readAsStringAsync(processedUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        arrayBuffer = decode(base64);
      }

      const timestamp = Date.now();
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');

      const bucketName = documentType === 'vehicle_photo' ? 'vehicle-photos' : 'vehicle-documents';
      const filePath = `${userId}/${vehicleId}/${documentType}/${timestamp}-${sanitizedFileName}`;

      console.log(`[AddVehicle] Uploading to bucket: ${bucketName}, path: ${filePath}`);

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(filePath, arrayBuffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) {
        console.error(`[AddVehicle] Upload error for ${documentType}:`, uploadError);
        throw uploadError;
      }

      console.log(`[AddVehicle] ${documentType} uploaded successfully:`, uploadData);

      const { data: signedURLData, error: signedURLError } = await supabase.storage
        .from(bucketName)
        .createSignedUrl(filePath, 60 * 60 * 24 * 7);

      if (signedURLError) {
        console.error(`[AddVehicle] Signed URL error for ${documentType}:`, signedURLError);
        throw signedURLError;
      }

      return { signedUrl: signedURLData.signedUrl, filePath };
    } catch (error) {
      console.error(`[AddVehicle] Failed to upload ${documentType}:`, error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    console.log('[AddVehicle] Submitting vehicle');

    // Validation

    // Serial number is optional for non-electric scooter / non-electric bike

    if ((selectedVehicleType?.requiresVIN || selectedVehicleType?.requiresVINOnly) && !vin.trim()) {
      setErrorMessage(t('vinRequired'));
      setShowErrorModal(true);
      return;
    }

    if (selectedVehicleType?.requiresVIN && !licensePlate.trim()) {
      setErrorMessage(t('licensePlateRequired'));
      setShowErrorModal(true);
      return;
    }

    if (selectedVehicleType?.requiresChassis && !chassisNumber.trim()) {
      setErrorMessage(t('chassisNumberRequired'));
      setShowErrorModal(true);
      return;
    }

    if ((selectedVehicleType?.requiresVIN || selectedVehicleType?.requiresVINOnly) && !registrationDocument) {
      setErrorMessage(t('registrationDocumentRequired'));
      setShowErrorModal(true);
      return;
    }

    if (selectedVehicleType?.requiresChassis && !chassisPhoto) {
      setErrorMessage(t('chassisPhotoRequired'));
      setShowErrorModal(true);
      return;
    }

    // Vehicle photo is mandatory for standard and VIN-only types (not chassis-only)
    if (!selectedVehicleType?.requiresChassis && !vehiclePhoto) {
      setErrorMessage(t('vehiclePhotoLabel') + ' *');
      setShowErrorModal(true);
      return;
    }

    setIsLoading(true);

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

      if (sessionError || !sessionData?.session?.access_token) {
        console.error('[AddVehicle] Session error:', sessionError);
        throw new Error('No valid session found. Please log in again.');
      }

      console.log('[AddVehicle] Session valid, user ID:', user?.id);

      // Check for duplicate VIN/plate via API (returns 409 with error: "transfer_request_sent" if VIN already registered)
      if ((selectedVehicleType?.requiresVIN || selectedVehicleType?.requiresVINOnly) && vin.trim()) {
        console.log('[AddVehicle] Checking VIN via API:', vin.trim());
        const { BACKEND_URL } = await import('@/utils/api');
        const checkResponse = await fetch(`${BACKEND_URL}/api/vehicles/check-vin`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionData.session.access_token}`,
          },
          body: JSON.stringify({ vin: vin.trim() }),
        });

        if (checkResponse.status === 409) {
          const body = await checkResponse.json().catch(() => ({}));
          console.log('[AddVehicle] VIN conflict response:', body);
          setIsLoading(false);
          // Reset form
          setLicensePlate('');
          setVin('');
          setChassisNumber('');
          setRegistrationDocument(null);
          setChassisPhoto(null);
          setVehiclePhoto(null);
          if (body?.error === 'transfer_request_sent') {
            console.log('[AddVehicle] Transfer request already sent for VIN:', vin.trim());
            setShowTransferRequestModal(true);
          } else {
            // Any other 409 from check-vin — show a clear message and stop
            console.log('[AddVehicle] VIN check returned 409 with unknown error:', body?.error);
            setErrorMessage(body?.message || body?.error || t('vinAlreadyRegisteredMessage'));
            setShowErrorModal(true);
          }
          return;
        }
      }

      // Build WW fields
      const wwFields: Record<string, any> = {};
      if (isWWPlate) {
        wwFields.ww_no_expiry = wwNoExpiry;
        if (!wwNoExpiry) {
          wwFields.ww_validity_month = wwMonth;
          wwFields.ww_validity_year = wwYear;
        } else {
          wwFields.ww_validity_month = null;
          wwFields.ww_validity_year = null;
        }
      }

      // license_plate is NOT NULL in the schema — chassis-type and serial-only vehicles have no plate,
      // so we use an empty string as a placeholder for those types.
      const licensePlateValue = (selectedVehicleType?.requiresChassis || selectedVehicleType?.requiresSerialOnly || selectedVehicleType?.requiresVINOnly)
        ? ''
        : licensePlate.toUpperCase();

      console.log('[AddVehicle] Creating vehicle record, license_plate:', licensePlateValue, 'type:', selectedType);
      const { data: vehicleData, error: vehicleError } = await supabase
        .from("vehicles")
        .insert({
          user_id: user?.id,
          license_plate: licensePlateValue,
          vin: vin || null,
          chassis_number: chassisNumber || null,
          type: selectedType,
          status: "active",
          is_registration_validated: false,
          ...wwFields,
        })
        .select()
        .single();

      if (vehicleError) {
        console.error('[AddVehicle] Vehicle creation error:', vehicleError);
        throw vehicleError;
      }

      console.log('[AddVehicle] Vehicle created successfully:', vehicleData.id);

      // Upload vehicle photo (mandatory for non-chassis types)
      if (vehiclePhoto) {
        try {
          console.log('[AddVehicle] Starting vehicle photo upload');
          const uploadResult = await uploadFileToStorage(
            vehiclePhoto.uri,
            user?.id || '',
            vehicleData.id,
            'vehicle_photo',
            vehiclePhoto.mimeType || 'image/jpeg',
            vehiclePhoto.fileName || 'vehicle-photo.jpg'
          );

          if (!uploadResult) throw new Error('Upload failed - no result returned');

          console.log('[AddVehicle] Vehicle photo uploaded, path:', uploadResult.filePath);

          await supabase
            .from('vehicles')
            .update({ vehicle_photo_url: uploadResult.signedUrl })
            .eq('id', vehicleData.id);

          console.log('[AddVehicle] Vehicle record updated with photo URL');
        } catch (uploadError: any) {
          console.error('[AddVehicle] Vehicle photo upload failed:', uploadError);
          setErrorMessage(`${t('vehicleAdded')} — ${t('documentUploadError')}: ${uploadError.message}`);
          setShowErrorModal(true);
          return;
        }
      }

      // Upload registration document
      let registrationDocumentUrl: string | null = null;
      if (registrationDocument) {
        try {
          console.log('[AddVehicle] Starting registration document upload');
          const uploadResult = await uploadFileToStorage(
            registrationDocument.uri,
            user?.id || '',
            vehicleData.id,
            'registration',
            registrationDocument.mimeType || 'image/jpeg',
            registrationDocument.name || 'registration-document.jpg'
          );

          if (!uploadResult) throw new Error('Upload failed - no result returned');

          registrationDocumentUrl = uploadResult.signedUrl;
          console.log('[AddVehicle] Registration document uploaded, path:', uploadResult.filePath);

          const { error: regUpdateError } = await supabase
            .from('vehicles')
            .update({
              registration_document_key: uploadResult.filePath,
            })
            .eq('id', vehicleData.id);

          if (regUpdateError) {
            console.error('[AddVehicle] Failed to save registration document URL:', regUpdateError);
          } else {
            console.log('[AddVehicle] Vehicle record updated with registration document URL');
          }
        } catch (uploadError: any) {
          console.error('[AddVehicle] Document upload failed:', uploadError);
          setErrorMessage(`${t('vehicleAdded')} — ${t('documentUploadError')}. ${t('retry')}.`);
          setShowErrorModal(true);
          return;
        }
      }

      // Upload chassis photo
      let chassisPhotoUrl: string | null = null;
      if (chassisPhoto) {
        try {
          console.log('[AddVehicle] Starting chassis photo upload');
          const uploadResult = await uploadFileToStorage(
            chassisPhoto.uri,
            user?.id || '',
            vehicleData.id,
            'chassis_photo',
            chassisPhoto.mimeType || 'image/jpeg',
            chassisPhoto.fileName || 'chassis-photo.jpg'
          );

          if (!uploadResult) throw new Error('Upload failed - no result returned');

          chassisPhotoUrl = uploadResult.signedUrl;
          console.log('[AddVehicle] Chassis photo uploaded, path:', uploadResult.filePath);

          const { error: chassisUpdateError } = await supabase
            .from('vehicles')
            .update({
              chassis_photo_key: uploadResult.filePath,
            })
            .eq('id', vehicleData.id);

          if (chassisUpdateError) {
            console.error('[AddVehicle] Failed to save chassis photo URL:', chassisUpdateError);
          } else {
            console.log('[AddVehicle] Vehicle record updated with chassis photo URL');
          }
        } catch (uploadError: any) {
          console.error('[AddVehicle] Chassis photo upload failed:', uploadError);
          setErrorMessage(`${t('vehicleAdded')} — ${t('documentUploadError')}. ${t('retry')}.`);
          setShowErrorModal(true);
          return;
        }
      }

      // Get vehicle photo URL for edge function payload
      const { data: updatedVehicle } = await supabase
        .from('vehicles')
        .select('vehicle_photo_url')
        .eq('id', vehicleData.id)
        .single();
      const vehiclePhotoUrl = updatedVehicle?.vehicle_photo_url || null;

      // Send documents via edge function with all URLs
      if (registrationDocumentUrl || chassisPhotoUrl || vehiclePhotoUrl) {
        try {
          console.log('[AddVehicle] Invoking send-vehicle-documents edge function');
          const { data: emailData, error: emailError } = await supabase.functions.invoke('send-vehicle-documents', {
            body: {
              vehicleId: vehicleData.id,
              userId: user?.id,
              registration_document_url: registrationDocumentUrl,
              chassis_photo_url: chassisPhotoUrl,
              vehicle_photo_url: vehiclePhotoUrl,
              documentType: registrationDocumentUrl ? 'registration' : 'chassis_photo',
              fileName: registrationDocument?.name || chassisPhoto?.fileName || 'document',
            },
            headers: {
              Authorization: `Bearer ${sessionData.session.access_token}`,
            },
          });

          if (emailError) {
            console.error('[AddVehicle] Email error:', emailError);
          } else {
            console.log('[AddVehicle] Email response:', emailData);
          }
        } catch (emailErr) {
          console.error('[AddVehicle] Failed to invoke send-vehicle-documents:', emailErr);
        }
      }

      console.log('[AddVehicle] Vehicle submission completed successfully');
      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        router.back();
      }, 2000);
    } catch (error: any) {
      console.error('[AddVehicle] Error:', error);

      const isDuplicateVin =
        error?.code === '23505' ||
        (typeof error?.message === 'string' && error.message.includes('vehicles_vin_unique'));

      if (isDuplicateVin) {
        console.log('[AddVehicle] Duplicate VIN detected (23505 / vehicles_vin_unique) for VIN:', vin.trim());
        setDuplicateVin(vin.trim());
        setTransferMessage('');
        setShowDuplicateVinModal(true);
        return;
      }

      setErrorMessage(error.message || t('addVehicleError'));
      setShowErrorModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClaimTransfer = async () => {
    console.log('[AddVehicle] User pressed: Demander le transfert for VIN:', duplicateVin);
    setIsTransferLoading(true);

    try {
      console.log('[AddVehicle] Invoking claim-vehicle-transfer edge function, VIN:', duplicateVin);
      const { data, error } = await supabase.functions.invoke('claim-vehicle-transfer', {
        body: { vin: duplicateVin, message: transferMessage.trim() || undefined },
      });

      if (error) {
        console.error('[AddVehicle] claim-vehicle-transfer error:', error);

        // supabase.functions.invoke wraps HTTP errors in FunctionsHttpError.
        // Try to read the response body to get the status code and error detail.
        let statusCode: number | undefined;
        let errorBody: Record<string, any> = {};

        if (error?.context?.status) {
          statusCode = error.context.status;
        }

        try {
          // The raw response body may be available on error.context
          const rawBody = typeof error?.context?.json === 'function'
            ? await error.context.json()
            : (error?.context?.body ? JSON.parse(error.context.body) : {});
          errorBody = rawBody || {};
        } catch {
          // body not parseable — ignore
        }

        console.log('[AddVehicle] claim-vehicle-transfer HTTP status:', statusCode, 'body:', errorBody);

        if (statusCode === 409) {
          console.log('[AddVehicle] 409 from claim-vehicle-transfer — transfer request already pending');
          setShowDuplicateVinModal(false);
          Alert.alert(
            t('pendingTransfer'),
            t('transferRequestWaiting'),
            [
              { text: t('close'), style: 'cancel' },
              {
                text: t('viewAllRequests'),
                onPress: () => {
                  console.log('[AddVehicle] User pressed: Voir mes demandes — navigating to /transfer-requests');
                  router.push('/transfer-requests');
                },
              },
            ]
          );
          return;
        }

        const message = errorBody?.message || errorBody?.error || error.message || t('addVehicleError');
        Alert.alert(t('error'), message);
        return;
      }

      console.log('[AddVehicle] claim-vehicle-transfer success:', data);
      setShowDuplicateVinModal(false);
      setTransferMessage('');
      setDuplicateVin('');
      Alert.alert(t('transferRequestSent'), t('transferRequestSentMessage'));
      router.back();
    } catch (err: any) {
      console.error('[AddVehicle] claim-vehicle-transfer unexpected failure:', err);
      Alert.alert(t('error'), err.message || t('addVehicleError'));
    } finally {
      setIsTransferLoading(false);
    }
  };

  const handleRequestTransfer = async (vinValue: string) => {
    console.log('[AddVehicle] User pressed: Demander le transfert for VIN:', vinValue);

    if (!user?.id) {
      console.error('[AddVehicle] No user ID for transfer request');
      Alert.alert(t('error'), t('permissionDenied'));
      return;
    }

    try {
      console.log('[AddVehicle] Inserting transfer request into Supabase for VIN:', vinValue);
      const { error: transferError } = await supabase
        .from('transfer_requests')
        .insert({
          vin: vinValue,
          requester_id: user.id,
          status: 'pending',
          created_at: new Date().toISOString(),
        });

      if (transferError) {
        console.error('[AddVehicle] Transfer request insert error:', transferError);
        Alert.alert(t('error'), `${t('addVehicleError')}: ${transferError.message}`);
        return;
      }

      console.log('[AddVehicle] Transfer request submitted successfully for VIN:', vinValue);
      Alert.alert(
        t('transferRequestSent'),
        t('transferRequestSentMessage'),
        [
          {
            text: t('ok'),
            onPress: () => {
              console.log('[AddVehicle] User acknowledged transfer request success, navigating back');
              router.back();
            },
          },
        ]
      );
    } catch (err: any) {
      console.error('[AddVehicle] Unexpected error during transfer request:', err);
      Alert.alert(t('error'), err.message || t('addVehicleError'));
    }
  };

  const selectedTypeLabel = selectedVehicleType?.label || '';

  const getChassisInfoImage = () => {
    if (selectedType === 'electric_bike' || selectedType === 'bike_non_electric') {
      return require('@/assets/images/681bea1f-67f7-4fc5-b7d1-50a9c55435ba.png');
    }
    return require('@/assets/images/39593b97-09bc-4bbc-8840-9026f8e675fa.png');
  };

  const getChassisInfoTitle = () => {
    if (selectedType === 'electric_bike' || selectedType === 'bike_non_electric') {
      return t('chassisInfoTitleBike');
    }
    return t('chassisInfoTitle');
  };

  const getChassisInfoDescription = () => {
    if (selectedType === 'electric_bike' || selectedType === 'bike_non_electric') {
      return t('chassisInfoDescriptionBike');
    }
    return t('chassisInfoDescription');
  };

  const selectedMonthLabel = wwMonth ? MONTHS.find(m => m.value === wwMonth)?.label || '—' : '—';
  const selectedYearLabel = wwYear ? String(wwYear) : t('selectYear');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>
            {t('vehicleType')}
          </Text>
          <View style={[styles.searchContainer, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="magnifyingglass"
              android_material_icon_name="search"
              size={18}
              color={colors.text + '60'}
            />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder={t('searchVehicleType')}
              placeholderTextColor={colors.text + '60'}
              value={typeSearchQuery}
              onChangeText={(text) => {
                console.log('[AddVehicle] Vehicle type search query changed:', text);
                setTypeSearchQuery(text);
              }}
              clearButtonMode="while-editing"
            />
            {typeSearchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  console.log('[AddVehicle] User cleared vehicle type search');
                  setTypeSearchQuery('');
                }}
              >
                <IconSymbol
                  ios_icon_name="xmark.circle.fill"
                  android_material_icon_name="cancel"
                  size={18}
                  color={colors.text + '60'}
                />
              </TouchableOpacity>
            )}
          </View>
          {filteredVehicleTypes.length === 0 ? (
            <View style={styles.noResultsContainer}>
              <Text style={[styles.noResultsText, { color: colors.text + '60' }]}>
                {t('noResults')}
              </Text>
            </View>
          ) : (
            <View style={styles.typeGrid}>
              {filteredVehicleTypes.map((type) => {
                const isSelected = selectedType === type.value;
                const typeLabel = type.label;

                return (
                  <TouchableOpacity
                    key={type.value}
                    style={[
                      styles.typeCard,
                      { backgroundColor: colors.card },
                      isSelected && styles.typeCardSelected,
                    ]}
                    onPress={() => {
                      console.log('[AddVehicle] User selected vehicle type:', type.value);
                      setSelectedType(type.value);
                    }}
                  >
                    <IconSymbol
                      ios_icon_name="car.fill"
                      android_material_icon_name={type.icon}
                      size={28}
                      color={isSelected ? "#007AFF" : colors.text}
                    />
                    <Text
                      style={[
                        styles.typeLabel,
                        { color: isSelected ? "#007AFF" : colors.text },
                      ]}
                    >
                      {typeLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>



        {/* Serial number field — non-electric scooter / non-electric bike */}
        {selectedVehicleType?.requiresSerialOnly && (
          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.text }]}>
                {t('chassisNumber')}
              </Text>
              <TouchableOpacity
                style={styles.infoButton}
                onPress={() => {
                  console.log('[AddVehicle] User pressed chassis number info button (serial-only type)');
                  setShowChassisInfoModal(true);
                }}
              >
                <IconSymbol
                  ios_icon_name="questionmark.circle"
                  android_material_icon_name="help"
                  size={24}
                  color="#007AFF"
                />
              </TouchableOpacity>
            </View>
            <Text style={[styles.optionalHint, { color: colors.text + '60' }]}>
              {t('chassisOptionalHint')}
            </Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder={t('chassisNumberPlaceholder')}
                placeholderTextColor={colors.text + "80"}
                value={chassisNumber}
                onChangeText={(text) => setChassisNumber(text.replace(/\s/g, ''))}
                autoCapitalize="characters"
              />
            </View>
          </View>
        )}

        {/* License plate — standard types only (not chassis-only, serial-only, or VIN-only) */}
        {!selectedVehicleType?.requiresChassis && !selectedVehicleType?.requiresSerialOnly && !selectedVehicleType?.requiresVINOnly && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('licensePlate')}
            </Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="AB-123-CD"
                placeholderTextColor={colors.text + "80"}
                value={licensePlate}
                onChangeText={(text) => setLicensePlate(text.replace(/\s/g, ''))}
                autoCapitalize="characters"
              />
            </View>
          </View>
        )}

        {/* WW plate fields */}
        {isWWPlate && !selectedVehicleType?.requiresChassis && (
          <View style={[styles.wwSection, { backgroundColor: colors.card }]}>
            <Text style={[styles.wwSectionTitle, { color: colors.text }]}>
              {t('wwPlateTitle')}
            </Text>

            {/* No expiry checkbox */}
            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => {
                const newVal = !wwNoExpiry;
                console.log('[AddVehicle] WW no expiry toggled:', newVal);
                setWwNoExpiry(newVal);
                if (newVal) {
                  setWwMonth(null);
                  setWwYear(null);
                }
              }}
            >
              <View style={[styles.checkbox, wwNoExpiry && styles.checkboxChecked]}>
                {wwNoExpiry && (
                  <IconSymbol
                    ios_icon_name="checkmark"
                    android_material_icon_name="check"
                    size={14}
                    color="#FFFFFF"
                  />
                )}
              </View>
              <Text style={[styles.checkboxLabel, { color: colors.text }]}>
                {t('wwNoExpiry')}
              </Text>
            </TouchableOpacity>

            {!wwNoExpiry && (
              <>
                {/* Month picker */}
                <Text style={[styles.wwFieldLabel, { color: colors.text + '80' }]}>
                  {t('wwValidityMonth')}
                </Text>
                <TouchableOpacity
                  style={[styles.pickerButton, { backgroundColor: colors.background }]}
                  onPress={() => {
                    console.log('[AddVehicle] User opened month picker');
                    setShowMonthPicker(true);
                  }}
                >
                  <Text style={[styles.pickerButtonText, { color: wwMonth ? colors.text : colors.text + '60' }]}>
                    {selectedMonthLabel}
                  </Text>
                  <IconSymbol
                    ios_icon_name="chevron.down"
                    android_material_icon_name="expand-more"
                    size={18}
                    color={colors.text + '60'}
                  />
                </TouchableOpacity>

                {/* Year picker */}
                <Text style={[styles.wwFieldLabel, { color: colors.text + '80' }]}>
                  {t('wwValidityYear')}
                </Text>
                <TouchableOpacity
                  style={[styles.pickerButton, { backgroundColor: colors.background }]}
                  onPress={() => {
                    console.log('[AddVehicle] User opened year picker');
                    setShowYearPicker(true);
                  }}
                >
                  <Text style={[styles.pickerButtonText, { color: wwYear ? colors.text : colors.text + '60' }]}>
                    {selectedYearLabel}
                  </Text>
                  <IconSymbol
                    ios_icon_name="chevron.down"
                    android_material_icon_name="expand-more"
                    size={18}
                    color={colors.text + '60'}
                  />
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {(selectedVehicleType?.requiresVIN || selectedVehicleType?.requiresVINOnly) && (
          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.text }]}>
                {t('vin')} *
              </Text>
              <TouchableOpacity
                style={styles.infoButton}
                onPress={() => setShowVinInfoModal(true)}
              >
                <IconSymbol
                  ios_icon_name="questionmark.circle"
                  android_material_icon_name="help"
                  size={24}
                  color="#007AFF"
                />
              </TouchableOpacity>
            </View>
            <View style={[styles.inputContainer, { backgroundColor: colors.card }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="1HGBH41JXMN109186"
                placeholderTextColor={colors.text + "80"}
                value={vin}
                onChangeText={(text) => setVin(text.replace(/\s/g, ''))}
                autoCapitalize="characters"
              />
            </View>
          </View>
        )}

        {selectedVehicleType?.requiresChassis && (
          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.text }]}>
                {t('chassisNumber')} *
              </Text>
              <TouchableOpacity
                style={styles.infoButton}
                onPress={() => setShowChassisInfoModal(true)}
              >
                <IconSymbol
                  ios_icon_name="questionmark.circle"
                  android_material_icon_name="help"
                  size={24}
                  color="#007AFF"
                />
              </TouchableOpacity>
            </View>
            <View style={[styles.inputContainer, { backgroundColor: colors.card }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder={t('chassisNumberPlaceholder')}
                placeholderTextColor={colors.text + "80"}
                value={chassisNumber}
                onChangeText={(text) => setChassisNumber(text.replace(/\s/g, ''))}
                autoCapitalize="characters"
              />
            </View>
          </View>
        )}

        {/* Vehicle photo — mandatory for standard and VIN-only types */}
        {!selectedVehicleType?.requiresChassis && !selectedVehicleType?.requiresSerialOnly && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('vehiclePhotoLabel')} *
            </Text>
            <TouchableOpacity
              style={[styles.uploadButton, { backgroundColor: colors.card }]}
              onPress={handlePickVehiclePhoto}
            >
              <IconSymbol
                ios_icon_name="camera.fill"
                android_material_icon_name="camera-alt"
                size={24}
                color="#007AFF"
              />
              <Text style={[styles.uploadText, { color: colors.text }]}>
                {vehiclePhoto ? t('photoTaken') : t('takePhoto')}
              </Text>
            </TouchableOpacity>
            {vehiclePhoto && (
              <Image
                source={{ uri: vehiclePhoto.uri }}
                style={styles.photoPreview}
                resizeMode="cover"
              />
            )}
          </View>
        )}

        {(selectedVehicleType?.requiresVIN || selectedVehicleType?.requiresVINOnly) && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('registrationCertificate')} *
            </Text>
            <TouchableOpacity
              style={[styles.uploadButton, { backgroundColor: colors.card }]}
              onPress={handlePickRegistrationDocument}
            >
              <IconSymbol
                ios_icon_name="doc.fill"
                android_material_icon_name="description"
                size={24}
                color="#007AFF"
              />
              <Text style={[styles.uploadText, { color: colors.text }]}>
                {registrationDocument ? t('photoTaken') : t('takePhoto')}
              </Text>
            </TouchableOpacity>
            {registrationDocument && (
              <View pointerEvents="none">
                <Image
                  source={{ uri: registrationDocument.uri }}
                  style={styles.photoPreview}
                  resizeMode="cover"
                />
              </View>
            )}
          </View>
        )}

        {selectedVehicleType?.requiresChassis && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('chassisPhoto')} *
            </Text>
            <TouchableOpacity
              style={[styles.uploadButton, { backgroundColor: colors.card }]}
              onPress={handlePickChassisPhoto}
            >
              <IconSymbol
                ios_icon_name="camera.fill"
                android_material_icon_name="camera"
                size={24}
                color="#007AFF"
              />
              <Text style={[styles.uploadText, { color: colors.text }]}>
                {chassisPhoto ? t('photoSelected') : t('selectPhoto')}
              </Text>
            </TouchableOpacity>
            {chassisPhoto && (
              <View pointerEvents="none">
                <Image
                  source={{ uri: chassisPhoto.uri }}
                  style={styles.photoPreview}
                  resizeMode="cover"
                />
              </View>
            )}
          </View>
        )}

        <TouchableOpacity
          style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
          onPress={() => {
            console.log('[AddVehicle] User tapped Enregistrer button');
            showAdThenAction(() => handleSubmit());
          }}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>{t('submit')}</Text>
          )}
        </TouchableOpacity>

      </ScrollView>

      {/* Month picker modal */}
      <Modal
        visible={showMonthPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMonthPicker(false)}
      >
        <View style={styles.pickerModalOverlay}>
          <View style={[styles.pickerModalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.pickerModalTitle, { color: colors.text }]}>
              {t('wwValidityMonth')}
            </Text>
            <ScrollView>
              {MONTHS.map((month) => (
                <TouchableOpacity
                  key={month.value}
                  style={[
                    styles.pickerOption,
                    wwMonth === month.value && { backgroundColor: '#007AFF20' },
                  ]}
                  onPress={() => {
                    console.log('[AddVehicle] WW month selected:', month.value);
                    setWwMonth(month.value);
                    setShowMonthPicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    { color: wwMonth === month.value ? '#007AFF' : colors.text },
                  ]}>
                    {month.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.pickerCancelButton}
              onPress={() => setShowMonthPicker(false)}
            >
              <Text style={[styles.pickerCancelText, { color: colors.text + '80' }]}>
                {t('cancel')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Year picker modal */}
      <Modal
        visible={showYearPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowYearPicker(false)}
      >
        <View style={styles.pickerModalOverlay}>
          <View style={[styles.pickerModalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.pickerModalTitle, { color: colors.text }]}>
              {t('wwValidityYear')}
            </Text>
            <ScrollView>
              {YEARS.map((year) => (
                <TouchableOpacity
                  key={year}
                  style={[
                    styles.pickerOption,
                    wwYear === year && { backgroundColor: '#007AFF20' },
                  ]}
                  onPress={() => {
                    console.log('[AddVehicle] WW year selected:', year);
                    setWwYear(year);
                    setShowYearPicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    { color: wwYear === year ? '#007AFF' : colors.text },
                  ]}>
                    {year}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.pickerCancelButton}
              onPress={() => setShowYearPicker(false)}
            >
              <Text style={[styles.pickerCancelText, { color: colors.text + '80' }]}>
                {t('cancel')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showSuccessModal}
        transparent
        animationType="fade"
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
              {t('vehicleAdded')}
            </Text>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showErrorModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowErrorModal(false)}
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
              {t('error')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + "80" }]}>
              {errorMessage}
            </Text>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowErrorModal(false)}
            >
              <Text style={styles.modalButtonText}>{t('ok')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Duplicate VIN — offer transfer request modal */}
      <Modal
        visible={showDuplicateVinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDuplicateVinModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.duplicateVinModalContent, { backgroundColor: '#1C1C1E' }]}>
            <View style={styles.duplicateVinIconWrapper}>
              <IconSymbol
                ios_icon_name="exclamationmark.triangle.fill"
                android_material_icon_name="warning"
                size={36}
                color="#FF9F0A"
              />
            </View>
            <Text style={styles.duplicateVinTitle}>
              {t('vinAlreadyRegistered')}
            </Text>
            <Text style={styles.duplicateVinBody}>
              {t('vinAlreadyRegisteredMessage')}
            </Text>
            <TextInput
              style={styles.transferMessageInput}
              placeholder={t('transferMessagePlaceholder')}
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={transferMessage}
              onChangeText={setTransferMessage}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
            <TouchableOpacity
              style={[styles.duplicateVinPrimaryButton, isTransferLoading && { opacity: 0.6 }]}
              onPress={handleClaimTransfer}
              disabled={isTransferLoading}
            >
              {isTransferLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.duplicateVinPrimaryButtonText}>{t('requestTransfer')}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.duplicateVinSecondaryButton}
              onPress={() => {
                console.log('[AddVehicle] User cancelled duplicate VIN transfer modal');
                setShowDuplicateVinModal(false);
              }}
              disabled={isTransferLoading}
            >
              <Text style={styles.duplicateVinSecondaryButtonText}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Transfer request sent modal */}
      <Modal
        visible={showTransferRequestModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTransferRequestModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={styles.transferSuccessIconWrapper}>
              <IconSymbol
                ios_icon_name="paperplane.fill"
                android_material_icon_name="send"
                size={48}
                color="#007AFF"
              />
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('transferRequestSent')}
            </Text>
            <Text style={[styles.transferSuccessMessage, { color: colors.text + "CC" }]}>
              {t('transferRequestSentMessage')}
            </Text>
            <View style={[styles.transferWaitingBanner, { backgroundColor: '#007AFF15' }]}>
              <IconSymbol
                ios_icon_name="clock.fill"
                android_material_icon_name="schedule"
                size={18}
                color="#007AFF"
              />
              <Text style={[styles.transferWaitingText, { color: '#007AFF' }]}>
                {t('transferRequestWaiting')}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => {
                console.log('[AddVehicle] User dismissed transfer request modal, navigating back');
                setShowTransferRequestModal(false);
                router.back();
              }}
            >
              <Text style={styles.modalButtonText}>{t('understood')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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
                <Image
                  source={require('@/assets/images/c5659f80-fd92-4efb-ad81-a2527af32322.webp')}
                  style={styles.infoImage}
                  resizeMode="contain"
                />
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showChassisInfoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChassisInfoModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.centeredModalContainer}>
            <View style={[styles.infoModalContent, { backgroundColor: colors.card }]}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowChassisInfoModal(false)}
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
                  {getChassisInfoTitle()}
                </Text>
                <Text style={[styles.infoModalDescription, { color: colors.text + "80" }]}>
                  {getChassisInfoDescription()}
                </Text>
                <Image
                  source={getChassisInfoImage()}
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
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  optionalHint: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 6,
  },
  infoButton: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  noResultsContainer: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  noResultsText: {
    fontSize: 15,
  },
  typeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  typeCard: {
    width: "30%",
    aspectRatio: 1,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    padding: 8,
  },
  typeCardSelected: {
    borderWidth: 2,
    borderColor: "#007AFF",
  },
  typeLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 8,
    textAlign: "center",
  },
  inputContainer: {
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
    justifyContent: "center",
  },
  input: {
    fontSize: 16,
  },
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  uploadText: {
    fontSize: 16,
    fontWeight: "600",
  },
  photoPreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginTop: 12,
  },
  wwSection: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  wwSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 16,
  },
  wwFieldLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
    marginTop: 12,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pickerButtonText: {
    fontSize: 15,
  },
  pickerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  pickerModalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: SCREEN_HEIGHT * 0.5,
  },
  pickerModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
    textAlign: 'center',
  },
  pickerOption: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 4,
  },
  pickerOptionText: {
    fontSize: 16,
  },
  pickerCancelButton: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  pickerCancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
  transferRequestButton: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#007AFF',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 32,
  },
  transferRequestButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 40,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: "#fff",
    fontSize: 18,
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
    textAlign: "center",
  },
  modalMessage: {
    fontSize: 16,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 24,
  },
  modalButton: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    minWidth: 120,
    marginTop: 16,
  },
  modalButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  centeredModalContainer: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 500,
    maxHeight: SCREEN_HEIGHT * 0.8,
    alignSelf: 'center',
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
  transferSuccessIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#007AFF15',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  transferSuccessMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 22,
    paddingHorizontal: 4,
  },
  transferWaitingBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
    marginBottom: 4,
  },
  transferWaitingText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  duplicateVinModalContent: {
    borderRadius: 20,
    padding: 28,
    width: SCREEN_WIDTH * 0.88,
    maxWidth: 420,
    alignItems: 'center',
  },
  duplicateVinIconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255,159,10,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  duplicateVinTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 10,
  },
  duplicateVinBody: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 20,
  },
  transferMessageInput: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    minHeight: 80,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  duplicateVinPrimaryButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 14,
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  duplicateVinPrimaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  duplicateVinSecondaryButton: {
    borderRadius: 12,
    paddingVertical: 13,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  duplicateVinSecondaryButtonText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    fontWeight: '500',
  },
});
