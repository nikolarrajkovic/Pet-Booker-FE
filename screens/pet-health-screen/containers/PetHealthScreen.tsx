import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState, { MessageState } from '../../../components/shared/ListState';
import FilterTabs, { type FilterTab } from '../../../components/shared/FilterTabs';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import SelectMenu from '../../../components/shared/SelectMenu';
import { anchorOf, type PopoverAnchor } from '../../../components/shared/AnchoredPopover';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { usePagedList } from '../../../hooks/usePagedList';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { formatMonthYear } from '../../../i18n/dates';
import { linkTo } from '../../../navigation/links';
import { parseDateOnly } from '../../../services/date-only';
import {
  PET_HEALTH_RECORD_TYPE_ORDER,
  getPetHealthRecordsPage,
  type PetHealthRecordDto,
} from '../../../services/pet-health-records';
import { formatRecordDate } from '../../../components/health/recordFacts';
import { useHealthOverview } from '../../health-records-screen/useHealthOverview';
import HealthRecordRow from '../components/HealthRecordRow';
import AddRecordButton from '../../../components/health/AddRecordButton';

type Tab = 'all' | 'due';

const TABS: readonly FilterTab<Tab>[] = [
  {
    key: 'all',
    labelKey: 'health.tabAll',
    icon: 'list',
    activeColor: '#047857',
    activeBg: '#D1FAE5',
  },
  {
    key: 'due',
    labelKey: 'health.tabDue',
    icon: 'alarm-outline',
    activeColor: '#B45309',
    activeBg: '#FEF3C7',
  },
];

const PAGE_SIZE = 20;

/** Records grouped by the month they happened in, newest month first (the list's own order). */
function byMonth(
  records: PetHealthRecordDto[]
): { key: string; label: string; items: PetHealthRecordDto[] }[] {
  const groups: { key: string; label: string; items: PetHealthRecordDto[] }[] = [];
  for (const record of records) {
    const key = record.occurredOn.slice(0, 7);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const date = parseDateOnly(`${key}-01`);
      group = { key, label: date ? formatMonthYear(date) : key, items: [] };
      groups.push(group);
    }
    group.items.push(record);
  }
  return groups;
}

/**
 * One pet's health records: every record by month, newest first, or the open due items, soonest
 * first; filterable by kind (backend `docs/community/health-records.md` §6.5). "Add record" opens
 * the record form for this pet, already set to the kind the list is filtered by.
 */
export default function PetHealthScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const petId = Number(route.params?.petId);
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile } = useAuth();
  const { t, tEnum } = useLocale();
  const { hex } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();

  const overview = useHealthOverview();
  const pet = overview.data?.pets.find((p) => p.petId === petId);
  const missing = !overview.isLoading && !overview.error && overview.data != null && !pet;

  const [tab, setTab] = useState<Tab>('all');
  const [type, setType] = useState<number | undefined>(undefined);
  const [typeAnchor, setTypeAnchor] = useState<PopoverAnchor | null>(null);

  const fetchPage = useCallback(
    (page: number) =>
      getPetHealthRecordsPage({
        petId,
        type: tab === 'all' ? type : undefined,
        openDue: tab === 'due' ? true : undefined,
        sort: tab === 'due' ? 'DueSoonest' : 'Newest',
        page,
        perPage: PAGE_SIZE,
      }),
    [petId, tab, type]
  );
  const list = usePagedList<PetHealthRecordDto>(fetchPage, {
    enabled: !isProviderProfile && Number.isFinite(petId) && !missing,
    errorFallback: t('health.loadFailed'),
    resource: 'pet-health-records',
  });
  const listRef = useNearBottomLoader(true, list.loadMore);
  const months = useMemo(() => (tab === 'all' ? byMonth(list.items) : []), [tab, list.items]);

  const counts = { all: pet?.recordCount ?? 0, due: pet?.openDueCount ?? 0 };
  const rowLink = (record: PetHealthRecordDto) =>
    linkTo(navigation, 'PetHealthRecordDetail', { petId, recordId: record.id, record });

  const emptyMessage =
    tab === 'due'
      ? t('health.dueEmpty')
      : type !== undefined
        ? t('health.filteredEmpty')
        : t('health.timelineEmpty');

  // A list filtered to one kind starts the new record as that kind.
  const addRecord = () =>
    navigation.navigate('AddPetHealthRecord', {
      petId,
      ...(tab === 'all' && type !== undefined ? { type } : {}),
    });
  const canAdd = !isProviderProfile && !missing && !!pet;

  const refreshButton = isWebLayout ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t('health.refresh')}
      onPress={() => {
        overview.refresh();
        list.reload();
      }}
      className="flex-row items-center rounded-full bg-brand-500 px-4 py-2">
      <Ionicons name="refresh" size={16} color={ON_BRAND_GREEN} />
      <Text className="ml-1 text-sm font-semibold text-brand-900">{t('health.refresh')}</Text>
    </TouchableOpacity>
  ) : undefined;

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => leaveTo('HealthRecords')}
      headerTitle={pet?.petName ?? t('health.title')}
      headerSubtitle={pet ? t('health.title') : undefined}
      rightAction={canAdd ? <AddRecordButton variant="header" onPress={addRecord} /> : undefined}
      webHeaderRight={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {refreshButton}
          {canAdd ? <AddRecordButton variant="page" onPress={addRecord} /> : null}
        </View>
      }>
      {isProviderProfile ? (
        <MessageState icon="lock-closed-outline" message={t('health.businessLogin')} />
      ) : missing ? (
        <MessageState
          icon="paw-outline"
          message={t('health.notYourPet')}
          action={{ label: t('health.backToHealth'), onPress: () => leaveTo('HealthRecords') }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 32 }}
          scrollEventThrottle={16}
          onScroll={(e) => (isNearBottom(e) ? list.loadMore() : undefined)}>
          {pet?.adoptedAt ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                marginHorizontal: gutter.value,
                marginTop: 16,
                padding: 12,
                borderRadius: 12,
                backgroundColor: hex.card,
                borderWidth: 1,
                borderColor: hex.border,
              }}>
              <Ionicons name="information-circle-outline" size={18} color={hex.subtext} />
              <Text style={{ flex: 1, marginLeft: 8, fontSize: 13, color: hex.text }}>
                {t('health.adoptedNotice', {
                  name: pet.petName,
                  date: formatRecordDate(pet.adoptedAt.slice(0, 10)),
                })}
              </Text>
            </View>
          ) : null}

          <FilterTabs
            tabs={TABS}
            activeKey={tab}
            onChange={(next) => setTab(next)}
            counts={counts}
          />

          {tab === 'all' ? (
            <View style={{ paddingHorizontal: gutter.value, paddingBottom: 8 }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('health.allTypes')}
                onPress={(e) => setTypeAnchor(anchorOf(e) ?? ({} as PopoverAnchor))}
                style={{
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: type !== undefined ? BRAND_GREEN : hex.border,
                  backgroundColor: hex.card,
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}>
                <Text style={{ fontSize: 13, color: type !== undefined ? hex.link : hex.text }}>
                  {type !== undefined
                    ? tEnum('petHealthRecordType', type, '')
                    : t('health.allTypes')}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={14}
                  color={type !== undefined ? BRAND_GREEN : hex.subtext}
                  style={{ marginLeft: 4 }}
                />
              </TouchableOpacity>
            </View>
          ) : null}

          <View ref={listRef} style={{ paddingHorizontal: gutter.value, paddingTop: 4 }}>
            <ListState
              isLoading={list.isLoading || overview.isLoading}
              error={list.error ?? overview.error}
              isEmpty={list.items.length === 0}
              emptyIcon={tab === 'due' ? 'alarm-outline' : 'document-text-outline'}
              emptyMessage={emptyMessage}
              emptyAction={
                tab === 'all' && type === undefined && canAdd
                  ? { label: t('health.addFirstRecord'), onPress: addRecord }
                  : undefined
              }>
              {tab === 'all'
                ? months.map((month) => (
                    <View key={month.key}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: hex.subtext,
                          marginTop: 8,
                          marginBottom: 8,
                          textTransform: 'capitalize',
                        }}>
                        {month.label}
                      </Text>
                      {month.items.map((record) => (
                        <HealthRecordRow key={record.id} record={record} {...rowLink(record)} />
                      ))}
                    </View>
                  ))
                : list.items.map((record) => (
                    <HealthRecordRow key={record.id} record={record} {...rowLink(record)} />
                  ))}
            </ListState>
            {list.items.length > 0 ? (
              <LoadMoreFooter
                loaded={list.items.length}
                total={list.totalItems}
                hasMore={list.hasMore}
                isLoadingMore={list.isLoadingMore}
                onLoadMore={list.loadMore}
              />
            ) : null}
          </View>
        </ScrollView>
      )}

      <SelectMenu
        visible={typeAnchor !== null}
        onClose={() => setTypeAnchor(null)}
        anchor={typeAnchor}
        title={t('health.allTypes')}
        options={[
          {
            key: 'all',
            label: t('health.allTypes'),
            selected: type === undefined,
            onSelect: () => setType(undefined),
          },
          ...PET_HEALTH_RECORD_TYPE_ORDER.map((value) => ({
            key: String(value),
            label: tEnum('petHealthRecordType', value, ''),
            selected: type === value,
            onSelect: () => setType(value),
          })),
        ]}
      />
    </ScreenLayout>
  );
}
