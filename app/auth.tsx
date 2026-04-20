
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Modal,
  Linking,
  FlatList,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IconSymbol } from "@/components/IconSymbol";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, LANGUAGES } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import {
  validateEmail,
  validatePassword,
  validateName,
  validatePhone,
} from "@/utils/validation";

const MAX_ATTEMPTS = 3;
const BLOCK_DURATION_MS = 5 * 60 * 1000;

interface AttemptData {
  count: number;
  blockedUntil: number | null;
}

async function getAttemptData(key: string): Promise<AttemptData> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return { count: 0, blockedUntil: null };
    return JSON.parse(raw) as AttemptData;
  } catch {
    return { count: 0, blockedUntil: null };
  }
}

async function saveAttemptData(key: string, data: AttemptData): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(data));
}

async function clearAttemptData(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}

function getRemainingMinutes(blockedUntil: number): number {
  return Math.ceil((blockedUntil - Date.now()) / 60000);
}

type Mode = "signIn" | "signUp" | "forgotPassword";

export default function AuthScreen() {
  const router = useRouter();
  const { signIn, signUp, resetPassword, isBanned, clearBanned } = useAuth();
  const { t } = useLanguage();

  // Show suspension modal automatically if AuthContext detected a banned user
  React.useEffect(() => {
    if (isBanned) {
      console.log('[Auth] isBanned flag detected from context, showing suspension modal');
      setShowSuspensionModal(true);
    }
  }, [isBanned]);

  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dataConsentAccepted, setDataConsentAccepted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showSuspensionModal, setShowSuspensionModal] = useState(false);

  const translateError = (errorMsg: string): string => {
    console.log('[Auth] Translating error message:', errorMsg);
    
    if (errorMsg === 'EMAIL_RATE_LIMIT_EXCEEDED') {
      return t('emailRateLimitExceeded');
    }
    if (errorMsg === 'EMAIL_ALREADY_REGISTERED') {
      return t('emailAlreadyRegistered');
    }
    if (errorMsg === 'INVALID_CREDENTIALS') {
      return t('invalidCredentials');
    }
    if (errorMsg === 'EMAIL_NOT_CONFIRMED') {
      return t('emailNotConfirmed');
    }
    if (errorMsg === 'INVALID_EMAIL') {
      return t('invalidEmail');
    }
    if (errorMsg === 'PASSWORD_ERROR') {
      return t('passwordTooShort');
    }
    if (errorMsg === 'PROFILE_CREATION_BLOCKED') {
      return t('profileCreationBlocked');
    }
    if (errorMsg === 'PROFILE_CREATION_FAILED') {
      return t('profileCreationBlocked');
    }
    if (errorMsg === 'INVALID_INVITATION_CODE') {
      return t('invalidInvitationCode');
    }
    if (errorMsg === 'UNKNOWN_ERROR') {
      return t('error');
    }
    
    if (errorMsg.toLowerCase().includes('rate limit')) {
      return t('rateLimitExceeded');
    }
    if (errorMsg.toLowerCase().includes('already registered')) {
      return t('emailAlreadyRegistered');
    }
    if (errorMsg.toLowerCase().includes('blocked') || errorMsg.toLowerCase().includes('suspended')) {
      return '__SUSPENDED__';
    }
    if (errorMsg.toLowerCase().includes('invalid')) {
      return t('invalidCredentials');
    }
    
    return errorMsg;
  };

  const handleSignUp = async () => {
    console.log('[Auth] Sign up button pressed');
    setErrorMessage("");

    if (!dataConsentAccepted) {
      const errorText = t('acceptTerms');
      console.log('[Auth] Data consent not accepted');
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    const nameValidation = validateName(name);
    if (!nameValidation.valid) {
      const errorText = nameValidation.error || t('error');
      console.log('[Auth] Name validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    // Validate that name contains at least one space (nom + prénom)
    const trimmedName = name.trim();
    if (!trimmedName.includes(' ')) {
      const errorText = t('fullName');
      console.log('[Auth] Name space validation failed: no space found in name');
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      const errorText = emailValidation.error || t('invalidEmail');
      console.log('[Auth] Email validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      const errorText = passwordValidation.error || t('passwordTooShort');
      console.log('[Auth] Password validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    if (password !== confirmPassword) {
      const errorText = t('passwordMismatch');
      console.log('[Auth] Password mismatch');
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    if (phone) {
      const phoneValidation = validatePhone(phone);
      if (!phoneValidation.valid) {
        const errorText = phoneValidation.error || t('error');
        console.log('[Auth] Phone validation failed:', errorText);
        setErrorMessage(errorText);
        setShowErrorModal(true);
        return;
      }
    }

    setIsLoading(true);

    try {
      // Step 1: Check for duplicate email
      console.log('[Auth] Step 1: Checking for duplicate email');
      const { data: existingEmailUsers, error: emailError } = await supabase
        .from('users')
        .select('id')
        .eq('email', email.toLowerCase().trim())
        .limit(1);

      if (emailError) {
        console.error('[Auth] Error checking email:', emailError);
      } else if (existingEmailUsers && existingEmailUsers.length > 0) {
        console.error('[Auth] Email already exists');
        setErrorMessage(t('emailAlreadyRegistered'));
        setShowErrorModal(true);
        setIsLoading(false);
        return;
      }

      // Step 2: Check for duplicate phone
      if (phone && phone.trim()) {
        console.log('[Auth] Step 2: Checking for duplicate phone');
        const { data: existingPhoneUsers, error: phoneError } = await supabase
          .from('users')
          .select('id')
          .eq('phone', phone.trim())
          .limit(1);

        if (phoneError) {
          console.error('[Auth] Error checking phone:', phoneError);
        } else if (existingPhoneUsers && existingPhoneUsers.length > 0) {
          console.error('[Auth] Phone already exists');
          setErrorMessage(t('invalidPhoneProfile'));
          setShowErrorModal(true);
          setIsLoading(false);
          return;
        }
      }

      console.log('[Auth] Step 3: No duplicates found, proceeding with sign up');
      
      // Step 3: Sign up the user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name || 'User',
            phone: phone || null,
            country_code: 'FR',
          },
        },
      });

      if (authError) {
        console.error('[Auth] Supabase signup error:', authError);
        const translatedError = translateError(authError.message);
        setErrorMessage(translatedError);
        setShowErrorModal(true);
        setIsLoading(false);
        return;
      }

      if (!authData.user) {
        console.error('[Auth] No user created');
        setErrorMessage(t('noUserCreated'));
        setShowErrorModal(true);
        setIsLoading(false);
        return;
      }

      const newUserId = authData.user.id;
      console.log('[Auth] Step 4: User created successfully:', newUserId);
      
      console.log('[Auth] Step 5: Waiting for profile creation...');
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      console.log('[Auth] Step 6: Sign up successful, redirecting to identity upload');
      router.replace("/upload-identity");
    } catch (error: any) {
      console.error('[Auth] Sign up error caught:', {
        message: error?.message,
        name: error?.name,
        type: typeof error,
        isError: error instanceof Error,
        stringified: JSON.stringify(error, null, 2)
      });
      
      const errorMsg = error?.message || error?.toString() || 'Unknown error occurred';
      const translatedError = translateError(errorMsg);
      console.log('[Auth] Translated error:', translatedError);
      setErrorMessage(translatedError);
      setShowErrorModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = async () => {
    console.log('[Auth] Sign in button pressed');
    setErrorMessage("");

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      const errorText = emailValidation.error || t('invalidEmail');
      console.log('[Auth] Email validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      const errorText = passwordValidation.error || t('passwordTooShort');
      console.log('[Auth] Password validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    // Rate limiting check
    const loginKey = `login_attempts_${email.toLowerCase()}`;
    const loginAttempts = await getAttemptData(loginKey);
    if (loginAttempts.blockedUntil && Date.now() < loginAttempts.blockedUntil) {
      const remaining = getRemainingMinutes(loginAttempts.blockedUntil);
      const errorText = `${t('rateLimitExceeded')} (${remaining} min)`;
      console.log('[Auth] Sign in blocked by rate limit, remaining minutes:', remaining);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    setIsLoading(true);

    try {
      await signIn(email, password);
      console.log('[Auth] Sign in successful, checking account status');
      await clearAttemptData(loginKey);
      console.log('[Auth] Login attempts cleared for:', email.toLowerCase());

      // Get current session to retrieve user id
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;

      if (userId) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('is_blocked, blocked_reason')
          .eq('id', userId)
          .single();

        if (!userError && userData?.is_blocked === true) {
          console.log('[Auth] User account is blocked, revoking session and showing suspension modal');
          // Revoke session server-side via Edge Function
          try {
            await supabase.functions.invoke('check-user-blocked');
          } catch (efErr) {
            console.warn('[Auth] check-user-blocked edge function error (non-fatal):', efErr);
          }
          // Sign out client-side
          await supabase.auth.signOut();
          setShowSuspensionModal(true);
          setIsLoading(false);
          return;
        }
      }

      console.log('[Auth] Account active, navigating to home');
      router.replace("/(tabs)/(home)");
    } catch (error: any) {
      console.error('[Auth] Sign in error caught:', {
        message: error?.message,
        name: error?.name,
        stringified: JSON.stringify(error, null, 2)
      });
      
      const errorMsg = error?.message || error?.toString() || 'Unknown error occurred';
      const translatedError = translateError(errorMsg);
      console.log('[Auth] Translated error:', translatedError);

      // Track failed login attempts (wrong password / invalid credentials)
      const isCredentialError = translatedError !== '__SUSPENDED__' &&
        (errorMsg.toLowerCase().includes('invalid') ||
         errorMsg.toLowerCase().includes('credentials') ||
         errorMsg.toLowerCase().includes('password') ||
         errorMsg === 'INVALID_CREDENTIALS');
      if (isCredentialError) {
        const updatedAttempts = await getAttemptData(loginKey);
        const newCount = updatedAttempts.count + 1;
        const newBlockedUntil = newCount >= MAX_ATTEMPTS ? Date.now() + BLOCK_DURATION_MS : null;
        await saveAttemptData(loginKey, { count: newCount, blockedUntil: newBlockedUntil });
        console.log('[Auth] Failed login attempt recorded:', { email: email.toLowerCase(), count: newCount, blocked: newBlockedUntil !== null });
      }

      if (translatedError === '__SUSPENDED__') {
        setShowSuspensionModal(true);
      } else {
        setErrorMessage(translatedError);
        setShowErrorModal(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    console.log('[Auth] Forgot password button pressed');
    setErrorMessage("");

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      const errorText = emailValidation.error || t('invalidEmail');
      console.log('[Auth] Email validation failed:', errorText);
      setErrorMessage(errorText);
      setShowErrorModal(true);
      return;
    }

    setIsLoading(true);

    try {
      await resetPassword(email);
      console.log('[Auth] Password reset successful');
      setSuccessMessage(t('resetEmailSentMessage'));
      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        setMode('signIn');
      }, 5000);
    } catch (error: any) {
      console.error('[Auth] Password reset error caught:', {
        message: error?.message,
        name: error?.name,
        stringified: JSON.stringify(error, null, 2)
      });
      
      const errorMsg = error?.message || error?.toString() || t('error');
      const translatedError = translateError(errorMsg);
      console.log('[Auth] Translated error:', translatedError);
      setErrorMessage(translatedError);
      setShowErrorModal(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenTerms = () => {
    console.log('[Auth] Opening Terms of Service');
    router.push('/terms');
  };

  const handleOpenPrivacy = () => {
    console.log('[Auth] Opening Privacy Policy');
    router.push('/privacy');
  };

  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const { language, setLanguage } = useLanguage();

  const currentLang = LANGUAGES.find(l => l.code === language);

  const isSignUpMode = mode === "signUp";
  const isForgotPasswordMode = mode === "forgotPassword";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Language selector */}
        <TouchableOpacity
          style={styles.langSelectorBtn}
          onPress={() => {
            console.log('[Auth] User tapped language selector button');
            setShowLanguageModal(true);
          }}
        >
          <Text style={styles.langSelectorFlag}>{currentLang?.flag ?? '🌐'}</Text>
          <Text style={styles.langSelectorText}>{currentLang?.nativeName ?? 'Français'}</Text>
          <Text style={styles.langSelectorChevron}>▾</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.title}>{t('appTitle')}</Text>
          <Text style={styles.subtitle}>{t('appSubtitle')}</Text>
        </View>

        {/* Language picker modal */}
        <Modal
          visible={showLanguageModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowLanguageModal(false)}
        >
          <View style={styles.langModalOverlay}>
            <View style={styles.langModalContent}>
              <Text style={styles.langModalTitle}>{t('selectLanguage')}</Text>
              <FlatList
                data={LANGUAGES}
                keyExtractor={(item) => item.code}
                renderItem={({ item }) => {
                  const isSelected = item.code === language;
                  return (
                    <TouchableOpacity
                      style={[styles.langItem, isSelected && styles.langItemSelected]}
                      onPress={() => {
                        console.log('[Auth] User selected language:', item.code);
                        setLanguage(item.code);
                        setShowLanguageModal(false);
                      }}
                    >
                      <Text style={styles.langItemFlag}>{item.flag}</Text>
                      <View style={styles.langItemInfo}>
                        <Text style={[styles.langItemNative, isSelected && styles.langItemTextSelected]}>
                          {item.nativeName}
                        </Text>
                        <Text style={styles.langItemName}>{item.name}</Text>
                      </View>
                      {isSelected && <Text style={styles.langItemCheck}>✓</Text>}
                    </TouchableOpacity>
                  );
                }}
                showsVerticalScrollIndicator={false}
              />
              <TouchableOpacity
                style={styles.langModalClose}
                onPress={() => {
                  console.log('[Auth] User closed language modal');
                  setShowLanguageModal(false);
                }}
              >
                <Text style={styles.langModalCloseText}>{t('cancel')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <View style={styles.form}>
          {isSignUpMode && (
            <View style={styles.inputContainer}>
              <IconSymbol
                ios_icon_name="person.fill"
                android_material_icon_name="person"
                size={20}
                color="#666"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={t('fullName')}
                placeholderTextColor="#999"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.inputContainer}>
            <IconSymbol
              ios_icon_name="envelope.fill"
              android_material_icon_name="email"
              size={20}
              color="#666"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder={t('email_placeholder')}
              placeholderTextColor="#999"
              value={email}
              onChangeText={(text) => setEmail(text.replace(/\s/g, ''))}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          {!isForgotPasswordMode && (
            <View style={styles.inputContainer}>
              <IconSymbol
                ios_icon_name="lock.fill"
                android_material_icon_name="lock"
                size={20}
                color="#666"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={t('password')}
                placeholderTextColor="#999"
                value={password}
                onChangeText={(text) => setPassword(text.replace(/\s/g, ''))}
                secureTextEntry={isSignUpMode ? !showPassword : !showSignInPassword}
              />
              <TouchableOpacity
                onPress={() => {
                  if (isSignUpMode) {
                    console.log('[Auth] Toggle show password (signUp):', !showPassword);
                    setShowPassword(!showPassword);
                  } else {
                    console.log('[Auth] Toggle show password (signIn):', !showSignInPassword);
                    setShowSignInPassword(!showSignInPassword);
                  }
                }}
                style={styles.eyeButton}
              >
                <IconSymbol
                  ios_icon_name={isSignUpMode ? (showPassword ? 'eye.slash' : 'eye') : (showSignInPassword ? 'eye.slash' : 'eye')}
                  android_material_icon_name={isSignUpMode ? (showPassword ? 'visibility-off' : 'visibility') : (showSignInPassword ? 'visibility-off' : 'visibility')}
                  size={20}
                  color="#666"
                />
              </TouchableOpacity>
            </View>
          )}

          {isSignUpMode && (
            <View style={styles.inputContainer}>
              <IconSymbol
                ios_icon_name="lock.fill"
                android_material_icon_name="lock"
                size={20}
                color="#666"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={t('confirmPassword')}
                placeholderTextColor="#999"
                value={confirmPassword}
                onChangeText={(text) => setConfirmPassword(text.replace(/\s/g, ''))}
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                onPress={() => {
                  console.log('[Auth] Toggle show confirm password:', !showConfirmPassword);
                  setShowConfirmPassword(!showConfirmPassword);
                }}
                style={styles.eyeButton}
              >
                <IconSymbol
                  ios_icon_name={showConfirmPassword ? 'eye.slash' : 'eye'}
                  android_material_icon_name={showConfirmPassword ? 'visibility-off' : 'visibility'}
                  size={20}
                  color="#666"
                />
              </TouchableOpacity>
            </View>
          )}

          {isSignUpMode && (
            <View style={styles.inputContainer}>
              <IconSymbol
                ios_icon_name="phone.fill"
                android_material_icon_name="phone"
                size={20}
                color="#666"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={t('phoneOptional')}
                placeholderTextColor="#999"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
            </View>
          )}

          {isSignUpMode && (
            <TouchableOpacity
              style={styles.consentContainer}
              onPress={() => setDataConsentAccepted(!dataConsentAccepted)}
              activeOpacity={0.7}
            >
              <View style={styles.checkbox}>
                {dataConsentAccepted && (
                  <IconSymbol
                    ios_icon_name="checkmark"
                    android_material_icon_name="check"
                    size={18}
                    color="#007AFF"
                  />
                )}
              </View>
              <Text style={styles.consentText}>
                {t('data_consent_text')}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.button, isLoading && styles.buttonDisabled]}
            onPress={isForgotPasswordMode ? handleForgotPassword : (isSignUpMode ? handleSignUp : handleSignIn)}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>
                {isForgotPasswordMode ? t('sendResetLink') : (isSignUpMode ? t('signUp') : t('signIn'))}
              </Text>
            )}
          </TouchableOpacity>

          {!isForgotPasswordMode && !isSignUpMode && (
            <TouchableOpacity
              style={styles.forgotPasswordButton}
              onPress={() => setMode('forgotPassword')}
            >
              <Text style={styles.forgotPasswordText}>{t('forgotPassword')}</Text>
            </TouchableOpacity>
          )}

          {!isForgotPasswordMode && (
            <TouchableOpacity
              style={styles.switchModeButton}
              onPress={() => {
                setMode(isSignUpMode ? "signIn" : "signUp");
                setErrorMessage("");
                setDataConsentAccepted(false);
                setConfirmPassword("");
              }}
            >
              <Text style={styles.switchModeText}>
                {isSignUpMode ? t('haveAccount') : t('noAccount')}
              </Text>
              <Text style={styles.switchModeAction}>
                {isSignUpMode ? t('signIn') : t('signUp')}
              </Text>
            </TouchableOpacity>
          )}

          {isForgotPasswordMode && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setMode('signIn')}
            >
              <Text style={styles.backButtonText}>{t('backToSignIn')}</Text>
            </TouchableOpacity>
          )}

          <View style={styles.legalSection}>
            <TouchableOpacity onPress={handleOpenTerms}>
              <Text style={styles.legalLink}>
                {t('termsTitle')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleOpenPrivacy}>
              <Text style={styles.legalLink}>
                {t('privacyTitle')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Modal
          visible={showErrorModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowErrorModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <IconSymbol
                ios_icon_name="exclamationmark.triangle.fill"
                android_material_icon_name="warning"
                size={48}
                color="#FF3B30"
              />
              <Text style={styles.modalTitle}>{t('error')}</Text>
              <Text style={styles.modalMessage}>{errorMessage}</Text>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => setShowErrorModal(false)}
              >
                <Text style={styles.modalButtonText}>{t('ok')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={showSuccessModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSuccessModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <IconSymbol
                ios_icon_name="checkmark.circle.fill"
                android_material_icon_name="check-circle"
                size={48}
                color="#34C759"
              />
              <Text style={styles.modalTitle}>{t('resetPassword')}</Text>
              <Text style={styles.modalMessage}>{successMessage}</Text>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => {
                  setShowSuccessModal(false);
                  setMode('signIn');
                }}
              >
                <Text style={styles.modalButtonText}>{t('ok')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={showSuspensionModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSuspensionModal(false)}
        >
          <View style={styles.suspensionOverlay}>
            <View style={styles.suspensionContent}>
              <ScrollView
                contentContainerStyle={styles.suspensionScroll}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.suspensionIcon}>🚫</Text>
                <Text style={styles.suspensionTitle}>{t('userBanned')}</Text>

                <Text style={styles.suspensionBody}>
                  {t('profileCreationBlocked')}
                </Text>

                <Text style={styles.suspensionBody}>
                  {t('helpInvitationCode')}
                </Text>

                <Text style={styles.suspensionBody}>
                  {t('contactSupport')}
                </Text>

                <View style={styles.suspensionContactBlock}>
                  <Text style={styles.suspensionContact}>
                    📩 Email : vehisecure@gmail.com
                  </Text>
                  <TouchableOpacity onPress={() => {
                    console.log('[Auth] Suspension modal: user tapped Facebook link');
                    Linking.openURL('https://www.facebook.com/vehisecure');
                  }}>
                    <Text style={styles.suspensionContactLink}>
                      📘 Facebook
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    console.log('[Auth] Suspension modal: user tapped TikTok link');
                    Linking.openURL('https://www.tiktok.com/@vehisecure0');
                  }}>
                    <Text style={styles.suspensionContactLink}>
                      🎵 TikTok
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    console.log('[Auth] Suspension modal: user tapped Discord link');
                    Linking.openURL('https://discord.gg/uEaJCPg4Ph');
                  }}>
                    <Text style={styles.suspensionContactLink}>
                      💬 Discord
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.suspensionBody}>
                  {t('info')}
                </Text>

                <Text style={styles.suspensionFooter}>
                  {t('thankYouTitle')}
                </Text>
              </ScrollView>

              <TouchableOpacity
                style={styles.suspensionCloseButton}
                onPress={() => {
                  console.log('[Auth] Suspension modal: user pressed Fermer');
                  setShowSuspensionModal(false);
                  clearBanned();
                }}
              >
                <Text style={styles.suspensionCloseText}>{t('close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  header: {
    alignItems: "center",
    marginBottom: 48,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#fff",
    marginTop: 16,
  },
  subtitle: {
    fontSize: 16,
    color: "#999",
    marginTop: 8,
    textAlign: "center",
  },
  form: {
    width: "100%",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1C1C1E",
    borderRadius: 12,
    marginBottom: 16,
    paddingHorizontal: 16,
    height: 56,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: "#fff",
    fontSize: 16,
  },
  eyeButton: {
    padding: 4,
    marginLeft: 8,
  },
  consentContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#007AFF",
    backgroundColor: "#1C1C1E",
    marginRight: 12,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },
  consentText: {
    flex: 1,
    fontSize: 14,
    color: "#fff",
    lineHeight: 20,
  },
  button: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
  forgotPasswordButton: {
    alignItems: 'center',
    marginTop: 16,
  },
  forgotPasswordText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  switchModeButton: {
    alignItems: "center",
    marginTop: 24,
  },
  switchModeText: {
    color: "#999",
    fontSize: 14,
    marginBottom: 4,
  },
  switchModeAction: {
    color: "#007AFF",
    fontSize: 14,
    fontWeight: "600",
  },
  backButton: {
    alignItems: 'center',
    marginTop: 24,
  },
  backButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  legalSection: {
    marginTop: 32,
    alignItems: 'center',
    gap: 12,
  },
  legalLink: {
    fontSize: 12,
    color: '#666',
    textDecorationLine: 'underline',
  },
  socialSection: {
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  socialHintText: {
    color: '#007AFF',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  socialIcons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
  },
  socialIconButton: {
    alignItems: 'center',
    gap: 6,
  },
  socialIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  socialIconText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  socialIconLabel: {
    color: '#999',
    fontSize: 11,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    backgroundColor: "#1C1C1E",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    marginTop: 16,
    marginBottom: 12,
  },
  modalMessage: {
    fontSize: 16,
    color: "#999",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 24,
  },
  modalButton: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    minWidth: 120,
  },
  modalButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  suspensionOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    zIndex: 9999,
  },
  suspensionContent: {
    backgroundColor: "#1A0000",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FF3B3040",
    width: "100%",
    maxWidth: 420,
    maxHeight: "85%",
    overflow: "hidden",
  },
  suspensionScroll: {
    padding: 28,
    paddingBottom: 16,
  },
  suspensionIcon: {
    fontSize: 48,
    textAlign: "center",
    marginBottom: 12,
  },
  suspensionTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#FF3B30",
    textAlign: "center",
    marginBottom: 20,
  },
  suspensionBody: {
    fontSize: 15,
    color: "#CCCCCC",
    lineHeight: 22,
    marginBottom: 14,
  },
  suspensionContactBlock: {
    backgroundColor: "#2A0000",
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    gap: 10,
  },
  suspensionContact: {
    fontSize: 15,
    color: "#FFFFFF",
    lineHeight: 22,
  },
  suspensionContactLink: {
    fontSize: 15,
    color: "#4DA6FF",
    lineHeight: 22,
    textDecorationLine: "underline",
  },
  suspensionFooter: {
    fontSize: 14,
    color: "#888888",
    lineHeight: 22,
    fontStyle: "italic",
    marginTop: 4,
    marginBottom: 8,
  },
  suspensionCloseButton: {
    backgroundColor: "#FF3B30",
    margin: 16,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  suspensionCloseText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  langSelectorBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    backgroundColor: "#1C1C1E",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 8,
    gap: 6,
  },
  langSelectorFlag: {
    fontSize: 18,
  },
  langSelectorText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  langSelectorChevron: {
    color: "#999",
    fontSize: 12,
  },
  langModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  langModalContent: {
    backgroundColor: "#1C1C1E",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "75%",
  },
  langModalTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 16,
  },
  langItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 12,
  },
  langItemSelected: {
    backgroundColor: "#007AFF20",
  },
  langItemFlag: {
    fontSize: 24,
  },
  langItemInfo: {
    flex: 1,
  },
  langItemNative: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  langItemTextSelected: {
    color: "#007AFF",
  },
  langItemName: {
    color: "#999",
    fontSize: 12,
    marginTop: 1,
  },
  langItemCheck: {
    color: "#007AFF",
    fontSize: 18,
    fontWeight: "700",
  },
  langModalClose: {
    marginTop: 12,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#2C2C2E",
    borderRadius: 12,
  },
  langModalCloseText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
