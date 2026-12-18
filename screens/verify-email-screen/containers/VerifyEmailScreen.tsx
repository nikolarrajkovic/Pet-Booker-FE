import React, { useEffect, useRef, useState } from 'react';
import { Text, View, TouchableOpacity, TextInput, Platform } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { useLocale } from '../../../context/LocaleContext';
import Button from '../../../components/shared/Button';
import FormIssues from '../../../components/shared/FormIssues';
import {
  SIGN_UP_PASSWORD_MISMATCH,
  confirmEmail,
  forgetSignUpPassword,
  heldSignUpPassword,
  resendConfirmation,
} from '../../../services/auth';
import { ApiError } from '../../../services/http';
import { useAuth } from '../../../context/AuthContext';
import AuthLayout from '../../../components/layout/AuthLayout';

type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  VerifyEmail: { email?: string; resend?: boolean };
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type VerifyEmailRouteProp = RouteProp<RootStackParamList, 'VerifyEmail'>;

const CODE_LENGTH = 6;

export default function VerifyEmailScreen() {
  const { isDarkMode, textColor, subtextColor, linkText } = useThemeColors();
  const { t } = useLocale();
  const { signIn } = useAuth();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<VerifyEmailRouteProp>();
  // Known when arriving from Register or from a sign-in with an email; empty after a username
  // sign-in or a cold visit to /verify-email, in which case the screen asks for it.
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [emailDraft, setEmailDraft] = useState('');
  const needsEmail = !email;

  // The sign-up's password goes with the code (services/auth.ts holdSignUpPassword says why).
  // Arriving from Register or a sign-in it was just typed and is held; after a reload, or when
  // the server says it isn't the latest sign-up's, the screen asks for it.
  const [password, setPassword] = useState(() => heldSignUpPassword(route.params?.email ?? ''));
  const [askPassword, setAskPassword] = useState(!password);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMismatch, setPasswordMismatch] = useState(false);

  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [resendMessage, setResendMessage] = useState('');

  const inputRefs = useRef<(TextInput | null)[]>([]);
  const borderColor = isDarkMode ? '#374151' : '#E5E7EB';
  const cardBg = isDarkMode ? 'bg-[#1a2332]' : 'bg-emerald-50';
  const cardBorder = isDarkMode ? 'border-gray-700' : 'border-emerald-100';
  const tipBg = isDarkMode ? 'bg-[#1a2332]' : 'bg-amber-50';
  const tipBorder = isDarkMode ? 'border-gray-700' : 'border-amber-100';
  const tipText = isDarkMode ? 'text-amber-400' : 'text-amber-700';

  const isFilled = code.every((d) => d.length === 1);
  const canVerify = isFilled && password.length > 0;
  // Verify was pressed before the code (or the password) was in: say which. The button used to be
  // greyed out until then, with nothing saying why.
  const [tried, setTried] = useState(false);
  const missing = tried
    ? [
        ...(isFilled ? [] : [t('verifyEmail.enterCode')]),
        ...(password.length > 0 ? [] : [t('verifyEmail.password')]),
      ]
    : [];

  const focusBox = (i: number) =>
    inputRefs.current[Math.max(0, Math.min(i, CODE_LENGTH - 1))]?.focus();

  const setBox = (index: number, char: string) =>
    setCode((prev) => {
      const next = [...prev];
      next[index] = char;
      return next;
    });

  // Spread a run of digits across the boxes starting at `startIndex` — used by
  // both paste and multi-digit autofill so all six boxes fill from one action.
  const distribute = (startIndex: number, digits: string) => {
    setCode((prev) => {
      const next = [...prev];
      let i = startIndex;
      for (const d of digits) {
        if (i >= CODE_LENGTH) break;
        next[i] = d;
        i += 1;
      }
      return next;
    });
    setVerifyError('');
    focusBox(startIndex + digits.length); // next empty box (capped to the last)
  };

  const handleChange = (text: string, index: number) => {
    setVerifyError('');
    const digits = text.replace(/[^0-9]/g, '');
    const hadValue = (code[index] ?? '') !== '';

    if (digits.length === 0) {
      setBox(index, '');
      return;
    }

    // Treat several digits arriving at once as a paste/autofill and spread them.
    // A 2-char value in an ALREADY-filled box is just the user retyping that box
    // (cursor sat after the digit), so keep only the new digit — don't spill.
    const isPaste = digits.length > 2 || (digits.length === 2 && !hadValue);
    if (isPaste) {
      distribute(index, digits);
      return;
    }

    setBox(index, digits.slice(-1));
    if (index < CODE_LENGTH - 1) focusBox(index + 1);
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !code[index] && index > 0) focusBox(index - 1);
  };

  // Web: a code pasted into one box only fills that box by default — intercept
  // the paste, read the clipboard, and distribute across all boxes instead.
  const handleWebPaste = (e: any, index: number) => {
    const digits: string = (e?.clipboardData?.getData('text') ?? '').replace(/[^0-9]/g, '');
    if (!digits) return;
    e.preventDefault();
    distribute(index, digits);
  };

  const handleVerify = async () => {
    if (!canVerify) {
      setTried(true);
      // A held password that was cleared shows its field again, so it can be typed.
      if (password.length === 0) setAskPassword(true);
      return;
    }
    const fullCode = code.join('');

    try {
      setIsSubmitting(true);
      setVerifyError('');
      setPasswordMismatch(false);
      const { accessToken, refreshToken } = await confirmEmail(email, fullCode, password);
      forgetSignUpPassword();

      if (accessToken) {
        // The API signs the account in as part of confirming, so go straight into the app.
        // No navigation call is needed — storing the token flips `isLoggedIn`, and the root
        // navigator swaps the signed-out stack for the signed-in one.
        await signIn(accessToken, refreshToken);
        return;
      }

      // No token in the body (older API, or a gateway that stripped it): the account IS
      // confirmed, so fall back to the login screen rather than leaving the user stranded here.
      // Terminal step — reset so back can't return to the verify screen.
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (error) {
      const message = error instanceof Error ? error.message : t('verifyEmail.verificationFailed');
      setVerifyError(message);
      // The code was right but the password isn't this sign-up's: a typo, or someone signed up
      // with this email after them. Let them retype it, or start over.
      if (error instanceof ApiError && error.code === SIGN_UP_PASSWORD_MISMATCH) {
        setPasswordMismatch(true);
        setAskPassword(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Sent here from sign-in or Register for an account whose code has long expired: send a fresh
  // one straight away rather than make them find the Resend link.
  const autoResent = useRef(false);
  useEffect(() => {
    if (!route.params?.resend || !email || autoResent.current) return;
    autoResent.current = true;
    resendConfirmation(email)
      .then(() => setResendMessage(t('verifyEmail.newCodeSent')))
      .catch((error) =>
        setVerifyError(error instanceof Error ? error.message : t('verifyEmail.resendFailed'))
      );
    // Once per arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendToTypedEmail = async () => {
    const typed = emailDraft.trim();
    if (!typed.includes('@')) return;
    setVerifyError('');
    try {
      await resendConfirmation(typed);
      setEmail(typed);
      if (!password) {
        const held = heldSignUpPassword(typed);
        setPassword(held);
        setAskPassword(!held);
      }
      setResendMessage(t('verifyEmail.newCodeSent'));
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : t('verifyEmail.resendFailed'));
    }
  };

  const handleResend = async () => {
    setCode(Array(CODE_LENGTH).fill(''));
    setVerifyError('');
    setResendMessage('');
    inputRefs.current[0]?.focus();
    try {
      await resendConfirmation(email);
      setResendMessage(t('verifyEmail.resendSuccess'));
    } catch (error) {
      const message = error instanceof Error ? error.message : t('verifyEmail.resendFailed');
      setVerifyError(message);
    }
  };

  return (
    <AuthLayout title={t('verifyEmail.title')} subtitle={t('verifyEmail.subtitle')}>
      {/* Email card */}
      <View
        className={`flex-row items-center ${cardBg} border ${cardBorder} mb-8 rounded-2xl px-4 py-4`}>
        <View className="mr-3 h-9 w-9 items-center justify-center rounded-full bg-emerald-100">
          <MaterialCommunityIcons name="email-outline" size={20} color="#00A85A" />
        </View>
        {needsEmail ? (
          <View className="flex-1">
            <Text className={`text-xs ${subtextColor} mb-1`}>
              {t('verifyEmail.enterEmailTitle')}
            </Text>
            <View className="flex-row items-center">
              <TextInput
                value={emailDraft}
                onChangeText={setEmailDraft}
                placeholder={t('verifyEmail.emailPlaceholder')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                accessibilityLabel={t('verifyEmail.enterEmailTitle')}
                onSubmitEditing={handleSendToTypedEmail}
                className={`flex-1 text-sm ${textColor}`}
              />
              <TouchableOpacity accessibilityRole="button" onPress={handleSendToTypedEmail}>
                <Text className={`ml-2 text-sm font-semibold ${linkText}`}>
                  {t('verifyEmail.sendCode')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View>
            <Text className={`text-xs ${subtextColor}`}>{t('verifyEmail.codeSentTo')}</Text>
            <Text className={`text-sm font-semibold ${textColor}`}>{email}</Text>
          </View>
        )}
      </View>

      {/* Code label */}
      <Text className={`text-sm font-semibold ${textColor} mb-3`}>
        {t('verifyEmail.enterCode')}
      </Text>

      {/* OTP boxes — each is individually editable (tap to change), and a
              code pasted into any box fills all six (web: handleWebPaste; native:
              the multi-digit paste comes through onChangeText → distribute). */}
      <View className="mb-8 flex-row justify-between">
        {Array.from({ length: CODE_LENGTH }).map((_, index) => (
          <TextInput
            key={index}
            accessibilityLabel={t('verifyEmail.codeDigit', { n: index + 1, total: CODE_LENGTH })}
            ref={(ref) => {
              inputRefs.current[index] = ref;
            }}
            value={code[index]}
            onChangeText={(text) => handleChange(text, index)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
            keyboardType="number-pad"
            inputMode="numeric"
            // Wide enough that a pasted code reaches handleChange intact on
            // native (maxLength 1 would truncate it to a single digit); the
            // controlled value keeps each box showing one character.
            maxLength={CODE_LENGTH}
            selectTextOnFocus
            // One-time-code autofill, so the emailed code can be offered above the
            // keyboard instead of being memorised and typed. `textContentType` is the
            // iOS-only hint and was all this had, which left Android and mobile web
            // with no hint at all; `autoComplete` is the cross-platform one — RN maps
            // it to the Android autofill hint and RNW to the DOM `autocomplete`
            // attribute, which is what browsers key on. Whichever platform fills it
            // delivers all six digits to ONE box, which `distribute` already spreads.
            textContentType="oneTimeCode"
            autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
            importantForAutofill="yes"
            {...(Platform.OS === 'web'
              ? ({ onPaste: (e: any) => handleWebPaste(e, index) } as object)
              : {})}
            style={{
              width: 44,
              height: 52,
              borderRadius: 12,
              borderWidth: 2,
              borderColor: code[index] ? '#00A85A' : borderColor,
              backgroundColor: isDarkMode ? '#243447' : '#ffffff',
              color: isDarkMode ? '#ffffff' : '#111827',
              fontSize: 22,
              fontWeight: '700',
              textAlign: 'center',
            }}
          />
        ))}
      </View>

      {askPassword ? (
        <View className="mb-6">
          <Text className={`text-sm font-semibold ${textColor} mb-1`}>
            {t('verifyEmail.password')}
          </Text>
          <Text className={`text-xs ${subtextColor} mb-2`}>{t('verifyEmail.passwordHint')}</Text>
          <View>
            <TextInput
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setVerifyError('');
              }}
              placeholder={t('verifyEmail.passwordPlaceholder')}
              placeholderTextColor="#9CA3AF"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              accessibilityLabel={t('verifyEmail.password')}
              onSubmitEditing={handleVerify}
              style={{
                backgroundColor: isDarkMode ? '#243447' : '#ffffff',
                color: isDarkMode ? '#ffffff' : '#111827',
                borderRadius: 12,
                borderWidth: 2,
                borderColor: passwordMismatch ? '#EF4444' : borderColor,
                paddingHorizontal: 16,
                paddingVertical: 12,
                paddingRight: 48,
                fontSize: 15,
              }}
            />
            <TouchableOpacity
              accessibilityLabel={
                showPassword ? t('common.hidePassword') : t('common.showPassword')
              }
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
        </View>
      ) : null}

      <FormIssues issues={missing} compact className="mb-3" />

      {/* Verify button */}
      <Button
        text={isSubmitting ? t('verifyEmail.verifying') : t('verifyEmail.verify')}
        onPress={handleVerify}
        variant="primary"
        className="mb-4 rounded-2xl py-4"
        disabled={isSubmitting}
      />

      {verifyError ? (
        <Text className="mb-4 text-center text-sm text-red-500">{verifyError}</Text>
      ) : null}

      {passwordMismatch ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('Register')}
          className="mb-4 items-center">
          <Text className={`text-sm font-semibold ${linkText}`}>
            {t('verifyEmail.signUpAgain')}
          </Text>
        </TouchableOpacity>
      ) : null}

      {resendMessage ? (
        <Text className={`mb-4 text-center text-sm ${linkText}`}>{resendMessage}</Text>
      ) : null}

      {/* Resend link */}
      <View className="mb-6 flex-row justify-center">
        <Text className={`text-sm ${subtextColor}`}>{t('verifyEmail.didntReceive')}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={handleResend}>
          <Text className={`text-sm font-semibold ${linkText}`}>{t('verifyEmail.resend')}</Text>
        </TouchableOpacity>
      </View>

      {/* A way out when the account turns out to be confirmed already, or this was a mistake. */}
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Login' }] })}
        className="mb-6 items-center">
        <Text className={`text-sm ${subtextColor}`}>{t('verifyEmail.backToSignIn')}</Text>
      </TouchableOpacity>

      {/* Tip banner */}
      <View className={`flex-row items-start ${tipBg} border ${tipBorder} rounded-2xl px-4 py-3`}>
        <Text className="mr-2 text-sm">💡</Text>
        <Text className={`flex-1 text-xs leading-5 ${tipText}`}>
          <Text className="font-semibold">{t('verifyEmail.tipLabel')}</Text>
          {t('verifyEmail.tipBody')}
        </Text>
      </View>
    </AuthLayout>
  );
}
