
import React, { useState, useCallback } from "react";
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

type VehicleWithOwner = {
  id: string;
  license_plate: string;
  type: string;
  vin: string | null;
  status: string | null;
  is_registration_validated: boolean | null;
  user_id: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
};

type UserOption = {
  id: string;
  name: string | null;
  email: string;
};

export default function AdminVehiclesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { t } = useLanguage();

  const [vehicles, setVehicles] = useState<VehicleWithOwner[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Change owner modal state
  const [showChangeOwnerModal, setShowChangeOwnerModal] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleWithOwner | null>(null);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<UserOption[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [isChangingOwner, setIsChangingOwner] = useState(false);

  const loadVehicles = useCallback(async () => {
    console.log('[AdminVehicles] Loading all vehicles');

    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('id, license_plate, type, vin, status, is_registration_validated, user_id, created_at')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[AdminVehicles] Error loading vehicles:', error);
        return;
      }

      console.log('[AdminVehicles] Loaded vehicles:', data?.length || 0);

      if (!data || data.length === 0) {
        setVehicles([]);
        return;
      }

      // Fetch owner info for all vehicles
      const userIds = [...new Set(data.map(v => v.user_id).filter(Boolean))] as string[];
      let usersMap: Record<string, { name: string | null; email: string }> = {};

      if (userIds.length > 0) {
        const { data: usersData, error: usersError } = await supabase
          .from('users')
          .select('id, name, email')
          .in('id', userIds);

        if (usersError) {
          console.error('[AdminVehicles] Error loading owners:', usersError);
        } else {
          for (const u of usersData || []) {
            usersMap[u.id] = { name: u.name, email: u.email };
          }
        }
      }

      const enriched: VehicleWithOwner[] = data.map(v => ({
        ...v,
        owner_name: v.user_id ? (usersMap[v.user_id]?.name ?? null) : null,
        owner_email: v.user_id ? (usersMap[v.user_id]?.email ?? null) : null,
      }));

      setVehicles(enriched);
    } catch (error) {
      console.error('[AdminVehicles] Exception loading vehicles:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    console.log('[AdminVehicles] Manual refresh triggered');
    setIsRefreshing(true);
    loadVehicles();
  }, [loadVehicles]);

  useFocusEffect(
    useCallback(() => {
      if (!currentUser || currentUser.role !== 'admin') {
        console.log('[AdminVehicles] Access denied, redirecting');
        router.replace('/(tabs)/(home)');
        return;
      }
      loadVehicles();
    }, [currentUser, router, loadVehicles])
  );

  const handleDeleteVehicle = (vehicle: VehicleWithOwner) => {
    console.log('[AdminVehicles] User tapped delete for vehicle:', vehicle.id, vehicle.license_plate);
    Alert.alert(
      t('confirmDelete'),
      `${t('confirmDeleteMessage')} (${vehicle.license_plate})`,
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('delete'),
          style: 'destructive',
          onPress: async () => {
            console.log('[AdminVehicles] Confirmed delete for vehicle:', vehicle.id);
            try {
              const { error } = await supabase
                .from('vehicles')
                .delete()
                .eq('id', vehicle.id);

              if (error) {
                console.error('[AdminVehicles] Error deleting vehicle:', error);
                throw error;
              }

              console.log('[AdminVehicles] Vehicle deleted successfully:', vehicle.id);
              loadVehicles();
            } catch (error: any) {
              console.error('[AdminVehicles] Exception deleting vehicle:', error);
              Alert.alert(t('error'), error?.message || t('retry'));
            }
          },
        },
      ]
    );
  };

  const handleOpenChangeOwner = (vehicle: VehicleWithOwner) => {
    console.log('[AdminVehicles] User tapped change owner for vehicle:', vehicle.id, vehicle.license_plate);
    setSelectedVehicle(vehicle);
    setUserSearchQuery("");
    setUserSearchResults([]);
    setShowChangeOwnerModal(true);
  };

  const handleSearchUsers = async (query: string) => {
    setUserSearchQuery(query);
    const trimmed = query.trim();

    if (trimmed.length < 2) {
      setUserSearchResults([]);
      return;
    }

    console.log('[AdminVehicles] Searching users with query:', trimmed);
    setIsSearchingUsers(true);

    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email')
        .or(`email.ilike.%${trimmed}%,name.ilike.%${trimmed}%`)
        .limit(10);

      if (error) {
        console.error('[AdminVehicles] Error searching users:', error);
        return;
      }

      console.log('[AdminVehicles] User search results:', data?.length || 0);
      setUserSearchResults(data || []);
    } catch (error) {
      console.error('[AdminVehicles] Exception searching users:', error);
    } finally {
      setIsSearchingUsers(false);
    }
  };

  const handleAssignOwner = async (newOwner: UserOption) => {
    if (!selectedVehicle) return;

    console.log('[AdminVehicles] Assigning new owner:', newOwner.id, 'to vehicle:', selectedVehicle.id);
    setIsChangingOwner(true);

    try {
      const { error } = await supabase
        .from('vehicles')
        .update({ user_id: newOwner.id })
        .eq('id', selectedVehicle.id);

      if (error) {
        console.error('[AdminVehicles] Error changing owner:', error);
        throw error;
      }

      console.log('[AdminVehicles] Owner changed successfully');
      Alert.alert(t('success'), `${newOwner.name || newOwner.email}`);
      setShowChangeOwnerModal(false);
      setSelectedVehicle(null);
      setUserSearchQuery("");
      setUserSearchResults([]);
      loadVehicles();
    } catch (error: any) {
      console.error('[AdminVehicles] Exception changing owner:', error);
      Alert.alert(t('error'), error?.message || t('retry'));
    } finally {
      setIsChangingOwner(false);
    }
  };

  if (!currentUser || currentUser.role !== 'admin') {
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

  const lowerQuery = searchQuery.toLowerCase().trim();
  const filteredVehicles = lowerQuery
    ? vehicles.filter(v =>
        (v.license_plate || '').toLowerCase().includes(lowerQuery) ||
        (v.owner_name || '').toLowerCase().includes(lowerQuery) ||
        (v.owner_email || '').toLowerCase().includes(lowerQuery) ||
        (v.vin || '').toLowerCase().includes(lowerQuery) ||
        (v.type || '').toLowerCase().includes(lowerQuery)
      )
    : vehicles;

  const validatedCount = vehicles.filter(v => v.is_registration_validated).length;
  const pendingCount = vehicles.filter(v => !v.is_registration_validated).length;
  const stolenCount = vehicles.filter(v => v.status === 'stolen').length;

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
              console.log('[AdminVehicles] User tapped back button');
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
            {t('adminVehicles')}
          </Text>
        </View>

        <View style={[styles.statsCard, { backgroundColor: colors.card }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {vehicles.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('totalVehicles')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: '#34C759' }]}>
              {validatedCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('approved')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: '#FF9500' }]}>
              {pendingCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('pending')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: '#FF3B30' }]}>
              {stolenCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('vehicleStolen')}
            </Text>
          </View>
        </View>

        <View style={[styles.searchContainer, { backgroundColor: colors.card }]}>
          <IconSymbol
            ios_icon_name="magnifyingglass"
            android_material_icon_name="search"
            size={18}
            color={colors.text + '60'}
            style={styles.searchIcon}
          />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder={t('searchVehicle')}
            placeholderTextColor={colors.text + '50'}
            value={searchQuery}
            onChangeText={(text) => {
              console.log('[AdminVehicles] Search query changed:', text);
              setSearchQuery(text);
            }}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {lowerQuery ? `${t('noResults')} (${filteredVehicles.length})` : t('adminVehicles')}
          </Text>

          {filteredVehicles.length === 0 ? (
            <View style={styles.emptyState}>
              <IconSymbol
                ios_icon_name="car.fill"
                android_material_icon_name="directions-car"
                size={48}
                color={colors.text + '40'}
              />
              <Text style={[styles.emptyText, { color: colors.text + '80' }]}>
                {lowerQuery ? t('noResults') : t('noVehicles')}
              </Text>
            </View>
          ) : (
            filteredVehicles.map((vehicle) => {
              const statusColor =
                vehicle.status === 'stolen'
                  ? '#FF3B30'
                  : vehicle.is_registration_validated
                  ? '#34C759'
                  : '#FF9500';

              const statusLabel =
                vehicle.status === 'stolen'
                  ? t('vehicleStolen')
                  : vehicle.is_registration_validated
                  ? t('approved')
                  : t('pending');

              const createdDate = new Date(vehicle.created_at).toLocaleDateString('fr-FR');

              return (
                <View
                  key={vehicle.id}
                  style={[styles.vehicleCard, { backgroundColor: colors.card }]}
                >
                  <View style={styles.vehicleCardTop}>
                    <View style={[styles.vehicleIconCircle, { backgroundColor: '#007AFF20' }]}>
                      <IconSymbol
                        ios_icon_name="car.fill"
                        android_material_icon_name="directions-car"
                        size={24}
                        color="#007AFF"
                      />
                    </View>
                    <View style={styles.vehicleInfo}>
                      <View style={styles.vehicleHeaderRow}>
                        <Text style={[styles.licensePlate, { color: colors.text }]}>
                          {vehicle.license_plate}
                        </Text>
                        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                          <Text style={[styles.statusText, { color: statusColor }]}>
                            {statusLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.vehicleType, { color: colors.text + '80' }]}>
                        {vehicle.type}
                        {vehicle.vin ? ` • VIN: ${vehicle.vin}` : ''}
                      </Text>
                      <Text style={[styles.ownerName, { color: colors.text }]}>
                        {vehicle.owner_name || t('notAvailable')}
                      </Text>
                      <Text style={[styles.ownerEmail, { color: colors.text + '70' }]}>
                        {vehicle.owner_email || t('notAvailable')}
                      </Text>
                      <Text style={[styles.vehicleDate, { color: colors.text + '50' }]}>
                        {t('memberSince')} {createdDate}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.vehicleActions}>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#007AFF20' }]}
                      onPress={() => handleOpenChangeOwner(vehicle)}
                    >
                      <IconSymbol
                        ios_icon_name="person.badge.key.fill"
                        android_material_icon_name="manage-accounts"
                        size={16}
                        color="#007AFF"
                      />
                      <Text style={[styles.actionButtonText, { color: '#007AFF' }]}>
                        {t('transferVehicle')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#FF3B3020' }]}
                      onPress={() => handleDeleteVehicle(vehicle)}
                    >
                      <IconSymbol
                        ios_icon_name="trash.fill"
                        android_material_icon_name="delete"
                        size={16}
                        color="#FF3B30"
                      />
                      <Text style={[styles.actionButtonText, { color: '#FF3B30' }]}>
                        {t('delete')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Change Owner Modal */}
      <Modal
        visible={showChangeOwnerModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          console.log('[AdminVehicles] Change owner modal dismissed');
          setShowChangeOwnerModal(false);
          setSelectedVehicle(null);
          setUserSearchQuery("");
          setUserSearchResults([]);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('transferVehicle')}
            </Text>
            {selectedVehicle && (
              <Text style={[styles.modalSubtitle, { color: colors.text + '80' }]}>
                {selectedVehicle.license_plate}
              </Text>
            )}

            <View style={[styles.userSearchContainer, { backgroundColor: colors.background }]}>
              <IconSymbol
                ios_icon_name="magnifyingglass"
                android_material_icon_name="search"
                size={16}
                color={colors.text + '60'}
                style={styles.searchIcon}
              />
              <TextInput
                style={[styles.userSearchInput, { color: colors.text }]}
                placeholder={t('searchUser')}
                placeholderTextColor={colors.text + '50'}
                value={userSearchQuery}
                onChangeText={handleSearchUsers}
                autoCapitalize="none"
                autoFocus
              />
            </View>

            {isSearchingUsers && (
              <ActivityIndicator style={styles.searchLoader} size="small" color={colors.text} />
            )}

            {userSearchResults.length > 0 && (
              <ScrollView style={styles.userResultsList} nestedScrollEnabled>
                {userSearchResults.map((u) => {
                  const displayName = u.name || t('notAvailable');
                  return (
                    <TouchableOpacity
                      key={u.id}
                      style={[styles.userResultItem, { borderBottomColor: colors.text + '10' }]}
                      onPress={() => handleAssignOwner(u)}
                      disabled={isChangingOwner}
                    >
                      <View style={[styles.userResultAvatar, { backgroundColor: '#007AFF20' }]}>
                        <IconSymbol
                          ios_icon_name="person.fill"
                          android_material_icon_name="person"
                          size={18}
                          color="#007AFF"
                        />
                      </View>
                      <View style={styles.userResultInfo}>
                        <Text style={[styles.userResultName, { color: colors.text }]}>
                          {displayName}
                        </Text>
                        <Text style={[styles.userResultEmail, { color: colors.text + '70' }]}>
                          {u.email}
                        </Text>
                      </View>
                      {isChangingOwner ? (
                        <ActivityIndicator size="small" color="#007AFF" />
                      ) : (
                        <IconSymbol
                          ios_icon_name="chevron.right"
                          android_material_icon_name="chevron-right"
                          size={16}
                          color={colors.text + '40'}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {userSearchQuery.trim().length >= 2 && !isSearchingUsers && userSearchResults.length === 0 && (
              <Text style={[styles.noResultsText, { color: colors.text + '60' }]}>
                {t('noResults')}
              </Text>
            )}

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                console.log('[AdminVehicles] User cancelled change owner modal');
                setShowChangeOwnerModal(false);
                setSelectedVehicle(null);
                setUserSearchQuery("");
                setUserSearchResults([]);
              }}
            >
              <Text style={[styles.cancelButtonText, { color: colors.text + '80' }]}>
                {t('cancel')}
              </Text>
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
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    backgroundColor: '#8E8E9340',
    marginHorizontal: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 20,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    marginTop: 16,
  },
  vehicleCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  vehicleCardTop: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  vehicleIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  vehicleInfo: {
    flex: 1,
  },
  vehicleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    flexWrap: 'wrap',
    gap: 8,
  },
  licensePlate: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  vehicleType: {
    fontSize: 13,
    marginBottom: 4,
  },
  ownerName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  ownerEmail: {
    fontSize: 13,
    marginBottom: 2,
  },
  vehicleDate: {
    fontSize: 12,
  },
  vehicleActions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 6,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  userSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  userSearchInput: {
    flex: 1,
    fontSize: 15,
  },
  searchLoader: {
    marginVertical: 8,
  },
  userResultsList: {
    maxHeight: 280,
    marginBottom: 8,
  },
  userResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  userResultAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  userResultInfo: {
    flex: 1,
  },
  userResultName: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  userResultEmail: {
    fontSize: 13,
  },
  noResultsText: {
    textAlign: 'center',
    fontSize: 14,
    marginVertical: 16,
  },
  cancelButton: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
