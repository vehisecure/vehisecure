
import type { Tables } from '@/integrations/supabase/types';
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useFirebasePushNotifications } from '@/hooks/useFirebasePushNotifications';

type UserProfile = Tables<'users'> & {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role?: string;
};

interface AuthContextType {
  user: UserProfile | null;
  session: Session | null;
  authLoading: boolean;
  isBanned: boolean;
  clearBanned: () => void;
  signUp: (email: string, password: string, name: string, phone?: string, countryCode?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function translateSupabaseError(error: any): string {
  const message = error?.message || '';
  
  if (message.includes('Invalid login credentials')) {
    return 'Email ou mot de passe incorrect';
  }
  if (message.includes('Email not confirmed')) {
    return 'Veuillez confirmer votre email avant de vous connecter';
  }
  if (message.includes('User already registered')) {
    return 'Un compte existe déjà avec cet email';
  }
  if (message.includes('Password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères';
  }
  
  return message || 'Une erreur est survenue';
}

async function sendWelcomeEmail(email: string, name: string) {
  try {
    console.log('[Auth] Sending welcome email to:', email);
    const { error } = await supabase.functions.invoke('send-welcome-email', {
      body: { email, name },
    });

    if (error) {
      console.error('[Auth] Error sending welcome email:', error);
    } else {
      console.log('[Auth] Welcome email sent successfully');
    }
  } catch (error) {
    console.error('[Auth] Exception sending welcome email:', error);
  }
}

async function createProfileManually(userId: string, email: string, name: string) {
  try {
    console.log('[Auth] Creating profile manually for user:', userId);
    
    const { error } = await supabase
      .from('users')
      .insert({
        id: userId,
        email: email,
        name: name,
        role: 'member',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (error) {
      console.error('[Auth] Error creating profile:', error);
      throw error;
    }

    console.log('[Auth] Profile created successfully');
  } catch (error) {
    console.error('[Auth] Exception creating profile:', error);
    throw error;
  }
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isBanned, setIsBanned] = useState(false);

  const clearBanned = useCallback(() => {
    setIsBanned(false);
  }, []);

  // Initialize Firebase push notifications
  useFirebasePushNotifications(user?.id);

  const loadUserProfile = useCallback(async (userId: string) => {
    try {
      console.log('[Auth] Loading user profile for:', userId);
      
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        // PGRST116 = no rows found — user profile doesn't exist yet (e.g. email not confirmed)
        if (error.code === 'PGRST116') {
          console.warn('[Auth] No profile row found for user:', userId);
        } else {
          console.error('[Auth] Error loading profile:', error);
        }
        setUser(null);
        return;
      }

      if (data) {
        // Check if user is blocked directly from profile data first
        if (data.is_blocked === true) {
          console.log('[Auth] User is blocked (from profile), signing out and setting banned flag');
          await supabase.auth.signOut();
          setUser(null);
          setIsBanned(true);
          return;
        }

        // Also check via Edge Function (revokes server-side sessions if blocked)
        try {
          console.log('[Auth] Checking block status via Edge Function');
          const { data: blockCheck } = await supabase.functions.invoke('check-user-blocked');
          if (blockCheck?.is_blocked) {
            console.log('[Auth] User is blocked (via edge function), signing out and setting banned flag');
            await supabase.auth.signOut();
            setUser(null);
            setIsBanned(true);
            return;
          }
        } catch (blockErr) {
          console.warn('[Auth] check-user-blocked edge function error (non-fatal):', blockErr);
        }

        console.log('[Auth] Profile loaded successfully');
        setUser(data as UserProfile);
      }
    } catch (error) {
      console.error('[Auth] Exception loading profile:', error);
      setUser(null);
    } finally {
      // Always clear loading state regardless of success or failure
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    console.log('[Auth] Initializing auth state');
    
    supabase.auth.getSession().then(({ data: { session } }) => {
      console.log('[Auth] Initial session:', session ? 'Found' : 'None');
      setSession(session);
      if (session?.user) {
        loadUserProfile(session.user.id);
      } else {
        setAuthLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      console.log('[Auth] Auth state changed:', _event);
      setSession(session);
      if (session?.user) {
        loadUserProfile(session.user.id);
      } else {
        setUser(null);
        setAuthLoading(false);
      }
    });

    return () => {
      console.log('[Auth] Cleaning up auth subscription');
      subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  const signUp = async (email: string, password: string, name: string, phone?: string, countryCode?: string) => {
    try {
      console.log('[Auth] Signing up user:', email);
      
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        console.error('[Auth] Sign up error:', error);
        throw new Error(translateSupabaseError(error));
      }

      if (data.user) {
        console.log('[Auth] User created, creating profile');
        await createProfileManually(data.user.id, email, name);
        
        if (phone && countryCode) {
          console.log('[Auth] Updating phone number');
          await supabase
            .from('users')
            .update({ 
              phone: `${countryCode}${phone}`,
              updated_at: new Date().toISOString(),
            })
            .eq('id', data.user.id);
        }

        await sendWelcomeEmail(email, name);
        console.log('[Auth] Sign up complete');
      }
    } catch (error) {
      console.error('[Auth] Sign up exception:', error);
      throw error;
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      console.log('[Auth] Signing in user:', email);
      
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error('[Auth] Sign in error:', error);
        throw new Error(translateSupabaseError(error));
      }

      console.log('[Auth] Sign in successful');
    } catch (error) {
      console.error('[Auth] Sign in exception:', error);
      throw error;
    }
  };

  const signOut = async () => {
    try {
      console.log('[Auth] Signing out user');
      
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        console.error('[Auth] Sign out error:', error);
        throw error;
      }

      setUser(null);
      setSession(null);
      console.log('[Auth] Sign out successful');
    } catch (error) {
      console.error('[Auth] Sign out exception:', error);
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      console.log('[Auth] Resetting password for:', email);
      
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: 'vehisecure://reset-password',
      });
      
      if (error) {
        console.error('[Auth] Reset password error:', error);
        throw new Error(translateSupabaseError(error));
      }

      console.log('[Auth] Password reset email sent');
    } catch (error) {
      console.error('[Auth] Reset password exception:', error);
      throw error;
    }
  };

  const updatePassword = async (newPassword: string) => {
    try {
      console.log('[Auth] Updating password');
      
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      
      if (error) {
        console.error('[Auth] Update password error:', error);
        throw new Error(translateSupabaseError(error));
      }

      console.log('[Auth] Password updated successfully');
    } catch (error) {
      console.error('[Auth] Update password exception:', error);
      throw error;
    }
  };

  const deleteAccount = async () => {
    try {
      console.log('[Auth] Deleting account');
      
      if (!user?.id) {
        throw new Error('No user logged in');
      }

      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', user.id);
      
      if (error) {
        console.error('[Auth] Delete account error:', error);
        throw error;
      }

      await signOut();
      console.log('[Auth] Account deleted successfully');
    } catch (error) {
      console.error('[Auth] Delete account exception:', error);
      throw error;
    }
  };

  const refreshUser = async () => {
    if (session?.user) {
      console.log('[Auth] Refreshing user profile');
      await loadUserProfile(session.user.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        authLoading,
        isBanned,
        clearBanned,
        signUp,
        signIn,
        signOut,
        resetPassword,
        updatePassword,
        deleteAccount,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
