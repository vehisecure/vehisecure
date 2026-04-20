
import React, { useEffect, useState } from "react";
import { useColorScheme, Platform, View, Text, TouchableOpacity, StyleSheet, Linking } from "react-native";
import { Stack, router, useSegments } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import "react-native-reanimated";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LanguageProvider, useLanguage } from "@/contexts/LanguageContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { SystemBars } from "react-native-edge-to-edge";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useAppVersion } from "@/hooks/useAppVersion";

SplashScreen.preventAutoHideAsync();

function UpdateRequiredScreen({ currentVersion, requiredVersion }: { currentVersion: string; requiredVersion: string }) {
  const colorScheme = useColorScheme();
  const { t } = useLanguage();
  const isDark = colorScheme === 'dark';
  const bgColor = isDark ? '#000000' : '#FFFFFF';
  const textColor = isDark ? '#FFFFFF' : '#000000';
  const subTextColor = isDark ? '#9CA3AF' : '#6B7280';
  const cardColor = isDark ? '#1C1C1E' : '#F3F4F6';

  const handleUpdate = () => {
    console.log('[Layout] User tapped update button');
    const url = Platform.OS === 'ios'
      ? 'https://apps.apple.com/app/id[APP_ID]'
      : `https://play.google.com/store/apps/details?id=com.vehi.secure`;
    console.log('[Layout] Opening store URL:', url);
    Linking.openURL(url).catch((err) => {
      console.error('[Layout] Failed to open store URL:', err);
    });
  };

  const titleText = t('update_required_title');
  const messageText = t('update_required_message');
  const buttonText = t('update_required_button');
  const currentVersionLabel = t('update_current_version');
  const requiredVersionLabel = t('update_required_version');

  return (
    <View style={[updateStyles.container, { backgroundColor: bgColor }]}>
      <View style={updateStyles.content}>
        <Text style={updateStyles.icon}>⚠️</Text>
        <Text style={[updateStyles.title, { color: textColor }]}>
          {titleText}
        </Text>
        <Text style={[updateStyles.message, { color: subTextColor }]}>
          {messageText}
        </Text>
        <View style={[updateStyles.versionCard, { backgroundColor: cardColor }]}>
          <View style={updateStyles.versionRow}>
            <Text style={[updateStyles.versionLabel, { color: subTextColor }]}>
              {currentVersionLabel}
            </Text>
            <Text style={[updateStyles.versionValue, { color: textColor }]}>
              {currentVersion}
            </Text>
          </View>
          <View style={updateStyles.versionDivider} />
          <View style={updateStyles.versionRow}>
            <Text style={[updateStyles.versionLabel, { color: subTextColor }]}>
              {requiredVersionLabel}
            </Text>
            <Text style={[updateStyles.versionValue, { color: '#007AFF' }]}>
              {requiredVersion}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={updateStyles.button} onPress={handleUpdate}>
          <Text style={updateStyles.buttonText}>
            {buttonText}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const updateStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: 32,
    alignItems: 'center',
    width: '100%',
  },
  icon: {
    fontSize: 64,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 16,
  },
  message: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 32,
  },
  versionCard: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
  },
  versionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  versionDivider: {
    height: 1,
    backgroundColor: '#8E8E9330',
    marginVertical: 12,
  },
  versionLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  versionValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
});

function RootLayoutNav() {
  const { user, authLoading } = useAuth();
  const segments = useSegments();
  const { t } = useLanguage();
  const [maintenanceActive, setMaintenanceActive] = useState(false);
  const { currentVersion, requiredVersion, isOutdated, loading: versionLoading } = useAppVersion();
  const isAdmin = user?.role === 'admin';
  const shouldBlock = !versionLoading && isOutdated && !!user && !isAdmin;

  // Check maintenance status on startup
  useEffect(() => {
    async function checkMaintenance() {
      try {
        console.log('[Layout] Checking maintenance status');
        const { data, error } = await (await import('@/integrations/supabase/client')).supabase
          .from('app_settings')
          .select('value')
          .eq('key', 'maintenance')
          .single();

        if (error || !data?.value) {
          console.log('[Layout] No maintenance settings found');
          return;
        }

        const settings = data.value as { active: boolean; start: string | null; end: string | null };
        const now = new Date();
        const start = settings.start ? new Date(settings.start) : null;
        const end = settings.end ? new Date(settings.end) : null;

        const inWindow = (!start || now >= start) && (!end || now <= end);
        const shouldShowMaintenance = settings.active && inWindow && !isAdmin;

        console.log('[Layout] Maintenance check:', { active: settings.active, inWindow, shouldShowMaintenance });
        setMaintenanceActive(shouldShowMaintenance);

        if (shouldShowMaintenance) {
          console.log('[Layout] Maintenance active — redirecting to /maintenance');
          router.replace('/maintenance');
        }
      } catch (err) {
        console.log('[Layout] Maintenance check error (non-fatal):', err);
      }
    }
    checkMaintenance();
  }, [isAdmin]);

  // Silently request location and camera permissions on app start
  useEffect(() => {
    async function requestPermissionsSilently() {
      if (Platform.OS === 'web') return;
      try {
        console.log('[Layout] Silently requesting permissions on app start');
        await Promise.all([
          Location.requestForegroundPermissionsAsync().catch(() => null),
          ImagePicker.requestCameraPermissionsAsync().catch(() => null),
          ImagePicker.requestMediaLibraryPermissionsAsync().catch(() => null),
        ]);
        console.log('[Layout] Silent permission requests completed');
      } catch (error) {
        console.log('[Layout] Silent permission request error (non-fatal):', error);
      }
    }
    requestPermissionsSilently();
  }, []);

  useEffect(() => {
    if (authLoading) {
      console.log("[Layout] Auth loading...");
      return;
    }

    const inAuthGroup = segments[0] === "auth";
    const inUploadIdentity = segments[0] === "upload-identity";
    const inPendingValidation = segments[0] === "pending-validation";
    const inTerms = segments[0] === "terms";
    const inPrivacy = segments[0] === "privacy";
    
    // Allow public access to Terms and Privacy pages
    if (inTerms || inPrivacy) {
      console.log("[Layout] Accessing public legal page:", segments[0]);
      return;
    }
    
    console.log("[Layout] Navigation check:", { 
      hasUser: !!user, 
      segments, 
      inAuthGroup,
      identityStatus: user?.identity_validation_status,
      hasIdentityDocument: !!user?.identity_document_path
    });

    if (!user && !inAuthGroup) {
      console.log("[Layout] No user, redirecting to auth");
      router.replace("/auth");
    } else if (user && inAuthGroup) {
      console.log("[Layout] User authenticated, checking identity status");
      
      // Check identity validation status first (priority over document path)
      if (user.identity_validation_status === 'approved') {
        console.log("[Layout] Identity approved, redirecting to home");
        router.replace("/(tabs)/(home)/");
      } else if (user.identity_validation_status === 'pending') {
        console.log("[Layout] Identity pending, redirecting to waiting screen");
        router.replace("/pending-validation");
      } else if (user.identity_validation_status === 'rejected') {
        console.log("[Layout] Identity rejected, redirecting to upload");
        router.replace("/upload-identity");
      } else if (!user.identity_document_path) {
        console.log("[Layout] No identity document, redirecting to upload");
        router.replace("/upload-identity");
      }
    } else if (user && !inAuthGroup && !inUploadIdentity && !inPendingValidation) {
      // User is authenticated and on a protected route, check identity status
      console.log("[Layout] Checking identity status for protected route");
      
      // Check identity validation status first (priority over document path)
      if (user.identity_validation_status === 'approved') {
        console.log("[Layout] Identity approved, allowing access");
      } else if (user.identity_validation_status === 'pending') {
        console.log("[Layout] Identity pending, redirecting to waiting screen");
        router.replace("/pending-validation");
      } else if (user.identity_validation_status === 'rejected') {
        console.log("[Layout] Identity rejected, redirecting to upload");
        router.replace("/upload-identity");
      } else if (!user.identity_document_path) {
        console.log("[Layout] No identity document, redirecting to upload");
        router.replace("/upload-identity");
      }
    }
  }, [user, authLoading, segments]);

  return (
    <>
      {shouldBlock && requiredVersion && (
        <UpdateRequiredScreen currentVersion={currentVersion} requiredVersion={requiredVersion} />
      )}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen
          name="terms"
          options={{
            presentation: "modal",
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="privacy"
          options={{
            presentation: "modal",
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="upload-identity"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_upload_identity'),
            headerBackVisible: false,
          }}
        />
        <Stack.Screen
          name="pending-validation"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_pending_validation'),
            headerBackVisible: false,
          }}
        />
        <Stack.Screen
          name="add-vehicle"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_add_vehicle'),
          }}
        />
        <Stack.Screen
          name="vehicle-detail"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_vehicle_detail'),
          }}
        />
        <Stack.Screen
          name="friends"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_friends'),
          }}
        />
        <Stack.Screen
          name="transfer-requests"
          options={{
            presentation: "modal",
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="admin"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin'),
          }}
        />
        <Stack.Screen
          name="admin-users"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin_users'),
          }}
        />
        <Stack.Screen
          name="admin-vehicles"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin_vehicles'),
          }}
        />
        <Stack.Screen
          name="admin-found-vehicles"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin_found_vehicles'),
          }}
        />
        <Stack.Screen
          name="admin-invitation-codes"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin_invitation_codes'),
          }}
        />
        <Stack.Screen
          name="admin-maintenance"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_admin_maintenance'),
          }}
        />
        <Stack.Screen
          name="maintenance"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="found-vehicle-map"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_found_vehicle_map'),
          }}
        />
        <Stack.Screen
          name="debug-notifications"
          options={{
            presentation: "modal",
            headerShown: true,
            title: t('page_debug_notifications'),
          }}
        />
        <Stack.Screen
          name="firebase-diagnostic"
          options={{
            presentation: "modal",
            headerShown: false,
          }}
        />
        <Stack.Screen name="+not-found" />
      </Stack>
      
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        <SystemBars style="auto" />
        <StatusBar style="auto" />
        <LanguageProvider>
          <AuthProvider>
        <NotificationProvider>
            <RootLayoutNav />
          </NotificationProvider>
        </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
