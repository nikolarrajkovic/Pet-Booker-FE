import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AdoptionAgreementModal from './AdoptionAgreementModal';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { useAdoptionAgreementInfo } from '../../hooks/useAdoptionAgreementInfo';
import { useLocale } from '../../context/LocaleContext';
import { isAgreementConsentRequired } from '../../services/adoption-agreement';

type Props = {
  checked: boolean;
  onToggle: (next: boolean) => void;
  error?: string;
};

/**
 * "I know PetBooker recommends signing the Responsible Adoption Agreement and I am willing to sign
 * it at the handover", the request form's last confirmation (backend
 * `docs/community/adoption-agreement.md` §6.4). **It renders only while the agreement is
 * published**: before a lawyer has approved a version, or while `/info` loads or failed, there is
 * nothing to promise to sign, and the request goes without it (`acceptsAgreement: false`). The
 * agreement's name opens it in a pop-up, so the form is not left. Built like `LegalAgreement`.
 */
export default function AdoptionAgreementConsent({ checked, onToggle, error }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, linkText } = useThemeColors();
  const { data } = useAdoptionAgreementInfo();
  const [reading, setReading] = useState(false);

  if (!isAgreementConsentRequired(data)) return null;

  const label =
    t('agreement.consentPrefix') + t('agreement.consentLink') + t('agreement.consentSuffix');

  return (
    <View>
      <View className="flex-row items-start">
        <TouchableOpacity
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          aria-checked={checked}
          accessibilityLabel={label}
          onPress={() => onToggle(!checked)}
          hitSlop={8}
          className="mr-3 mt-0.5">
          <Ionicons
            name={checked ? 'checkbox' : 'square-outline'}
            size={22}
            color={checked ? BRAND_GREEN : error ? '#EF4444' : '#9CA3AF'}
          />
        </TouchableOpacity>
        <Text className={`flex-1 text-sm leading-5 ${textColor}`}>
          {t('agreement.consentPrefix')}
          <Text
            accessibilityRole="link"
            onPress={() => setReading(true)}
            className={`font-semibold ${linkText} underline`}>
            {t('agreement.consentLink')}
          </Text>
          {t('agreement.consentSuffix')}
        </Text>
      </View>
      <Text className={`ml-9 mt-1 text-xs ${subtextColor}`}>{t('agreement.tooltip')}</Text>
      {error ? <Text className="ml-9 mt-1 text-xs text-red-500">{error}</Text> : null}
      <AdoptionAgreementModal visible={reading} onClose={() => setReading(false)} />
    </View>
  );
}
