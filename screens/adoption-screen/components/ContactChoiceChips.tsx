import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import {
  contactChoiceOptions,
  type ContactChoice,
  type ContactKind,
  type ContactUser,
} from '../contactChoice';

type Props = {
  label: string;
  hint?: string;
  user: ContactUser;
  value: ContactChoice;
  onChange: (value: ContactChoice) => void;
  /** The most "Something else" may hold: 100 on the request form, 200 in the accept dialog. */
  otherMax: number;
  /** The accept dialog lets the reply run over a few lines ("Viber after 6pm"). */
  otherMultiline?: boolean;
  otherPlaceholder?: string;
  error?: string;
};

/**
 * "Phone · +381 64 …", "E-mail · ana@…", "Something else" (backend
 * `docs/community/adoption-frontend.md` §6.3.4, §6.4). Nothing is preselected: a contact leaves
 * the platform only when the member picks it.
 */
export default function ContactChoiceChips({
  label,
  hint,
  user,
  value,
  onChange,
  otherMax,
  otherMultiline,
  otherPlaceholder,
  error,
}: Props) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const options = contactChoiceOptions(user).map((kind) => ({
    value: kind,
    label:
      kind === 'phone'
        ? t('adoption.contactPhone', { value: user?.phone?.trim() ?? '' })
        : kind === 'email'
          ? t('adoption.contactEmail', { value: user?.email?.trim() ?? '' })
          : t('adoption.contactOther'),
    icon: (kind === 'phone'
      ? 'call-outline'
      : kind === 'email'
        ? 'mail-outline'
        : 'create-outline') as 'call-outline',
  }));

  return (
    <View>
      <ChoiceChips<ContactKind>
        label={label}
        required
        hint={hint}
        options={options}
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
        error={value.kind === 'other' ? undefined : error}
      />
      {value.kind === 'other' ? (
        <View style={{ marginTop: -4, marginBottom: 16 }}>
          <TextInput
            accessibilityLabel={t('adoption.contactOther')}
            value={value.other}
            onChangeText={(other) => onChange({ ...value, other })}
            maxLength={otherMax}
            placeholder={otherPlaceholder ?? t('adoption.contactOtherPlaceholder')}
            placeholderTextColor={placeholderColor}
            multiline={otherMultiline}
            numberOfLines={otherMultiline ? 2 : undefined}
            textAlignVertical={otherMultiline ? 'top' : undefined}
            autoCapitalize="none"
            style={otherMultiline ? { minHeight: 64 } : undefined}
            className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${error ? 'border-red-500' : borderColor}`}
          />
          {otherMultiline ? (
            <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
              {t('adoption.charCount', { n: value.other.length, max: otherMax })}
            </Text>
          ) : null}
          {error ? (
            <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
