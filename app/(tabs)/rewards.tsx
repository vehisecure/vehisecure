
import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  Switch,
  Animated,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@react-navigation/native';
import { Gift, Trophy, Star, CreditCard, Building2, ShoppingBag, ChevronRight, Edit2 } from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useInterstitialAd } from '@/hooks/useInterstitialAd';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { useFocusEffect } from 'expo-router';

const REWARDED_AD_UNIT_ID = 'ca-app-pub-9218735350284871/1908100381';

type RewardTier = {
  id: string;
  points_required: number;
  euro_value: number;
  is_active: boolean;
};

type Transaction = {
  id: string;
  points: number;
  amount?: number;
  reason: string;
  status: 'pending' | 'active' | 'cancelled';
  created_at: string;
};

type Redemption = {
  id: string;
  user_id: string;
  tier_id: string;
  payment_method: string;
  payment_details: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  admin_note?: string;
  created_at: string;
  user_email?: string;
  user_name?: string;
  euro_value?: number;
  points_required?: number;
};

type UserPoints = {
  user_id: string;
  email: string;
  full_name: string;
  points: number;
};

// ─── Direct Supabase query helpers ───────────────────────────────────────────

async function getPageStatus(): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /page-status');
  const { data, error } = await (supabase as any)
    .from('reward_page_settings')
    .select('is_visible, moderator_visible')
    .maybeSingle();
  if (error) {
    console.warn('[Rewards] page-status fetch error:', JSON.stringify(error));
    return { data: { is_visible: false, moderator_visible: false }, status: 200 };
  }
  return {
    data: {
      is_visible: data?.is_visible ?? false,
      moderator_visible: data?.moderator_visible ?? false,
    },
    status: 200,
  };
}

async function setPageStatus(isVisible: boolean, moderatorVisible: boolean): Promise<{ data: any; status: number }> {
  console.log('[Rewards] setPageStatus — upserting is_visible:', isVisible, 'moderator_visible:', moderatorVisible);
  const { data, error } = await (supabase as any)
    .from('reward_page_settings')
    .upsert({ id: 1, is_visible: isVisible, moderator_visible: moderatorVisible }, { onConflict: 'id' })
    .select('is_visible, moderator_visible')
    .maybeSingle();
  if (error) {
    console.error('[Rewards] setPageStatus upsert error:', JSON.stringify(error));
    return { data: { error: error.message }, status: 500 };
  }
  return {
    data: {
      is_visible: data?.is_visible ?? isVisible,
      moderator_visible: data?.moderator_visible ?? moderatorVisible,
    },
    status: 200,
  };
}

async function getTiers(): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /tiers');
  const { data, error } = await (supabase as any)
    .from('reward_tiers')
    .select('*')
    .order('points_required', { ascending: true });
  if (error) {
    console.error('[Rewards] getTiers error:', error.message);
    return { data: { tiers: [] }, status: 500 };
  }
  return { data: { tiers: data ?? [] }, status: 200 };
}

async function updateTier(tierId: string, updates: object): Promise<{ data: any; status: number }> {
  console.log('[Rewards] PUT /tiers/' + tierId, updates);
  const { error } = await (supabase as any)
    .from('reward_tiers')
    .update(updates)
    .eq('id', tierId);
  if (error) {
    console.error('[Rewards] updateTier error:', error.message);
    return { data: { error: error.message }, status: 500 };
  }
  return { data: {}, status: 200 };
}

async function getUsersPoints(): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /users-points');
  const { data, error } = await (supabase as any)
    .from('user_points')
    .select('user_id, points, users(email, name)');
  if (error) {
    console.error('[Rewards] getUsersPoints error:', error.message);
    return { data: { users: [] }, status: 500 };
  }
  const users = (data ?? []).map((row: any) => ({
    user_id: row.user_id,
    points: row.points ?? 0,
    email: row.users?.email ?? '',
    full_name: row.users?.name ?? '',
  }));
  return { data: { users }, status: 200 };
}

async function updateUserPoints(userId: string, points: number, reason?: string): Promise<{ data: any; status: number }> {
  console.log('[Rewards] PUT /users-points/' + userId, { points, reason });
  const { error } = await (supabase as any)
    .from('user_points')
    .upsert({ user_id: userId, points }, { onConflict: 'user_id' });
  if (error) {
    console.error('[Rewards] updateUserPoints error:', error.message);
    return { data: { error: error.message }, status: 500 };
  }
  if (reason) {
    await (supabase as any).from('point_transactions').insert({
      user_id: userId,
      points: points,
      reason: reason,
      status: 'active',
    });
  }
  return { data: {}, status: 200 };
}

async function getRedemptions(): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /redemptions');
  const { data, error } = await (supabase as any)
    .from('reward_redemptions')
    .select('*, users(email, name), reward_tiers(euro_value, points_required)')
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[Rewards] getRedemptions error:', error.message);
    return { data: { redemptions: [] }, status: 500 };
  }
  const redemptions = (data ?? []).map((row: any) => ({
    ...row,
    user_email: row.users?.email,
    user_name: row.users?.name,
    euro_value: row.reward_tiers?.euro_value,
    points_required: row.reward_tiers?.points_required,
  }));
  return { data: { redemptions }, status: 200 };
}

async function updateRedemption(redemptionId: string, updates: object): Promise<{ data: any; status: number }> {
  console.log('[Rewards] PUT /redemptions/' + redemptionId, updates);
  const { error } = await (supabase as any)
    .from('reward_redemptions')
    .update(updates)
    .eq('id', redemptionId);
  if (error) {
    console.error('[Rewards] updateRedemption error:', error.message);
    return { data: { error: error.message }, status: 500 };
  }
  return { data: {}, status: 200 };
}

async function getMyPoints(userId: string): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /my-points for user:', userId);
  const { data, error } = await (supabase as any)
    .from('user_points')
    .select('points')
    .eq('user_id', userId)
    .single();
  if (error && error.code !== 'PGRST116') {
    console.error('[Rewards] getMyPoints error:', error.message);
    return { data: { points: 0 }, status: 500 };
  }
  return { data: { points: data?.points ?? 0 }, status: 200 };
}

async function getMyTransactions(userId: string): Promise<{ data: any; status: number }> {
  console.log('[Rewards] GET /transactions for user:', userId);
  const { data, error } = await (supabase as any)
    .from('point_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    console.error('[Rewards] getMyTransactions error:', error.message);
    return { data: { transactions: [] }, status: 500 };
  }
  return { data: { transactions: data ?? [] }, status: 200 };
}

async function redeemPoints(userId: string, tierId: string, paymentMethod: string, paymentDetails: string): Promise<{ data: any; status: number }> {
  console.log('[Rewards] POST /redeem', { userId, tierId, paymentMethod });
  const { data: pointsRow } = await (supabase as any)
    .from('user_points')
    .select('points')
    .eq('user_id', userId)
    .single();
  const { data: tierRow } = await (supabase as any)
    .from('reward_tiers')
    .select('points_required')
    .eq('id', tierId)
    .single();
  const currentPoints = pointsRow?.points ?? 0;
  const required = tierRow?.points_required ?? Infinity;
  if (currentPoints < required) {
    return { data: { error: 'Points insuffisants' }, status: 400 };
  }
  const { error } = await (supabase as any)
    .from('reward_redemptions')
    .insert({
      user_id: userId,
      tier_id: tierId,
      payment_method: paymentMethod,
      payment_details: paymentDetails,
      status: 'pending',
    });
  if (error) {
    console.error('[Rewards] redeemPoints error:', error.message);
    return { data: { error: error.message }, status: 500 };
  }
  await (supabase as any)
    .from('user_points')
    .update({ points: currentPoints - required })
    .eq('user_id', userId);
  await (supabase as any).from('point_transactions').insert({
    user_id: userId,
    points: -required,
    reason: 'redemption',
    status: 'active',
  });
  return { data: { success: true }, status: 201 };
}

async function watchAdAndEarnPoints(userId: string): Promise<{ data: any; status: number }> {
  console.log('[Rewards] POST /rewards/watch-ad for user:', userId);
  try {
    const { data: pointsRow } = await (supabase as any)
      .from('user_points')
      .select('points')
      .eq('user_id', userId)
      .maybeSingle();
    const current = pointsRow?.points ?? 0;
    const newPoints = current + 3;
    const { error: upsertError } = await (supabase as any)
      .from('user_points')
      .upsert({ user_id: userId, points: newPoints }, { onConflict: 'user_id' });
    if (upsertError) {
      console.error('[Rewards] watchAdAndEarnPoints upsert error:', upsertError.message);
      return { data: { error: upsertError.message }, status: 500 };
    }
    await (supabase as any).from('point_transactions').insert({
      user_id: userId,
      points: 3,
      reason: 'watch_ad',
      status: 'active',
    });
    console.log('[Rewards] watchAdAndEarnPoints success, new points:', newPoints);
    return { data: { points: newPoints }, status: 200 };
  } catch (err: any) {
    console.error('[Rewards] watchAdAndEarnPoints exception:', err?.message);
    return { data: { error: err?.message }, status: 500 };
  }
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  const colorMap: Record<string, { bg: string; text: string }> = {
    pending:  { bg: '#FF950020', text: '#FF9500' },
    active:   { bg: '#34C75920', text: '#34C759' },
    approved: { bg: '#34C75920', text: '#34C759' },
    rejected: { bg: '#FF3B3020', text: '#FF3B30' },
    paid:     { bg: '#007AFF20', text: '#007AFF' },
    cancelled:{ bg: '#8E8E9320', text: '#8E8E93' },
  };
  const labelMap: Record<string, string> = {
    pending: t('statusPending'),
    active: t('transactionActive'),
    approved: t('statusApproved'),
    rejected: t('statusRejected'),
    paid: t('statusPaid'),
    cancelled: t('transactionCancelled'),
  };
  const cfg = colorMap[status] || colorMap.pending;
  const label = labelMap[status] || status;
  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.badgeText, { color: cfg.text }]}>{label}</Text>
    </View>
  );
}

function useTranslateReason() {
  const { t } = useLanguage();
  return (reason: string): string => {
    const map: Record<string, string> = {
      found_vehicle_report: t('earnPoints1'),
      vehicle_photo: t('earnPoints3'),
      report_photo: t('earnPoints3'),
      vehicle_validation: t('earnPoints2'),
      manual_award: t('adminNote'),
      redemption_refund: t('redeemSuccess'),
      watch_ad: t('earnPointsAd'),
      redemption: t('withdrawPoints'),
    };
    return map[reason] || reason;
  };
}

// ─── Admin Panel ─────────────────────────────────────────────────────────────

function AdminRewardsPanel({ token: _token }: { token: string }) {
  const { colors } = useTheme();
  const { t } = useLanguage();

  const [pageVisible, setPageVisible] = useState(false);
  const [moderatorVisible, setModeratorVisible] = useState(false);
  const [loadingVisibility, setLoadingVisibility] = useState(true);
  const [savingVisibility, setSavingVisibility] = useState(false);

  const [tiers, setTiers] = useState<RewardTier[]>([]);
  const [loadingTiers, setLoadingTiers] = useState(true);

  const [usersPoints, setUsersPoints] = useState<UserPoints[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(true);

  const [editTier, setEditTier] = useState<RewardTier | null>(null);
  const [tierPointsInput, setTierPointsInput] = useState('');
  const [tierEuroInput, setTierEuroInput] = useState('');
  const [tierActiveInput, setTierActiveInput] = useState(true);
  const [savingTier, setSavingTier] = useState(false);

  const [editUser, setEditUser] = useState<UserPoints | null>(null);
  const [userPointsInput, setUserPointsInput] = useState('');
  const [userReasonInput, setUserReasonInput] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  const [editRedemption, setEditRedemption] = useState<Redemption | null>(null);
  const [redemptionStatus, setRedemptionStatus] = useState<string>('pending');
  const [redemptionNote, setRedemptionNote] = useState('');
  const [savingRedemption, setSavingRedemption] = useState(false);

  const loadAll = useCallback(async () => {
    console.log('[Rewards Admin] Loading all admin data');
    const [visRes, tiersRes, usersRes, redemptionsRes] = await Promise.all([
      getPageStatus(),
      getTiers(),
      getUsersPoints(),
      getRedemptions(),
    ]);
    setPageVisible(visRes.data?.is_visible ?? false);
    setModeratorVisible(visRes.data?.moderator_visible ?? false);
    setLoadingVisibility(false);
    setTiers(tiersRes.data?.tiers ?? []);
    setLoadingTiers(false);
    setUsersPoints(usersRes.data?.users ?? []);
    setLoadingUsers(false);
    setRedemptions(redemptionsRes.data?.redemptions ?? []);
    setLoadingRedemptions(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // 0 = hidden for all, 1 = visible for all, 2 = moderators only
  const visibilityMode = pageVisible ? 1 : moderatorVisible ? 2 : 0;

  const handleSelectVisibilityMode = async (mode: 0 | 1 | 2) => {
    const newIsVisible = mode === 1;
    const newModeratorVisible = mode === 2;
    console.log('[Rewards Admin] Selecting visibility mode:', mode, '→ is_visible:', newIsVisible, 'moderator_visible:', newModeratorVisible);
    setSavingVisibility(true);
    setPageVisible(newIsVisible);
    setModeratorVisible(newModeratorVisible);
    const res = await setPageStatus(newIsVisible, newModeratorVisible);
    if (res.status !== 200) {
      console.error('[Rewards Admin] Failed to update visibility mode:', res.data);
      setPageVisible(pageVisible);
      setModeratorVisible(moderatorVisible);
      Alert.alert(t('error'), t('visibilityError'));
    } else {
      const labels = [t('pageHiddenSuccess'), t('pageVisibleSuccess'), t('pageModeratorSuccess')];
      console.log('[Rewards Admin] Visibility mode updated successfully to:', mode);
      Alert.alert(t('success'), labels[mode]);
    }
    setSavingVisibility(false);
  };

  const openEditTier = (tier: RewardTier) => {
    console.log('[Rewards Admin] User tapped edit tier:', tier.id);
    setEditTier(tier);
    setTierPointsInput(String(tier.points_required));
    setTierEuroInput(String(tier.euro_value));
    setTierActiveInput(tier.is_active);
  };

  const handleSaveTier = async () => {
    if (!editTier) return;
    console.log('[Rewards Admin] User tapped save tier:', editTier.id);
    setSavingTier(true);
    const res = await updateTier(editTier.id, {
      points_required: Number(tierPointsInput),
      euro_value: Number(tierEuroInput),
      is_active: tierActiveInput,
    });
    setSavingTier(false);
    if (res.status === 200) {
      setTiers(prev => prev.map(tier => tier.id === editTier.id
        ? { ...tier, points_required: Number(tierPointsInput), euro_value: Number(tierEuroInput), is_active: tierActiveInput }
        : tier
      ));
      setEditTier(null);
    } else {
      Alert.alert(t('error'), t('tierSaveError'));
    }
  };

  const openEditUser = (u: UserPoints) => {
    console.log('[Rewards Admin] User tapped edit user points:', u.user_id);
    setEditUser(u);
    setUserPointsInput(String(u.points));
    setUserReasonInput('');
  };

  const handleSaveUser = async () => {
    if (!editUser) return;
    console.log('[Rewards Admin] User tapped save user points:', editUser.user_id, 'new value:', userPointsInput);
    setSavingUser(true);
    const res = await updateUserPoints(editUser.user_id, Number(userPointsInput), userReasonInput || undefined);
    setSavingUser(false);
    if (res.status === 200) {
      console.log('[Rewards Admin] User points updated successfully:', editUser.user_id, '->', userPointsInput);
      setUsersPoints(prev => prev.map(u => u.user_id === editUser.user_id
        ? { ...u, points: Number(userPointsInput) }
        : u
      ));
      setEditUser(null);
      const successMsg = `${t('pointsUpdatedSuccess')} : ${Number(userPointsInput)} pts`;
      Alert.alert(t('success'), successMsg);
    } else {
      console.error('[Rewards Admin] Failed to update user points:', res.data);
      Alert.alert(t('error'), res.data?.error || t('visibilityError'));
    }
  };

  const openEditRedemption = (r: Redemption) => {
    console.log('[Rewards Admin] User tapped edit redemption:', r.id);
    setEditRedemption(r);
    setRedemptionStatus(r.status);
    setRedemptionNote(r.admin_note || '');
  };

  const handleSaveRedemption = async () => {
    if (!editRedemption) return;
    console.log('[Rewards Admin] User tapped save redemption:', editRedemption.id, 'status:', redemptionStatus);
    setSavingRedemption(true);
    const res = await updateRedemption(editRedemption.id, {
      status: redemptionStatus,
      admin_note: redemptionNote || undefined,
    });
    setSavingRedemption(false);
    if (res.status === 200) {
      setRedemptions(prev => prev.map(r => r.id === editRedemption.id
        ? { ...r, status: redemptionStatus as any, admin_note: redemptionNote }
        : r
      ));
      setEditRedemption(null);
    } else {
      Alert.alert(t('error'), t('redemptionSaveError'));
    }
  };

  const paymentMethodLabel = (m: string) => {
    const map: Record<string, string> = { paypal: t('paypal'), bank_transfer: t('bankTransfer'), gift_card: t('giftCard') };
    return map[m] || m;
  };

  return (
    <ScrollView style={styles.adminScroll} showsVerticalScrollIndicator={false}>
      {/* Page Visibility */}
      <View style={[styles.adminSection, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('pageVisibility')}</Text>
        {loadingVisibility || savingVisibility ? (
          <ActivityIndicator size="small" color="#007AFF" style={{ marginVertical: 8 }} />
        ) : (
          <View style={styles.visibilitySegment}>
            {([
              { mode: 0 as const, label: t('hiddenForAll'), sublabel: t('forAll') || 'pour tous', color: '#FF3B30' },
              { mode: 1 as const, label: t('visibleForAll'), sublabel: t('forAll') || 'pour tous', color: '#34C759' },
              { mode: 2 as const, label: t('moderatorsOnly'), sublabel: t('only') || 'uniquement', color: '#FF9500' },
            ]).map(({ mode, label, sublabel, color }) => {
              const isSelected = visibilityMode === mode;
              return (
                <TouchableOpacity
                  key={mode}
                  style={[
                    styles.visibilityOption,
                    { borderColor: isSelected ? color : colors.border },
                    isSelected && { backgroundColor: color + '18' },
                  ]}
                  onPress={() => {
                    console.log('[Rewards Admin] User tapped visibility option:', mode, label);
                    handleSelectVisibilityMode(mode);
                  }}
                >
                  <View style={[styles.visibilityDot, { backgroundColor: isSelected ? color : colors.border }]} />
                  <Text style={[styles.visibilityOptionLabel, { color: isSelected ? color : colors.text }]}>{label}</Text>
                  <Text style={[styles.visibilityOptionSub, { color: isSelected ? color + 'CC' : colors.text + '60' }]}>{sublabel}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Users Points */}
      <View style={[styles.adminSection, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('usersPoints')}</Text>
        {loadingUsers
          ? <ActivityIndicator size="small" color="#007AFF" style={{ marginVertical: 12 }} />
          : usersPoints.length === 0
            ? <Text style={[styles.emptyText, { color: colors.text + '60' }]}>Aucun utilisateur</Text>
            : usersPoints.length === 0
            ? <Text style={[styles.emptyText, { color: colors.text + '60' }]}>{t('noUsersFound')}</Text>
            : usersPoints.map(u => {
                const displayName = u.full_name || u.email;
                const pointsDisplay = String(u.points);
                return (
                  <TouchableOpacity
                    key={u.user_id}
                    style={[styles.listRow, { borderBottomColor: colors.border }]}
                    onPress={() => openEditUser(u)}
                  >
                    <View style={styles.listRowInfo}>
                      <Text style={[styles.listRowTitle, { color: colors.text }]}>{displayName}</Text>
                      <Text style={[styles.listRowSub, { color: colors.text + '60' }]}>{u.email}</Text>
                    </View>
                    <View style={styles.listRowRight}>
                      <Text style={[styles.pointsText, { color: '#007AFF' }]}>{pointsDisplay} pts</Text>
                      <Edit2 size={16} color={colors.text + '60'} style={{ marginLeft: 8 }} />
                    </View>
                  </TouchableOpacity>
                );
              })
        }
      </View>

      {/* Reward Tiers */}
      <View style={[styles.adminSection, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('rewardTiers')}</Text>
        {loadingTiers
          ? <ActivityIndicator size="small" color="#007AFF" style={{ marginVertical: 12 }} />
          : tiers.map(tier => {
              const ptsLabel = `${Number(tier.points_required).toLocaleString()} pts`;
              const euroLabel = `${Number(tier.euro_value).toFixed(2)} €`;
              return (
                <TouchableOpacity
                  key={tier.id}
                  style={[styles.listRow, { borderBottomColor: colors.border }]}
                  onPress={() => openEditTier(tier)}
                >
                  <View style={styles.listRowInfo}>
                    <Text style={[styles.listRowTitle, { color: colors.text }]}>{ptsLabel}</Text>
                    <Text style={[styles.listRowSub, { color: colors.text + '60' }]}>{euroLabel}</Text>
                  </View>
                  <View style={styles.listRowRight}>
                    <StatusBadge status={tier.is_active ? 'active' : 'cancelled'} />
                    <Edit2 size={16} color={colors.text + '60'} style={{ marginLeft: 8 }} />
                  </View>
                </TouchableOpacity>
              );
            })
        }
      </View>

      {/* Redemption Requests */}
      <View style={[styles.adminSection, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('redemptionRequests')}</Text>
        {loadingRedemptions
          ? <ActivityIndicator size="small" color="#007AFF" style={{ marginVertical: 12 }} />
          : redemptions.length === 0
            ? <Text style={[styles.emptyText, { color: colors.text + '60' }]}>Aucune demande</Text>
            : redemptions.map(r => {
                const userName = r.user_name || r.user_email || r.user_id;
                const euroLabel = r.euro_value ? `${Number(r.euro_value).toFixed(2)} €` : '';
                const methodLabel = paymentMethodLabel(r.payment_method);
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[styles.listRow, { borderBottomColor: colors.border }]}
                    onPress={() => openEditRedemption(r)}
                  >
                    <View style={styles.listRowInfo}>
                      <Text style={[styles.listRowTitle, { color: colors.text }]}>{userName}</Text>
                      <Text style={[styles.listRowSub, { color: colors.text + '60' }]}>{euroLabel} · {methodLabel}</Text>
                    </View>
                    <View style={styles.listRowRight}>
                      <StatusBadge status={r.status} />
                      <ChevronRight size={16} color={colors.text + '40'} style={{ marginLeft: 4 }} />
                    </View>
                  </TouchableOpacity>
                );
              })
        }
      </View>

      <View style={{ height: 40 }} />

      {/* Edit Tier Modal */}
      <Modal visible={!!editTier} transparent animationType="fade" onRequestClose={() => setEditTier(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('editTier')}</Text>
            <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('pointsRequired')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
              value={tierPointsInput}
              onChangeText={setTierPointsInput}
              keyboardType="numeric"
              placeholderTextColor={colors.text + '40'}
            />
            <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('euroValue')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
              value={tierEuroInput}
              onChangeText={setTierEuroInput}
              keyboardType="numeric"
              placeholderTextColor={colors.text + '40'}
            />
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>{t('tierActive')}</Text>
              <Switch value={tierActiveInput} onValueChange={setTierActiveInput} trackColor={{ true: '#34C759' }} />
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.background }]} onPress={() => setEditTier(null)}>
                <Text style={[styles.modalBtnText, { color: colors.text }]}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#007AFF' }]} onPress={handleSaveTier} disabled={savingTier}>
                {savingTier ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[styles.modalBtnText, { color: '#fff' }]}>{t('save')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit User Points Modal */}
      <Modal visible={!!editUser} transparent animationType="fade" onRequestClose={() => setEditUser(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('editUserPoints')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.text + '60' }]}>{editUser?.full_name || editUser?.email}</Text>
            <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('newPointsValue')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
              value={userPointsInput}
              onChangeText={setUserPointsInput}
              keyboardType="numeric"
              placeholderTextColor={colors.text + '40'}
            />
            <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('reason')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
              value={userReasonInput}
              onChangeText={setUserReasonInput}
              placeholder={t('reason')}
              placeholderTextColor={colors.text + '40'}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.background }]} onPress={() => setEditUser(null)}>
                <Text style={[styles.modalBtnText, { color: colors.text }]}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#007AFF' }]} onPress={handleSaveUser} disabled={savingUser}>
                {savingUser ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[styles.modalBtnText, { color: '#fff' }]}>{t('save')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Redemption Modal */}
      <Modal visible={!!editRedemption} transparent animationType="fade" onRequestClose={() => setEditRedemption(null)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('withdrawalRequest')}</Text>
              {editRedemption && (
                <>
                  <View style={[styles.infoBox, { backgroundColor: colors.background }]}>
                    <Text style={[styles.infoLabel, { color: colors.text + '60' }]}>{t('userLabel')}</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]}>{editRedemption.user_name || editRedemption.user_email || editRedemption.user_id}</Text>
                    <Text style={[styles.infoLabel, { color: colors.text + '60' }]}>{t('methodLabel')}</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]}>{paymentMethodLabel(editRedemption.payment_method)}</Text>
                    <Text style={[styles.infoLabel, { color: colors.text + '60' }]}>{t('paymentDetailsLabel')}</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]}>{editRedemption.payment_details}</Text>
                    {editRedemption.euro_value ? (
                      <>
                        <Text style={[styles.infoLabel, { color: colors.text + '60' }]}>{t('amountLabel')}</Text>
                        <Text style={[styles.infoValue, { color: colors.text }]}>{Number(editRedemption.euro_value).toFixed(2)} €</Text>
                      </>
                    ) : null}
                  </View>
                  <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('statusLabel')}</Text>
                  <View style={styles.statusSelector}>
                    {(['pending', 'approved', 'rejected', 'paid'] as const).map(s => {
                      const isSelected = redemptionStatus === s;
                      const statusLabelMap: Record<string, string> = {
                        pending: t('statusPending'),
                        approved: t('statusApproved'),
                        rejected: t('statusRejected'),
                        paid: t('statusPaid'),
                      };
                      return (
                        <TouchableOpacity
                          key={s}
                          style={[styles.statusOption, isSelected && styles.statusOptionSelected, { borderColor: isSelected ? '#007AFF' : colors.border }]}
                          onPress={() => {
                            console.log('[Rewards Admin] User selected redemption status:', s);
                            setRedemptionStatus(s);
                          }}
                        >
                          <Text style={[styles.statusOptionText, { color: isSelected ? '#007AFF' : colors.text }]}>{statusLabelMap[s]}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('adminNote')}</Text>
                  <TextInput
                    style={[styles.input, styles.textArea, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                    value={redemptionNote}
                    onChangeText={setRedemptionNote}
                    placeholder={t('adminNote')}
                    placeholderTextColor={colors.text + '40'}
                    multiline
                    numberOfLines={3}
                  />
                </>
              )}
              <View style={styles.modalButtons}>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.background }]} onPress={() => setEditRedemption(null)}>
                  <Text style={[styles.modalBtnText, { color: colors.text }]}>{t('cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#007AFF' }]} onPress={handleSaveRedemption} disabled={savingRedemption}>
                  {savingRedemption ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[styles.modalBtnText, { color: '#fff' }]}>{t('save')}</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ─── User Rewards Dashboard ───────────────────────────────────────────────────

function UserRewardsDashboard({ token: _token, userId }: { token: string; userId: string }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const translateReason = useTranslateReason();
  const { showAdThenAction } = useInterstitialAd();

  const [points, setPoints] = useState(0);
  const [tiers, setTiers] = useState<RewardTier[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Animated points counter
  const animatedPoints = useRef(new Animated.Value(0)).current;
  const [displayPoints, setDisplayPoints] = useState(0);

  // Redeem modal
  const [showRedeemModal, setShowRedeemModal] = useState(false);
  const [selectedTierId, setSelectedTierId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'paypal' | 'bank_transfer' | 'gift_card'>('paypal');
  const [paymentDetails, setPaymentDetails] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemMessage, setRedeemMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Watch ad state
  const [watchingAd, setWatchingAd] = useState(false);
  const [adSuccessMessage, setAdSuccessMessage] = useState<string | null>(null);
  const [rewardedAdLoaded, setRewardedAdLoaded] = useState(Platform.OS === 'web');
  const [rewardedAdError, setRewardedAdError] = useState(false);
  const rewardedAdRef = useRef<any>(null);
  const adCancelledRef = useRef(false);

  const preloadAd = useCallback(async () => {
    if (Platform.OS === 'web') return;
    if (adCancelledRef.current) return;
    try {
      console.log('[Rewards User] Preloading rewarded ad unit:', REWARDED_AD_UNIT_ID);
      setRewardedAdError(false);
      const { RewardedAd, RewardedAdEventType, AdEventType } = await import('react-native-google-mobile-ads');
      const ad = RewardedAd.createForAdRequest(REWARDED_AD_UNIT_ID, {
        requestNonPersonalizedAdsOnly: false,
      });

      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        if (adCancelledRef.current) return;
        console.log('[Rewards User] Rewarded ad preloaded successfully');
        rewardedAdRef.current = ad;
        setRewardedAdLoaded(true);
        setRewardedAdError(false);
      });

      ad.addAdEventListener(AdEventType.ERROR, (err: any) => {
        if (adCancelledRef.current) return;
        console.warn('[Rewards User] Rewarded ad preload error:', err?.message || err);
        setRewardedAdLoaded(false);
        setRewardedAdError(true);
        // Retry after 5 seconds
        setTimeout(() => { if (!adCancelledRef.current) preloadAd(); }, 5000);
      });

      ad.addAdEventListener(AdEventType.CLOSED, () => {
        if (adCancelledRef.current) return;
        console.log('[Rewards User] Rewarded ad closed, reloading...');
        rewardedAdRef.current = null;
        setRewardedAdLoaded(false);
        setTimeout(() => { if (!adCancelledRef.current) preloadAd(); }, 1000);
      });

      ad.load();
    } catch (err: any) {
      console.warn('[Rewards User] Failed to preload rewarded ad:', err?.message || err);
      setRewardedAdError(true);
    }
  }, []);

  // Preload rewarded ad on mount
  useEffect(() => {
    if (Platform.OS === 'web') return;
    adCancelledRef.current = false;
    preloadAd();
    return () => { adCancelledRef.current = true; };
  }, [preloadAd]);

  const loadData = useCallback(async () => {
    console.log('[Rewards User] Loading user rewards data');
    const [pointsRes, tiersRes, txRes] = await Promise.all([
      getMyPoints(userId),
      getTiers(),
      getMyTransactions(userId),
    ]);
    const newPoints = pointsRes.data?.points ?? 0;
    setPoints(newPoints);
    setTiers((tiersRes.data?.tiers ?? []).filter((t: RewardTier) => t.is_active));
    setTransactions(txRes.data?.transactions ?? []);
    setLoading(false);
    setRefreshing(false);

    Animated.timing(animatedPoints, {
      toValue: newPoints,
      duration: 1200,
      useNativeDriver: false,
    }).start();
  }, [userId, animatedPoints]);

  useEffect(() => {
    const listener = animatedPoints.addListener(({ value }) => {
      setDisplayPoints(Math.round(value));
    });
    return () => animatedPoints.removeListener(listener);
  }, [animatedPoints]);

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleWatchAd = async () => {
    console.log('[Rewards User] User tapped Gagner 3 points button, rewardedAdLoaded:', rewardedAdLoaded);
    if (Platform.OS === 'web') {
      Alert.alert(t('adNotAvailable') || 'Publicité non disponible', t('adNotAvailableWeb') || 'Les publicités ne sont pas disponibles sur web.');
      return;
    }

    setWatchingAd(true);
    setAdSuccessMessage(null);

    const grantPoints = async () => {
      try {
        console.log('[Rewards User] Granting 3 points for user:', userId);
        const res = await watchAdAndEarnPoints(userId);
        if (res.status === 200) {
          const newPts = res.data?.points ?? (points + 3);
          setPoints(newPts);
          Animated.timing(animatedPoints, {
            toValue: newPts,
            duration: 800,
            useNativeDriver: false,
          }).start();
          setAdSuccessMessage(t('adPointsEarned'));
          loadData();
          setTimeout(() => setAdSuccessMessage(null), 4000);
        } else {
          Alert.alert(t('error'), t('adUnavailable'));
        }
      } catch (err) {
        console.warn('[Rewards User] grantPoints error:', err);
        Alert.alert(t('error'), t('retry'));
      } finally {
        setWatchingAd(false);
      }
    };

    // Try rewarded ad first, fall back to interstitial
    if (rewardedAdLoaded && rewardedAdRef.current) {
      try {
        const ad = rewardedAdRef.current;
        const { RewardedAdEventType, AdEventType } = await import('react-native-google-mobile-ads');

        await new Promise<void>((resolve) => {
          const unsubReward = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, async () => {
            console.log('[Rewards User] Reward earned from rewarded ad');
            await grantPoints();
            resolve();
          });
          const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
            console.log('[Rewards User] Rewarded ad closed without reward');
            resolve();
          });
          const unsubError = ad.addAdEventListener(AdEventType.ERROR, (err: any) => {
            console.warn('[Rewards User] Rewarded ad show error:', err?.message || err);
            resolve();
          });
          // Suppress unused variable warnings
          void unsubReward; void unsubClosed; void unsubError;
          console.log('[Rewards User] Showing preloaded rewarded ad');
          ad.show();
        });
      } catch (err) {
        console.warn('[Rewards User] Rewarded ad failed, falling back to interstitial + grant:', err);
        showAdThenAction(async () => {
          await grantPoints();
        });
      }
    } else {
      // No rewarded ad available — show interstitial then grant points
      console.log('[Rewards User] No rewarded ad ready, using interstitial fallback');
      showAdThenAction(async () => {
        await grantPoints();
      });
    }
  };

  const sortedTiers = [...tiers].sort((a, b) => a.points_required - b.points_required);
  const nextTier = sortedTiers.find(t => t.points_required > points);
  const prevTier = sortedTiers.filter(t => t.points_required <= points).pop();
  const progressBase = prevTier ? prevTier.points_required : 0;
  const progressTarget = nextTier ? nextTier.points_required : points;
  const progressRatio = progressTarget > progressBase
    ? Math.min((points - progressBase) / (progressTarget - progressBase), 1)
    : 1;

  const affordableTiers = sortedTiers.filter(t => t.points_required <= points);

  const handleRedeem = async () => {
    if (!selectedTierId) {
      Alert.alert(t('error'), t('selectTierError'));
      return;
    }
    if (!paymentDetails.trim()) {
      Alert.alert(t('error'), t('fillPaymentError'));
      return;
    }
    console.log('[Rewards User] User tapped confirm redeem, tier:', selectedTierId, 'method:', paymentMethod);
    setRedeeming(true);
    setRedeemMessage(null);
    const res = await redeemPoints(userId, selectedTierId, paymentMethod, paymentDetails.trim());
    setRedeeming(false);
    if (res.status === 200 || res.status === 201) {
      setRedeemMessage({ type: 'success', text: t('redeemSuccess') });
      loadData();
      setTimeout(() => {
        setShowRedeemModal(false);
        setRedeemMessage(null);
        setSelectedTierId('');
        setPaymentDetails('');
      }, 2000);
    } else {
      const errText = res.data?.error || res.data?.message || t('redeemError');
      setRedeemMessage({ type: 'error', text: errText });
    }
  };

  const paymentPlaceholder = paymentMethod === 'paypal'
    ? t('paypalEmail')
    : paymentMethod === 'bank_transfer'
    ? t('ibanNumber')
    : t('giftCardPreference');

  const progressPercent = Math.round(progressRatio * 100);
  const displayPointsStr = displayPoints.toLocaleString();
  const nextTierPts = nextTier ? nextTier.points_required.toLocaleString() : '';

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.userScroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Points Balance Card */}
      <View style={styles.pointsCard}>
        <View style={styles.pointsCardInner}>
          <Gift size={32} color="#fff" style={{ marginBottom: 8 }} />
          <Text style={styles.pointsNumber}>{displayPointsStr}</Text>
          <Text style={styles.pointsLabel}>{t('pointsBalance')}</Text>
          {nextTier && (
            <View style={styles.progressContainer}>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
              </View>
              <Text style={styles.progressText}>
                {t('progressTowardsTier').replace('{{percent}}', String(progressPercent)).replace('{{pts}}', nextTierPts).replace('{{euro}}', Number(nextTier.euro_value).toFixed(0))}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Watch Ad — Earn Points */}
      <View style={[styles.section, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('earnMorePoints')}</Text>
        {adSuccessMessage && (
          <View style={styles.adSuccessBanner}>
            <Text style={styles.adSuccessText}>{adSuccessMessage}</Text>
          </View>
        )}
        {rewardedAdError && !rewardedAdLoaded ? (
          <TouchableOpacity
            style={[styles.watchAdBtn, { backgroundColor: '#8E8E93' }]}
            onPress={() => {
              console.log('[Rewards User] User tapped retry load ad button');
              preloadAd();
            }}
          >
            <Text style={styles.watchAdBtnText}>{t('adUnavailableRetry')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.watchAdBtn, (watchingAd || (!rewardedAdLoaded && Platform.OS !== 'web')) && styles.watchAdBtnDisabled]}
            onPress={handleWatchAd}
            disabled={watchingAd || (!rewardedAdLoaded && Platform.OS !== 'web')}
          >
            {watchingAd
              ? <ActivityIndicator color="#fff" size="small" />
              : (!rewardedAdLoaded && Platform.OS !== 'web')
                ? <Text style={styles.watchAdBtnText}>⏳ {t('adLoading')}</Text>
                : <Text style={styles.watchAdBtnText}>🎬 {t('watchAdEarn')}</Text>
            }
          </TouchableOpacity>
        )}
        <Text style={[styles.watchAdHint, { color: colors.text + '60' }]}>
          {t('watchAdHint')}
        </Text>
      </View>

      {/* How to earn */}
      <View style={[styles.section, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('howToEarn')}</Text>
        <View style={styles.earnRow}>
          <View style={[styles.earnBadge, { backgroundColor: '#34C75920' }]}>
            <Text style={[styles.earnBadgeText, { color: '#34C759' }]}>+20</Text>
          </View>
          <View style={styles.earnInfo}>
            <Text style={[styles.earnTitle, { color: colors.text }]}>{t('earnPoints1')}</Text>
            <Text style={[styles.earnSub, { color: colors.text + '60' }]}>{t('earnPoints1Sub')}</Text>
          </View>
        </View>
        <View style={styles.earnRow}>
          <View style={[styles.earnBadge, { backgroundColor: '#007AFF20' }]}>
            <Text style={[styles.earnBadgeText, { color: '#007AFF' }]}>+5</Text>
          </View>
          <View style={styles.earnInfo}>
            <Text style={[styles.earnTitle, { color: colors.text }]}>{t('earnPoints2')}</Text>
            <Text style={[styles.earnSub, { color: colors.text + '60' }]}>{t('earnPoints2Sub')}</Text>
          </View>
        </View>
        <View style={styles.earnRow}>
          <View style={[styles.earnBadge, { backgroundColor: '#FF950020' }]}>
            <Text style={[styles.earnBadgeText, { color: '#FF9500' }]}>+3</Text>
          </View>
          <View style={styles.earnInfo}>
            <Text style={[styles.earnTitle, { color: colors.text }]}>{t('earnPointsAd')}</Text>
            <Text style={[styles.earnSub, { color: colors.text + '60' }]}>{t('earnPointsAdSub')}</Text>
          </View>
        </View>
      </View>

      {/* Reward Tiers */}
      <View style={[styles.section, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('rewardTiers')}</Text>
        {sortedTiers.length === 0
          ? <Text style={[styles.emptyText, { color: colors.text + '60' }]}>{t('noTiersAvailable')}</Text>
          : sortedTiers.map(tier => {
              const isNext = nextTier?.id === tier.id;
              const isAffordable = tier.points_required <= points;
              const ptsLabel = `${Number(tier.points_required).toLocaleString()} pts`;
              const euroLabel = `${Number(tier.euro_value).toFixed(0)} €`;
              return (
                <View
                  key={tier.id}
                  style={[
                    styles.tierRow,
                    isNext && { borderColor: '#007AFF', borderWidth: 1.5 },
                    { backgroundColor: isAffordable ? '#34C75910' : colors.background },
                  ]}
                >
                  <Trophy size={20} color={isAffordable ? '#34C759' : colors.text + '40'} />
                  <View style={styles.tierInfo}>
                    <Text style={[styles.tierPts, { color: colors.text }]}>{ptsLabel}</Text>
                    {isNext && <Text style={[styles.tierNextLabel, { color: '#007AFF' }]}>{t('nextTierLabel')}</Text>}
                  </View>
                  <Text style={[styles.tierEuro, { color: isAffordable ? '#34C759' : colors.text }]}>{euroLabel}</Text>
                </View>
              );
            })
        }
      </View>

      {/* Withdraw */}
      <View style={[styles.section, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('withdraw_points')}</Text>
        <TouchableOpacity
          style={[styles.withdrawBtn, affordableTiers.length === 0 && styles.withdrawBtnDisabled]}
          onPress={() => {
            console.log('[Rewards User] User tapped withdraw points button');
            if (affordableTiers.length === 0) {
              Alert.alert(t('insufficientPoints'), t('withdraw_minimum'));
              return;
            }
            setShowRedeemModal(true);
          }}
        >
          <Gift size={20} color="#fff" />
          <Text style={styles.withdrawBtnText}>{t('withdraw_points')}</Text>
        </TouchableOpacity>
        {affordableTiers.length === 0 && (
          <Text style={[styles.withdrawHint, { color: colors.text + '60' }]}>
            {t('withdraw_minimum')}
          </Text>
        )}
      </View>

      {/* Transactions */}
      <View style={[styles.section, { backgroundColor: colors.card }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('my_transactions')}</Text>
        {transactions.length === 0
          ? <Text style={[styles.emptyText, { color: colors.text + '60' }]}>{t('noTransactions')}</Text>
          : transactions.slice(0, 20).map(tx => {
              const txPoints = tx.points ?? tx.amount ?? 0;
              const isPositive = Number(txPoints) > 0;
              const ptsStr = isPositive ? `+${Number(txPoints)}` : String(Number(txPoints));
              const reasonLabel = translateReason(tx.reason);
              const dateStr = new Date(tx.created_at).toLocaleDateString();
              return (
                <View key={tx.id} style={[styles.txRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.txInfo}>
                    <Text style={[styles.txReason, { color: colors.text }]}>{reasonLabel}</Text>
                    <Text style={[styles.txDate, { color: colors.text + '60' }]}>{dateStr}</Text>
                  </View>
                  <View style={styles.txRight}>
                    <Text style={[styles.txPoints, { color: isPositive ? '#34C759' : '#FF3B30' }]}>{ptsStr} pts</Text>
                    <StatusBadge status={tx.status} />
                  </View>
                </View>
              );
            })
        }
      </View>

      <View style={{ height: 40 }} />

      {/* Redeem Modal */}
      <Modal visible={showRedeemModal} transparent animationType="slide" onRequestClose={() => setShowRedeemModal(false)}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollContent}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('withdraw_points')}</Text>

              <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('selectTier')}</Text>
              {affordableTiers.map(tier => {
                const isSelected = selectedTierId === tier.id;
                const ptsLabel = `${Number(tier.points_required).toLocaleString()} pts`;
                const euroLabel = `${Number(tier.euro_value).toFixed(0)} €`;
                return (
                  <TouchableOpacity
                    key={tier.id}
                    style={[styles.tierOption, isSelected && styles.tierOptionSelected, { borderColor: isSelected ? '#007AFF' : colors.border }]}
                    onPress={() => {
                      console.log('[Rewards User] User selected tier:', tier.id);
                      setSelectedTierId(tier.id);
                    }}
                  >
                    <Text style={[styles.tierOptionText, { color: isSelected ? '#007AFF' : colors.text }]}>
                      {ptsLabel}
                    </Text>
                    <Text style={[styles.tierOptionEuro, { color: isSelected ? '#007AFF' : colors.text + '80' }]}>
                      {euroLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <Text style={[styles.inputLabel, { color: colors.text + '80', marginTop: 16 }]}>{t('selectPaymentMethod')}</Text>
              <View style={styles.paymentMethods}>
                {([
                  { key: 'paypal', label: t('paypal'), Icon: CreditCard },
                  { key: 'bank_transfer', label: t('bankTransfer'), Icon: Building2 },
                  { key: 'gift_card', label: t('giftCard'), Icon: ShoppingBag },
                ] as const).map(({ key, label, Icon }) => {
                  const isSelected = paymentMethod === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[styles.paymentOption, isSelected && styles.paymentOptionSelected, { borderColor: isSelected ? '#007AFF' : colors.border }]}
                      onPress={() => {
                        console.log('[Rewards User] User selected payment method:', key);
                        setPaymentMethod(key);
                        setPaymentDetails('');
                      }}
                    >
                      <Icon size={18} color={isSelected ? '#007AFF' : colors.text + '80'} />
                      <Text style={[styles.paymentOptionText, { color: isSelected ? '#007AFF' : colors.text }]}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.inputLabel, { color: colors.text + '80' }]}>{t('paymentDetails')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                placeholder={paymentPlaceholder}
                placeholderTextColor={colors.text + '40'}
                value={paymentDetails}
                onChangeText={setPaymentDetails}
                autoCapitalize="none"
                keyboardType={paymentMethod === 'paypal' ? 'email-address' : 'default'}
              />

              {redeemMessage && (
                <View style={[styles.redeemMessage, { backgroundColor: redeemMessage.type === 'success' ? '#34C75910' : '#FF3B3010' }]}>
                  <Text style={{ color: redeemMessage.type === 'success' ? '#34C759' : '#FF3B30', fontSize: 14, textAlign: 'center' }}>
                    {redeemMessage.text}
                  </Text>
                </View>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.background }]} onPress={() => {
                  console.log('[Rewards User] User cancelled redeem modal');
                  setShowRedeemModal(false);
                  setRedeemMessage(null);
                }}>
                  <Text style={[styles.modalBtnText, { color: colors.text }]}>{t('cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#007AFF' }]} onPress={handleRedeem} disabled={redeeming}>
                  {redeeming ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[styles.modalBtnText, { color: '#fff' }]}>{t('confirmRedeem')}</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function RewardsScreen() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { user, session } = useAuth();
  const { showAdIfReady, showAdThenAction } = useInterstitialAd();

  const [pageVisible, setPageVisible] = useState<boolean | null>(null);
  const [moderatorVisible, setModeratorVisible] = useState<boolean>(false);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const isAdmin = user?.role === 'admin';
  const isModerator = user?.role === 'moderator';

  useEffect(() => {
    const checkPageStatus = async () => {
      console.log('[Rewards] Checking page status');
      try {
        const res = await getPageStatus();
        setPageVisible(res.data?.is_visible ?? false);
        setModeratorVisible(res.data?.moderator_visible ?? false);
      } catch (e) {
        console.error('[Rewards] Error checking page status:', e);
        setPageVisible(false);
        setModeratorVisible(false);
      } finally {
        setLoadingStatus(false);
      }
    };
    checkPageStatus();
  }, []);



  if (loadingStatus) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      </SafeAreaView>
    );
  }

  const token = session?.access_token || '';
  const userId = user?.id || '';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Gift size={24} color="#007AFF" />
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('rewardsPageTitle')}</Text>
      </View>

      {isAdmin ? (
        <AdminRewardsPanel token={token} />
      ) : (pageVisible || (isModerator && moderatorVisible)) ? (
        <UserRewardsDashboard token={token} userId={userId} />
      ) : (
        <View style={styles.comingSoonContainer}>
          <Star size={64} color={colors.text + '30'} />
          <Text style={[styles.comingSoonText, { color: colors.text + '80' }]}>
            {t('rewardsComingSoon')}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 10,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
  },

  // Coming soon
  comingSoonContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 24,
  },
  comingSoonText: {
    fontSize: 16,
    lineHeight: 26,
    textAlign: 'center',
  },

  // Points card
  pointsCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#007AFF',
  },
  pointsCardInner: {
    padding: 28,
    alignItems: 'center',
    backgroundColor: '#007AFF',
  },
  pointsNumber: {
    fontSize: 52,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: -1,
  },
  pointsLabel: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
  },
  progressContainer: {
    width: '100%',
    marginTop: 20,
  },
  progressBar: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#fff',
    borderRadius: 4,
  },
  progressText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },

  // Sections
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 12,
  },

  // Watch Ad
  watchAdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF9500',
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 8,
  },
  watchAdBtnDisabled: { opacity: 0.6 },
  watchAdBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  watchAdHint: { fontSize: 13, textAlign: 'center' },
  adSuccessBanner: {
    backgroundColor: '#34C75920',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    alignItems: 'center',
  },
  adSuccessText: {
    color: '#34C759',
    fontSize: 15,
    fontWeight: '700',
  },

  // Earn rows
  earnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  earnBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  earnBadgeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  earnInfo: { flex: 1 },
  earnTitle: { fontSize: 15, fontWeight: '600' },
  earnSub: { fontSize: 13, marginTop: 2 },

  // Tier rows
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    gap: 12,
  },
  tierInfo: { flex: 1 },
  tierPts: { fontSize: 15, fontWeight: '600' },
  tierNextLabel: { fontSize: 12, marginTop: 2 },
  tierEuro: { fontSize: 18, fontWeight: '700' },

  // Withdraw
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    borderRadius: 14,
    paddingVertical: 14,
    gap: 8,
  },
  withdrawBtnDisabled: { backgroundColor: '#8E8E93' },
  withdrawBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  withdrawHint: { fontSize: 13, textAlign: 'center', marginTop: 8 },

  // Transactions
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  txInfo: { flex: 1 },
  txReason: { fontSize: 14, fontWeight: '500' },
  txDate: { fontSize: 12, marginTop: 2 },
  txRight: { alignItems: 'flex-end', gap: 4 },
  txPoints: { fontSize: 15, fontWeight: '700' },

  // Badge
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },

  // Admin
  adminScroll: { flex: 1 },
  adminSection: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    padding: 16,
  },
  visibilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  visibilityLabel: { fontSize: 15, flex: 1, marginRight: 12 },
  visibilitySegment: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  visibilityOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 4,
  },
  visibilityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 2,
  },
  visibilityOptionLabel: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  visibilityOptionSub: {
    fontSize: 11,
    textAlign: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listRowInfo: { flex: 1 },
  listRowTitle: { fontSize: 15, fontWeight: '600' },
  listRowSub: { fontSize: 13, marginTop: 2 },
  listRowRight: { flexDirection: 'row', alignItems: 'center' },
  pointsText: { fontSize: 14, fontWeight: '700' },

  // User scroll
  userScroll: { flex: 1 },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    borderRadius: 20,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    borderWidth: 1,
    marginBottom: 8,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  switchLabel: { fontSize: 15 },
  modalButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: { fontSize: 15, fontWeight: '600' },

  // Status selector
  statusSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  statusOption: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusOptionSelected: { backgroundColor: '#007AFF10' },
  statusOptionText: { fontSize: 13, fontWeight: '500' },

  // Info box
  infoBox: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  infoLabel: { fontSize: 12, marginTop: 6 },
  infoValue: { fontSize: 14, fontWeight: '600' },

  // Tier options in redeem modal
  tierOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  tierOptionSelected: { backgroundColor: '#007AFF10' },
  tierOptionText: { fontSize: 15, fontWeight: '600' },
  tierOptionEuro: { fontSize: 15, fontWeight: '700' },

  // Payment methods
  paymentMethods: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  paymentOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  paymentOptionSelected: { backgroundColor: '#007AFF10' },
  paymentOptionText: { fontSize: 12, fontWeight: '500' },

  // Redeem message
  redeemMessage: {
    padding: 12,
    borderRadius: 10,
    marginTop: 8,
    marginBottom: 4,
  },
});
