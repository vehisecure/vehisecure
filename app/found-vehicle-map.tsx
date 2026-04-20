
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
  Linking,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { Map } from "@/components/Map";
import * as Location from "expo-location";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function FoundVehicleMapScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { latitude, longitude, licensePlate, vehicleId, finderLatitude, finderLongitude } = useLocalSearchParams();
  const { user } = useAuth();
  const { t } = useLanguage();

  const [isLoading, setIsLoading] = useState(false);
  const [isMarkingFound, setIsMarkingFound] = useState(false);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [dbLocation, setDbLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    console.log('[FoundVehicleMap] Loading map with coordinates:', latitude, longitude, 'vehicleId:', vehicleId);
    loadUserLocation();
    // If no coords passed via params but vehicleId is provided, fetch from DB
    const latNum = parseFloat(latitude as string);
    const lngNum = parseFloat(longitude as string);
    const finderLatNum = parseFloat(finderLatitude as string);
    const finderLngNum = parseFloat(finderLongitude as string);
    const hasParamCoords = (!isNaN(latNum) && !isNaN(lngNum)) || (!isNaN(finderLatNum) && !isNaN(finderLngNum));
    if (!hasParamCoords && vehicleId) {
      fetchLocationFromDb(vehicleId as string);
    }
  }, [latitude, longitude, vehicleId, finderLatitude, finderLongitude]);

  const fetchLocationFromDb = async (vId: string) => {
    console.log('[FoundVehicleMap] Fetching location from DB for vehicleId:', vId);
    setIsFetchingLocation(true);
    try {
      const { data, error } = await supabase
        .from('found_vehicle_reports')
        .select('finder_latitude, finder_longitude, reporter_latitude, reporter_longitude')
        .eq('vehicle_id', vId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error('[FoundVehicleMap] Error fetching location from DB:', error);
        return;
      }

      if (!data || data.length === 0) {
        console.log('[FoundVehicleMap] No found_vehicle_reports found for vehicle:', vId);
        return;
      }

      const report = data[0];
      const lat = report.finder_latitude ?? report.reporter_latitude;
      const lng = report.finder_longitude ?? report.reporter_longitude;

      if (lat != null && lng != null) {
        console.log('[FoundVehicleMap] DB location found:', lat, lng);
        setDbLocation({ latitude: Number(lat), longitude: Number(lng) });
      } else {
        console.log('[FoundVehicleMap] No valid coordinates in DB report');
      }
    } catch (err) {
      console.error('[FoundVehicleMap] Exception fetching location from DB:', err);
    } finally {
      setIsFetchingLocation(false);
    }
  };

  const loadUserLocation = async () => {
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      
      if (status !== 'granted') {
        console.log('[FoundVehicleMap] Location permission not granted');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      setUserLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      console.log('[FoundVehicleMap] User location loaded');
    } catch (error) {
      console.error('[FoundVehicleMap] Error loading user location:', error);
    }
  };

  const handleMarkFound = async () => {
    if (!vehicleId || !user) {
      Alert.alert(t('error'), t('vehicleLocation'));
      return;
    }
    console.log('[FoundVehicleMap] User tapped mark as found, vehicleId:', vehicleId);
    setIsMarkingFound(true);
    try {
      const { data: activeReport } = await supabase
        .from('theft_reports')
        .select('id')
        .eq('vehicle_id', vehicleId)
        .is('resolved_at', null)
        .maybeSingle();

      const { error: vehicleError } = await supabase
        .from('vehicles')
        .update({ status: 'found' })
        .eq('id', vehicleId);

      if (vehicleError) {
        console.error('[FoundVehicleMap] Error updating vehicle status:', vehicleError);
        Alert.alert(t('error'), t('retry'));
        return;
      }

      if (activeReport?.id) {
        await supabase
          .from('theft_reports')
          .update({ resolved_at: new Date().toISOString(), found_by_user_id: user.id })
          .eq('id', activeReport.id);
      }

      console.log('[FoundVehicleMap] Vehicle marked as found successfully');
      Alert.alert(
        t('foundVehicleMap'),
        t('success'),
        [{ text: t('ok'), onPress: () => router.back() }]
      );
    } catch (err: any) {
      console.error('[FoundVehicleMap] Error marking found:', err?.message || err);
      Alert.alert(t('error'), t('retry'));
    } finally {
      setIsMarkingFound(false);
    }
  };

  const handleNavigate = async () => {
    if (!latitude || !longitude) {
      console.warn('[FoundVehicleMap] Missing coordinates');
      Alert.alert(t('error'), t('vehicleLocation'));
      return;
    }

    console.log('[FoundVehicleMap] Opening navigation to:', latitude, longitude);
    setIsLoading(true);

    try {
      const vehicleLat = parseFloat(latitude as string);
      const vehicleLng = parseFloat(longitude as string);

      // Build the appropriate URL based on platform
      let url = '';
      
      if (Platform.OS === 'ios') {
        // iOS: Use Apple Maps
        url = `maps://app?daddr=${vehicleLat},${vehicleLng}&dirflg=d`;
        console.log('[FoundVehicleMap] Opening Apple Maps with URL:', url);
      } else if (Platform.OS === 'android') {
        // Android: Use Google Maps
        url = `google.navigation:q=${vehicleLat},${vehicleLng}&mode=d`;
        console.log('[FoundVehicleMap] Opening Google Maps with URL:', url);
      } else {
        // Web: Use Google Maps web
        url = `https://www.google.com/maps/dir/?api=1&destination=${vehicleLat},${vehicleLng}&travelmode=driving`;
        console.log('[FoundVehicleMap] Opening Google Maps web with URL:', url);
      }

      // Check if the URL can be opened
      const canOpen = await Linking.canOpenURL(url);
      
      if (canOpen) {
        console.log('[FoundVehicleMap] Opening GPS navigation app');
        await Linking.openURL(url);
      } else {
        console.warn('[FoundVehicleMap] Cannot open maps app, trying fallback');
        
        // Fallback to generic geo URL
        const fallbackUrl = `geo:${vehicleLat},${vehicleLng}?q=${vehicleLat},${vehicleLng}`;
        const canOpenFallback = await Linking.canOpenURL(fallbackUrl);
        
        if (canOpenFallback) {
          await Linking.openURL(fallbackUrl);
        } else {
          // Last resort: open in browser
          const browserUrl = `https://www.google.com/maps/dir/?api=1&destination=${vehicleLat},${vehicleLng}&travelmode=driving`;
          await Linking.openURL(browserUrl);
        }
      }
    } catch (error) {
      console.error('[FoundVehicleMap] Error opening navigation:', error);
      Alert.alert(t('error'), t('openInMaps'));
    } finally {
      setIsLoading(false);
    }
  };

  // Resolve coordinates: prefer params, fall back to DB-fetched location
  const paramLat = parseFloat(latitude as string);
  const paramLng = parseFloat(longitude as string);
  const finderLat = finderLatitude ? parseFloat(finderLatitude as string) : null;
  const finderLng = finderLongitude ? parseFloat(finderLongitude as string) : null;
  const hasFinderLocation = finderLat !== null && finderLng !== null && !isNaN(finderLat) && !isNaN(finderLng);

  // Use finder coords if available, else param coords, else DB location
  const resolvedLat = hasFinderLocation ? finderLat! : (!isNaN(paramLat) ? paramLat : dbLocation?.latitude ?? NaN);
  const resolvedLng = hasFinderLocation ? finderLng! : (!isNaN(paramLng) ? paramLng : dbLocation?.longitude ?? NaN);

  const vehicleLatitude = resolvedLat;
  const vehicleLongitude = resolvedLng;

  if (isFetchingLocation) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card }]}>
          <TouchableOpacity onPress={() => router.back()} style={{ padding: 8 }}>
            <IconSymbol ios_icon_name="chevron.left" android_material_icon_name="arrow-back" size={24} color={colors.primary ?? '#007AFF'} />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <ActivityIndicator size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (isNaN(vehicleLatitude) || isNaN(vehicleLongitude)) {
    console.warn('[FoundVehicleMap] No valid coordinates — lat:', vehicleLatitude, 'lng:', vehicleLongitude);
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card }]}>
          <TouchableOpacity onPress={() => router.back()} style={{ padding: 8 }}>
            <IconSymbol ios_icon_name="chevron.left" android_material_icon_name="arrow-back" size={24} color={colors.primary ?? '#007AFF'} />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: colors.text, fontSize: 16, textAlign: 'center' }}>{t('noLocationAvailable')}</Text>
          <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20, padding: 12 }}>
            <Text style={{ color: '#007AFF', fontSize: 16 }}>{t('back')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const vehicleMarkerTitle = `${t('licensePlate')} ${licensePlate}`;
  const vehicleMarkerDescription = t('foundVehicleMap');
  const userMarkerTitle = t('vehicleLocation');
  const userMarkerDescription = t('viewOnMap');
  const finderMarkerTitle = t('finderLocation');
  const finderMarkerDescription = t('viewFinderLocation');

  const vehicleMarker = {
    latitude: vehicleLatitude,
    longitude: vehicleLongitude,
    title: vehicleMarkerTitle,
    description: vehicleMarkerDescription,
  };

  const userMarker = userLocation ? {
    latitude: userLocation.latitude,
    longitude: userLocation.longitude,
    title: userMarkerTitle,
    description: userMarkerDescription,
  } : null;

  const finderMarker = hasFinderLocation ? {
    latitude: finderLat!,
    longitude: finderLng!,
    title: finderMarkerTitle,
    description: finderMarkerDescription,
    color: 'green',
  } : null;

  const markers = [
    vehicleMarker,
    ...(userMarker ? [userMarker] : []),
    ...(finderMarker ? [finderMarker] : []),
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <View style={[styles.header, { backgroundColor: colors.card }]}>
          <View style={styles.headerInfo}>
            <IconSymbol
              ios_icon_name="car.fill"
              android_material_icon_name="directions-car"
              size={32}
              color={colors.text}
            />
            <View style={styles.headerText}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                {t('foundVehicleMap')}
              </Text>
              <Text style={[styles.headerSubtitle, { color: colors.text + '80' }]}>
                {licensePlate}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.mapContainer}>
          <Map
            markers={markers}
            initialRegion={{
              latitude: vehicleLatitude,
              longitude: vehicleLongitude,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            }}
          />
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.navigateButton, isLoading && styles.buttonDisabled]}
            onPress={handleNavigate}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <IconSymbol
                  ios_icon_name="location.fill"
                  android_material_icon_name="navigation"
                  size={20}
                  color="#fff"
                  style={styles.buttonIcon}
                />
                <Text style={styles.navigateButtonText}>
                  {t('directions')}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {vehicleId ? (
            <TouchableOpacity
              style={[styles.markFoundButton, isMarkingFound && styles.buttonDisabled]}
              onPress={handleMarkFound}
              disabled={isMarkingFound}
            >
              {isMarkingFound ? (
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
                  <Text style={styles.markFoundButtonText}>
                    {t('mark_as_found')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => router.back()}
          >
            <Text style={styles.closeButtonText}>{t('close')}</Text>
          </TouchableOpacity>
        </View>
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
  },
  header: {
    padding: 20,
  },
  headerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    marginLeft: 16,
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
  },
  mapContainer: {
    flex: 1,
  },
  actions: {
    padding: 20,
    gap: 12,
  },
  navigateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 12,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonIcon: {
    marginRight: 8,
  },
  navigateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  markFoundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#34C759',
    padding: 16,
    borderRadius: 12,
  },
  markFoundButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  closeButton: {
    alignItems: 'center',
    padding: 16,
  },
  closeButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
