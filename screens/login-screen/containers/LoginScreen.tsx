import React, { useState } from 'react';
import { Text, View, TouchableOpacity, TextInput } from 'react-native';

import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useAuth } from '../../../context/AuthContext';
import { ApiError, getErrorMessage, isNetworkError, statusOf } from '../../../services/http';
import { holdSignUpPassword } from '../../../services/auth';

import { useLocale } from '../../../context/LocaleContext';
import Button from '../../../components/shared/Button';
import AuthLayout from '../../../components/layout/AuthLayout';

/** The gateway's code for a sign-in refused only because the email was never confirmed. */
const EMAIL_NOT_CONFIRMED = 'Auth_EmailNotConfirmed';
const ACCOUNT_BANNED = 'Auth_AccountBanned';

type RootStackParamList = {
  Login: { email?: string; notice?: string } | undefined;
  Register: undefined;
  VerifyEmail: { email: string; resend?: boolean };
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

// ─── Validators ───────────────────────────────────────────────────────────────
function validateIdentifier(v: string) {
  if (!v.trim()) return 'login.identifierRequired';
  return '';
}

function validatePassword(v: string) {
  if (!v) return 'login.passwordRequired';
  return '';
}

/**
 * Turns a failed sign-in into the line shown under the form.
 *
 * This used to be a bare `catch` that reported *every* failure as "invalid credentials", so an
 * unreachable API sent users off to reset a password that was never wrong — and a real outage
 * (a CORS misconfiguration) was indistinguishable from a typo.
 *
 * Note the API answers a rejected sign-in with **400**, not 401, and puts the reason in the body
 * ("Invalid credentials.", or the dated lockout notice) already localized via `Accept-Language`.
 * Those exact words are more useful than generic copy, so they win when present; the translated
 * strings are only the fallback for a body that said nothing.
 */
function resolveLoginError(error: unknown, t: (key: string) => string): string {
  if (isNetworkError(error)) return t('login.cannotReachServer');

  // Status first for the cases where the server's own words are either absent or unhelpful.
  // 429 in particular arrives with a generic body, and calling it a credentials problem makes
  // users retry harder — which is exactly what deepens the limit.
  const status = statusOf(error);
  if (status === 429) return t('login.tooManyAttempts');

  const serverMessage = getErrorMessage(error, '');
  if (serverMessage) return serverMessage;

  if (status === 400 || status === 401) return t('login.invalidCredentials');
  return t('login.signInFailed');
}

export default function LoginScreen() {
  const { isDarkMode, textColor, subtextColor, linkText } = useThemeColors();
  const { signInWithCredentials } = useAuth();
  const { t } = useLocale();
  const navigation = useNavigation<NavigationProp>();

  // Arriving from Accept Invite (or another flow that just set a password): the address to sign in
  // with, and a line saying what happened.
  const route = useRoute<RouteProp<RootStackParamList, 'Login'>>();
  const [identifier, setIdentifier] = useState(route.params?.email ?? '');
  const notice = route.params?.notice;
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Already-resolved display text (see resolveLoginError), not a translation key: the message can
  // be the server's own localized words, which have no key to look up.
  const [loginError, setLoginError] = useState('');
  const inputBg = isDarkMode ? '#243447' : '#ffffff';
  const inputTextColor = isDarkMode ? '#ffffff' : '#111827';
  const defaultBorder = isDarkMode ? '#374151' : '#E5E7EB';
  const placeholderColor = '#9CA3AF';

  const errors = {
    identifier: validateIdentifier(identifier),
    password: validatePassword(password),
  };

  const isFormValid = Object.values(errors).every((e) => e === '');

  const borderFor = (field: keyof typeof errors) => {
    if (!touched[field]) return defaultBorder;
    return errors[field] ? '#EF4444' : '#00A85A';
  };

  const touch = (field: string) => setTouched((t) => ({ ...t, [field]: true }));

  const handleSignIn = async () => {
    setTouched({ identifier: true, password: true });
    if (!isFormValid) return;

    try {
      setIsSubmitting(true);
      setLoginError('');
      await signInWithCredentials(identifier.trim(), password);
    } catch (error) {
      // The password was right but the email was never confirmed. Send them to finish it (with a
      // fresh code when we know the address) instead of a dead end: a user who left the verify
      // screen used to be told their credentials were invalid, with no way back.
      if (error instanceof ApiError && error.code === EMAIL_NOT_CONFIRMED) {
        const typed = identifier.trim();
        const email = typed.includes('@') ? typed : '';
        // Confirming needs the sign-up's password too, and it was just typed: it was right.
        holdSignUpPassword(email, password);
        navigation.navigate('VerifyEmail', { email, resend: !!email });
        return;
      }
      // A banned partner: say so plainly, and where the reason is (the ban email).
      if (error instanceof ApiError && error.code === ACCOUNT_BANNED) {
        setLoginError(t('moderation.loginBanned'));
        return;
      }
      setLoginError(resolveLoginError(error, t as (key: string) => string));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Enter moves identifier -> password -> sign in. `handleSignIn` is the same function the button
  // calls, guards included, so pressing Enter on an incomplete form does exactly what clicking the
  // disabled button does rather than a second, subtly different thing.
  const form = useFormChain(['identifier', 'password'], handleSignIn);

  return (
    <AuthLayout title={t('login.appName')} subtitle={t('login.welcomeBack')}>
      {/* Email or Username */}
      <View className="mb-4">
        <Text className={`text-sm font-semibold ${textColor} mb-2`}>
          {t('login.emailOrUsername')}
        </Text>
        <TextInput
          accessibilityLabel={t('login.emailOrUsername')}
          {...form.field('identifier')}
          value={identifier}
          onChangeText={(v) => {
            setIdentifier(v);
            touch('identifier');
            setLoginError('');
          }}
          onBlur={() => touch('identifier')}
          placeholder={t('login.emailOrUsernamePlaceholder')}
          autoCapitalize="none"
          style={{
            backgroundColor: inputBg,
            color: inputTextColor,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: borderFor('identifier'),
            paddingHorizontal: 16,
            paddingVertical: 12,
            fontSize: 15,
          }}
          placeholderTextColor={placeholderColor}
        />
        {touched.identifier && errors.identifier ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.identifier as any)}</Text>
        ) : null}
      </View>

      {/* Password */}
      <View className="mb-2">
        <Text className={`text-sm font-semibold ${textColor} mb-2`}>{t('login.password')}</Text>
        <View>
          <TextInput
            accessibilityLabel={t('login.password')}
            {...form.field('password')}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              touch('password');
              setLoginError('');
            }}
            onBlur={() => touch('password')}
            placeholder={t('login.passwordPlaceholder')}
            secureTextEntry={!showPassword}
            style={{
              backgroundColor: inputBg,
              color: inputTextColor,
              borderRadius: 12,
              borderWidth: 2,
              borderColor: borderFor('password'),
              paddingHorizontal: 16,
              paddingVertical: 12,
              paddingRight: 48,
              fontSize: 15,
            }}
            placeholderTextColor={placeholderColor}
          />
          <TouchableOpacity
            accessibilityLabel={showPassword ? t('common.hidePassword') : t('common.showPassword')}
            accessibilityRole="button"
            onPress={() => setShowPassword(!showPassword)}
            style={{ position: 'absolute', right: 16, top: 13 }}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={isDarkMode ? '#9CA3AF' : '#6B7280'}
            />
          </TouchableOpacity>
        </View>
        {touched.password && errors.password ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.password as any)}</Text>
        ) : null}
      </View>

      {/* Forgot Password */}
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => (navigation as any).navigate('ForgotPassword')}
        className="mb-5 mt-1 self-end">
        <Text className={`text-sm font-semibold ${linkText}`}>{t('login.forgotPassword')}</Text>
      </TouchableOpacity>

      {/* Global login error */}
      {loginError ? (
        <Text className="mb-4 text-center text-sm text-red-500">{loginError}</Text>
      ) : notice ? (
        <Text className={`mb-4 text-center text-sm ${linkText}`}>{notice}</Text>
      ) : null}

      {/* Sign In Button */}
      <Button
        text={isSubmitting ? t('login.signingIn') : t('login.signIn')}
        onPress={handleSignIn}
        variant="primary"
        className="mb-6 rounded-2xl py-4"
        disabled={isSubmitting}
      />

      {/* No "Continue with Google / Facebook": neither ever worked — Google ran on placeholder
          client ids, Facebook's button had an empty handler, and the backend has no social-login
          endpoint to exchange a provider token for ours. Removed until that exists. */}
      {/* Sign Up Link */}
      <View className="mt-6 flex-row justify-center">
        <Text className={`text-sm ${subtextColor}`}>{t('login.noAccount')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('Register')}>
          <Text className={`text-sm font-semibold ${linkText}`}>{t('login.signUp')}</Text>
        </TouchableOpacity>
      </View>
      {/* Guests can browse without an account (app review G7). */}
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() =>
          navigation.canGoBack()
            ? navigation.goBack()
            : (navigation as any).navigate('MainTabs', { screen: 'Home' })
        }
        className="mt-4 items-center py-2">
        <Text className={`text-sm ${subtextColor}`}>{t('login.continueBrowsing')}</Text>
      </TouchableOpacity>
    </AuthLayout>
  );
}
