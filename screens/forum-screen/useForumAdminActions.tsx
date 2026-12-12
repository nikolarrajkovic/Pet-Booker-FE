import React, { useState } from 'react';
import ReasonPromptModal from '../../components/shared/ReasonPromptModal';
import type { ContentAction } from '../../components/community/ContentActionsMenu';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import type { TranslationKey } from '../../i18n';
import {
  hideForumReply,
  hideForumTopic,
  lockForumTopic,
  pinForumTopic,
  removeForumReply,
  removeForumTopic,
  unhideForumReply,
  unhideForumTopic,
  unlockForumTopic,
  unpinForumTopic,
} from '../../services/admin';
import { getErrorMessage } from '../../services/http';
import type { ForumReplyDto, ForumTopicDto } from '../../services/forum';

/** The server's floor for a moderator's reason (backend `CommunityLimits.ReasonMin`). */
export const MODERATION_REASON_MIN = 10;

type Prompt = {
  title: TranslationKey;
  subtitle: TranslationKey;
  confirm: TranslationKey;
  done: TranslationKey;
  run: (reason: string) => Promise<void>;
  /** After the save: a removed topic leaves the screen. */
  after?: () => void;
};

/**
 * A moderator's actions on forum posts (backend `docs/forum.md` "Reports and moderation", BE-F2;
 * FE-F2): the admin entries of a topic's and a reply's menu, and the reason prompt for a hide or a
 * removal. The reason (at least 10 characters) is what the author is told; unhide, pin and lock
 * tell nobody and need none. There is no "keep evidence" choice (README D25). Each action writes
 * through `services/admin`, whose path refreshes the topic, its replies and the reports queue.
 * Nothing for anyone but an admin. Render `dialog` once.
 */
export function useForumAdminActions({ onTopicRemoved }: { onTopicRemoved: () => void }) {
  const { t } = useLocale();
  const { isAdmin } = useAuth();
  const { showError, showSuccess } = useToast();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const act = async (run: () => Promise<void>, done: TranslationKey) => {
    try {
      await run();
      showSuccess(t(done));
      return true;
    } catch (error) {
      showError(getErrorMessage(error, t('forum.adminActionFailed')));
      return false;
    }
  };

  const topicActions = (topic: ForumTopicDto): ContentAction[] => {
    if (!isAdmin) return [];
    const actions: ContentAction[] = [];
    // An admin's own post has Edit and Delete; taking it down with a reason is for others' posts.
    if (!topic.isMine) {
      actions.push(
        topic.isHidden
          ? {
              key: 'admin-unhide',
              label: t('forum.adminUnhide'),
              onPress: () => void act(() => unhideForumTopic(topic.id), 'forum.adminUnhidden'),
            }
          : {
              key: 'admin-hide',
              label: t('forum.adminHide'),
              onPress: () =>
                setPrompt({
                  title: 'forum.adminHideTopicTitle',
                  subtitle: 'forum.adminHideSubtitle',
                  confirm: 'forum.adminHide',
                  done: 'forum.adminHidden',
                  run: (reason) => hideForumTopic(topic.id, reason),
                }),
            }
      );
    }
    actions.push(
      topic.isPinned
        ? {
            key: 'admin-unpin',
            label: t('forum.adminUnpin'),
            onPress: () => void act(() => unpinForumTopic(topic.id), 'forum.adminUnpinned'),
          }
        : {
            key: 'admin-pin',
            label: t('forum.adminPin'),
            onPress: () => void act(() => pinForumTopic(topic.id), 'forum.adminPinned'),
          },
      topic.isLocked
        ? {
            key: 'admin-unlock',
            label: t('forum.adminUnlock'),
            onPress: () => void act(() => unlockForumTopic(topic.id), 'forum.adminUnlocked'),
          }
        : {
            key: 'admin-lock',
            label: t('forum.adminLock'),
            onPress: () => void act(() => lockForumTopic(topic.id), 'forum.adminLocked'),
          }
    );
    if (!topic.isMine) {
      actions.push({
        key: 'admin-remove',
        label: t('forum.adminRemove'),
        onPress: () =>
          setPrompt({
            title: 'forum.adminRemoveTopicTitle',
            subtitle: 'forum.adminRemoveTopicSubtitle',
            confirm: 'forum.adminRemove',
            done: 'forum.adminRemoved',
            run: (reason) => removeForumTopic(topic.id, reason),
            after: onTopicRemoved,
          }),
      });
    }
    return actions;
  };

  const replyActions = (reply: ForumReplyDto): ContentAction[] => {
    if (!isAdmin || reply.isMine) return [];
    return [
      reply.isHidden
        ? {
            key: `admin-unhide-${reply.id}`,
            label: t('forum.adminUnhide'),
            onPress: () => void act(() => unhideForumReply(reply.id), 'forum.adminUnhidden'),
          }
        : {
            key: `admin-hide-${reply.id}`,
            label: t('forum.adminHide'),
            onPress: () =>
              setPrompt({
                title: 'forum.adminHideReplyTitle',
                subtitle: 'forum.adminHideSubtitle',
                confirm: 'forum.adminHide',
                done: 'forum.adminHidden',
                run: (reason) => hideForumReply(reply.id, reason),
              }),
          },
      {
        key: `admin-remove-${reply.id}`,
        label: t('forum.adminRemove'),
        onPress: () =>
          setPrompt({
            title: 'forum.adminRemoveReplyTitle',
            subtitle: 'forum.adminRemoveReplySubtitle',
            confirm: 'forum.adminRemove',
            done: 'forum.adminRemoved',
            run: (reason) => removeForumReply(reply.id, reason),
          }),
      },
    ];
  };

  const confirm = async (reason: string) => {
    if (!prompt) return;
    setSubmitting(true);
    const ok = await act(() => prompt.run(reason), prompt.done);
    setSubmitting(false);
    if (!ok) return;
    const after = prompt.after;
    setPrompt(null);
    after?.();
  };

  const dialog = (
    <ReasonPromptModal
      visible={!!prompt}
      title={prompt ? t(prompt.title) : ''}
      subtitle={prompt ? t(prompt.subtitle) : undefined}
      placeholder={t('forum.adminReasonPlaceholder')}
      confirmLabel={prompt ? t(prompt.confirm) : ''}
      minLength={MODERATION_REASON_MIN}
      tooShortMessage={t('forum.adminReasonTooShort')}
      submitting={submitting}
      onClose={() => setPrompt(null)}
      onConfirm={(reason) => void confirm(reason)}
    />
  );

  return { topicActions, replyActions, dialog };
}
