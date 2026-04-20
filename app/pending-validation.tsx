
import React, { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { IconSymbol } from "@/components/IconSymbol";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function PendingValidationScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    console.log('[PendingValidation] Checking user status');
    
    // Check user status every 5 seconds
    const interval = setInterval(async () => {
      console.log('[PendingValidation] Refreshing user data');
      await refreshUser();
      
      if (user?.identity_validation_status === 'approved') {
        console.log('[PendingValidation] Identity approved, redirecting to home');
        router.replace('/(tabs)/(home)');
      } else if (user?.identity_validation_status === 'rejected') {
        console.log('[PendingValidation] Identity rejected, redirecting to upload');
        router.replace('/upload-identity');
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [user, refreshUser, router]);

  const statusText = user?.identity_validation_status === 'pending'
    ? t('validationPending')
    : t('loading');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <IconSymbol
          ios_icon_name="hourglass"
          android_material_icon_name="hourglass-empty"
          size={80}
          color="#FF9500"
        />
        
        <Text style={[styles.title, { color: colors.text }]}>
          {t('pendingValidationTitle')}
        </Text>
        
        <Text style={[styles.message, { color: colors.text + '80' }]}>
          {t('pendingValidationMessage')}
        </Text>
        
        <Text style={[styles.submessage, { color: colors.text + '60' }]}>
          {t('emailNotifications')}
        </Text>

        <View style={[styles.statusCard, { backgroundColor: colors.card }]}>
          <View style={styles.statusRow}>
            <Text style={[styles.statusLabel, { color: colors.text + '80' }]}>
              {t('accountStatus')}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: '#FF9500' + '20' }]}>
              <Text style={[styles.statusText, { color: '#FF9500' }]}>
                {statusText}
              </Text>
            </View>
          </View>
          
          <View style={styles.statusRow}>
            <Text style={[styles.statusLabel, { color: colors.text + '80' }]}>
              {t('email')}
            </Text>
            <Text style={[styles.statusValue, { color: colors.text }]}>
              {user?.email}
            </Text>
          </View>
        </View>

        <ActivityIndicator 
          size="large" 
          color="#FF9500" 
          style={styles.loader}
        />
        
        <Text style={[styles.checkingText, { color: colors.text + '60' }]}>
          {t('loading')}
        </Text>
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
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 24,
    marginBottom: 16,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 12,
  },
  submessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 32,
  },
  statusCard: {
    width: '100%',
    padding: 20,
    borderRadius: 16,
    marginBottom: 32,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '500',
  },
  loader: {
    marginBottom: 16,
  },
  checkingText: {
    fontSize: 12,
  },
});
