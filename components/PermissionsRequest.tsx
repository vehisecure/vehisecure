
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, Linking } from 'react-native';
import { IconSymbol } from './IconSymbol';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useLanguage } from '@/contexts/LanguageContext';

interface PermissionsRequestProps {
  onComplete: () => void;
}

export function PermissionsRequest({ onComplete }: PermissionsRequestProps) {
  const { t } = useLanguage();
  const [permissions, setPermissions] = useState({
    location: false,
    camera: false,
    mediaLibrary: false,
    notifications: false,
  });

  const checkPermissions = useCallback(async () => {
    try {
      console.log('[Permissions] Checking all permissions');
      
      const locationStatus = await Location.getForegroundPermissionsAsync();
      const cameraStatus = await ImagePicker.getCameraPermissionsAsync();
      const mediaStatus = await ImagePicker.getMediaLibraryPermissionsAsync();
      const notificationStatus = await Notifications.getPermissionsAsync();

      console.log('[Permissions] Location:', locationStatus.granted);
      console.log('[Permissions] Camera:', cameraStatus.granted);
      console.log('[Permissions] Media Library:', mediaStatus.granted);
      console.log('[Permissions] Notifications:', notificationStatus.granted);

      const newPermissions = {
        location: locationStatus.granted,
        camera: cameraStatus.granted,
        mediaLibrary: mediaStatus.granted,
        notifications: notificationStatus.granted,
      };

      setPermissions(newPermissions);

      // If all permissions are granted, complete
      if (newPermissions.location && newPermissions.camera && newPermissions.mediaLibrary && newPermissions.notifications) {
        console.log('[Permissions] All permissions granted, completing');
        onComplete();
      }
    } catch (error) {
      console.error('[Permissions] Error checking permissions:', error);
    }
  }, [onComplete]);

  useEffect(() => {
    checkPermissions();
  }, [checkPermissions]);

  const requestLocationPermission = async () => {
    try {
      console.log('[Permissions] Requesting location permission');
      const { status } = await Location.requestForegroundPermissionsAsync();
      console.log('[Permissions] Location permission result:', status);
      setPermissions(prev => ({ ...prev, location: status === 'granted' }));
      checkPermissions();
    } catch (error) {
      console.error('[Permissions] Error requesting location:', error);
    }
  };

  const requestCameraPermission = async () => {
    try {
      console.log('[Permissions] Requesting camera permission');
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      console.log('[Permissions] Camera permission result:', status);
      setPermissions(prev => ({ ...prev, camera: status === 'granted' }));
      checkPermissions();
    } catch (error) {
      console.error('[Permissions] Error requesting camera:', error);
    }
  };

  const requestMediaLibraryPermission = async () => {
    try {
      console.log('[Permissions] Requesting media library permission');
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      console.log('[Permissions] Media library permission result:', status);
      setPermissions(prev => ({ ...prev, mediaLibrary: status === 'granted' }));
      checkPermissions();
    } catch (error) {
      console.error('[Permissions] Error requesting media library:', error);
    }
  };

  const requestNotificationPermission = async () => {
    try {
      console.log('[Permissions] Requesting notification permission');
      
      // On Android 13+, we need to create a notification channel first
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Notifications par défaut',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#007AFF',
        });
      }
      
      const { status } = await Notifications.requestPermissionsAsync();
      console.log('[Permissions] Notification permission result:', status);
      setPermissions(prev => ({ ...prev, notifications: status === 'granted' }));
      checkPermissions();
    } catch (error) {
      console.error('[Permissions] Error requesting notifications:', error);
    }
  };

  const openSettings = () => {
    console.log('[Permissions] Opening settings');
    Linking.openSettings();
  };

  const allGranted = permissions.location && permissions.camera && permissions.mediaLibrary && permissions.notifications;

  if (allGranted) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <IconSymbol
          ios_icon_name="lock.shield.fill"
          android_material_icon_name="security"
          size={64}
          color="#007AFF"
        />
        <Text style={styles.title}>Permissions requises</Text>
        <Text style={styles.subtitle}>
          L&apos;application nécessite les permissions suivantes pour fonctionner correctement :
        </Text>

        <View style={styles.permissionsList}>
          <View style={styles.permissionItem}>
            <IconSymbol
              ios_icon_name="location.fill"
              android_material_icon_name="location-on"
              size={24}
              color={permissions.location ? "#34C759" : "#8E8E93"}
            />
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Localisation</Text>
              <Text style={styles.permissionDescription}>
                Pour localiser les véhicules retrouvés
              </Text>
            </View>
            {!permissions.location && (
              <TouchableOpacity
                style={styles.grantButton}
                onPress={requestLocationPermission}
              >
                <Text style={styles.grantButtonText}>Autoriser</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.permissionItem}>
            <IconSymbol
              ios_icon_name="camera.fill"
              android_material_icon_name="camera"
              size={24}
              color={permissions.camera ? "#34C759" : "#8E8E93"}
            />
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Appareil photo</Text>
              <Text style={styles.permissionDescription}>
                Pour prendre des photos des documents
              </Text>
            </View>
            {!permissions.camera && (
              <TouchableOpacity
                style={styles.grantButton}
                onPress={requestCameraPermission}
              >
                <Text style={styles.grantButtonText}>Autoriser</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.permissionItem}>
            <IconSymbol
              ios_icon_name="photo.fill"
              android_material_icon_name="photo"
              size={24}
              color={permissions.mediaLibrary ? "#34C759" : "#8E8E93"}
            />
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Galerie</Text>
              <Text style={styles.permissionDescription}>
                Pour sélectionner des photos depuis la galerie
              </Text>
            </View>
            {!permissions.mediaLibrary && (
              <TouchableOpacity
                style={styles.grantButton}
                onPress={requestMediaLibraryPermission}
              >
                <Text style={styles.grantButtonText}>Autoriser</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.permissionItem}>
            <IconSymbol
              ios_icon_name="bell.fill"
              android_material_icon_name="notifications"
              size={24}
              color={permissions.notifications ? "#34C759" : "#8E8E93"}
            />
            <View style={styles.permissionText}>
              <Text style={styles.permissionTitle}>Notifications</Text>
              <Text style={styles.permissionDescription}>
                Pour recevoir des alertes sur vos véhicules
              </Text>
            </View>
            {!permissions.notifications && (
              <TouchableOpacity
                style={styles.grantButton}
                onPress={requestNotificationPermission}
              >
                <Text style={styles.grantButtonText}>Autoriser</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <TouchableOpacity style={styles.settingsButton} onPress={openSettings}>
          <Text style={styles.settingsButtonText}>Ouvrir les paramètres</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  content: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#8E8E93',
    textAlign: 'center',
    marginBottom: 24,
  },
  permissionsList: {
    width: '100%',
    marginBottom: 24,
  },
  permissionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  permissionText: {
    flex: 1,
    marginLeft: 12,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  permissionDescription: {
    fontSize: 12,
    color: '#8E8E93',
  },
  grantButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  grantButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  settingsButton: {
    backgroundColor: '#E5E5EA',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    width: '100%',
  },
  settingsButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
