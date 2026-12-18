import React from 'react';
import { Linking, Text } from 'react-native';
import { useLocale } from '../../context/LocaleContext';
import { useThemeColors } from '../../hooks/useThemeColors';
import { SUPPORT_EMAIL } from '../../services/support';

/**
 * "Report a problem or a legal notice: {email}" (backend `docs/community/forum.md` §6.4): where
 * someone, signed in or not, sends a notice about Community content. A `mailto:` link from
 * `SUPPORT_EMAIL`; nothing at all while the build has no address (the go-live gate requires one).
 */
export default function NoticeContactLine() {
  const { t } = useLocale();
  const { subtextColor, linkText } = useThemeColors();
  if (!SUPPORT_EMAIL) return null;
  const [before, after = ''] = t('community.noticeContact', { email: '\u0000' }).split('\u0000');
  return (
    <Text className={`text-xs ${subtextColor}`}>
      {before}
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
        className={`font-semibold ${linkText}`}>
        {SUPPORT_EMAIL}
      </Text>
      {after}
    </Text>
  );
}
