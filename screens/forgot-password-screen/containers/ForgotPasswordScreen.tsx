import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import { forgotPassword, resetPassword } from '../../../services/auth';
import { getErrorMessage } from '../../../services/http';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';

export default function ForgotPasswordScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation<any>();
  const {
    bgColor,
    textColor,
    subtextColor,
    inputBg,
    inputText,
    borderColor,
    placeholderColor,
    linkText,
  } = useThemeColors();
  const { showError } = useToast();
  const { t } = useLocale();

  // The reset email links here with the token (`/forgot-password?token=…`): straight to choosing a
  // new password, with nothing to paste. Without a link the user still pastes the emailed code.
  const route = useRoute<any>();
  const linkedToken: string = typeof route.params?.token === 'string' ? route.params.token : '';
  const [step, setStep] = useState<'request' | 'reset'>(linkedToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState(linkedToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sendEmail = async () => {
    if (!email.trim()) {
      showAlert(t('forgotPassword.emailRequiredTitle'), t('forgotPassword.emailRequiredBody'));
      return;
    }
    setIsSubmitting(true);
    try {
      await forgotPassword(email.trim());
      showAlert(t('forgotPassword.checkEmailTitle'), t('forgotPassword.checkEmailBody'));
      setStep('reset');
    } catch (e) {
      showError(getErrorMessage(e, t('forgotPassword.sendFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitReset = async () => {
    if (!resetToken || !newPassword || !confirmPassword) {
      showAlert(t('forgotPassword.missingFieldsTitle'), t('forgotPassword.missingFieldsBody'));
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert(t('forgotPassword.mismatchTitle'), t('forgotPassword.mismatchBody'));
      return;
    }
    setIsSubmitting(true);
    try {
      await resetPassword({ resetToken: resetToken.trim(), newPassword, confirmPassword });
      showAlert(t('forgotPassword.resetDoneTitle'), t('forgotPassword.resetDoneBody'), [
        // Terminal step — reset so back can't return to the reset form.
        {
          text: t('common.ok'),
          onPress: () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }),
        },
      ]);
    } catch (e) {
      showError(getErrorMessage(e, t('forgotPassword.resetFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  // The screen is two forms in one, and only one is on screen at a time — so the chain is built
  // from the ACTIVE step's fields. Passing both steps' fields would make Enter on the email field
  // jump to a reset field that is not rendered, which focuses nothing and looks like Enter is
  // simply broken.
  const form = useFormChain(
    step === 'request'
      ? ['email']
      : linkedToken
        ? ['newPassword', 'confirmPassword']
        : ['resetToken', 'newPassword', 'confirmPassword'],
    step === 'request' ? sendEmail : submitReset
  );

  const input = (
    name: string,
    label: string,
    value: string,
    setter: (v: string) => void,
    props: object = {}
  ) => (
    <TextInput
      accessibilityLabel={label}
      {...form.field(name)}
      value={value}
      onChangeText={setter}
      className={`${inputBg} rounded-xl px-4 py-3 ${inputText} border ${borderColor} mb-4`}
      placeholderTextColor={placeholderColor}
      {...props}
    />
  );

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      headerTitle={t('forgotPassword.title')}
      contentBg={bgColor}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingVertical: 24, paddingHorizontal: gutter.value }}
        keyboardShouldPersistTaps="handled">
        {step === 'request' ? (
          <>
            <Text className={`text-sm ${subtextColor} mb-5`}>
              {t('forgotPassword.requestSubtitle')}
            </Text>
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('forgotPassword.email')}
            </Text>
            {input('email', t('forgotPassword.email'), email, setEmail, {
              placeholder: t('forgotPassword.emailPlaceholderExample'),
              keyboardType: 'email-address',
              autoCapitalize: 'none',
            })}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={sendEmail}
              disabled={isSubmitting}
              className="mt-2 items-center rounded-2xl bg-brand-500 py-4"
              style={{ opacity: isSubmitting ? 0.7 : 1 }}>
              {isSubmitting ? (
                <ActivityIndicator color={ON_BRAND_GREEN} />
              ) : (
                <Text className="text-lg font-bold text-brand-900">
                  {t('forgotPassword.sendCode')}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setStep('reset')}
              className="mt-4 items-center">
              <Text className={`text-sm font-semibold ${linkText}`}>
                {t('forgotPassword.haveCode')}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text className={`text-sm ${subtextColor} mb-5`}>
              {linkedToken
                ? t('forgotPassword.resetSubtitleLinked')
                : t('forgotPassword.resetSubtitle')}
            </Text>
            {!linkedToken && (
              <>
                <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                  {t('forgotPassword.resetCode')}
                </Text>
                {input('resetToken', t('forgotPassword.resetCode'), resetToken, setResetToken, {
                  placeholder: t('forgotPassword.resetCodePlaceholderPaste'),
                  autoCapitalize: 'none',
                })}
              </>
            )}
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('forgotPassword.newPassword')}
            </Text>
            {input('newPassword', t('forgotPassword.newPassword'), newPassword, setNewPassword, {
              secureTextEntry: true,
              autoCapitalize: 'none',
            })}
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('forgotPassword.confirmPassword')}
            </Text>
            {input(
              'confirmPassword',
              t('forgotPassword.confirmPassword'),
              confirmPassword,
              setConfirmPassword,
              {
                secureTextEntry: true,
                autoCapitalize: 'none',
              }
            )}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={submitReset}
              disabled={isSubmitting}
              className="mt-2 items-center rounded-2xl bg-brand-500 py-4"
              style={{ opacity: isSubmitting ? 0.7 : 1 }}>
              {isSubmitting ? (
                <ActivityIndicator color={ON_BRAND_GREEN} />
              ) : (
                <Text className="text-lg font-bold text-brand-900">
                  {t('forgotPassword.resetPassword')}
                </Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </ScreenLayout>
  );
}
