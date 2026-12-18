import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import PrivateImage from '../../../components/shared/PrivateImage';
import MemberLine from '../../../components/community/MemberLine';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { relativeTime } from '../../../i18n/dates';
import type { ForumTopicListItemDto } from '../../../services/forum';
import { NEW_REPLY_COUNT, REPLY_COUNT } from '../forumFormat';

type Props = {
  topic: ForumTopicListItemDto;
  /** "{n} new" on the author's own topics (My topics). */
  showNew?: boolean;
  href?: string;
  onPress: (event?: any) => void;
};

/**
 * One topic in the forum list (forum.md §6.3): the whole card is a link with nothing pressable in
 * it. Category, pinned and locked marks, a "Hidden" pill (only its author and admins ever receive a
 * hidden topic), the title and excerpt, an optional thumbnail, and who and when.
 */
function ForumTopicCard({ topic, showNew, href, onPress }: Props) {
  const { t, tEnum, tPlural } = useLocale();
  const { textColor, subtextColor, cardBg, borderColor, hex, linkText } = useThemeColors();
  const category = tEnum('forumCategory', topic.category);
  const replies = tPlural(topic.replyCount, REPLY_COUNT);
  const newCount =
    showNew && topic.unreadReplyCount > 0 ? tPlural(topic.unreadReplyCount, NEW_REPLY_COUNT) : null;
  const marks = [
    topic.isPinned ? t('forum.pinned') : null,
    topic.isLocked ? t('forum.locked') : null,
    topic.isHidden ? t('forum.hidden') : null,
  ].filter(Boolean) as string[];
  const label = [topic.title, category, ...marks, replies, newCount].filter(Boolean).join(', ');

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      {...(href ? { href } : {})}
      onPress={onPress}
      style={({ hovered }: any) => ({ opacity: hovered ? 0.92 : 1, marginBottom: 12 })}
      className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
      <View className="flex-row" style={{ gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View className="mb-1 flex-row flex-wrap items-center" style={{ gap: 6 }}>
            <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: hex.inputBg }}>
              <Text className={`text-xs font-semibold ${subtextColor}`} numberOfLines={1}>
                {category}
              </Text>
            </View>
            {topic.isPinned ? <Ionicons name="pin" size={14} color={hex.subtext} /> : null}
            {topic.isLocked ? <Ionicons name="lock-closed" size={14} color={hex.subtext} /> : null}
            {topic.isHidden ? (
              <View className="rounded-full bg-amber-100 px-2 py-0.5">
                <Text className="text-xs font-semibold text-amber-800">{t('forum.hidden')}</Text>
              </View>
            ) : null}
          </View>
          <Text className={`text-base font-semibold ${textColor}`} numberOfLines={2}>
            {topic.title}
          </Text>
          {topic.excerpt ? (
            <Text className={`mt-1 text-sm ${subtextColor}`} numberOfLines={2}>
              {topic.excerpt}
            </Text>
          ) : null}
        </View>
        {topic.thumbnailSrc ? (
          topic.isHidden ? (
            <PrivateImage
              uri={topic.thumbnailSrc}
              style={{ width: 64, height: 64, borderRadius: 10 }}
            />
          ) : (
            <ServicePhoto
              uri={topic.thumbnailSrc}
              fit="cover"
              thumbWidth={240}
              radiusClass="rounded-xl"
              style={{ width: 64, height: 64 }}
            />
          )
        ) : null}
      </View>
      <View className="mt-3 flex-row items-center" style={{ gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <MemberLine
            member={topic.author}
            size={28}
            caption={t('forum.lastActivity', { time: relativeTime(t, topic.lastActivityAt) })}
          />
        </View>
        <View className="items-end">
          <View className="flex-row items-center" style={{ gap: 4 }}>
            <Ionicons name="chatbubble-outline" size={14} color={hex.subtext} />
            <Text className={`text-xs ${subtextColor}`}>{replies}</Text>
          </View>
          {newCount ? <Text className={`text-xs font-bold ${linkText}`}>{newCount}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(ForumTopicCard);
