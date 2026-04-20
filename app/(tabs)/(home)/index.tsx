
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  Image,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { IconSymbol } from "@/components/IconSymbol";
import { NotificationBell } from "@/components/NotificationBell";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useFocusEffect, useRouter } from "expo-router";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { decode } from "base64-arraybuffer";
import { BACKEND_URL } from "@/utils/api";
import { useInterstitialAd } from "@/hooks/useInterstitialAd";

interface SearchResult {
  found: boolean;
  isStolen: boolean;
  isOwnVehicle?: boolean;
  vehicleType?: string;
  licensePlate?: string;
  vehicleId?: string;
  ownerId?: string;
  foundLocation?: {
    latitude: string;
    longitude: string;
    address?: string;
  };
}

type CommunityStats = {
  vehicles: number;
  stolen: number;
  found: number;
  users: number;
};

export default function HomeScreen() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { showAdThenAction } = useInterstitialAd();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [lastRefreshTime, setLastRefreshTime] = useState(Date.now());
  const [communityStats, setCommunityStats] = useState<CommunityStats>({ vehicles: 0, stolen: 0, found: 0, users: 0 });
  const [statsLoading, setStatsLoading] = useState(true);

  // Photo report state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [reportPhoto, setReportPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Track whether the current stolen vehicle already has a pending found report
  const [hasFoundReport, setHasFoundReport] = useState(false);

  const notifiedVehiclesRef = useRef<Set<string>>(new Set());
  const statsRef = useRef<CommunityStats>({ vehicles: 0, stolen: 0, found: 0, users: 0 });

  useEffect(() => {
    let cancelled = false;

    const fetchStats = async () => {
      try {
        const statsUrl = 'https://vidgdwhshnqwgwuqhhmh.supabase.co/functions/v1/api-stats';
        console.log('[Stats] Fetching stats from:', statsUrl);
        const response = await fetch(statsUrl);
        if (!response.ok) {
          const text = await response.text();
          console.warn('[Stats] /api/stats error', response.status, text.slice(0, 200));
          if (!cancelled) setStatsLoading(false);
          return;
        }
        const data = await response.json();
        console.log('[Stats] Response:', data);
        const next: CommunityStats = {
          vehicles: Number(data.total_vehicles ?? statsRef.current.vehicles),
          stolen: Number(data.stolen_vehicles ?? statsRef.current.stolen),
          found: Number(data.found_vehicles ?? statsRef.current.found),
          users: Number(data.total_users ?? statsRef.current.users),
        };
        if (cancelled) return;
        statsRef.current = next;
        setCommunityStats(next);
        setStatsLoading(false);
      } catch (err) {
        console.warn('[Stats] fetch error:', err);
        if (!cancelled) setStatsLoading(false);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const checkAndRequestLocationPermission = async (): Promise<boolean> => {
    console.log('[Home] Checking location permission before search');
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'granted') {
      console.log('[Home] Location permission already granted');
      return true;
    }
    console.log('[Home] Location permission not granted, requesting...');
    const { status: newStatus } = await Location.requestForegroundPermissionsAsync();
    if (newStatus === 'granted') {
      console.log('[Home] Location permission granted after request');
      return true;
    }
    console.log('[Home] Location permission denied after request');
    return false;
  };

  const handleSearch = useCallback(async (silent = false, shouldNotify = true) => {
    if (!searchQuery.trim()) {
      return;
    }

    if (!silent) {
      console.log('[Home] Search button pressed for vehicle:', searchQuery);
      setLocationError("");

      // TÂCHE 1: Vérification permission localisation avant la recherche
      const hasPermission = await checkAndRequestLocationPermission();
      if (!hasPermission) {
        console.log('[Home] Search blocked: location permission denied');
        setLocationError(t('locationPermissionRequired'));
        return;
      }
    }

    setIsLoading(true);

    try {
      const { data: vehicles, error } = await supabase
        .from('vehicles')
        .select('*, theft_reports(*)')
        .ilike('license_plate', searchQuery.trim())
        .limit(1);

      if (error) throw error;

      if (!vehicles || vehicles.length === 0) {
        setSearchResult({
          found: false,
          isStolen: false,
        });
      } else {
        const vehicle = vehicles[0];

        // Block owner from searching their own vehicle
        if (vehicle.user_id === user?.id) {
          console.log('[Home] Search blocked: user is the owner of this vehicle');
          setSearchResult({
            found: false,
            isStolen: false,
            isOwnVehicle: true,
          });
          if (!silent) setShowResultModal(true);
          return;
        }

        const activeTheftReport = vehicle.theft_reports?.find((r: any) => !r.resolved_at);
        const isStolen = vehicle.status === 'stolen' && activeTheftReport?.police_complaint_status === 'approved';

        // Check for existing pending found report (fresh fetch, no cache)
        let foundReportExists = false;
        if (isStolen) {
          const { data: foundReports } = await supabase
            .from('found_vehicle_reports')
            .select('id')
            .eq('vehicle_id', vehicle.id)
            .eq('status', 'pending')
            .limit(1);
          foundReportExists = !!(foundReports && foundReports.length > 0);
          console.log('[Home] Found report exists for vehicle:', vehicle.id, foundReportExists);
        }
        setHasFoundReport(foundReportExists);

        setSearchResult({
          found: true,
          isStolen,
          vehicleType: vehicle.type,
          licensePlate: vehicle.license_plate,
          vehicleId: vehicle.id,
          ownerId: vehicle.user_id,
        });

        if (isStolen && user && shouldNotify && !notifiedVehiclesRef.current.has(vehicle.id)) {
          console.log('[Home] Vehicle is stolen, notifying friends (first time only)');
          
          notifiedVehiclesRef.current.add(vehicle.id);
          
          const location = await getCurrentLocation();
          
          console.log('[Home] Location obtained for friends notification:', location);

          try {
            console.log('[Home] 👥 Fetching friends who have access to this vehicle');
            
            const { data: shares, error: sharesError } = await supabase
              .from('vehicle_alert_shares')
              .select('shared_with_user_id')
              .eq('vehicle_id', vehicle.id)
              .eq('owner_user_id', vehicle.user_id);

            if (sharesError) {
              console.error('[Home] ❌ Error fetching vehicle shares:', sharesError);
            } else if (shares && shares.length > 0) {
              console.log('[Home] ✅ Found', shares.length, 'friends to notify');

              const friendNotificationMetadata = {
                type: 'friend_vehicle_found',
                vehicle_id: vehicle.id,
                license_plate: vehicle.license_plate,
                owner_user_id: vehicle.user_id,
                found_by_user_id: user.id,
                latitude: location?.latitude || null,
                longitude: location?.longitude || null,
              };

              const friendNotifications = shares.map((share) => ({
                user_id: share.shared_with_user_id,
                type: 'vehicle_found',
                title: 'Véhicule d\'un ami retrouvé',
                message: `Le véhicule ${vehicle.license_plate} de votre ami a été retrouvé.`,
                metadata: friendNotificationMetadata,
                related_entity_id: vehicle.id,
                related_entity_type: 'vehicle',
              }));

              const { error: friendNotifError } = await supabase
                .from('notifications')
                .insert(friendNotifications);

              if (friendNotifError) {
                console.error('[Home] ❌ Error creating friend notifications:', friendNotifError);
              } else {
                console.log('[Home] ✅ Friend notifications created successfully');
              }

              const friendUserIds = shares.map((s) => s.shared_with_user_id);
              
              console.log('[Home] 📤 Sending push notifications to friends via Edge Function');
              
              const { data: friendPushResult, error: friendPushError } = await supabase.functions.invoke('send-push-notification', {
                body: {
                  userIds: friendUserIds,
                  title: 'Véhicule d\'un ami retrouvé !',
                  message: `Le véhicule ${vehicle.license_plate} de votre ami a été retrouvé.`,
                  data: friendNotificationMetadata,
                },
              });

              if (friendPushError) {
                console.error('[Home] ❌ Error sending push notifications to friends:', friendPushError);
              } else {
                console.log('[Home] ✅ Push notifications sent to friends:', friendPushResult);
              }
            } else {
              console.log('[Home] ℹ️ No friends have access to this vehicle');
            }
          } catch (friendError) {
            console.error('[Home] ❌ Error notifying friends:', friendError);
          }

          console.log('[Home] 🎉 Friends notified of found vehicle (one time only). Owner will be notified after photo submission.');
        } else if (isStolen && user && notifiedVehiclesRef.current.has(vehicle.id)) {
          console.log('[Home] ℹ️ Vehicle already notified in this session, skipping duplicate notification');
        }
      }

      if (!silent) {
        setShowResultModal(true);
      }
    } catch (error) {
      console.error('[Home] ❌ Search error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, user, t]);

  const getCurrentLocation = async () => {
    try {
      console.log('[Home] 📍 Getting current location');
      
      const { status } = await Location.getForegroundPermissionsAsync();
      
      if (status !== 'granted') {
        console.log('[Home] ⚠️ Location permission not granted');
        return null;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      console.log('[Home] ✅ Location obtained:', location.coords.latitude, location.coords.longitude);

      return {
        latitude: location.coords.latitude.toString(),
        longitude: location.coords.longitude.toString(),
      };
    } catch (error) {
      console.error('[Home] ❌ Error getting location:', error);
      return null;
    }
  };

  useFocusEffect(
    useCallback(() => {
      const interval = setInterval(() => {
        const now = Date.now();
        if (now - lastRefreshTime > 60000) {
          setLastRefreshTime(now);
        }
        if (searchResult) {
          handleSearch(true, false);
        }
      }, 1000);

      return () => clearInterval(interval);
    }, [searchResult, lastRefreshTime, handleSearch])
  );

  // TÂCHE 4: L'utilisateur clique "Oui" (véhicule volé) → ouvre le modal photo
  const handleConfirmStolen = async () => {
    console.log('[Home] User confirmed vehicle is stolen, opening photo modal');
    setShowResultModal(false);
    setReportPhoto(null);
    setPhotoError("");
    setShowPhotoModal(true);
  };

  // TÂCHE 4: Prendre une photo avec la caméra
  const handleTakePhoto = async () => {
    console.log('[Home] User tapped take photo with camera');
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      console.log('[Home] Camera permission denied');
      setPhotoError(t('cameraPermissionRequired'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
    });
    if (!result.canceled && result.assets.length > 0) {
      console.log('[Home] Photo taken with camera:', result.assets[0].uri);
      setReportPhoto(result.assets[0].uri);
      setPhotoError("");
    }
  };

  // TÂCHE 4: Soumettre le signalement avec photo pour validation admin
  const handleSubmitReport = async () => {
    console.log('[Home] User tapped submit report button');

    if (!reportPhoto) {
      console.log('[Home] No photo provided, blocking submission');
      setPhotoError(t('photoRequired'));
      return;
    }

    if (!searchResult?.vehicleId || !user) {
      console.log('[Home] Missing vehicle or user data');
      return;
    }

    setIsSubmittingReport(true);
    setPhotoError("");

    try {
      // Get current location
      const location = await getCurrentLocation();
      console.log('[Home] Location for report:', location);

      // Upload photo to Supabase Storage
      console.log('[Home] 📤 Uploading photo to found-vehicle-photos bucket');
      const photoFileName = `${user.id}_${searchResult.vehicleId}_${Date.now()}.jpg`;

      let uploadBody: ArrayBuffer;
      if (Platform.OS === 'web') {
        console.log('[Home] 📦 Web platform — fetching photo as ArrayBuffer');
        const fetchResponse = await fetch(reportPhoto);
        uploadBody = await fetchResponse.arrayBuffer();
      } else {
        console.log('[Home] 📦 Native platform — reading photo as base64 via FileSystem');
        const base64 = await FileSystem.readAsStringAsync(reportPhoto, {
          encoding: FileSystem.EncodingType.Base64,
        });
        uploadBody = decode(base64);
      }
      console.log('[Home] 📦 Photo data ready for upload, size:', uploadBody.byteLength);

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('found-vehicle-photos')
        .upload(photoFileName, uploadBody, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        console.error('[Home] ❌ Photo upload error:', uploadError);
        setPhotoError(t('photoUploadError'));
        setIsSubmittingReport(false);
        return;
      }

      console.log('[Home] ✅ Photo uploaded:', uploadData.path);

      const { data: publicUrlData } = supabase.storage
        .from('found-vehicle-photos')
        .getPublicUrl(uploadData.path);

      const photoUrl = publicUrlData.publicUrl;
      console.log('[Home] Photo public URL:', photoUrl);

      // Create found_vehicle_reports record — saved directly, no admin validation needed
      console.log('[Home] 📝 Creating found_vehicle_reports record');
      const finderLat = location ? parseFloat(location.latitude) : null;
      const finderLng = location ? parseFloat(location.longitude) : null;
      const { data: insertedReport, error: reportError } = await supabase
        .from('found_vehicle_reports')
        .insert({
          vehicle_id: searchResult.vehicleId,
          reporter_user_id: user.id,
          photo_url: photoUrl,
          reporter_latitude: finderLat,
          reporter_longitude: finderLng,
          finder_latitude: finderLat,
          finder_longitude: finderLng,
          status: 'pending',
        })
        .select('id')
        .single();

      if (reportError) {
        console.error('[Home] ❌ Error creating found_vehicle_reports:', reportError);
        setPhotoError(t('reportSubmitError'));
        setIsSubmittingReport(false);
        return;
      }

      console.log('[Home] ✅ Found vehicle report created and saved directly (no admin validation)');

      const vehicleId = searchResult.vehicleId;
      const publicUrl = photoUrl;

      // Notify vehicle owner
      try {
        console.log('[Home] 📤 Fetching vehicle owner to send notification');
        const { data: vehicleOwner } = await supabase
          .from('vehicles')
          .select('user_id, users!inner(fcm_token, expo_push_token)')
          .eq('id', vehicleId)
          .single();

        if (vehicleOwner) {
          console.log('[Home] 📝 Inserting notification for owner:', vehicleOwner.user_id);
          await supabase.from('notifications').insert({
            user_id: vehicleOwner.user_id,
            title: t('vehicle_spotted_title'),
            message: t('vehicle_spotted_message'),
            type: 'found_vehicle_confirmation',
            metadata: {
              reportId: insertedReport.id,
              photoUrl: publicUrl,
              vehicleId: vehicleId,
            },
            is_read: false,
          });

          console.log('[Home] 📤 Sending push notification to owner via Edge Function (no location until confirmed)');
          await supabase.functions.invoke('send-push-notification', {
            body: {
              userId: vehicleOwner.user_id,
              title: t('vehicle_spotted_title'),
              body: t('vehicle_spotted_message'),
              data: {
                type: 'found_vehicle_confirmation',
                reportId: insertedReport.id,
                photoUrl: publicUrl,
                vehicleId: vehicleId,
              },
            },
          });
          console.log('[Home] ✅ Owner notified of found vehicle report (location withheld until confirmation)');
        }
      } catch (ownerNotifError) {
        console.error('[Home] ❌ Error notifying vehicle owner (non-blocking):', ownerNotifError);
      }

      // Reset state
      setShowPhotoModal(false);
      setReportPhoto(null);
      setSearchQuery("");
      setSearchResult(null);
      notifiedVehiclesRef.current.clear();

      Alert.alert(
        t('thankYouTitle'),
        t('thankYouMessage'),
        [{ text: t('ok') }]
      );
    } catch (error) {
      console.error('[Home] ❌ Error submitting report:', error);
      setPhotoError(t('reportSubmitError'));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleViewFinderLocation = async (vehicleId: string, licensePlate: string) => {
    console.log('[Home] User tapped viewFinderLocation for vehicle:', vehicleId);
    try {
      const { data: reports, error } = await supabase
        .from('found_vehicle_reports')
        .select('finder_latitude, finder_longitude')
        .eq('vehicle_id', vehicleId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error('[Home] Error fetching found_vehicle_report:', error);
        return;
      }

      if (!reports || reports.length === 0) {
        console.log('[Home] No pending found_vehicle_report found for vehicle:', vehicleId);
        return;
      }

      const report = reports[0];
      console.log('[Home] Navigating to found-vehicle-map with finder location:', report.finder_latitude, report.finder_longitude);
      router.push({
        pathname: '/found-vehicle-map',
        params: {
          finder_latitude: String(report.finder_latitude ?? ''),
          finder_longitude: String(report.finder_longitude ?? ''),
          licensePlate,
          vehicleId,
        },
      });
    } catch (err) {
      console.error('[Home] Exception in handleViewFinderLocation:', err);
    }
  };

  const handleConfirmNotStolen = () => {
    console.log('[Home] User confirmed vehicle is NOT stolen');
    setShowResultModal(false);
    // Delay clearing searchResult so the modal close animation finishes
    // before the content changes (prevents "Véhicule non trouvé" flash)
    setTimeout(() => {
      setSearchQuery("");
      setSearchResult(null);
      setHasFoundReport(false);
      notifiedVehiclesRef.current.clear();
    }, 300);
  };

  const searchQueryDisplay = searchQuery;
  const resultFoundText = searchResult?.isOwnVehicle
    ? t('ownVehicleTitle')
    : (searchResult?.isStolen
      ? t('vehicleStolenTitle')
      : (searchResult?.found
        ? t('vehicleNotStolenTitle')
        : t('vehicleNotFound')));
  const resultMessageText = searchResult?.isOwnVehicle
    ? t('ownVehicleMessage')
    : (searchResult?.isStolen
      ? t('vehicleStolenMessage')
      : (searchResult?.found
        ? t('vehicleNotStolenMessage')
        : t('vehicleNotFound')));

  const statsUsersCount = String(communityStats.users);
  const statsVehiclesCount = String(communityStats.vehicles);
  const statsStolenCount = String(communityStats.stolen);
  const statsFoundCount = String(communityStats.found);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            {t('searchTitle')}
          </Text>
                    <NotificationBell />
          
<Text style={[styles.subtitle, { color: colors.text + '80' }]}>
            {t('searchSubtitle')}
          </Text>
        </View>

        <View style={styles.searchContainer}>
          <View style={[styles.inputContainer, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="magnifyingglass"
              android_material_icon_name="search"
              size={20}
              color={colors.text + '80'}
              style={styles.searchIcon}
            />
            <TextInput
              style={[styles.input, { color: colors.text }]}
              placeholder={t('searchPlaceholder')}
              placeholderTextColor={colors.text + '80'}
              value={searchQueryDisplay}
              onChangeText={(text) => {
                setSearchQuery(text.replace(/\s/g, ''));
                setLocationError("");
              }}
              autoCapitalize="characters"
              onSubmitEditing={() => handleSearch(false, true)}
            />
          </View>

          {locationError ? (
            <Text style={styles.locationErrorText}>
              {locationError}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.searchButton, isLoading && styles.searchButtonDisabled]}
            onPress={() => {
              console.log('[Home] User tapped Rechercher button');
              showAdThenAction(() => handleSearch(false, true));
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.searchButtonText}>{t('search')}</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.statsSection}>
          <Text style={[styles.statsSectionTitle, { color: colors.text }]}>
            {t('communityStats')}
          </Text>
          {statsLoading ? (
            <ActivityIndicator size="small" color={colors.text} style={styles.statsLoader} />
          ) : (
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { backgroundColor: colors.card }]}>
                <IconSymbol
                  ios_icon_name="person.2.fill"
                  android_material_icon_name="group"
                  size={28}
                  color="#007AFF"
                />
                <Text style={[styles.statCardValue, { color: colors.text }]}>
                  {statsUsersCount}
                </Text>
                <Text style={[styles.statCardLabel, { color: colors.text + '80' }]}>
                  {t('registeredUsers')}
                </Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: colors.card }]}>
                <IconSymbol
                  ios_icon_name="car.fill"
                  android_material_icon_name="directions-car"
                  size={28}
                  color="#34C759"
                />
                <Text style={[styles.statCardValue, { color: colors.text }]}>
                  {statsVehiclesCount}
                </Text>
                <Text style={[styles.statCardLabel, { color: colors.text + '80' }]}>
                  {t('registeredVehicles')}
                </Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: colors.card }]}>
                <IconSymbol
                  ios_icon_name="exclamationmark.triangle.fill"
                  android_material_icon_name="warning"
                  size={28}
                  color="#FF3B30"
                />
                <Text style={[styles.statCardValue, { color: colors.text }]}>
                  {statsStolenCount}
                </Text>
                <Text style={[styles.statCardLabel, { color: colors.text + '80' }]}>
                  {t('reportedStolen')}
                </Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: colors.card }]}>
                <IconSymbol
                  ios_icon_name="checkmark.seal.fill"
                  android_material_icon_name="verified"
                  size={28}
                  color="#FF9500"
                />
                <Text style={[styles.statCardValue, { color: colors.text }]}>
                  {statsFoundCount}
                </Text>
                <Text style={[styles.statCardLabel, { color: colors.text + '80' }]}>
                  {t('vehiclesFound')}
                </Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Result modal */}
      <Modal
        visible={showResultModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResultModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name={searchResult?.isStolen ? "exclamationmark.triangle.fill" : (searchResult?.found ? "checkmark.shield.fill" : "checkmark.circle.fill")}
              android_material_icon_name={searchResult?.isStolen ? "warning" : (searchResult?.found ? "verified-user" : "check-circle")}
              size={64}
              color={searchResult?.isStolen ? "#FF3B30" : "#34C759"}
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {resultFoundText}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + '80' }]}>
              {resultMessageText}
            </Text>
            
            {searchResult?.isOwnVehicle ? (
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setShowResultModal(false);
                  setSearchResult(null);
                }}
              >
                <Text style={styles.modalButtonText}>{t('ok')}</Text>
              </TouchableOpacity>
            ) : searchResult?.found && !searchResult?.isStolen ? (
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: '#34C759' }]}
                onPress={() => {
                  console.log('[Home] User acknowledged vehicle is not stolen, closing modal');
                  handleConfirmNotStolen();
                }}
              >
                <Text style={styles.modalButtonText}>{t('ok')}</Text>
              </TouchableOpacity>
            ) : searchResult?.isStolen ? (
              <View style={styles.stolenActions}>
                {hasFoundReport && searchResult.vehicleId && searchResult.licensePlate ? (
                  <TouchableOpacity
                    style={[styles.viewFinderButton]}
                    onPress={() => {
                      console.log('[Home] User tapped viewFinderLocation button for vehicle:', searchResult.vehicleId);
                      setShowResultModal(false);
                      handleViewFinderLocation(searchResult.vehicleId!, searchResult.licensePlate!);
                    }}
                  >
                    <IconSymbol
                      ios_icon_name="map.fill"
                      android_material_icon_name="map"
                      size={18}
                      color="#fff"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.viewFinderButtonText}>{t('viewFinderLocation')}</Text>
                  </TouchableOpacity>
                ) : null}
                <View style={styles.yesNoButtons}>
                  <TouchableOpacity
                    style={[styles.yesNoButton, styles.noButton]}
                    onPress={handleConfirmNotStolen}
                  >
                    <Text style={styles.noButtonText}>{t('notSeenVehicle')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.yesNoButton, styles.yesButton]}
                    onPress={handleConfirmStolen}
                  >
                    <Text style={styles.yesButtonText}>{t('seenVehicle')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setShowResultModal(false);
                  setSearchQuery("");
                  setSearchResult(null);
                  notifiedVehiclesRef.current.clear();
                }}
              >
                <Text style={styles.modalButtonText}>{t('ok')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* Photo report modal (TÂCHE 4) */}
      <Modal
        visible={showPhotoModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowPhotoModal(false);
          setReportPhoto(null);
          setPhotoError("");
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.photoModalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('photoVehicleModalTitle')}
            </Text>
            <Text style={[styles.modalMessage, { color: colors.text + '80' }]}>
              {t('photoVehicleModalMessage')}
            </Text>

            {reportPhoto ? (
              <View style={styles.photoPreviewContainer}>
                <Image source={{ uri: reportPhoto }} style={styles.photoPreview} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.changePhotoButton}
                  onPress={() => {
                    console.log('[Home] User tapped change photo');
                    setReportPhoto(null);
                  }}
                >
                  <Text style={styles.changePhotoText}>{t('changePhotoLabel')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.photoPickerButtons}>
                <TouchableOpacity
                  style={[styles.photoPickerButton, { backgroundColor: '#007AFF' }]}
                  onPress={handleTakePhoto}
                >
                  <IconSymbol
                    ios_icon_name="camera.fill"
                    android_material_icon_name="camera-alt"
                    size={24}
                    color="#fff"
                  />
                  <Text style={styles.photoPickerButtonText}>{t('takePhotoLabel')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {photoError ? (
              <Text style={styles.photoErrorText}>{photoError}</Text>
            ) : null}

            <TouchableOpacity
              style={[styles.submitReportButton, isSubmittingReport && styles.searchButtonDisabled]}
              onPress={() => {
                console.log('[Home] User tapped Envoyer le signalement button');
                showAdThenAction(() => handleSubmitReport());
              }}
              disabled={isSubmittingReport}
            >
              {isSubmittingReport ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitReportButtonText}>{t('sendReport')}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelReportButton}
              onPress={() => {
                console.log('[Home] User cancelled photo report');
                setShowPhotoModal(false);
                setReportPhoto(null);
                setPhotoError("");
              }}
            >
              <Text style={[styles.cancelReportText, { color: colors.text + '80' }]}>{t('cancel')}</Text>
            </TouchableOpacity>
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
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    alignItems: "center",
    marginBottom: 32,
    marginTop: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
  },
  searchContainer: {
    width: "100%",
    marginBottom: 32,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 8,
  },
  searchIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 13,
  },
  locationErrorText: {
    color: "#FF3B30",
    fontSize: 13,
    marginBottom: 8,
    paddingHorizontal: 4,
    lineHeight: 18,
  },
  searchButton: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  searchButtonDisabled: {
    opacity: 0.6,
  },
  searchButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
  statsSection: {
    marginBottom: 24,
  },
  statsSectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 16,
  },
  statsLoader: {
    marginVertical: 24,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statCard: {
    width: "47%",
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    gap: 8,
  },
  statCardValue: {
    fontSize: 28,
    fontWeight: "bold",
  },
  statCardLabel: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    maxWidth: 400,
  },
  photoModalContent: {
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    width: "100%",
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
    marginBottom: 24,
    lineHeight: 24,
  },
  stolenActions: {
    width: "100%",
    gap: 12,
  },
  viewFinderButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF9500",
    borderRadius: 12,
    paddingVertical: 14,
    width: "100%",
  },
  viewFinderButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  yesNoButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  yesNoButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  yesButton: {
    backgroundColor: "#FF3B30",
  },
  yesButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  noButton: {
    backgroundColor: "#34C759",
  },
  noButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  modalButton: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    minWidth: 120,
  },
  modalButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  photoPickerButtons: {
    width: "100%",
    gap: 12,
    marginBottom: 16,
  },
  photoPickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 10,
  },
  photoPickerButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  photoPreviewContainer: {
    width: "100%",
    marginBottom: 16,
    alignItems: "center",
  },
  photoPreview: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    marginBottom: 8,
  },
  changePhotoButton: {
    paddingVertical: 8,
  },
  changePhotoText: {
    color: "#007AFF",
    fontSize: 14,
    fontWeight: "600",
  },
  photoErrorText: {
    color: "#FF3B30",
    fontSize: 13,
    textAlign: "center",
    marginBottom: 12,
    lineHeight: 18,
  },
  submitReportButton: {
    backgroundColor: "#FF3B30",
    borderRadius: 12,
    height: 52,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  submitReportButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  cancelReportButton: {
    paddingVertical: 12,
  },
  cancelReportText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
