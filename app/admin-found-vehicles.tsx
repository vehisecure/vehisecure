
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";

type FoundVehicle = {
  id: string;
  license_plate: string;
  type: string;
  status: string | null;
  found_at: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
};

export default function AdminFoundVehiclesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { t } = useLanguage();

  const [vehicles, setVehicles] = useState<FoundVehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadFoundVehicles = useCallback(async () => {
    console.log('[AdminFoundVehicles] Loading found vehicles');

    try {
      // User-submitted found reports are not shown in the admin panel.
      // This screen is intentionally left empty.
      console.log('[AdminFoundVehicles] Found vehicle reports are not displayed in admin panel');
      setVehicles([]);
    } catch (error) {
      console.error('[AdminFoundVehicles] Exception loading found vehicles:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    console.log('[AdminFoundVehicles] Manual refresh triggered');
    setIsRefreshing(true);
    loadFoundVehicles();
  }, [loadFoundVehicles]);

  useFocusEffect(
    useCallback(() => {
      if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'moderator')) {
        console.log('[AdminFoundVehicles] Access denied, redirecting');
        router.replace('/(tabs)/(home)');
        return;
      }
      loadFoundVehicles();
    }, [currentUser, router, loadFoundVehicles])
  );

  if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'moderator')) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>{t('permissionDenied')}</Text>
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

  const totalCount = String(vehicles.length);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.text}
          />
        }
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              console.log('[AdminFoundVehicles] User tapped back button');
              router.back();
            }}
          >
            <IconSymbol
              ios_icon_name="chevron.left"
              android_material_icon_name="arrow-back"
              size={24}
              color={colors.text}
            />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>
            {t('adminFoundVehicles')}
          </Text>
        </View>

        <View style={[styles.countCard, { backgroundColor: '#34C75920' }]}>
          <IconSymbol
            ios_icon_name="checkmark.seal.fill"
            android_material_icon_name="verified"
            size={32}
            color="#34C759"
          />
          <View style={styles.countInfo}>
            <Text style={[styles.countValue, { color: '#34C759' }]}>
              {totalCount}
            </Text>
            <Text style={[styles.countLabel, { color: colors.text + '80' }]}>
              {t('vehiclesFound')}
            </Text>
          </View>
        </View>

        {vehicles.length === 0 ? (
          <View style={styles.emptyState}>
            <IconSymbol
              ios_icon_name="checkmark.seal.fill"
              android_material_icon_name="verified"
              size={64}
              color={colors.text + '30'}
            />
            <Text style={[styles.emptyText, { color: colors.text + '60' }]}>
              {t('noVehicles')}
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {vehicles.map((vehicle) => {
              const foundDate = new Date(vehicle.found_at || vehicle.created_at).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              });
              const ownerDisplay = vehicle.owner_name || vehicle.owner_email || t('notAvailable');

              return (
                <View
                  key={vehicle.id}
                  style={[styles.vehicleCard, { backgroundColor: colors.card }]}
                >
                  <View style={[styles.vehicleIconCircle, { backgroundColor: '#34C75920' }]}>
                    <IconSymbol
                      ios_icon_name="checkmark.circle.fill"
                      android_material_icon_name="check-circle"
                      size={24}
                      color="#34C759"
                    />
                  </View>
                  <View style={styles.vehicleInfo}>
                    <Text style={[styles.licensePlate, { color: colors.text }]}>
                      {vehicle.license_plate}
                    </Text>
                    <Text style={[styles.vehicleType, { color: colors.text + '70' }]}>
                      {vehicle.type}
                    </Text>
                    <Text style={[styles.ownerName, { color: colors.text }]}>
                      {ownerDisplay}
                    </Text>
                    <View style={styles.dateRow}>
                      <IconSymbol
                        ios_icon_name="calendar"
                        android_material_icon_name="event"
                        size={13}
                        color={colors.text + '60'}
                      />
                      <Text style={[styles.foundDate, { color: colors.text + '60' }]}>
                        {foundDate}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.foundBadge, { backgroundColor: '#34C75920' }]}>
                    <Text style={styles.foundBadgeText}>{t('markFound')}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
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
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    marginRight: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  countCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    gap: 16,
  },
  countInfo: {
    flex: 1,
  },
  countValue: {
    fontSize: 36,
    fontWeight: 'bold',
  },
  countLabel: {
    fontSize: 14,
    marginTop: 2,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 16,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
  },
  list: {
    gap: 12,
  },
  vehicleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  vehicleIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  vehicleInfo: {
    flex: 1,
    gap: 2,
  },
  licensePlate: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  vehicleType: {
    fontSize: 13,
  },
  ownerName: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  foundDate: {
    fontSize: 12,
  },
  foundBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    flexShrink: 0,
  },
  foundBadgeText: {
    color: '#34C759',
    fontSize: 12,
    fontWeight: '700',
  },
});
