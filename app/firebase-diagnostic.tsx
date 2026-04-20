
import { IconSymbol } from '@/components/IconSymbol';
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@react-navigation/native';
import { useNotifications } from '@/contexts/NotificationContext';

interface DiagnosticResult {
  name: string;
  status: 'success' | 'warning' | 'error' | 'info';
  message: string;
  details?: string;
}

export default function FcmDiagnosticScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { hasPermission, loading: notifLoading } = useNotifications();
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<DiagnosticResult[]>([]);

  /* eslint-disable react-hooks/exhaustive-deps */
  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    const diagnosticResults: DiagnosticResult[] = [];

    console.log('[FCM Diagnostic] Starting FCM diagnostics...');

    diagnosticResults.push(checkPlatform());
    diagnosticResults.push(checkPermission());
    diagnosticResults.push(checkUserAuth());

    if (Platform.OS !== 'web') {
      diagnosticResults.push(await checkFcmToken());
    }

    console.log('[FCM Diagnostic] Diagnostics complete');
    setResults(diagnosticResults);
    setLoading(false);
  }, [user, hasPermission]); /* eslint-enable react-hooks/exhaustive-deps */

  useEffect(() => {
    if (!notifLoading) {
      runDiagnostics();
    }
  }, [runDiagnostics, notifLoading]);

  function checkPlatform(): DiagnosticResult {
    if (Platform.OS === 'web') {
      return {
        name: 'Plateforme',
        status: 'warning',
        message: 'Web - FCM Push non supporté',
        details: 'Les notifications FCM ne fonctionnent que sur iOS et Android',
      };
    }
    return {
      name: 'Plateforme',
      status: 'success',
      message: `${Platform.OS} - Compatible`,
      details: 'Plateforme native détectée',
    };
  }

  function checkPermission(): DiagnosticResult {
    if (Platform.OS === 'web') {
      return {
        name: 'Permissions',
        status: 'info',
        message: 'Non applicable sur web',
      };
    }
    if (hasPermission) {
      return {
        name: 'Permissions',
        status: 'success',
        message: 'Notifications autorisées',
        details: 'L\'utilisateur a accordé la permission',
      };
    }
    return {
      name: 'Permissions',
      status: 'warning',
      message: 'Notifications non autorisées',
      details: 'Activez les notifications dans les paramètres de l\'appareil',
    };
  }

  function checkUserAuth(): DiagnosticResult {
    if (user) {
      return {
        name: 'Authentification utilisateur',
        status: 'success',
        message: 'Utilisateur connecté',
        details: `User ID: ${user.id}`,
      };
    }
    return {
      name: 'Authentification utilisateur',
      status: 'warning',
      message: 'Aucun utilisateur connecté',
      details: 'Connectez-vous pour enregistrer le token FCM',
    };
  }

  async function checkFcmToken(): Promise<DiagnosticResult> {
    try {
      const messaging = (await import('@react-native-firebase/messaging')).default;
      const token = await messaging().getToken();
      if (token) {
        return {
          name: 'FCM Token',
          status: 'success',
          message: 'Token FCM disponible',
          details: `Token: ${token.substring(0, 20)}...`,
        };
      }
      return {
        name: 'FCM Token',
        status: 'warning',
        message: 'Token FCM non disponible',
        details: 'Accordez les permissions de notification',
      };
    } catch (err: any) {
      return {
        name: 'FCM Token',
        status: 'error',
        message: 'Erreur lors de la récupération du token',
        details: err?.message,
      };
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'success': return 'check-circle';
      case 'error': return 'error';
      case 'warning': return 'warning';
      case 'info': return 'info';
      default: return 'help';
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'success': return '#4CAF50';
      case 'error': return '#F44336';
      case 'warning': return '#FF9800';
      case 'info': return '#2196F3';
      default: return colors.text;
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => {
          console.log('[FCM Diagnostic] User tapped back button');
          router.back();
        }} style={styles.backButton}>
          <IconSymbol
            ios_icon_name="chevron.left"
            android_material_icon_name="arrow-back"
            size={24}
            color={colors.text}
          />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Diagnostic FCM
        </Text>
        <TouchableOpacity onPress={() => {
          console.log('[FCM Diagnostic] User tapped refresh button');
          runDiagnostics();
        }} style={styles.refreshButton}>
          <IconSymbol
            ios_icon_name="arrow.clockwise"
            android_material_icon_name="refresh"
            size={24}
            color={colors.primary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.text }]}>
              Exécution des diagnostics...
            </Text>
          </View>
        ) : (
          <React.Fragment>
            {results.map((result, index) => (
              <View
                key={index}
                style={[
                  styles.resultCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.resultHeader}>
                  <IconSymbol
                    ios_icon_name={getStatusIcon(result.status)}
                    android_material_icon_name={getStatusIcon(result.status)}
                    size={24}
                    color={getStatusColor(result.status)}
                  />
                  <Text style={[styles.resultName, { color: colors.text }]}>
                    {result.name}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.resultMessage,
                    { color: getStatusColor(result.status) },
                  ]}
                >
                  {result.message}
                </Text>
                {result.details && (
                  <Text style={[styles.resultDetails, { color: colors.text }]}>
                    {result.details}
                  </Text>
                )}
              </View>
            ))}
          </React.Fragment>
        )}

        <View style={styles.infoSection}>
          <Text style={[styles.infoTitle, { color: colors.text }]}>
            Informations de configuration
          </Text>
          <Text style={[styles.infoText, { color: colors.text }]}>
            Fournisseur: Firebase Cloud Messaging
          </Text>
          <Text style={[styles.infoText, { color: colors.text }]}>
            SDK: @react-native-firebase/messaging
          </Text>
          <Text style={[styles.infoText, { color: colors.text }]}>
            Config: google-services.json
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  refreshButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  resultCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  resultName: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 12,
    flex: 1,
  },
  resultMessage: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
  resultDetails: {
    fontSize: 12,
    opacity: 0.7,
    marginTop: 4,
  },
  infoSection: {
    marginTop: 24,
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    marginBottom: 6,
    fontFamily: 'monospace',
  },
});
