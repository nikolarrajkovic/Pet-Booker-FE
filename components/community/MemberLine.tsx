import React from 'react';
import { Text, View } from 'react-native';
import Avatar from '../shared/Avatar';
import { useLocale } from '../../context/LocaleContext';
import { useThemeColors } from '../../hooks/useThemeColors';

export type CommunityMember = { id: number; displayName: string; avatarUrl: string | null };

type Props = {
  /** forum.md's `CommunityMemberReadDto`; null is a closed account. */
  member: CommunityMember | null;
  /** A second line under the name, e.g. "Listed Dec 3, 2026". */
  caption?: string;
  size?: number;
};

/**
 * A Community member as others see them: avatar and display name ("Ana P."), never a username or a
 * contact; a closed account reads "Deleted member". Shared by adoption and the forum (forum.md
 * FE-M1 extends it with its own actions).
 */
export default function MemberLine({ member, caption, size = 36 }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, isDarkMode } = useThemeColors();
  // A closed account reads "Deleted member"; a member with no name yet, "Member".
  const name = member
    ? member.displayName.trim() || t('community.member')
    : t('community.deletedMember');

  return (
    <View className="flex-row items-center">
      <Avatar
        uri={member?.avatarUrl ?? null}
        name={member ? member.displayName : null}
        size={size}
        placeholderClassName={isDarkMode ? 'bg-[#1e3a2f]' : 'bg-brand-50'}
        textClassName={`text-base font-bold ${isDarkMode ? 'text-brand-300' : 'text-brand-700'}`}
      />
      <View className="ml-3 flex-1">
        <Text className={`text-sm font-semibold ${textColor}`} numberOfLines={1}>
          {name}
        </Text>
        {caption ? <Text className={`text-xs ${subtextColor}`}>{caption}</Text> : null}
      </View>
    </View>
  );
}
