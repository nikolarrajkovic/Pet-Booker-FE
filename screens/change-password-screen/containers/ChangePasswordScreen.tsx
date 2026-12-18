import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import { changePassword } from '../../../services/auth';
import { getErrorMessage } from '../../../services/http';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';

export default function ChangePasswordScreen() {
  const gutter = usePageGutter();
  const { leaveTo } = useAppNavigation();
  const { bgColor, textColor, inputBg, inputText, borderColor, placeholderColor } =
    useThemeColors();
  const { showError } = useToast();
  const { t } = useLocale();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showAlert(t('changePassword.missingFieldsTitle'), t('changePassword.missingFieldsBody'));
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert(t('changePassword.mismatchTitle'), t('changePassword.mismatchBody'));
      return;
    }
    setIsSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword, confirmPassword });
      showAlert(t('changePassword.changedTitle'), t('changePassword.changedBody'), [
        { text: t('common.ok'), onPress: () => leaveTo('Account') },
      ]);
    } catch (e) {
      showError(getErrorMessage(e, t('changePassword.changeFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Enter walks current -> new -> confirm and then submits, using the same handler (and the same
  // Alert-based guards) the button runs.
  const form = useFormChain(['current', 'new', 'confirm'], handleSubmit);

  const field = (name: string, label: string, value: string, setter: (v: string) => void) => (
    <View className="mb-4">
      <Text className={`text-sm font-semibold ${textColor} mb-2`}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        {...form.field(name)}
        value={value}
        onChangeText={setter}
        secureTextEntry
        autoCapitalize="none"
        className={`${inputBg} rounded-xl px-4 py-3 ${inputText} border ${borderColor}`}
        placeholderTextColor={placeholderColor}
      />
    </View>
  );

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      headerTitle={t('changePassword.title')}
      contentBg={bgColor}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingVertical: 24, paddingHorizontal: gutter.value }}
        keyboardShouldPersistTaps="handled">
        <FormCard>
          {field(
            'current',
            t('changePassword.currentPassword'),
            currentPassword,
            setCurrentPassword
          )}
          {field('new', t('changePassword.newPassword'), newPassword, setNewPassword)}
          {field(
            'confirm',
            t('changePassword.confirmPassword'),
            confirmPassword,
            setConfirmPassword
          )}

          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleSubmit}
            disabled={isSubmitting}
            className="mt-2 items-center rounded-2xl bg-brand-500 py-4"
            style={{ opacity: isSubmitting ? 0.7 : 1 }}>
            {isSubmitting ? (
              <ActivityIndicator color={ON_BRAND_GREEN} />
            ) : (
              <Text className="text-lg font-bold text-brand-900">
                {t('changePassword.updatePassword')}
              </Text>
            )}
          </TouchableOpacity>
        </FormCard>
      </ScrollView>
    </ScreenLayout>
  );
}
