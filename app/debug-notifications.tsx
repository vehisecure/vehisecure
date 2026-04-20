
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@react-navigation/native';
import { IconSymbol } from '@/components/IconSymbol';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { sendTestNotification, getFcmToken } from '@/hooks/usePushNotifications';

interface DiagnosticResult {
  name: string;
  status: 'success' | 'warning' | 'error';
  message: string;
  details?: string;
}

const STATUS_COLORS: Record<string, string> = {
  success: '#4CAF50',
  warning: '#FF9500',
  error: '#FF3B30',
};

const STATUS_ICONS: Record<string, string> = {
  success: 'check-circle',
  warning: 'warning',
  error: 'error',
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    opacity: 0.7,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 12,
  },
  resultCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  resultContent: {
    flex: 1,
  },
  resultName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  resultMessage: {
    fontSize: 14,
    marginBottom: 4,
  },
  resultDetails: {
    fontSize: 12,
    opacity: 0.6,
    fontFamily: 'monospace',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    gap: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  testButton: {
    backgroundColor: '#007AFF',
  },
  refreshButton: {
    backgroundColor: '#34C759',
  },
  backButton: {
    marginTop: 4,
  },
  summaryText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  testResultBox: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  testResultText: {
    fontSize: 14,
    fontWeight: '500',
  },
});

export default function DebugNotificationsScreen() {
  const [results, setResults] = useState<DiagnosticResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    runDiagnostics();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const runDiagnostics = useCallback(async () => {
    console.log('[DebugNotifications] Starting FCM diagnostics');
    setLoading(true);
    setTestResult(null);
    const diagnosticResults: DiagnosticResult[] = [];

    // Check 1: Platform
    const platformCheck = checkPlatform();
    diagnosticResults.push(platformCheck);
    console.log('[DebugNotifications] Platform check:', platformCheck.status);

    // Check 2: Physical device
    const deviceCheck = checkDevice();
    diagnosticResults.push(deviceCheck);
    console.log('[DebugNotifications] Device check:', deviceCheck.status);

    // Check 3: User authentication
    const authCheck = checkAuth();
    diagnosticResults.push(authCheck);
    console.log('[DebugNotifications] Auth check:', authCheck.status);

    // Check 4: FCM token availability
    if (Platform.OS !== 'web') {
      const tokenCheck = await checkFcmToken();
      diagnosticResults.push(tokenCheck);
      console.log('[DebugNotifications] FCM token check:', tokenCheck.status);
    }

    // Check 5: FCM permissions
    if (Platform.OS !== 'web') {
      const permissionsCheck = await checkFcmPermissions();
      diagnosticResults.push(permissionsCheck);
      console.log('[DebugNotifications] FCM permissions check:', permissionsCheck.status);
    }

    // Check 6: Database storage — checks expo_push_token column
    if (user?.id) {
      const dbCheck = await checkDatabaseStorage();
      diagnosticResults.push(dbCheck);
      console.log('[DebugNotifications] Database check:', dbCheck.status);
    }

    setResults(diagnosticResults);
    setLoading(false);
    console.log('[DebugNotifications] Diagnostics complete, total checks:', diagnosticResults.length);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkPlatform = (): DiagnosticResult => {
    if (Platform.OS === 'web') {
      return {
        name: 'Plateforme',
        status: 'error',
        message: 'Web ne supporte pas les notifications push',
        details: 'Utilisez un appareil physique iOS ou Android',
      };
    }
    const platformVersion = String(Platform.Version ?? '');
    return {
      name: 'Plateforme',
      status: 'success',
      message: `Plateforme compatible: ${Platform.OS}`,
      details: platformVersion,
    };
  };

  const checkDevice = (): DiagnosticResult => {
    if (!Device.isDevice) {
      return {
        name: 'Appareil',
        status: 'warning',
        message: 'Simulateur/Émulateur détecté',
        details: 'Les notifications push nécessitent un appareil physique pour fonctionner',
      };
    }
    const modelName = Device.modelName ?? Device.deviceName ?? 'Unknown';
    const osName = Device.osName ?? Platform.OS;
    const osVersion = Device.osVersion ?? '';
    return {
      name: 'Appareil',
      status: 'success',
      message: 'Appareil physique détecté',
      details: `${modelName} — ${osName} ${osVersion}`,
    };
  };

  const checkAuth = (): DiagnosticResult => {
    if (!user?.id) {
      return {
        name: 'Authentification',
        status: 'error',
        message: 'Utilisateur non connecté',
        details: 'Connectez-vous pour enregistrer le token push',
      };
    }
    const userIdPreview = user.id.substring(0, 8) + '...';
    return {
      name: 'Authentification',
      status: 'success',
      message: 'Utilisateur connecté',
      details: `User ID: ${userIdPreview}`,
    };
  };

  const checkFcmToken = async (): Promise<DiagnosticResult> => {
    try {
      const token = await getFcmToken();
      if (!token) {
        return {
          name: 'FCM Token',
          status: 'warning',
          message: 'Token FCM non disponible',
          details: 'Accordez les permissions de notification et relancez.',
        };
      }
      const tokenPreview = token.substring(0, 20) + '...';
      return {
        name: 'FCM Token',
        status: 'success',
        message: 'Token FCM disponible',
        details: `Token: ${tokenPreview}`,
      };
    } catch (error: any) {
      return {
        name: 'FCM Token',
        status: 'error',
        message: 'Erreur lors de la récupération du token FCM',
        details: error?.message,
      };
    }
  };

  const checkFcmPermissions = async (): Promise<DiagnosticResult> => {
    try {
      const messaging = (await import('@react-native-firebase/messaging')).default;
      const authStatus = await messaging().hasPermission();
      const granted =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;
      if (granted) {
        return {
          name: 'Permissions FCM',
          status: 'success',
          message: 'Permissions de notification accordées',
          details: `AuthorizationStatus: ${authStatus}`,
        };
      }
      return {
        name: 'Permissions FCM',
        status: 'warning',
        message: 'Permissions non accordées',
        details: 'Allez dans Paramètres > Notifications pour activer les notifications pour cette app',
      };
    } catch (error: any) {
      return {
        name: 'Permissions FCM',
        status: 'error',
        message: 'Erreur lors de la vérification des permissions',
        details: error?.message,
      };
    }
  };

  const checkDatabaseStorage = async (): Promise<DiagnosticResult> => {
    try {
      const userIdValue = user?.id;
      if (!userIdValue) {
        return {
          name: 'Token en base de données',
          status: 'error',
          message: 'Pas d\'ID utilisateur',
          details: 'Impossible de vérifier le stockage',
        };
      }

      const queryResult = await supabase
        .from('users')
        .select('expo_push_token')
        .eq('id', userIdValue)
        .single();

      if (queryResult.error) {
        return {
          name: 'Token en base de données',
          status: 'error',
          message: 'Erreur lors de la lecture de la base de données',
          details: `${queryResult.error.message} (Code: ${queryResult.error.code})`,
        };
      }

      const storedToken = queryResult.data?.expo_push_token;

      if (storedToken) {
        const tokenPreview = String(storedToken).substring(0, 30) + '...';
        return {
          name: 'Token en base de données',
          status: 'success',
          message: 'FCM Token enregistré',
          details: `Token: ${tokenPreview}`,
        };
      }

      return {
        name: 'Token en base de données',
        status: 'warning',
        message: 'Aucun token enregistré',
        details: 'Le token sera enregistré automatiquement après l\'activation des permissions FCM',
      };
    } catch (error: any) {
      return {
        name: 'Token en base de données',
        status: 'error',
        message: 'Exception lors de la vérification',
        details: error?.message,
      };
    }
  };

  const handleSendTestNotification = async () => {
    if (!user?.id) {
      Alert.alert('Erreur', 'Vous devez être connecté pour envoyer une notification de test.');
      return;
    }
    console.log('[DebugNotifications] Send test notification button pressed');
    setTestLoading(true);
    setTestResult(null);
    const result = await sendTestNotification(user.id);
    console.log('[DebugNotifications] Test notification result:', result);
    setTestResult(result);
    setTestLoading(false);
  };

  const handleRunDiagnostics = () => {
    console.log('[DebugNotifications] Refresh diagnostics button pressed');
    runDiagnostics();
  };

  const handleBack = () => {
    console.log('[DebugNotifications] Back button pressed');
    router.back();
  };

  const successCount = results.filter(r => r.status === 'success').length;
  const warningCount = results.filter(r => r.status === 'warning').length;
  const errorCount = results.filter(r => r.status === 'error').length;

  const summaryText = `${successCount} OK | ${warningCount} avertissements | ${errorCount} erreurs`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            Diagnostic FCM
          </Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            Vérification de la configuration des notifications push
          </Text>
        </View>

        {results.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.summaryText, { color: colors.text }]}>
              {summaryText}
            </Text>
          </View>
        )}

        <View style={styles.section}>
          {results.map((result, index) => {
            const statusColor = STATUS_COLORS[result.status] ?? colors.text;
            const iconName = STATUS_ICONS[result.status] ?? 'help';
            const iconBg = statusColor + '20';
            return (
              <View
                key={index}
                style={[styles.resultCard, { backgroundColor: colors.card }]}
              >
                <View style={[styles.iconContainer, { backgroundColor: iconBg }]}>
                  <IconSymbol
                    ios_icon_name="checkmark.circle.fill"
                    android_material_icon_name={iconName}
                    size={24}
                    color={statusColor}
                  />
                </View>
                <View style={styles.resultContent}>
                  <Text style={[styles.resultName, { color: colors.text }]}>
                    {result.name}
                  </Text>
                  <Text style={[styles.resultMessage, { color: colors.text }]}>
                    {result.message}
                  </Text>
                  {result.details ? (
                    <Text style={[styles.resultDetails, { color: colors.text }]}>
                      {result.details}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        {testResult ? (
          <View
            style={[
              styles.testResultBox,
              { backgroundColor: testResult.success ? '#4CAF5020' : '#FF3B3020' },
            ]}
          >
            <Text
              style={[
                styles.testResultText,
                { color: testResult.success ? '#4CAF50' : '#FF3B30' },
              ]}
            >
              {testResult.message}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.button, styles.testButton]}
          onPress={handleSendTestNotification}
          disabled={testLoading || !user?.id}
        >
          <IconSymbol
            ios_icon_name="bell.fill"
            android_material_icon_name="notifications"
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.buttonText}>
            {testLoading ? 'Envoi...' : 'Envoyer une notification de test'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.refreshButton]}
          onPress={handleRunDiagnostics}
          disabled={loading}
        >
          <IconSymbol
            ios_icon_name="arrow.clockwise"
            android_material_icon_name="refresh"
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.buttonText}>
            {loading ? 'Vérification...' : 'Relancer le diagnostic'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.backButton, { backgroundColor: colors.card }]}
          onPress={handleBack}
        >
          <IconSymbol
            ios_icon_name="arrow.left"
            android_material_icon_name="arrow-back"
            size={20}
            color={colors.text}
          />
          <Text style={[styles.buttonText, { color: colors.text }]}>
            Retour
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
