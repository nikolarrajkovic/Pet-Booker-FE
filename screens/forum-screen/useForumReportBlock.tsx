import React, { useState } from 'react';
import ReportContentDialog from '../../components/community/ReportContentDialog';
import type { ContentAction } from '../../components/community/ContentActionsMenu';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useBlockUser } from '../../hooks/useBlockUser';
import { useCommunityAction } from '../../hooks/useCommunityAction';
import {
  CommunityContentType,
  type CommunityContentTypeValue,
} from '../../services/content-reports';
import type { ForumMember } from '../../services/forum';

type ReportTarget = { type: CommunityContentTypeValue; id: number; title: string };

/**
 * Report and Block on forum posts (backend `docs/community/forum.md` §6.3, FE-F1): the entries of
 * a post's menu for someone other than its author, and the report dialog. Both go through
 * `useCommunityAction`, so a guest signs in first and comes back to the topic. Admins and business
 * logins get none here (a moderator's actions are `useForumAdminActions`, FE-F2). Render `dialog`
 * once.
 */
export function useForumReportBlock({
  topicId,
  onBlocked,
}: {
  topicId: number;
  onBlocked: () => void;
}) {
  const { t } = useLocale();
  const { isAdmin, isProviderProfile } = useAuth();
  const block = useBlockUser();
  const communityAction = useCommunityAction();
  const [report, setReport] = useState<ReportTarget | null>(null);
  const resumePath = `community/forum/${topicId}`;

  const actionsFor = (
    type: CommunityContentTypeValue,
    id: number,
    author: ForumMember | null
  ): ContentAction[] => {
    if (isAdmin || isProviderProfile) return [];
    const isTopic = type === CommunityContentType.ForumTopic;
    const actions: ContentAction[] = [
      {
        key: isTopic ? 'report-topic' : `report-reply-${id}`,
        label: isTopic ? t('forum.reportTopic') : t('forum.reportReply'),
        onPress: () =>
          communityAction(
            () =>
              setReport({
                type,
                id,
                title: isTopic ? t('forum.reportTopic') : t('forum.reportReply'),
              }),
            { resumePath }
          ),
      },
    ];
    // A closed account has nobody left to block.
    if (author) {
      actions.push({
        key: isTopic ? 'block' : `block-${id}`,
        label: t('forum.blockMember', {
          name: author.displayName.trim() || t('community.member'),
        }),
        onPress: () =>
          communityAction(
            async () => {
              if (await block(author)) onBlocked();
            },
            { resumePath }
          ),
      });
    }
    return actions;
  };

  const dialog = (
    <ReportContentDialog
      visible={!!report}
      onClose={() => setReport(null)}
      targetType={report?.type ?? CommunityContentType.ForumTopic}
      targetId={report?.id ?? 0}
      title={report?.title}
    />
  );

  return { actionsFor, dialog };
}
