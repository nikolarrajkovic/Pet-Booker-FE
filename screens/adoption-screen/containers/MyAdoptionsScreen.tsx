import React, { useCallback } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import FilterTabs, { type FilterTab } from '../../../components/shared/FilterTabs';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import Button from '../../../components/shared/Button';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import { formatDateOnly } from '../../../services/date-only';
import { SubmissionOrder } from '../../../services/service-providers';
import {
  AdoptionListingView,
  getAdoptionListingsPage,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import {
  AdoptionRequestView,
  getAdoptionRequestsPage,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import AdoptionRequestCard from '../components/AdoptionRequestCard';
import FosterStayCard from '../components/FosterStayCard';
import ConfirmStillAvailableRow from '../components/ConfirmStillAvailableRow';
import OwnerListingCard from '../components/OwnerListingCard';
import { confirmDue } from '../adoptionFormat';
import { isOpenRequest } from '../requestActions';
import { useAdoptionCounts } from '../useAdoptionCounts';
import { useRequestActions } from '../useRequestActions';
import { useAdoptionReportBlock } from '../useAdoptionReportBlock';

export type MyAdoptionsTab = 'listings' | 'received' | 'sent' | 'fostering';
const TAB_KEYS: readonly MyAdoptionsTab[] = ['listings', 'received', 'sent', 'fostering'];

const TABS: readonly FilterTab<MyAdoptionsTab>[] = [
  {
    key: 'listings',
    labelKey: 'adoption.tabListings',
    icon: 'paw-outline',
    activeColor: BRAND_GREEN,
    activeBg: '#D1FAE5',
  },
  {
    key: 'received',
    labelKey: 'adoption.tabReceived',
    icon: 'mail-unread-outline',
    activeColor: '#1D4ED8',
    activeBg: '#DBEAFE',
  },
  {
    key: 'sent',
    labelKey: 'adoption.tabSent',
    icon: 'paper-plane-outline',
    activeColor: '#7C3AED',
    activeBg: '#EDE9FE',
  },
  {
    key: 'fostering',
    labelKey: 'adoption.tabFostering',
    icon: 'home-outline',
    activeColor: '#B45309',
    activeBg: '#FEF3C7',
  },
];
const PAGE_SIZE = 20;

/**
 * My adoptions (`/community/adoption/mine?tab=listings|received|sent|fostering`, backend
 * `docs/community/adoption-frontend.md` §6.3.5): the member's own listings, the requests on them,
 * and the requests they sent, each Open or Closed and paged by the server. A `listingId` narrows
 * Requests received to one listing (from "See requests" on it). Answering a request happens on its
 * card or its page. Fostering (`fostering.md` §5.2, FE-FO2) lists the stays in progress on either
 * side, soonest end first; it has no Open or Closed (an ended stay is a closed request).
 */
export default function MyAdoptionsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { goUp } = useAppNavigation();
  const { isProviderProfile, currentUser } = useAuth();
  const { t } = useLocale();
  const { isDarkMode, subtextColor } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const communityAction = useCommunityAction();
  const userId = currentUser?.id ?? 0;
  const today = formatDateOnly(new Date());

  const requested = route.params?.tab as MyAdoptionsTab | undefined;
  const tab: MyAdoptionsTab = requested && TAB_KEYS.includes(requested) ? requested : 'listings';
  const listingId = Number(route.params?.listingId);
  const forListing = tab === 'received' && Number.isFinite(listingId) ? listingId : undefined;
  const stays = tab === 'fostering';
  const open = stays || (route.params?.closed !== 'true' && route.params?.closed !== true);
  const enabled = userId > 0 && !isProviderProfile;

  const fetchListings = useCallback(
    (page: number) =>
      getAdoptionListingsPage({
        view: AdoptionListingView.Mine,
        isOpen: open,
        order: SubmissionOrder.NewestFirst,
        page,
        perPage: PAGE_SIZE,
      }),
    // The viewer's id keys the rows: signing in as someone else reloads them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, userId]
  );
  const fetchRequests = useCallback(
    (page: number) =>
      getAdoptionRequestsPage({
        view:
          tab === 'fostering'
            ? AdoptionRequestView.Stays
            : tab === 'sent'
              ? AdoptionRequestView.Sent
              : AdoptionRequestView.Received,
        isOpen: tab === 'fostering' ? undefined : open,
        adoptionListingId: forListing,
        page,
        perPage: PAGE_SIZE,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, open, forListing, userId]
  );
  const listings = usePagedList<AdoptionListingDto>(fetchListings, {
    enabled: enabled && tab === 'listings',
    resource: 'adoption-listings',
    errorFallback: t('adoption.loadFailed'),
  });
  const requests = usePagedList<AdoptionRequestDto>(fetchRequests, {
    enabled: enabled && tab !== 'listings',
    resource: 'adoption-requests',
    errorFallback: t('adoption.loadFailed'),
  });
  const active = tab === 'listings' ? listings : requests;
  const listRef = useNearBottomLoader(true, active.loadMore);
  const counts = useAdoptionCounts();

  // The row takes the answer the server gave; one that no longer fits Open or Closed leaves.
  const actions = useRequestActions({
    onDone: (updated) =>
      requests.setItems((rows) =>
        (stays ? !!updated.stay?.inProgress : isOpenRequest(updated.status) === open)
          ? rows.map((r) => (r.id === updated.id ? updated : r))
          : rows.filter((r) => r.id !== updated.id)
      ),
    onStale: () => requests.reload(),
  });

  // A block closes the open requests between the two members: re-read the list (FE-A7).
  const moderation = useAdoptionReportBlock({ onBlocked: () => requests.reload() });

  const setTab = (next: MyAdoptionsTab) =>
    navigation.setParams({
      tab: next,
      listingId: next === 'received' ? route.params?.listingId : undefined,
    });
  const setOpen = (next: boolean) => navigation.setParams({ closed: next ? undefined : 'true' });
  const addListing = () =>
    communityAction(() => navigation.navigate('CreateAdoptionListing'), {
      resumePath: 'community/adoption/new',
    });

  const forListingName = forListing
    ? (requests.items.find((r) => r.adoptionListingId === forListing)?.adoptionListing.title ??
      t('adoption.thisAnimal'))
    : null;

  const emptyMessage = stays
    ? t('adoption.emptyStays')
    : !open
      ? t('adoption.emptyClosed')
      : tab === 'listings'
        ? t('adoption.emptyMyListings')
        : tab === 'received'
          ? t('adoption.emptyReceived')
          : t('adoption.emptySent');
  const emptyAction = stays
    ? {
        label: t('adoption.browseFoster'),
        onPress: () => navigation.navigate('AdoptionList', { purpose: 'foster' }),
      }
    : open && tab === 'listings'
      ? { label: t('adoption.addListing'), onPress: addListing }
      : open && tab === 'sent'
        ? { label: t('adoption.browseAnimals'), onPress: () => navigation.navigate('AdoptionList') }
        : undefined;

  const tabs = (
    <FilterTabs
      tabs={TABS}
      activeKey={tab}
      onChange={setTab}
      counts={{
        listings: counts.activeListings ?? 0,
        received: counts.receivedPending ?? 0,
        sent: counts.sentOpen ?? 0,
        fostering: (counts.fosteringNow ?? 0) + (counts.fosteredOut ?? 0),
      }}
    />
  );
  const filters = stays ? null : (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: gutter.value,
        paddingTop: 12,
      }}>
      <View style={{ marginBottom: -16 }}>
        <ChoiceChips<boolean>
          options={[
            { value: true, label: t('adoption.filterOpen') },
            { value: false, label: t('adoption.filterClosed') },
          ]}
          value={open}
          onChange={(v) => v != null && setOpen(v)}
        />
      </View>
      {forListingName ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('adoption.clearListingFilter')}
          onPress={() => navigation.setParams({ listingId: undefined })}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 36,
            paddingHorizontal: 12,
            borderRadius: 999,
            backgroundColor: '#DBEAFE',
          }}>
          <Text style={{ color: '#1E40AF', fontSize: 13, fontWeight: '600' }}>
            {t('adoption.requestsForListing', { name: forListingName })}
          </Text>
          <Ionicons name="close" size={16} color="#1E40AF" />
        </Pressable>
      ) : null}
    </View>
  );

  const rows =
    tab === 'listings'
      ? listings.items.map((listing) => (
          <OwnerListingCard
            key={listing.id}
            listing={listing}
            today={today}
            {...linkTo(navigation, 'AdoptionListingDetail', { listingId: listing.id, listing })}
            below={
              confirmDue(listing, today) ? (
                <ConfirmStillAvailableRow
                  listing={listing}
                  onConfirmed={(updated) =>
                    listings.setItems((rows) =>
                      rows.map((row) => (row.id === updated.id ? updated : row))
                    )
                  }
                />
              ) : undefined
            }
          />
        ))
      : stays
        ? requests.items.map((request) => (
            <FosterStayCard
              key={request.id}
              request={request}
              today={today}
              contentActions={(() => {
                const other = request.isMine ? request.adoptionListing.listedBy : request.requester;
                return request.isMine || request.isForMyListing
                  ? [moderation.reportRequest(request.id, other), ...moderation.blockMember(other)]
                  : [];
              })()}
            />
          ))
        : requests.items.map((request) => (
            <AdoptionRequestCard
              key={request.id}
              request={request}
              role={tab === 'sent' ? 'requester' : 'lister'}
              actions={actions}
              contentActions={(() => {
                const other = tab === 'sent' ? request.adoptionListing.listedBy : request.requester;
                return [
                  moderation.reportRequest(request.id, other),
                  ...moderation.blockMember(other),
                ];
              })()}
            />
          ));

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('Community')}
      headerTitle={t('adoption.myTitle')}
      webHeaderRight={
        isProviderProfile ? undefined : (
          <Button text={t('adoption.addListing')} onPress={addListing} />
        )
      }
      contentBg={isWebLayout ? undefined : isDarkMode ? 'bg-[#0f1621]' : 'bg-[#F5F7FA]'}>
      {!isWebLayout && tabs}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={isWebLayout}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? active.loadMore() : undefined)}>
        {isWebLayout ? tabs : null}
        {isProviderProfile ? (
          <Text className={`p-6 text-center text-sm ${subtextColor}`}>
            {t('adoption.blockProviderProfile')}
          </Text>
        ) : (
          <>
            {filters}
            <View ref={listRef} style={{ paddingHorizontal: gutter.value, paddingTop: 12 }}>
              <ListState
                isLoading={active.isLoading}
                error={active.error}
                isEmpty={active.items.length === 0}
                emptyIcon={
                  tab === 'listings' ? 'paw-outline' : stays ? 'home-outline' : 'mail-open-outline'
                }
                emptyMessage={emptyMessage}
                emptyAction={emptyAction}>
                <ResponsiveGrid columns={{ mobile: 1, tablet: 1, desktop: 2 }} gap={12} rowGap={0}>
                  {rows}
                </ResponsiveGrid>
              </ListState>
              {active.items.length > 0 ? (
                <LoadMoreFooter
                  loaded={active.items.length}
                  total={active.totalItems}
                  hasMore={active.hasMore}
                  isLoadingMore={active.isLoadingMore}
                  onLoadMore={active.loadMore}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
      {actions.dialogs}
      {moderation.dialog}
    </ScreenLayout>
  );
}
