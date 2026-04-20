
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Friend = Tables<'friends'> & {
  friend_user?: Tables<'users'>;
  user?: Tables<'users'>;
};

type Vehicle = Tables<'vehicles'>;
type VehicleAlertShare = Tables<'vehicle_alert_shares'>;

export default function FriendsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();

  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingRequests, setPendingRequests] = useState<Friend[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [shares, setShares] = useState<VehicleAlertShare[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);
  const [friendEmail, setFriendEmail] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;

    console.log('[Friends] Loading data');
    setIsLoading(true);

    try {
      // Load friends (accepted)
      const { data: friendsData, error: friendsError } = await supabase
        .from('friends')
        .select('*, friend_user:users!friends_friend_user_id_fkey(*), user:users!friends_user_id_fkey(*)')
        .or(`user_id.eq.${user.id},friend_user_id.eq.${user.id}`)
        .eq('status', 'accepted');

      if (friendsError) {
        console.error('[Friends] Error loading friends:', friendsError);
        throw friendsError;
      }

      console.log('[Friends] Loaded friends:', friendsData?.length || 0);
      setFriends(friendsData || []);

      // Load pending requests (received)
      const { data: pendingData, error: pendingError } = await supabase
        .from('friends')
        .select('*, user:users!friends_user_id_fkey(*)')
        .eq('friend_user_id', user.id)
        .eq('status', 'pending');

      if (pendingError) {
        console.error('[Friends] Error loading pending requests:', pendingError);
        throw pendingError;
      }

      console.log('[Friends] Loaded pending requests:', pendingData?.length || 0);
      setPendingRequests(pendingData || []);

      // Load user's vehicles
      const { data: vehiclesData, error: vehiclesError } = await supabase
        .from('vehicles')
        .select('*')
        .eq('user_id', user.id);

      if (vehiclesError) {
        console.error('[Friends] Error loading vehicles:', vehiclesError);
        throw vehiclesError;
      }

      console.log('[Friends] Loaded vehicles:', vehiclesData?.length || 0);
      setVehicles(vehiclesData || []);

      // Load shares
      const { data: sharesData, error: sharesError } = await supabase
        .from('vehicle_alert_shares')
        .select('*')
        .eq('owner_user_id', user.id);

      if (sharesError) {
        console.error('[Friends] Error loading shares:', sharesError);
        throw sharesError;
      }

      console.log('[Friends] Loaded shares:', sharesData?.length || 0);
      setShares(sharesData || []);

      console.log('[Friends] Data loaded successfully');
    } catch (error) {
      console.error('[Friends] Error loading data:', error);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSendRequest = async () => {
    if (!friendEmail.trim() || !user) {
      console.log('[Friends] Missing email or user');
      return;
    }

    console.log('[Friends] Sending friend request to:', friendEmail);
    setIsSearching(true);
    setErrorMessage("");

    try {
      // Normalize email for case-insensitive search
      const normalizedEmail = friendEmail.toLowerCase().trim();
      
      console.log('[Friends] Searching for user with email:', normalizedEmail);

      // Find user by email using ilike for case-insensitive search
      const { data: foundUsers, error: searchError } = await supabase
        .from('users')
        .select('id, email, name')
        .ilike('email', normalizedEmail)
        .limit(1);

      if (searchError) {
        console.error('[Friends] Search error:', searchError);
        setErrorMessage(t('retry'));
        setIsSearching(false);
        return;
      }

      console.log('[Friends] Search results:', foundUsers?.length || 0);

      if (!foundUsers || foundUsers.length === 0) {
        console.log('[Friends] User not found');
        setErrorMessage(t('noResults'));
        setIsSearching(false);
        return;
      }

      const friendUser = foundUsers[0];
      console.log('[Friends] Found user:', friendUser.id, friendUser.email);

      if (friendUser.id === user.id) {
        console.log('[Friends] Cannot add yourself');
        setErrorMessage(t('error'));
        setIsSearching(false);
        return;
      }

      // Check if already friends or request exists
      const { data: existingFriendship, error: checkError } = await supabase
        .from('friends')
        .select('*')
        .or(`and(user_id.eq.${user.id},friend_user_id.eq.${friendUser.id}),and(user_id.eq.${friendUser.id},friend_user_id.eq.${user.id})`)
        .limit(1);

      if (checkError) {
        console.error('[Friends] Check error:', checkError);
        setErrorMessage(t('retry'));
        setIsSearching(false);
        return;
      }

      if (existingFriendship && existingFriendship.length > 0) {
        console.log('[Friends] Friendship already exists');
        setErrorMessage(t('friends'));
        setIsSearching(false);
        return;
      }

      // Create friend request
      console.log('[Friends] Creating friend request');
      const { error: insertError } = await supabase
        .from('friends')
        .insert({
          user_id: user.id,
          friend_user_id: friendUser.id,
          status: 'pending',
        });

      if (insertError) {
        console.error('[Friends] Insert error:', insertError);
        setErrorMessage(t('retry'));
        setIsSearching(false);
        return;
      }

      console.log('[Friends] Friend request sent successfully');
      setShowAddModal(false);
      setFriendEmail("");
      setErrorMessage("");
      loadData();
    } catch (error) {
      console.error('[Friends] Error sending request:', error);
      setErrorMessage(t('retry'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    console.log('[Friends] Accepting request:', requestId);

    try {
      const { error } = await supabase
        .from('friends')
        .update({ status: 'accepted' })
        .eq('id', requestId);

      if (error) {
        console.error('[Friends] Accept error:', error);
        throw error;
      }

      console.log('[Friends] Request accepted');
      loadData();
    } catch (error) {
      console.error('[Friends] Error accepting request:', error);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    console.log('[Friends] Rejecting request:', requestId);

    try {
      const { error } = await supabase
        .from('friends')
        .delete()
        .eq('id', requestId);

      if (error) {
        console.error('[Friends] Reject error:', error);
        throw error;
      }

      console.log('[Friends] Request rejected');
      loadData();
    } catch (error) {
      console.error('[Friends] Error rejecting request:', error);
    }
  };

  const handleRemoveFriend = async (friendshipId: string) => {
    console.log('[Friends] Removing friend:', friendshipId);

    try {
      const { error } = await supabase
        .from('friends')
        .delete()
        .eq('id', friendshipId);

      if (error) {
        console.error('[Friends] Remove error:', error);
        throw error;
      }

      console.log('[Friends] Friend removed');
      loadData();
    } catch (error) {
      console.error('[Friends] Error removing friend:', error);
    }
  };

  const handleShareVehicle = async (vehicleId: string, friendUserId: string) => {
    if (!user) return;

    console.log('[Friends] Sharing vehicle:', vehicleId, 'with:', friendUserId);

    try {
      // Check if already shared
      const existingShare = shares.find(
        (s) => s.vehicle_id === vehicleId && s.shared_with_user_id === friendUserId
      );

      if (existingShare) {
        // Remove share
        console.log('[Friends] Removing share:', existingShare.id);
        const { error } = await supabase
          .from('vehicle_alert_shares')
          .delete()
          .eq('id', existingShare.id);

        if (error) {
          console.error('[Friends] Error removing share:', error);
          throw error;
        }

        console.log('[Friends] Share removed');
      } else {
        // Add share
        console.log('[Friends] Adding share');
        const { error } = await supabase
          .from('vehicle_alert_shares')
          .insert({
            vehicle_id: vehicleId,
            owner_user_id: user.id,
            shared_with_user_id: friendUserId,
          });

        if (error) {
          console.error('[Friends] Error adding share:', error);
          throw error;
        }

        console.log('[Friends] Vehicle shared');
      }

      loadData();
    } catch (error) {
      console.error('[Friends] Error sharing vehicle:', error);
    }
  };

  const isVehicleShared = (vehicleId: string, friendUserId: string) => {
    return shares.some(
      (s) => s.vehicle_id === vehicleId && s.shared_with_user_id === friendUserId
    );
  };

  const getFriendUser = (friendship: Friend) => {
    if (friendship.user_id === user?.id) {
      return friendship.friend_user;
    }
    return friendship.user;
  };

  const getFriendUserId = (friendship: Friend) => {
    if (friendship.user_id === user?.id) {
      return friendship.friend_user_id;
    }
    return friendship.user_id;
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator style={styles.loader} size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            {t('myFriends')}
          </Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowAddModal(true)}
          >
            <IconSymbol
              ios_icon_name="person.badge.plus.fill"
              android_material_icon_name="person-add"
              size={24}
              color="#007AFF"
            />
          </TouchableOpacity>
        </View>

        {pendingRequests.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('friendRequests')}
            </Text>
            {pendingRequests.map((request) => {
              const requestUser = request.user;
              const requestUserName = requestUser?.name || t('notAvailable');
              const requestUserEmail = requestUser?.email || '';
              
              return (
                <View
                  key={request.id}
                  style={[styles.requestCard, { backgroundColor: colors.card }]}
                >
                  <View style={styles.requestInfo}>
                    <IconSymbol
                      ios_icon_name="person.circle.fill"
                      android_material_icon_name="account-circle"
                      size={40}
                      color={colors.text}
                    />
                    <View style={styles.requestDetails}>
                      <Text style={[styles.requestName, { color: colors.text }]}>
                        {requestUserName}
                      </Text>
                      <Text style={[styles.requestEmail, { color: colors.text + '80' }]}>
                        {requestUserEmail}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={styles.acceptButton}
                      onPress={() => handleAcceptRequest(request.id)}
                    >
                      <IconSymbol
                        ios_icon_name="checkmark.circle.fill"
                        android_material_icon_name="check-circle"
                        size={24}
                        color="#34C759"
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.rejectButton}
                      onPress={() => handleRejectRequest(request.id)}
                    >
                      <IconSymbol
                        ios_icon_name="xmark.circle.fill"
                        android_material_icon_name="cancel"
                        size={24}
                        color="#FF3B30"
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {friends.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('friends')} ({friends.length})
            </Text>
            {friends.map((friendship) => {
              const friendUser = getFriendUser(friendship);
              const friendUserId = getFriendUserId(friendship);
              const friendName = friendUser?.name || t('notAvailable');
              const friendEmail = friendUser?.email || '';
              
              return (
                <View
                  key={friendship.id}
                  style={[styles.friendCard, { backgroundColor: colors.card }]}
                >
                  <View style={styles.friendHeader}>
                    <View style={styles.friendInfo}>
                      <IconSymbol
                        ios_icon_name="person.circle.fill"
                        android_material_icon_name="account-circle"
                        size={40}
                        color={colors.text}
                      />
                      <View style={styles.friendDetails}>
                        <Text style={[styles.friendName, { color: colors.text }]}>
                          {friendName}
                        </Text>
                        <Text style={[styles.friendEmail, { color: colors.text + '80' }]}>
                          {friendEmail}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.friendActions}>
                      <TouchableOpacity
                        style={styles.shareIconButton}
                        onPress={() => {
                          setSelectedFriend(friendship);
                          setShowShareModal(true);
                        }}
                      >
                        <IconSymbol
                          ios_icon_name="bell.badge.fill"
                          android_material_icon_name="notifications"
                          size={24}
                          color="#007AFF"
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.removeButton}
                        onPress={() => handleRemoveFriend(friendship.id)}
                      >
                        <IconSymbol
                          ios_icon_name="trash.fill"
                          android_material_icon_name="delete"
                          size={20}
                          color="#FF3B30"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <IconSymbol
              ios_icon_name="person.2.fill"
              android_material_icon_name="group"
              size={64}
              color={colors.text + '40'}
            />
            <Text style={[styles.emptyText, { color: colors.text + '80' }]}>
              {t('noFriends')}
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.text + '60' }]}>
              {t('helpPoints')}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Add friend modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowAddModal(false);
          setErrorMessage("");
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="person.badge.plus.fill"
              android_material_icon_name="person-add"
              size={64}
              color="#007AFF"
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('addFriend')}
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text }]}
              placeholder={t('email')}
              placeholderTextColor={colors.text + '80'}
              value={friendEmail}
              onChangeText={(text) => {
                setFriendEmail(text);
                setErrorMessage("");
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {errorMessage ? (
              <Text style={styles.errorText}>
                {errorMessage}
              </Text>
            ) : null}
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowAddModal(false);
                  setFriendEmail("");
                  setErrorMessage("");
                }}
              >
                <Text style={styles.cancelButtonText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.confirmButton,
                  (isSearching || !friendEmail.trim()) && styles.buttonDisabled,
                ]}
                onPress={handleSendRequest}
                disabled={isSearching || !friendEmail.trim()}
              >
                {isSearching ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>{t('submit')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Share vehicles modal */}
      <Modal
        visible={showShareModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowShareModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <IconSymbol
              ios_icon_name="bell.badge.fill"
              android_material_icon_name="notifications"
              size={64}
              color="#007AFF"
            />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('friends')}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.text + '80' }]}>
              {selectedFriend && getFriendUser(selectedFriend)?.name}
            </Text>
            <ScrollView style={styles.vehicleList}>
              {vehicles.map((vehicle) => {
                const friendUserId = selectedFriend ? getFriendUserId(selectedFriend) : '';
                const isShared = isVehicleShared(vehicle.id, friendUserId);
                const vehiclePlate = vehicle.license_plate;
                
                return (
                  <TouchableOpacity
                    key={vehicle.id}
                    style={[styles.vehicleItem, { backgroundColor: colors.background }]}
                    onPress={() => handleShareVehicle(vehicle.id, friendUserId)}
                  >
                    <View style={styles.vehicleItemInfo}>
                      <IconSymbol
                        ios_icon_name="car.fill"
                        android_material_icon_name="directions-car"
                        size={24}
                        color={colors.text}
                      />
                      <Text style={[styles.vehicleItemText, { color: colors.text }]}>
                        {vehiclePlate}
                      </Text>
                    </View>
                    <IconSymbol
                      ios_icon_name={isShared ? "checkmark.circle.fill" : "circle"}
                      android_material_icon_name={isShared ? "check-circle" : "radio-button-unchecked"}
                      size={24}
                      color={isShared ? "#34C759" : colors.text + '40'}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.modalButton, styles.confirmButton, { width: '100%' }]}
              onPress={() => setShowShareModal(false)}
            >
              <Text style={styles.confirmButtonText}>{t('confirm')}</Text>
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
  addButton: {
    padding: 8,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
  },
  requestCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  requestInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  requestDetails: {
    marginLeft: 12,
    flex: 1,
  },
  requestName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  requestEmail: {
    fontSize: 14,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 12,
  },
  acceptButton: {
    padding: 4,
  },
  rejectButton: {
    padding: 4,
  },
  friendCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  friendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  friendInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  friendDetails: {
    marginLeft: 12,
    flex: 1,
  },
  friendName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  friendEmail: {
    fontSize: 14,
  },
  friendActions: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  shareIconButton: {
    padding: 4,
  },
  removeButton: {
    padding: 4,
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
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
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
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    width: '100%',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    fontSize: 16,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  vehicleList: {
    width: '100%',
    maxHeight: 300,
    marginBottom: 20,
  },
  vehicleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  vehicleItemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  vehicleItemText: {
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#8E8E9320',
  },
  cancelButtonText: {
    color: '#8E8E93',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    backgroundColor: '#007AFF',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
