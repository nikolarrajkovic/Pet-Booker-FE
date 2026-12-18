import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import Button from '../../../components/shared/Button';
import SortMenu, { DROPDOWN_ANCHOR, type SortOption } from '../../../components/shared/SortMenu';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import NoticeContactLine from '../../../components/community/NoticeContactLine';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import {
  ForumTopicSort,
  ForumTopicView,
  getForumTopicsPage,
  type ForumTopicListItemDto,
  type ForumTopicSortValue,
} from '../../../services/forum';
import CategoryChips from '../components/CategoryChips';
import ForumTopicCard from '../components/ForumTopicCard';
import { isHealthCategory } from '../forumFormat';

const PAGE_SIZE = 20;

const SORTS: readonly SortOption<ForumTopicSortValue>[] = [
  { value: ForumTopicSort.Active, labelKey: 'forum.sortActive' },
  { value: ForumTopicSort.Newest, labelKey: 'forum.sortNewest' },
  { value: ForumTopicSort.Top, labelKey: 'forum.sortTop' },
];

type Mode = 'all' | 'mine';

/**
 * The forum (`/community/forum`, backend `docs/community/forum.md` §6.3, FE-F1): topics by latest
 * activity, newest or most replies, pinned ones first, filtered by category and title on the
 * server. The category and My topics are in the address (`?category=`, `?view=mine`). Readable
 * signed out; a new topic signs a guest in first and resumes the form.
 */
export default function ForumScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { goUp } = useAppNavigation();
  const { isLoggedIn, isProviderProfile, currentUser } = useAuth();
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const communityAction = useCommunityAction();
  const viewerId = currentUser?.id ?? 0;

  const rawCategory = route.params?.category;
  const category: number | null =
    rawCategory == null || rawCategory === '' || Number.isNaN(Number(rawCategory))
      ? null
      : Number(rawCategory);
  const canMine = isLoggedIn && !isProviderProfile;
  const mode: Mode = canMine && route.params?.view === 'mine' ? 'mine' : 'all';
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ForumTopicSortValue>(ForumTopicSort.Active);
  const debouncedQuery = useDebouncedValue(query, 300);

  const setCategory = (next: number | null) =>
    navigation.setParams({ category: next ?? undefined });
  const setMode = (next: Mode) =>
    navigation.setParams({ view: next === 'mine' ? 'mine' : undefined });

  const fetchPage = useCallback(
    (page: number) =>
      getForumTopicsPage({
        view: mode === 'mine' ? ForumTopicView.Mine : undefined,
        category: category ?? undefined,
        sort,
        query: debouncedQuery,
        page,
        perPage: PAGE_SIZE,
      }),
    // The viewer reloads the per-caller fields (Mine, "{n} new", hidden topics of their own).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, category, sort, debouncedQuery, viewerId]
  );
  const list = usePagedList<ForumTopicListItemDto>(fetchPage, {
    resource: 'forum-topics',
    errorFallback: t('forum.loadFailed'),
  });
  const listRef = useNearBottomLoader(true, list.loadMore);

  const canPost = !isProviderProfile;
  const newTopic = () =>
    communityAction(
      () => navigation.navigate('CreateForumTopic', category != null ? { category } : undefined),
      {
        resumePath:
          category != null ? `community/forum/new?category=${category}` : 'community/forum/new',
      }
    );
  const filtered = category != null || debouncedQuery.trim().length >= 2;

  const toolbar = (
    <View style={{ gap: 12, marginBottom: 16 }}>
      <View
        className={`flex-row items-center rounded-2xl border px-3 ${inputBg} ${borderColor}`}
        style={{ minHeight: 44 }}>
        <Ionicons name="search" size={18} color={hex.subtext} />
        <TextInput
          accessibilityLabel={t('forum.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          placeholder={t('forum.searchPlaceholder')}
          placeholderTextColor={placeholderColor}
          className={`ml-2 flex-1 py-2 text-base ${inputText}`}
        />
      </View>
      <CategoryChips value={category} onChange={setCategory} />
      <View
        style={[
          DROPDOWN_ANCHOR,
          // The two view chips stay on one line; on a narrow phone the sort moves under them.
          { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
        ]}>
        {canMine ? (
          <View>
            <ChoiceChips<Mode>
              value={mode}
              onChange={(v) => setMode(v ?? 'all')}
              options={[
                { value: 'all', label: t('forum.tabAll') },
                { value: 'mine', label: t('forum.tabMine') },
              ]}
            />
          </View>
        ) : null}
        <View style={{ marginLeft: 'auto' }}>
          <SortMenu value={sort} options={SORTS} onChange={setSort} />
        </View>
      </View>
      {isHealthCategory(category) ? (
        <View className="rounded-xl border border-amber-300 bg-amber-50 p-3">
          <Text className="text-sm text-amber-900">{t('forum.healthDisclaimer')}</Text>
        </View>
      ) : null}
    </View>
  );

  const states = (
    <ListState
      isLoading={list.isLoading}
      error={list.error}
      isEmpty={list.items.length === 0}
      emptyIcon="chatbubbles-outline"
      emptyMessage={
        mode === 'mine'
          ? t('forum.emptyMine')
          : filtered
            ? t('forum.emptyFiltered')
            : t('forum.empty')
      }
      emptyHint={mode === 'all' && !filtered ? t('forum.emptyHint') : undefined}
      emptyAction={canPost ? { label: t('forum.newTopic'), onPress: newTopic } : undefined}>
      <ResponsiveGrid columns={{ mobile: 1, tablet: 1, desktop: 2 }} gap={12} rowGap={0}>
        {list.items.map((topic) => (
          <ForumTopicCard
            key={topic.id}
            topic={topic}
            showNew={mode === 'mine'}
            {...linkTo(navigation, 'ForumTopic', { topicId: topic.id, topic })}
          />
        ))}
      </ResponsiveGrid>
      <LoadMoreFooter
        loaded={list.items.length}
        total={list.totalItems}
        hasMore={list.hasMore}
        isLoadingMore={list.isLoadingMore}
        onLoadMore={list.loadMore}
      />
    </ListState>
  );

  if (isWebLayout) {
    return (
      <ScreenLayout
        headerVariant="standard"
        headerTitle={t('forum.title')}
        headerSubtitle={t('forum.subtitle')}
        webHeaderRight={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('forum.refresh')}
              onPress={list.reload}
              className="h-10 w-10 items-center justify-center rounded-full">
              <Ionicons name="refresh" size={18} color={hex.subtext} />
            </TouchableOpacity>
            {canPost ? <Button text={t('forum.newTopic')} onPress={newTopic} /> : null}
          </View>
        }>
        <View ref={listRef} style={{ paddingHorizontal: gutter.value, paddingBottom: 32 }}>
          {toolbar}
          {states}
          <View style={{ marginTop: 16 }}>
            <NoticeContactLine />
          </View>
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('Community')}
      headerTitle={t('forum.title')}
      headerSubtitle={t('forum.subtitle')}
      rightAction={
        canPost ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('forum.newTopic')}
            onPress={newTopic}
            className="h-10 w-10 items-center justify-center rounded-full bg-white/20">
            <Ionicons name="add" size={22} color={hex.onHeader} />
          </TouchableOpacity>
        ) : undefined
      }>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 16,
          paddingBottom: 32,
        }}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? list.loadMore() : undefined)}
        refreshControl={<RefreshControl refreshing={list.isRefreshing} onRefresh={list.reload} />}>
        {toolbar}
        {states}
        <View style={{ marginTop: 16 }}>
          <NoticeContactLine />
        </View>
      </ScrollView>
    </ScreenLayout>
  );
}
