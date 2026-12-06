import React, { useCallback, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import FilterTabs, { moderationTabs } from '../../../components/shared/FilterTabs';
import SortMenu, { DROPDOWN_ANCHOR } from '../../../components/shared/SortMenu';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import {
  SUBMISSION_ORDER_OPTIONS,
  useModerationQueue,
  type ModerationPageQuery,
} from '../../../hooks/useModerationQueue';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatDateOnly } from '../../../services/date-only';
import { SubmissionOrder } from '../../../services/service-providers';
import {
  AdoptionListingView,
  countAdoptionListings,
  getAdoptionListingsPage,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import { useListingModeration } from '../../adoption-screen/useListingModeration';
import { AdoptionListingModerationCard } from '../components/AdoptionListingModerationCard';
import {
  AdoptionListingModerationListHeader,
  AdoptionListingModerationRow,
} from '../components/AdoptionListingModerationRow';
import { listingToModerationItem } from '../listingToModerationItem';

const TABS = moderationTabs('admin.statusDeclined');
const PAGE_SIZE = 20;

// Module functions, so their identity is stable for the paging hooks.
const fetchQueuePage = (q: ModerationPageQuery) =>
  getAdoptionListingsPage({
    view: AdoptionListingView.All,
    approvalStatus: q.approvalStatus,
    order: q.order,
    page: q.page,
    perPage: q.perPage,
  });
const countByStatus = (approvalStatus: number) =>
  countAdoptionListings({ view: AdoptionListingView.All, approvalStatus });
const FLAGGED = { view: AdoptionListingView.All, flagged: true, isOpen: true } as const;
const fetchFlaggedPage = (page: number) =>
  getAdoptionListingsPage({
    ...FLAGGED,
    order: SubmissionOrder.OldestFirst,
    page,
    perPage: PAGE_SIZE,
  });
const countFlagged = () => countAdoptionListings(FLAGGED);

/**
 * Adoption listings awaiting an admin (`/admin/adoption-listings`, backend
 * `docs/community/adoption-frontend.md` §6.3.7): the Pending, Approved and Declined tabs, each
 * paged by the server in its own order, and a "Flagged only" view of every open listing the
 * scanner flagged, whatever its approval (a flag can appear on an Approved listing without an
 * edit). Approve at once; Decline asks for a reason and whether to take it down.
 */
export default function AdminAdoptionListingsScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation<any>();
  const { goUp } = useAppNavigation();
  const locale = useLocale();
  const { t } = locale;
  const { isDarkMode, subtextColor, hex } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const today = formatDateOnly(new Date());
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const queue = useModerationQueue<AdoptionListingDto>({
    fetchPage: fetchQueuePage,
    count: countByStatus,
    resource: 'adoption-listings',
    errorFallback: t('admin.adoptionListingsLoadFailed'),
  });
  const flagged = usePagedList<AdoptionListingDto>(fetchFlaggedPage, {
    enabled: flaggedOnly,
    resource: 'adoption-listings',
    errorFallback: t('admin.adoptionListingsLoadFailed'),
  });
  const flaggedCount = useResource(['adoption-listings', 'flagged-count'], countFlagged);
  const list = flaggedOnly ? flagged : queue;
  const items = useMemo(
    () => list.items.map((dto) => listingToModerationItem(locale, dto, today)),
    // `locale` changes with the language; `today` with the date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list.items, locale.language, today]
  );
  const listRef = useNearBottomLoader(true, list.loadMore);

  // A decided listing leaves the tab it was in at once (the write's invalidation re-reads the
  // pages and counts); in the Flagged view, where every approval shows, only a takedown removes it.
  const moderation = useListingModeration({
    onDecided: ({ id, kind }) => {
      if (flaggedOnly && kind !== 'takenDown') return;
      list.setItems((rows) => rows.filter((r) => r.id !== id));
    },
    onStale: () => list.reload(),
  });

  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate('MainTabs', { screen: 'AdminDashboard' });
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => sub.remove();
    }, [navigation])
  );

  const open = (listing: AdoptionListingDto) =>
    navigation.navigate('AdoptionListingDetail', { listingId: listing.id, listing });

  const emptyMessage = flaggedOnly
    ? t('admin.noFlaggedListings')
    : queue.activeTab === 'pending'
      ? t('admin.noPendingListings')
      : queue.activeTab === 'approved'
        ? t('admin.noApprovedListings')
        : t('admin.noDeclinedListings');

  const tabs = flaggedOnly ? null : (
    <FilterTabs
      tabs={TABS}
      activeKey={queue.activeTab}
      onChange={queue.setActiveTab}
      counts={queue.counts}
    />
  );
  const nFlagged = flaggedCount.data ?? 0;
  const flaggedChip = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: flaggedOnly }}
      aria-pressed={flaggedOnly}
      onPress={() => setFlaggedOnly((v) => !v)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: flaggedOnly ? '#D97706' : hex.border,
        backgroundColor: flaggedOnly ? '#FEF3C7' : 'transparent',
      }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: flaggedOnly ? '#92400E' : hex.text }}>
        {t('admin.flaggedOnly')}
      </Text>
      {nFlagged > 0 ? (
        <View
          style={{
            minWidth: 20,
            paddingHorizontal: 6,
            borderRadius: 10,
            backgroundColor: '#F97316',
            alignItems: 'center',
          }}>
          <Text style={{ color: 'white', fontSize: 11, fontWeight: '700' }}>{nFlagged}</Text>
        </View>
      ) : null}
    </Pressable>
  );
  const controls = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {flaggedChip}
      {flaggedOnly ? null : (
        <SortMenu
          value={queue.order}
          options={SUBMISSION_ORDER_OPTIONS}
          onChange={queue.setOrder}
        />
      )}
    </View>
  );

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('AdminDashboard')}
      headerTitle={t('admin.adoptionListingsTitle')}
      headerSubtitle={t('admin.adoptionListingsSubtitle')}
      contentBg={isWebLayout ? undefined : isDarkMode ? 'bg-[#0f1621]' : 'bg-[#F5F7FA]'}>
      {!isWebLayout && tabs}

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={isWebLayout}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? list.loadMore() : undefined)}>
        {isWebLayout ? (
          <View
            style={[
              { flexDirection: 'row', alignItems: 'center', paddingRight: 16, minHeight: 48 },
              DROPDOWN_ANCHOR,
            ]}>
            <View style={{ flex: 1 }}>{tabs}</View>
            {controls}
          </View>
        ) : (
          <View
            style={[
              {
                alignItems: 'flex-end',
                paddingHorizontal: gutter.value,
                paddingTop: flaggedOnly ? 12 : 0,
              },
              DROPDOWN_ANCHOR,
            ]}>
            {controls}
          </View>
        )}

        <View
          ref={listRef}
          style={{ paddingHorizontal: gutter.value, paddingTop: isWebLayout ? 4 : 12 }}>
          <ListState
            isLoading={list.isLoading}
            error={list.error}
            isEmpty={items.length === 0}
            emptyIcon="heart-outline"
            emptyMessage={emptyMessage}>
            {isWebLayout ? (
              <>
                <AdoptionListingModerationListHeader />
                {items.map((item) => (
                  <AdoptionListingModerationRow
                    key={item.id}
                    item={item}
                    showStatus={flaggedOnly}
                    busy={moderation.busyId !== null}
                    onOpen={() => open(item.listing)}
                    onApprove={() => moderation.approve(item.listing)}
                    onDecline={() => moderation.openDecline(item.listing)}
                  />
                ))}
              </>
            ) : (
              items.map((item) => (
                <AdoptionListingModerationCard
                  key={item.id}
                  item={item}
                  busy={moderation.busyId !== null}
                  onOpen={() => open(item.listing)}
                  onApprove={() => moderation.approve(item.listing)}
                  onDecline={() => moderation.openDecline(item.listing)}
                />
              ))
            )}
          </ListState>

          {items.length > 0 && (
            <LoadMoreFooter
              loaded={items.length}
              total={list.totalItems}
              hasMore={list.hasMore}
              isLoadingMore={list.isLoadingMore}
              onLoadMore={list.loadMore}
            />
          )}
          {items.length > 0 && !list.hasMore && !list.isLoadingMore && (
            <Text className={`pt-4 text-center text-xs ${subtextColor}`}>
              {t('admin.endOfList', { count: list.totalItems })}
            </Text>
          )}
        </View>
      </ScrollView>
      {moderation.dialog}
    </ScreenLayout>
  );
}
