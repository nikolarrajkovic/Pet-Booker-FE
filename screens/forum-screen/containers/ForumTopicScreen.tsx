import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import Button from '../../../components/shared/Button';
import ListState, { LoadingState, MessageState } from '../../../components/shared/ListState';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import SortMenu, { DROPDOWN_ANCHOR, type SortOption } from '../../../components/shared/SortMenu';
import MemberLine from '../../../components/community/MemberLine';
import NoticeContactLine from '../../../components/community/NoticeContactLine';
import ContentActionsMenu, {
  type ContentAction,
} from '../../../components/community/ContentActionsMenu';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { useCommunityGuidelinesGate } from '../../../hooks/useCommunityGuidelinesGate';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useBottomInset } from '../../../hooks/useSafeAreaSpacing';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { relativeTime } from '../../../i18n/dates';
import { showAlert } from '../../../services/alert';
import { CommunityContentType } from '../../../services/content-reports';
import { ApiError, getErrorMessage } from '../../../services/http';
import {
  createForumReply,
  deleteForumReply,
  deleteForumTopic,
  getForumRepliesPage,
  getForumTopic,
  markForumTopicRead,
  updateForumReply,
  type ForumReplyDto,
  type ForumReplyOrder,
  type ForumTopicDto,
  type ForumTopicListItemDto,
} from '../../../services/forum';
import { needsGuidelines, serverFieldErrors } from '../../adoption-screen/adoptionErrors';
import ListingGallery from '../../adoption-screen/components/ListingGallery';
import EditReplyDialog from '../components/EditReplyDialog';
import ReplyComposer from '../components/ReplyComposer';
import ReplyRow from '../components/ReplyRow';
import { REPLY_COUNT, hiddenNotice, isHealthCategory } from '../forumFormat';
import { useForumAdminActions } from '../useForumAdminActions';
import { useForumReportBlock } from '../useForumReportBlock';

const PAGE_SIZE = 20;

const REPLY_ORDERS: readonly SortOption<ForumReplyOrder>[] = [
  { value: 0, labelKey: 'forum.sortOldestReplies' },
  { value: 1, labelKey: 'forum.sortNewestReplies' },
];

/**
 * One forum topic (`/community/forum/:topicId`, backend `docs/community/forum.md` §6.3, FE-F1): the
 * post, its replies and the reply field. Readable signed out; a hidden topic is its author's and
 * admins' only (404 for anyone else, read here as "no longer available"). The author opening a
 * topic with new replies marks them seen. The reply field is docked on the phone and in the flow
 * on the web (B24).
 */
export default function ForumTopicScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const topicId = Number(route.params?.topicId);
  const headStart: ForumTopicListItemDto | undefined = route.params?.topic;
  const { leaveTo } = useAppNavigation();
  const { isLoggedIn, isProviderProfile, isAdmin, currentUser } = useAuth();
  const { t, tEnum, tPlural } = useLocale();
  const { showError, showSuccess, showInfo } = useToast();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const bottomInset = useBottomInset();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const communityAction = useCommunityAction();
  const gate = useCommunityGuidelinesGate();
  const viewerId = currentUser?.id ?? 0;
  const back = useCallback(() => leaveTo('Forum'), [leaveTo]);

  // A 404 is an answer, not a failure: the topic isn't (or is no longer) there for this viewer.
  const resource = useResource<ForumTopicDto | null>(
    ['forum-topics', topicId, viewerId],
    () =>
      getForumTopic(topicId).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
    { enabled: Number.isFinite(topicId), errorFallback: t('forum.topicLoadFailed') }
  );
  const topic = resource.data ?? undefined;

  const [order, setOrder] = useState<ForumReplyOrder>(route.params?.newest ? 1 : 0);
  const fetchReplies = useCallback(
    (page: number) => getForumRepliesPage(topicId, { order, page, perPage: PAGE_SIZE }),
    // The viewer reloads the per-caller fields (their own hidden replies, Edit).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topicId, order, viewerId]
  );
  const replies = usePagedList<ForumReplyDto>(fetchReplies, {
    resource: 'forum-replies',
    errorFallback: t('forum.repliesLoadFailed'),
    enabled: !!topic,
  });
  const listRef = useNearBottomLoader(true, replies.loadMore);

  // The author opening a topic with new replies marks them seen, once per visit.
  const markedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!topic?.isMine || topic.unreadReplyCount <= 0 || markedFor.current === topic.id) return;
    markedFor.current = topic.id;
    markForumTopicRead(topic.id).catch(() => undefined);
  }, [topic?.id, topic?.isMine, topic?.unreadReplyCount]);

  const [replyError, setReplyError] = useState<string | undefined>();
  const [editing, setEditing] = useState<ForumReplyDto | null>(null);
  const [editError, setEditError] = useState<string | undefined>();
  const moderation = useForumReportBlock({ topicId, onBlocked: back });
  const admin = useForumAdminActions({ onTopicRemoved: back });

  const refreshAll = () => {
    resource.refresh();
    replies.reload();
  };

  // A refusal: guidelines reopen the gate, the content filter names the field, anything else toasts.
  const handleWriteError = (error: unknown, fallback: string, onField: (m?: string) => void) => {
    if (needsGuidelines(error)) {
      void gate.reopen();
      return;
    }
    const field = serverFieldErrors(error).body;
    if (field) {
      onField(field);
      return;
    }
    showError(getErrorMessage(error, fallback));
  };

  const sendReply = async (body: string): Promise<boolean> => {
    if (!(await gate.ensureAccepted())) return false;
    try {
      const reply = await createForumReply(topicId, body);
      if (reply.isHidden) showInfo(t('forum.pendingReviewToast'));
      setReplyError(undefined);
      refreshAll();
      return true;
    } catch (error) {
      handleWriteError(error, t('forum.replyFailed'), setReplyError);
      return false;
    }
  };

  const saveReply = async (reply: ForumReplyDto, body: string): Promise<boolean> => {
    if (!(await gate.ensureAccepted())) return false;
    try {
      const saved = await updateForumReply(reply.id, topicId, body);
      if (saved.isHidden) showInfo(t('forum.pendingReviewToast'));
      else showSuccess(t('forum.savedToast'));
      setEditError(undefined);
      refreshAll();
      return true;
    } catch (error) {
      handleWriteError(error, t('forum.saveFailed'), setEditError);
      return false;
    }
  };

  const confirmDelete = (title: string, message: string, run: () => Promise<void>) =>
    showAlert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('forum.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await run();
            showSuccess(t('forum.deleted'));
          } catch (error) {
            showError(getErrorMessage(error, t('forum.deleteFailed')));
          }
        },
      },
    ]);

  // Report and Block for members (none for admins); a moderator's actions for admins (FE-F2),
  // after Edit and Delete on their own post.
  const topicActions = (dto: ForumTopicDto): ContentAction[] => {
    if (!dto.isMine)
      return [
        ...moderation.actionsFor(CommunityContentType.ForumTopic, dto.id, dto.author),
        ...admin.topicActions(dto),
      ];
    const actions: ContentAction[] = [];
    if (dto.canEdit) {
      actions.push({
        key: 'edit',
        label: t('forum.edit'),
        onPress: () => navigation.navigate('EditForumTopic', { topicId: dto.id, topic: dto }),
      });
    }
    actions.push({
      key: 'delete',
      label: t('forum.delete'),
      onPress: () =>
        confirmDelete(t('forum.deleteTopicTitle'), t('forum.deleteTopicMsg'), async () => {
          await deleteForumTopic(dto.id);
          back();
        }),
    });
    return [...actions, ...admin.topicActions(dto)];
  };

  const replyActions = (reply: ForumReplyDto): ContentAction[] => {
    if (!reply.isMine)
      return [
        ...moderation.actionsFor(CommunityContentType.ForumReply, reply.id, reply.author),
        ...admin.replyActions(reply),
      ];
    const actions: ContentAction[] = [];
    if (reply.canEdit) {
      actions.push({
        key: `edit-${reply.id}`,
        label: t('forum.edit'),
        onPress: () => setEditing(reply),
      });
    }
    actions.push({
      key: `delete-${reply.id}`,
      label: t('forum.delete'),
      onPress: () =>
        confirmDelete(t('forum.deleteReplyTitle'), t('forum.deleteReplyMsg'), async () => {
          await deleteForumReply(reply.id);
          refreshAll();
        }),
    });
    return actions;
  };

  // ── Not loaded, or not there ────────────────────────────────────────────────────────────────
  if (!topic) {
    const body =
      resource.data === null ? (
        <MessageState
          icon="chatbubbles-outline"
          message={t('forum.topicNotFound')}
          action={{ label: t('forum.backToForum'), onPress: back }}
        />
      ) : resource.error ? (
        <MessageState
          icon="alert-circle-outline"
          tone="error"
          message={resource.error}
          action={{ label: t('forum.refresh'), onPress: resource.refresh }}
        />
      ) : (
        <LoadingState />
      );
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        onBackPress={back}
        headerTitle={headStart?.title ?? t('forum.topicFallbackTitle')}>
        {body}
      </ScreenLayout>
    );
  }

  // ── Who may reply, and what stands in for the field when they may not ─────────────────────
  let replyArea: React.ReactNode;
  if (!isLoggedIn) {
    replyArea = (
      <Button
        text={t('forum.signInToReply')}
        variant="outline"
        onPress={() =>
          communityAction(() => undefined, { resumePath: `community/forum/${topic.id}` })
        }
      />
    );
  } else if (isProviderProfile) {
    replyArea = <Text className={`text-sm ${subtextColor}`}>{t('forum.businessCantPost')}</Text>;
  } else if (topic.isLocked && !isAdmin) {
    replyArea = <Text className={`text-sm ${subtextColor}`}>{t('forum.lockedNotice')}</Text>;
  } else if (!topic.canReply) {
    replyArea = <Text className={`text-sm ${subtextColor}`}>{t('forum.cantReply')}</Text>;
  } else {
    replyArea = (
      <ReplyComposer
        onSend={sendReply}
        error={replyError}
        onChangeText={() => setReplyError(undefined)}
      />
    );
  }

  const notice = hiddenNotice(t, topic);
  const when = [relativeTime(t, topic.createdAt), topic.editedAt ? t('forum.edited') : null]
    .filter(Boolean)
    .join(' · ');
  const actions = topicActions(topic);

  const post = (
    <View className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <MemberLine member={topic.author} caption={when} />
        </View>
        {isWebLayout ? <ContentActionsMenu actions={actions} /> : null}
      </View>
      <Text className={`mt-3 text-xs font-semibold uppercase ${subtextColor}`}>
        {tEnum('forumCategory', topic.category)}
      </Text>
      <Text className={`mt-1 text-xl font-bold ${textColor}`}>{topic.title}</Text>
      {notice ? (
        <View className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <Text className="text-sm text-amber-900">{notice}</Text>
        </View>
      ) : null}
      {topic.isLocked ? (
        <Text className={`mt-3 text-sm ${subtextColor}`}>{t('forum.lockedNotice')}</Text>
      ) : null}
      {/* Members see a pinned topic first in the list; a moderator sees here what their Pin did. */}
      {topic.isPinned && isAdmin ? (
        <Text className={`mt-3 text-sm ${subtextColor}`}>{t('forum.pinnedNotice')}</Text>
      ) : null}
      {isHealthCategory(topic.category) ? (
        <View className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <Text className="text-sm text-amber-900">{t('forum.healthDisclaimer')}</Text>
        </View>
      ) : null}
      <Text className={`mt-3 text-base ${textColor}`} selectable>
        {topic.body}
      </Text>
      {topic.photos.length > 0 ? (
        <View className="mt-4">
          <ListingGallery photos={topic.photos} access={topic.isHidden ? 'private' : 'public'} />
        </View>
      ) : null}
    </View>
  );

  const replyList = (
    <View>
      <View
        style={[
          DROPDOWN_ANCHOR,
          {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 20,
            marginBottom: 4,
          },
        ]}>
        <Text className={`text-base font-bold ${textColor}`}>
          {tPlural(topic.replyCount, REPLY_COUNT)}
        </Text>
        <SortMenu value={order} options={REPLY_ORDERS} onChange={setOrder} />
      </View>
      <ListState
        isLoading={replies.isLoading}
        error={replies.error}
        isEmpty={replies.items.length === 0}
        emptyIcon="chatbubble-ellipses-outline"
        emptyMessage={t('forum.noReplies')}>
        {replies.items.map((reply) => (
          <ReplyRow key={reply.id} reply={reply} actions={replyActions(reply)} />
        ))}
        <LoadMoreFooter
          loaded={replies.items.length}
          total={replies.totalItems}
          hasMore={replies.hasMore}
          isLoadingMore={replies.isLoadingMore}
          onLoadMore={replies.loadMore}
        />
      </ListState>
    </View>
  );

  const dialogs = (
    <>
      <EditReplyDialog
        reply={editing}
        onClose={() => {
          setEditing(null);
          setEditError(undefined);
        }}
        onSave={saveReply}
        error={editError}
      />
      {moderation.dialog}
      {admin.dialog}
      {gate.modal}
    </>
  );

  if (isWebLayout) {
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        onBackPress={back}
        headerTitle={topic.title}
        headerSubtitle={tEnum('forumCategory', topic.category)}>
        <View ref={listRef} style={{ paddingHorizontal: gutter.value, paddingBottom: 32 }}>
          {post}
          {replyList}
          {/* B24: on the web the field follows the replies, in the flow. */}
          <View className={`mt-4 rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
            {replyArea}
          </View>
          <View style={{ marginTop: 16 }}>
            <NoticeContactLine />
          </View>
        </View>
        {dialogs}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={t('forum.topicFallbackTitle')}
      headerSubtitle={tEnum('forumCategory', topic.category)}
      rightAction={
        actions.length ? <ContentActionsMenu actions={actions} presentation="header" /> : undefined
      }
      // B24: on the phone the field is docked at the bottom. In the flow, not a StickyFooter: the
      // field grows with its text, and an overlay would cover the last replies by as much.
      // ScreenLayout lifts the footer above the keyboard; the bar owns the bottom inset.
      footer={
        <View
          testID="forum-reply-bar"
          className={`border-t ${cardBg} ${borderColor}`}
          style={{
            paddingHorizontal: gutter.value,
            paddingTop: 10,
            paddingBottom: 10 + bottomInset,
          }}>
          {replyArea}
        </View>
      }>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 16,
          paddingBottom: 32,
        }}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? replies.loadMore() : undefined)}
        refreshControl={
          <RefreshControl refreshing={replies.isRefreshing} onRefresh={refreshAll} />
        }>
        {post}
        {replyList}
        <View style={{ marginTop: 16 }}>
          <NoticeContactLine />
        </View>
      </ScrollView>
      {dialogs}
    </ScreenLayout>
  );
}
