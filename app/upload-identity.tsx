
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Image,
  Modal,
  Platform,
} from "react-native";
import ZoomableImage from "@/components/ZoomableImage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

export default function UploadIdentityScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();

  // Step 1 state
  const [step, setStep] = useState(1);
  const [selectedDocument, setSelectedDocument] = useState<{
    uri: string;
    name: string;
    mimeType: string;
  } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // Step 2 state
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [isUploadingSelfie, setIsUploadingSelfie] = useState(false);
  const [selfieError, setSelfieError] = useState("");

  useEffect(() => {
    console.log('[UploadIdentity] Screen loaded, user:', user?.id);
    console.log('[UploadIdentity] Identity status:', user?.identity_validation_status);

    if (user?.identity_validation_status === 'approved') {
      console.log('[UploadIdentity] Identity already approved, redirecting');
      router.replace('/(tabs)/(home)');
    }
  }, [user, router]);

  const handlePickDocument = async () => {
    console.log('[UploadIdentity] Picking document');
    setUploadError("");

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        console.log('[UploadIdentity] Document picker canceled');
        return;
      }

      const asset = result.assets[0];
      console.log('[UploadIdentity] Document selected:', asset.name, 'Type:', asset.mimeType);

      setSelectedDocument({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType || 'application/octet-stream',
      });
    } catch (error) {
      console.error('[UploadIdentity] Error picking document:', error);
      setUploadError(t('documentUploadError'));
    }
  };

  const handleTakePhoto = async () => {
    console.log('[UploadIdentity] Taking photo');
    setUploadError("");

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();

      if (status !== 'granted') {
        console.log('[UploadIdentity] Camera permission denied');
        setUploadError(t('error'));
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });

      if (result.canceled) {
        console.log('[UploadIdentity] Camera canceled');
        return;
      }

      const asset = result.assets[0];
      console.log('[UploadIdentity] Photo taken');

      setSelectedDocument({
        uri: asset.uri,
        name: `identity_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      });
    } catch (error) {
      console.error('[UploadIdentity] Error taking photo:', error);
      setUploadError(t('documentUploadError'));
    }
  };

  const base64ToUint8Array = (base64: string): Uint8Array => {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  };

  const readFileAsArrayBuffer = async (uri: string): Promise<ArrayBuffer> => {
    console.log('[UploadIdentity] Reading file, platform:', Platform.OS);

    if (Platform.OS === 'web') {
      console.log('[UploadIdentity] Using fetch for Web');
      const response = await fetch(uri);
      const blob = await response.blob();
      return await blob.arrayBuffer();
    } else {
      console.log('[UploadIdentity] Using FileSystem for native');
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const bytes = base64ToUint8Array(base64);
      return bytes.buffer;
    }
  };

  const handleUpload = async () => {
    if (!selectedDocument || !user) {
      console.log('[UploadIdentity] Missing document or user');
      return;
    }

    console.log('[UploadIdentity] Starting upload step 1');
    setIsUploading(true);
    setUploadError("");

    try {
      const arrayBuffer = await readFileAsArrayBuffer(selectedDocument.uri);

      const fileName = selectedDocument.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `${user.id}/identity/${Date.now()}-${fileName}`;

      console.log('[UploadIdentity] Uploading to storage:', filePath);
      console.log('[UploadIdentity] File size:', arrayBuffer.byteLength, 'bytes');
      console.log('[UploadIdentity] MIME type:', selectedDocument.mimeType);

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('identity-documents')
        .upload(filePath, arrayBuffer, {
          contentType: selectedDocument.mimeType,
          upsert: false,
        });

      if (uploadError) {
        console.error('[UploadIdentity] Upload error:', uploadError);
        setUploadError(`${t('documentUploadError')}: ${uploadError.message}`);
        setIsUploading(false);
        return;
      }

      console.log('[UploadIdentity] File uploaded successfully:', uploadData.path);

      const { error: updateError } = await supabase
        .from('users')
        .update({
          identity_document_path: filePath,
          identity_validation_status: 'pending',
        })
        .eq('id', user.id);

      if (updateError) {
        console.error('[UploadIdentity] Error updating user:', updateError);
        setUploadError(`${t('documentUploadError')}: ${updateError.message}`);
        setIsUploading(false);
        return;
      }

      console.log('[UploadIdentity] Step 1 complete, moving to step 2');
      await refreshUser();
      setStep(2);
    } catch (error) {
      console.error('[UploadIdentity] Upload failed:', error);
      setUploadError(t('documentUploadError'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleTakeSelfie = async () => {
    console.log('[UploadIdentity] User tapped take selfie button');
    setSelfieError("");

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();

      if (status !== 'granted') {
        console.log('[UploadIdentity] Camera permission denied for selfie');
        setSelfieError(t('error'));
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        cameraType: ImagePicker.CameraType.front,
      });

      if (result.canceled) {
        console.log('[UploadIdentity] Selfie camera canceled');
        return;
      }

      const asset = result.assets[0];
      console.log('[UploadIdentity] Selfie taken:', asset.uri);
      setSelfieUri(asset.uri);
      setSelfieError("");
    } catch (error) {
      console.error('[UploadIdentity] Error taking selfie:', error);
      setSelfieError(t('documentUploadError'));
    }
  };

  const handleUploadSelfie = async () => {
    if (!selfieUri) {
      console.log('[UploadIdentity] No selfie provided');
      setSelfieError(t('selfieRequired'));
      return;
    }

    if (!user) {
      console.log('[UploadIdentity] No user for selfie upload');
      return;
    }

    console.log('[UploadIdentity] Starting selfie upload');
    setIsUploadingSelfie(true);
    setSelfieError("");

    try {
      const arrayBuffer = await readFileAsArrayBuffer(selfieUri);
      const selfiePath = `selfies/${user.id}_${Date.now()}.jpg`;

      console.log('[UploadIdentity] Uploading selfie to storage:', selfiePath);

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('identity-documents')
        .upload(selfiePath, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (uploadError) {
        console.error('[UploadIdentity] Selfie upload error:', uploadError);
        setSelfieError(`${t('documentUploadError')}: ${uploadError.message}`);
        setIsUploadingSelfie(false);
        return;
      }

      console.log('[UploadIdentity] Selfie uploaded successfully:', uploadData.path);

      const { error: updateError } = await supabase
        .from('users')
        .update({ selfie_path: selfiePath })
        .eq('id', user.id);

      if (updateError) {
        console.error('[UploadIdentity] Error updating selfie_path:', updateError);
        // Non-blocking: continue to pending-validation
      }

      console.log('[UploadIdentity] Selfie step complete, showing success modal');
      setShowSuccessModal(true);

      setTimeout(() => {
        setShowSuccessModal(false);
        router.replace('/pending-validation');
      }, 2000);
    } catch (error) {
      console.error('[UploadIdentity] Selfie upload failed:', error);
      setSelfieError(t('documentUploadError'));
    } finally {
      setIsUploadingSelfie(false);
    }
  };

  const statusText = user?.identity_validation_status === 'pending'
    ? t('validationPending')
    : user?.identity_validation_status === 'rejected'
    ? t('accountRejected')
    : t('identityDocument');

  const statusColor = user?.identity_validation_status === 'pending'
    ? '#FF9500'
    : user?.identity_validation_status === 'rejected'
    ? '#FF3B30'
    : '#8E8E93';

  const stepLabel = `${t('step' + step as any)} / 2`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>

        {/* Step indicator */}
        <View style={styles.stepIndicator}>
          <View style={[styles.stepDot, step >= 1 && styles.stepDotActive]} />
          <View style={[styles.stepLine, step >= 2 && styles.stepLineActive]} />
          <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]} />
        </View>
        <Text style={[styles.stepLabel, { color: colors.text + '80' }]}>
          {stepLabel}
        </Text>

        {step === 1 && (
          <>
            <View style={styles.header}>
              <IconSymbol
                ios_icon_name="person.text.rectangle.fill"
                android_material_icon_name="badge"
                size={64}
                color={colors.text}
              />
              <Text style={[styles.title, { color: colors.text }]}>
                {t('uploadIdentity')}
              </Text>
              <Text style={[styles.subtitle, { color: colors.text + '80' }]}>
                {t('identityDocument')}
              </Text>
            </View>

            <View style={[styles.statusCard, { backgroundColor: colors.card }]}>
              <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                <Text style={[styles.statusText, { color: statusColor }]}>
                  {statusText}
                </Text>
              </View>
              {user?.identity_rejection_reason && (
                <Text style={[styles.rejectionReason, { color: '#FF3B30' }]}>
                  {t('accountRejected')}: {user.identity_rejection_reason}
                </Text>
              )}
            </View>

            <View style={styles.infoSection}>
              <Text style={[styles.infoTitle, { color: colors.text }]}>
                {t('identityDocument')}:
              </Text>
              <View style={styles.infoList}>
                <View style={styles.infoItem}>
                  <IconSymbol
                    ios_icon_name="checkmark.circle.fill"
                    android_material_icon_name="check-circle"
                    size={20}
                    color="#34C759"
                    style={styles.infoIcon}
                  />
                  <Text style={[styles.infoText, { color: colors.text + '80' }]}>
                    {t('idCard')}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <IconSymbol
                    ios_icon_name="checkmark.circle.fill"
                    android_material_icon_name="check-circle"
                    size={20}
                    color="#34C759"
                    style={styles.infoIcon}
                  />
                  <Text style={[styles.infoText, { color: colors.text + '80' }]}>
                    {t('driversLicense')}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <IconSymbol
                    ios_icon_name="checkmark.circle.fill"
                    android_material_icon_name="check-circle"
                    size={20}
                    color="#34C759"
                    style={styles.infoIcon}
                  />
                  <Text style={[styles.infoText, { color: colors.text + '80' }]}>
                    {t('passport')}
                  </Text>
                </View>
              </View>
            </View>

            {selectedDocument && (
              <View style={[styles.previewCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.previewTitle, { color: colors.text }]}>
                  {t('photoSelected')}:
                </Text>
                {selectedDocument.mimeType.startsWith('image/') && (
                  <Image
                    source={{ uri: selectedDocument.uri }}
                    style={styles.previewImage}
                    resizeMode="contain"
                  />
                )}
                <Text style={[styles.previewName, { color: colors.text + '80' }]}>
                  {selectedDocument.name}
                </Text>
              </View>
            )}

            {uploadError ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>
                  {uploadError}
                </Text>
              </View>
            ) : null}

            <View style={styles.buttonContainer}>
              <TouchableOpacity
                style={[styles.button, styles.secondaryButton, { backgroundColor: colors.card }]}
                onPress={handleTakePhoto}
                disabled={isUploading}
              >
                <IconSymbol
                  ios_icon_name="camera.fill"
                  android_material_icon_name="camera"
                  size={20}
                  color={colors.text}
                  style={styles.buttonIcon}
                />
                <Text style={[styles.buttonText, { color: colors.text }]}>
                  {t('selectPhoto')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.secondaryButton, { backgroundColor: colors.card }]}
                onPress={handlePickDocument}
                disabled={isUploading}
              >
                <IconSymbol
                  ios_icon_name="folder.fill"
                  android_material_icon_name="folder"
                  size={20}
                  color={colors.text}
                  style={styles.buttonIcon}
                />
                <Text style={[styles.buttonText, { color: colors.text }]}>
                  {t('uploadIdentity')}
                </Text>
              </TouchableOpacity>

              {selectedDocument && (
                <TouchableOpacity
                  style={[styles.button, styles.primaryButton, isUploading && styles.buttonDisabled]}
                  onPress={handleUpload}
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <IconSymbol
                        ios_icon_name="arrow.up.circle.fill"
                        android_material_icon_name="cloud-upload"
                        size={20}
                        color="#fff"
                        style={styles.buttonIcon}
                      />
                      <Text style={styles.primaryButtonText}>
                        {t('next')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {step === 2 && (
          <>
            <View style={styles.header}>
              <IconSymbol
                ios_icon_name="person.crop.circle.fill"
                android_material_icon_name="face-retouching-natural"
                size={64}
                color={colors.text}
              />
              <Text style={[styles.title, { color: colors.text }]}>
                {t('selfieTitle')}
              </Text>
              <Text style={[styles.subtitle, { color: colors.text + '80' }]}>
                {t('selfieDescription')}
              </Text>
            </View>

            {selfieUri ? (
              <View style={[styles.previewCard, { backgroundColor: colors.card }]}>
                <Image
                  source={{ uri: selfieUri }}
                  style={styles.selfiePreview}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  style={styles.retakeButton}
                  onPress={() => {
                    console.log('[UploadIdentity] User tapped retake selfie');
                    setSelfieUri(null);
                    setSelfieError("");
                  }}
                >
                  <Text style={styles.retakeButtonText}>
                    {t('retakeSelfie')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.button, styles.primaryButton]}
                onPress={handleTakeSelfie}
              >
                <IconSymbol
                  ios_icon_name="camera.fill"
                  android_material_icon_name="camera-front"
                  size={20}
                  color="#fff"
                  style={styles.buttonIcon}
                />
                <Text style={styles.primaryButtonText}>
                  {t('takeSelfie')}
                </Text>
              </TouchableOpacity>
            )}

            {selfieError ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>
                  {selfieError}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.button, styles.primaryButton, (!selfieUri || isUploadingSelfie) && styles.buttonDisabled]}
              onPress={handleUploadSelfie}
              disabled={!selfieUri || isUploadingSelfie}
            >
              {isUploadingSelfie ? (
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
                  <Text style={styles.primaryButtonText}>
                    {t('next')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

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
              {t('documentUploadSuccess')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + '80' }]}>
              {t('documentWillBeDeleted')}
            </Text>
          </View>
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
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    marginTop: 8,
  },
  stepDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#8E8E93',
  },
  stepDotActive: {
    backgroundColor: '#007AFF',
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#8E8E93',
    marginHorizontal: 8,
    maxWidth: 60,
  },
  stepLineActive: {
    backgroundColor: '#007AFF',
  },
  stepLabel: {
    textAlign: 'center',
    fontSize: 13,
    marginBottom: 16,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 24,
  },
  statusCard: {
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
  },
  rejectionReason: {
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  infoSection: {
    marginBottom: 24,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  infoList: {
    gap: 12,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIcon: {
    marginRight: 12,
  },
  infoText: {
    fontSize: 16,
  },
  previewCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  previewImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 12,
  },
  selfiePreview: {
    width: 200,
    height: 200,
    borderRadius: 100,
    marginBottom: 12,
  },
  previewName: {
    fontSize: 14,
  },
  retakeButton: {
    paddingVertical: 8,
  },
  retakeButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  errorContainer: {
    backgroundColor: '#FF3B3020',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    textAlign: 'center',
  },
  buttonContainer: {
    gap: 12,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  secondaryButton: {
    // backgroundColor set dynamically
  },
  primaryButton: {
    backgroundColor: '#007AFF',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 12,
  },
  modalMessage: {
    fontSize: 16,
    textAlign: 'center',
  },
});
