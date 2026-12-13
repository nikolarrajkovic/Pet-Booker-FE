import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import TwoColumn from '../../../components/shared/TwoColumn';
import Button from '../../../components/shared/Button';
import FilterTabs, { type FilterTab } from '../../../components/shared/FilterTabs';
import AdoptionAgreementCard from '../../../components/shared/AdoptionAgreementCard';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import { formatDateOnly } from '../../../services/date-only';
import { SubmissionOrder } from '../../../services/service-providers';
import {
  getAdoptionListingsPage,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import AdoptionFilters from '../components/AdoptionFilters';
import AdoptionFilterSheet from '../components/AdoptionFilterSheet';
import AdoptionIntroCard from '../components/AdoptionIntroCard';
import GivingCard from '../../community-giving-screen/components/GivingCard';
import AdoptionListingCard from '../components/AdoptionListingCard';
import {
  EMPTY_ADOPTION_FILTERS,
  activeAdoptionFilterCount,
  tabOfParam,
  toListingQuery,
  type AdoptionFilterValues,
  type AdoptionListTab,
} from '../adoptionFilters';

const PAGE_SIZE = 20;

/** "Adopt" and "Foster" (fostering.md §5.2): which purpose the list shows. */
const TABS: readonly FilterTab<AdoptionListTab>[] = [
  {
    key: 'adopt',
    labelKey: 'adoption.tabAdopt',
    icon: 'home-outline',
    activeColor: BRAND_GREEN,
    activeBg: '#D1FAE5',
  },
  {
    key: 'foster',
    labelKey: 'adoption.tabFoster',
    icon: 'time-outline',
    activeColor: '#1D4ED8',
    activeBg: '#DBEAFE',
  },
];

/**
 * Animals looking for a home (`/community/adoption`, backend `docs/community/adoption-frontend.md`
 * §6.3.1): the public list, newest first, filtered by the server. Readable signed out; listing an
 * animal signs a guest in first and resumes the form. Phone: a filter sheet holding a draft. Web:
 * a filter rail applying on change (B20). Two tabs (FE-FO1, `fostering.md` §5.2): Adopt, and
 * Foster (`?purpose=foster`), animals that need a temporary home, with "How long can you help?".
 */
export default function AdoptionListScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const tab = tabOfParam(route.params?.purpose);
  const isFoster = tab === 'foster';
  const { goUp } = useAppNavigation();
  const { isLoggedIn, isProviderProfile, currentUser } = useAuth();
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { hex, subtextColor } = useThemeColors();
  const communityAction = useCommunityAction();
  const viewerId = currentUser?.id ?? 0;
  const today = formatDateOnly(new Date());

  const [filters, setFilters] = useState<AdoptionFilterValues>(EMPTY_ADOPTION_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);
  // The web rail applies as the reader types; the city waits for a pause in the typing.
  const debouncedCity = useDebouncedValue(filters.city, 300);
  const applied = useMemo(
    () => (isWebLayout ? { ...filters, city: debouncedCity } : filters),
    [isWebLayout, filters, debouncedCity]
  );
  const appliedKey = JSON.stringify(toListingQuery(applied, tab));
  const activeCount = activeAdoptionFilterCount(filters, tab);

  const fetchPage = useCallback(
    (page: number) =>
      getAdoptionListingsPage({
        ...toListingQuery(applied, tab),
        order: SubmissionOrder.NewestFirst,
        page,
        perPage: PAGE_SIZE,
      }),
    // `applied` is keyed by its query; the viewer reloads the per-caller fields (Requested).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [appliedKey, viewerId]
  );
  const list = usePagedList<AdoptionListingDto>(fetchPage, {
    resource: 'adoption-listings',
    errorFallback: t('adoption.loadFailed'),
  });
  const listRef = useNearBottomLoader(true, list.loadMore);

  // From the Foster tab the form starts on "A temporary home".
  const addListing = () =>
    communityAction(
      () =>
        isFoster
          ? navigation.navigate('CreateAdoptionListing', { purpose: 'foster' })
          : navigation.navigate('CreateAdoptionListing'),
      { resumePath: isFoster ? 'community/adoption/new?purpose=foster' : 'community/adoption/new' }
    );
  const setTab = (next: AdoptionListTab) =>
    navigation.setParams({ purpose: next === 'foster' ? 'foster' : undefined });
  const canAdd = !isProviderProfile;
  const showMine = isLoggedIn && !isProviderProfile;

  const states = (
    <ListState
      isLoading={list.isLoading}
      error={list.error}
      isEmpty={list.items.length === 0}
      emptyIcon="heart-outline"
      emptyMessage={
        activeCount > 0
          ? t('adoption.emptyFiltered')
          : isFoster
            ? t('adoption.emptyFosterTitle')
            : t('adoption.emptyTitle')
      }
      emptyHint={
        activeCount > 0
          ? undefined
          : isFoster
            ? t('adoption.emptyFosterHint')
            : t('adoption.emptyHint')
      }
      emptyAction={
        activeCount > 0
          ? { label: t('adoption.clearFilters'), onPress: () => setFilters(EMPTY_ADOPTION_FILTERS) }
          : canAdd
            ? { label: t('adoption.addListing'), onPress: addListing }
            : undefined
      }>
      <ResponsiveGrid columns={{ mobile: 1, tablet: 2, desktop: 3, wide: 4 }} gap={12} rowGap={0}>
        {list.items.map((listing) => (
          <AdoptionListingCard
            key={listing.id}
            listing={listing}
            today={today}
            {...linkTo(navigation, 'AdoptionListingDetail', { listingId: listing.id, listing })}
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

  const addPill = canAdd ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t('adoption.addListing')}
      onPress={addListing}
      className="h-10 w-10 items-center justify-center rounded-full bg-white/20">
      <Ionicons name="add" size={22} color="white" />
    </TouchableOpacity>
  ) : undefined;

  const webActions = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {showMine ? (
        <Button
          text={t('adoption.myAdoptions')}
          variant="outline"
          {...linkTo(navigation, 'MyAdoptions')}
        />
      ) : null}
      {canAdd ? <Button text={t('adoption.addListing')} onPress={addListing} /> : null}
    </View>
  );

  if (isWebLayout) {
    return (
      <ScreenLayout
        headerVariant="standard"
        headerTitle={t('adoption.title')}
        headerSubtitle={isFoster ? t('adoption.fosterSubtitle') : t('adoption.subtitle')}
        webHeaderRight={webActions}>
        <View style={{ paddingHorizontal: gutter.value, paddingBottom: 32 }}>
          <TwoColumn
            asidePosition="left"
            asideWidth={280}
            aside={
              <View>
                <AdoptionFilters value={filters} onChange={setFilters} tab={tab} />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 8,
                  }}>
                  {activeCount > 0 ? (
                    <Text
                      accessibilityRole="button"
                      onPress={() => setFilters(EMPTY_ADOPTION_FILTERS)}
                      style={{ color: BRAND_GREEN, fontWeight: '600', fontSize: 14 }}>
                      {t('adoption.clearFilters')}
                    </Text>
                  ) : (
                    <View />
                  )}
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('adoption.refresh')}
                    onPress={list.reload}
                    className="h-9 w-9 items-center justify-center rounded-full">
                    <Ionicons name="refresh" size={18} color={hex.subtext} />
                  </TouchableOpacity>
                </View>
              </View>
            }>
            <View ref={listRef}>
              <View style={{ marginHorizontal: -gutter.value, marginTop: -20 }}>
                <FilterTabs tabs={TABS} activeKey={tab} onChange={setTab} />
              </View>
              <Text className={`mb-3 text-sm ${subtextColor}`}>
                {isFoster ? t('adoption.fosterIntro') : t('adoption.freeNotice')}
              </Text>
              {/* No fostering agreement exists, so the Foster tab has no agreement card. */}
              {isFoster ? null : (
                <View style={{ marginBottom: 16 }}>
                  <AdoptionAgreementCard variant="list" />
                </View>
              )}
              {/* The giving pledge (FE-G1): there only while the server shows it. */}
              <GivingCard />
              {states}
            </View>
          </TwoColumn>
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('Community')}
      headerTitle={t('adoption.title')}
      headerSubtitle={isFoster ? t('adoption.fosterSubtitle') : t('adoption.subtitle')}
      rightAction={addPill}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 16,
          paddingBottom: 32,
        }}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? list.loadMore() : undefined)}
        refreshControl={<RefreshControl refreshing={list.isRefreshing} onRefresh={list.reload} />}>
        <View style={{ marginHorizontal: -gutter.value, marginTop: -20 }}>
          <FilterTabs tabs={TABS} activeKey={tab} onChange={setTab} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <View style={{ flex: 1 }}>
            <Button
              text={
                activeCount > 0
                  ? t('adoption.filtersActive', { n: activeCount })
                  : t('adoption.filters')
              }
              variant={activeCount > 0 ? 'secondary' : 'outline'}
              onPress={() => setSheetOpen(true)}
            />
          </View>
          {showMine ? (
            <View style={{ flex: 1 }}>
              <Button
                text={t('adoption.myAdoptions')}
                variant="outline"
                {...linkTo(navigation, 'MyAdoptions')}
              />
            </View>
          ) : null}
        </View>
        <AdoptionIntroCard
          onAdd={canAdd ? addListing : undefined}
          businessLogin={isProviderProfile}
          foster={isFoster}
        />
        {isFoster ? null : (
          <View style={{ marginBottom: 12 }}>
            <AdoptionAgreementCard variant="list" />
          </View>
        )}
        {/* The giving pledge (FE-G1): there only while the server shows it. */}
        <GivingCard />
        {states}
      </ScrollView>
      <AdoptionFilterSheet
        visible={sheetOpen}
        value={filters}
        tab={tab}
        onApply={(next) => {
          setFilters(next);
          setSheetOpen(false);
        }}
        onClose={() => setSheetOpen(false)}
      />
    </ScreenLayout>
  );
}
