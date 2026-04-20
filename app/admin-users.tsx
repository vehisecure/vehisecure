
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
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type User = Tables<'users'>;

export default function AdminUsersScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { t } = useLanguage();

  const [users, setUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showManageModal, setShowManageModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [banReason, setBanReason] = useState("");

  const loadUsers = useCallback(async () => {
    console.log('[AdminUsers] Loading users');
    setIsLoading(true);

    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[AdminUsers] Error loading users:', error);
        return;
      }

      console.log('[AdminUsers] Loaded users:', data?.length || 0);
      setUsers(data || []);
    } catch (error) {
      console.error('[AdminUsers] Exception loading users:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    console.log('[AdminUsers] Manual refresh triggered');
    setIsRefreshing(true);
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      console.log('[AdminUsers] Access denied, redirecting');
      router.replace('/(tabs)/(home)');
      return;
    }

    loadUsers();
  }, [currentUser, router, loadUsers]);

  const handleManageUser = (user: User) => {
    console.log('[AdminUsers] Managing user:', user.id);
    setSelectedUser(user);
    setNewEmail(user.email);
    setNewPhone(user.phone || "");
    setNewName(user.name || "");
    setShowManageModal(true);
  };

  const handleBanUser = async () => {
    if (!selectedUser) return;

    console.log('[AdminUsers] Blocking user:', selectedUser.id, 'reason:', banReason);
    setIsProcessing(true);

    try {
      const { error } = await supabase
        .from('users')
        .update({ is_blocked: true })
        .eq('id', selectedUser.id);

      if (error) {
        console.error('[AdminUsers] Error blocking user:', error);
        throw error;
      }

      console.log('[AdminUsers] User blocked successfully');
      Alert.alert(t('success'), t('userBanned'));
      setShowManageModal(false);
      setBanReason('');
      loadUsers();
    } catch (error: any) {
      console.error('[AdminUsers] Error blocking user:', error);
      Alert.alert(t('error'), error?.message || t('ban'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnbanUser = async () => {
    if (!selectedUser) return;

    console.log('[AdminUsers] Unblocking user:', selectedUser.id);
    setIsProcessing(true);

    try {
      const { error } = await supabase
        .from('users')
        .update({ is_blocked: false })
        .eq('id', selectedUser.id);

      if (error) {
        console.error('[AdminUsers] Error unblocking user:', error);
        throw error;
      }

      console.log('[AdminUsers] User unblocked successfully');
      Alert.alert(t('success'), t('userUnbanned'));
      setShowManageModal(false);
      loadUsers();
    } catch (error: any) {
      console.error('[AdminUsers] Error unblocking user:', error);
      Alert.alert(t('error'), error?.message || t('unban'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateEmail = async () => {
    if (!selectedUser || !newEmail) return;

    console.log('[AdminUsers] Updating email for user:', selectedUser.id);
    setIsProcessing(true);

    try {
      const { error } = await supabase.functions.invoke('admin-manage-user', {
        body: {
          action: 'update_email',
          userId: selectedUser.id,
          data: { newEmail },
        },
      });

      if (error) {
        console.error('[AdminUsers] Error updating email:', error);
        throw error;
      }

      Alert.alert(t('success'), t('emailChanged'));
      setShowManageModal(false);
      loadUsers();
    } catch (error: any) {
      console.error('[AdminUsers] Error updating email:', error);
      Alert.alert(t('error'), error?.message || t('errorChangingEmail'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (!selectedUser || !newPassword) return;

    console.log('[AdminUsers] Updating password for user:', selectedUser.id);
    setIsProcessing(true);

    try {
      const { error } = await supabase.functions.invoke('admin-manage-user', {
        body: {
          action: 'update_password',
          userId: selectedUser.id,
          data: { newPassword },
        },
      });

      if (error) {
        console.error('[AdminUsers] Error updating password:', error);
        throw error;
      }

      Alert.alert(t('success'), t('passwordChanged'));
      setNewPassword("");
    } catch (error: any) {
      console.error('[AdminUsers] Error updating password:', error);
      Alert.alert(t('error'), error?.message || t('errorChangingPassword'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdatePhone = async () => {
    if (!selectedUser) return;

    console.log('[AdminUsers] Updating phone for user:', selectedUser.id);
    setIsProcessing(true);

    try {
      const { error } = await supabase.functions.invoke('admin-manage-user', {
        body: {
          action: 'update_phone',
          userId: selectedUser.id,
          data: { newPhone },
        },
      });

      if (error) {
        console.error('[AdminUsers] Error updating phone:', error);
        throw error;
      }

      Alert.alert(t('success'), t('phoneChanged'));
      setShowManageModal(false);
      loadUsers();
    } catch (error: any) {
      console.error('[AdminUsers] Error updating phone:', error);
      Alert.alert(t('error'), error?.message || t('errorChangingPhone'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateName = async () => {
    if (!selectedUser || !newName.trim()) return;

    console.log('[AdminUsers] Updating name for user:', selectedUser.id, 'new name:', newName);
    setIsProcessing(true);

    try {
      const { error } = await supabase.functions.invoke('admin-manage-user', {
        body: {
          action: 'update_name',
          userId: selectedUser.id,
          data: { full_name: newName.trim() },
        },
      });

      if (error) {
        console.error('[AdminUsers] Error updating name:', error);
        throw error;
      }

      console.log('[AdminUsers] Name updated successfully');
      Alert.alert(t('success'), t('nameUpdated'));
      setShowManageModal(false);
      loadUsers();
    } catch (error: any) {
      console.error('[AdminUsers] Error updating name:', error);
      Alert.alert(t('error'), error?.message || t('error'));
    } finally {
      setIsProcessing(false);
    }
  };

  if (!currentUser || currentUser.role !== 'admin') {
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

  const blockedUsers = users.filter(u => u.is_blocked);

  const lowerQuery = searchQuery.toLowerCase().trim();
  const filteredUsers = lowerQuery
    ? users.filter(u =>
        (u.email || '').toLowerCase().includes(lowerQuery) ||
        (u.name || '').toLowerCase().includes(lowerQuery) ||
        (u.phone || '').toLowerCase().includes(lowerQuery)
      )
    : users;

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
            onPress={() => router.back()}
          >
            <IconSymbol
              ios_icon_name="chevron.left"
              android_material_icon_name="arrow-back"
              size={24}
              color={colors.text}
            />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>
            {t('adminUsers')}
          </Text>
        </View>

        <View style={[styles.statsCard, { backgroundColor: colors.card }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {users.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('totalUsers')}
            </Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: '#FF3B30' }]}>
              {blockedUsers.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.text + '80' }]}>
              {t('userBanned')}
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
            placeholder={t('searchUser')}
            placeholderTextColor={colors.text + '50'}
            value={searchQuery}
            onChangeText={(text) => {
              console.log('[AdminUsers] Search query changed:', text);
              setSearchQuery(text);
            }}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {lowerQuery ? `${t('noResults')} (${filteredUsers.length})` : t('adminUsers')}
          </Text>
          {filteredUsers.map((user) => {
            const createdDate = new Date(user.created_at).toLocaleDateString('fr-FR');
            const isBlocked = user.is_blocked;
            
            return (
              <TouchableOpacity
                key={user.id}
                style={[styles.userCard, { backgroundColor: colors.card }]}
                onPress={() => handleManageUser(user)}
              >
                <View style={styles.userInfo}>
                  <View style={styles.userHeader}>
                    <Text style={[styles.userName, { color: colors.text }]}>
                      {user.name}
                    </Text>
                    {isBlocked && (
                      <View style={[styles.badge, { backgroundColor: '#FF3B3020' }]}>
                        <Text style={[styles.badgeText, { color: '#FF3B30' }]}>
                          {t('ban')}
                        </Text>
                      </View>
                    )}
                    {user.role === 'admin' && (
                      <View style={[styles.badge, { backgroundColor: '#007AFF20' }]}>
                        <Text style={[styles.badgeText, { color: '#007AFF' }]}>
                          Admin
                        </Text>
                      </View>
                    )}
                    {user.role === 'moderator' && (
                      <View style={[styles.badge, { backgroundColor: '#FF950020' }]}>
                        <Text style={[styles.badgeText, { color: '#FF9500' }]}>
                          {t('makeAdmin')}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.userEmail, { color: colors.text + '80' }]}>
                    {user.email}
                  </Text>
                  {user.phone && (
                    <Text style={[styles.userPhone, { color: colors.text + '80' }]}>
                      {user.phone}
                    </Text>
                  )}
                  <Text style={[styles.userDate, { color: colors.text + '60' }]}>
                    {t('memberSince')} {createdDate}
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
      </ScrollView>

      <Modal
        visible={showManageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowManageModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
              {selectedUser && (
                <>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    {selectedUser.name}
                  </Text>

                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {t('changeUserName')}
                    </Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                      placeholder={t('newName')}
                      placeholderTextColor={colors.text + '80'}
                      value={newName}
                      onChangeText={setNewName}
                      autoCapitalize="words"
                    />
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#5856D6' }]}
                      onPress={handleUpdateName}
                      disabled={isProcessing}
                    >
                      <Text style={styles.actionButtonText}>
                        {t('changeUserName')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {t('email')}
                    </Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                      placeholder={t('newEmail')}
                      placeholderTextColor={colors.text + '80'}
                      value={newEmail}
                      onChangeText={setNewEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#007AFF' }]}
                      onPress={handleUpdateEmail}
                      disabled={isProcessing}
                    >
                      <Text style={styles.actionButtonText}>
                        {t('changeEmail')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {t('password')}
                    </Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                      placeholder={t('newPassword')}
                      placeholderTextColor={colors.text + '80'}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                    />
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#007AFF' }]}
                      onPress={handleUpdatePassword}
                      disabled={isProcessing}
                    >
                      <Text style={styles.actionButtonText}>
                        {t('changePassword')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {t('phone')}
                    </Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                      placeholder={t('newNumber')}
                      placeholderTextColor={colors.text + '80'}
                      value={newPhone}
                      onChangeText={setNewPhone}
                      keyboardType="phone-pad"
                    />
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#007AFF' }]}
                      onPress={handleUpdatePhone}
                      disabled={isProcessing}
                    >
                      <Text style={styles.actionButtonText}>
                        {t('changePhone')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>
                      {t('confirmAction')}
                    </Text>
                    {selectedUser.is_blocked ? (
                      <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: '#34C759' }]}
                        onPress={handleUnbanUser}
                        disabled={isProcessing}
                      >
                        <Text style={styles.actionButtonText}>
                          {t('unban')}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <TextInput
                          style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.text + '20' }]}
                          placeholder={t('reason')}
                          placeholderTextColor={colors.text + '80'}
                          value={banReason}
                          onChangeText={setBanReason}
                          multiline
                        />
                        <TouchableOpacity
                          style={[styles.actionButton, { backgroundColor: '#FF9500' }]}
                          onPress={handleBanUser}
                          disabled={isProcessing}
                        >
                          <Text style={styles.actionButtonText}>
                            {t('ban')}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>

                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => {
                      setShowManageModal(false);
                      setSelectedUser(null);
                      setNewEmail("");
                      setNewPassword("");
                      setNewPhone("");
                      setNewName("");
                      setBanReason("");
                    }}
                  >
                    <Text style={[styles.cancelButtonText, { color: colors.text + '80' }]}>
                      {t('close')}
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
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  userInfo: {
    flex: 1,
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  userEmail: {
    fontSize: 14,
    marginBottom: 2,
  },
  userPhone: {
    fontSize: 14,
    marginBottom: 2,
  },
  userDate: {
    fontSize: 12,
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
    width: '100%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    width: '100%',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
  },
  actionButton: {
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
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
});
