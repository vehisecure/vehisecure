import React, { useEffect } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  redirectTo?: string;
  loadingComponent?: React.ReactNode;
}

export function ProtectedRoute({
  children,
  redirectTo = "/auth",
  loadingComponent,
}: ProtectedRouteProps) {
  const { user, authLoading, signOut } = useAuth();
  const router = useRouter();

  const isBlocked = user?.is_blocked === true;

  useEffect(() => {
    if (!authLoading && !user) {
      console.log('[ProtectedRoute] No authenticated user, redirecting to', redirectTo);
      router.replace(redirectTo as any);
    }
  }, [user, authLoading, router, redirectTo]);

  if (authLoading) {
    return loadingComponent || (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!user) {
    return null;
  }

  if (isBlocked) {
    console.log('[ProtectedRoute] User is blocked, showing ban screen. Reason:', user.blocked_reason);
    const blockedReason = user.blocked_reason || 'Votre compte a été suspendu.';

    const handleSignOut = async () => {
      console.log('[ProtectedRoute] Banned user pressed sign out');
      try {
        await signOut();
      } catch (e) {
        console.error('[ProtectedRoute] Sign out error:', e);
      }
    };

    return (
      <View style={styles.banContainer}>
        <View style={styles.banCard}>
          <Text style={styles.banIcon}>🚫</Text>
          <Text style={styles.banTitle}>Compte suspendu</Text>
          <Text style={styles.banMessage}>
            Votre compte a été suspendu par un administrateur.
          </Text>
          <View style={styles.banReasonBox}>
            <Text style={styles.banReasonLabel}>Motif :</Text>
            <Text style={styles.banReasonText}>{blockedReason}</Text>
          </View>
          <Text style={styles.banContact}>
            Si vous pensez qu'il s'agit d'une erreur, contactez le support.
          </Text>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Text style={styles.signOutButtonText}>Se déconnecter</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  banContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f2f2f7",
    padding: 24,
  },
  banCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    maxWidth: 400,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  banIcon: {
    fontSize: 56,
    marginBottom: 16,
  },
  banTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1c1c1e",
    marginBottom: 12,
    textAlign: "center",
  },
  banMessage: {
    fontSize: 16,
    color: "#3a3a3c",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 20,
  },
  banReasonBox: {
    backgroundColor: "#fff3f3",
    borderRadius: 12,
    padding: 16,
    width: "100%",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#ffcdd2",
  },
  banReasonLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#c62828",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  banReasonText: {
    fontSize: 15,
    color: "#b71c1c",
    lineHeight: 21,
  },
  banContact: {
    fontSize: 14,
    color: "#8e8e93",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 28,
  },
  signOutButton: {
    backgroundColor: "#ff3b30",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 40,
    width: "100%",
    alignItems: "center",
  },
  signOutButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
