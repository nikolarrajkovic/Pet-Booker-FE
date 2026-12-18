import React from 'react';
import { Text, View } from 'react-native';
import MemberLine from '../../../components/community/MemberLine';
import ContentActionsMenu, {
  type ContentAction,
} from '../../../components/community/ContentActionsMenu';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { relativeTime } from '../../../i18n/dates';
import type { ForumReplyDto } from '../../../services/forum';
import { hiddenNotice } from '../forumFormat';

type Props = {
  reply: ForumReplyDto;
  actions: ContentAction[];
};

/**
 * One reply: who and when (and "edited"), the plain-text body, and the actions menu. A hidden reply
 * reaches only its author and admins, in a grey box with why it is hidden.
 */
function ReplyRow({ reply, actions }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, borderColor, hex } = useThemeColors();
  const notice = hiddenNotice(t, reply);
  const when = [relativeTime(t, reply.createdAt), reply.editedAt ? t('forum.edited') : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      className={`border-b py-3 ${borderColor}`}
      style={
        notice
          ? { backgroundColor: hex.inputBg, borderRadius: 12, paddingHorizontal: 12 }
          : undefined
      }>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <MemberLine member={reply.author} size={32} caption={when} />
        </View>
        <ContentActionsMenu actions={actions} />
      </View>
      {notice ? (
        <Text className={`mt-2 text-xs font-semibold ${subtextColor}`}>{notice}</Text>
      ) : null}
      <Text className={`mt-2 text-base ${textColor}`} selectable>
        {reply.body}
      </Text>
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(ReplyRow);
