import React, { useCallback, useMemo, useState } from 'react';
import { BackHandler, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import FilterTabs, { reportTabs } from '../../../components/shared/FilterTabs';
import SortMenu, { DROPDOWN_ANCHOR } from '../../../components/shared/SortMenu';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import {
  REPORT_TABS,
  SUBMISSION_ORDER_OPTIONS,
  useModerationQueue,
  type ModerationPageQuery,
} from '../../../hooks/useModerationQueue';
import { useNearBottomLoader } from '../../../hooks/useNearBottomLoader';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { showAlert } from '../../../services/alert';
import { dismissContentReport, resolveContentReport } from '../../../services/admin';
import {
  ContentReportView,
  countContentReports,
  getContentReportsPage,
  type ContentReportDto,
} from '../../../services/content-reports';
import { ApiError, getErrorMessage } from '../../../services/http';
import { ReportModerationCard } from '../components/ReportModerationCard';
import { ReportModerationListHeader, ReportModerationRow } from '../components/ReportModerationRow';
import ResolveReportDialog, { type ResolveInput } from '../components/ResolveReportDialog';
import { reportToItem, type ReportItem } from '../reportToItem';

const TABS = reportTabs();

// Module functions, so their identity is stable for the paging hook.
const fetchQueuePage = (q: ModerationPageQuery) =>
  getContentReportsPage({
    view: ContentReportView.Queue,
    status: q.status,
    order: q.order,
    page: q.page,
    perPage: q.perPage,
  });
const countByStatus = (status: number) => countContentReports(status);

/**
 * Content reports (`/admin/reports`, backend `docs/community/forum.md` §6.3, BE-M2): one row per
 * case (every report on the same content), Open oldest first with the hidden-and-waiting ones
 * first, Resolved and Dismissed newest first. Resolve hides or deletes the content or takes no
 * further action; Dismiss keeps it. "Show reports" lists a case's single reports.
 */
export default function AdminReportsScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation<any>();
  const { goUp } = useAppNavigation();
  const locale = useLocale();
  const { t } = locale;
  const { showSuccess, showError } = useToast();
  const { isDarkMode, subtextColor } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resolving, setResolving] = useState<ReportItem | null>(null);

  const queue = useModerationQueue<ContentReportDto, 'open' | 'resolved' | 'dismissed'>({
    fetchPage: fetchQueuePage,
    count: countByStatus,
    resource: 'content-reports',
    errorFallback: t('admin.reportsLoadFailed'),
    tabs: REPORT_TABS,
  });
  const routeNames: ReadonlySet<string> = useMemo(
    () => new Set<string>(navigation.getState?.()?.routeNames ?? []),
    [navigation]
  );
  const items = useMemo(
    () => queue.items.map((dto) => reportToItem(locale, dto, routeNames)),
    // `locale` follows the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queue.items, locale.language, routeNames]
  );
  const listRef = useNearBottomLoader(true, queue.loadMore);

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

  // A decided case leaves the Open tab at once; the write's invalidation re-reads the rest.
  const dropRow = (id: number) => queue.setItems((rows) => rows.filter((r) => r.id !== id));
  const failed = (e: unknown) => {
    showError(getErrorMessage(e, t('admin.reportFailed')));
    // Another admin decided it first: the queue as it is now.
    if (e instanceof ApiError && e.hasCode('Error_ContentReportNoLongerOpen')) queue.reload();
  };

  const decide = async (item: ReportItem, input: ResolveInput) => {
    setBusyId(item.id);
    try {
      await resolveContentReport(item.id, input);
      showSuccess(t('admin.reportDone'));
      setResolving(null);
      dropRow(item.id);
    } catch (e) {
      failed(e);
      if (e instanceof ApiError && e.hasCode('Error_ContentReportNoLongerOpen')) setResolving(null);
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = (item: ReportItem) =>
    showAlert(t('admin.reportDismissTitle'), t('admin.reportDismissMsg'), [
      { text: t('admin.cancel'), style: 'cancel' },
      {
        text: t('admin.reportDismiss'),
        onPress: async () => {
          setBusyId(item.id);
          try {
            await dismissContentReport(item.id);
            showSuccess(t('admin.reportDone'));
            dropRow(item.id);
          } catch (e) {
            failed(e);
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);

  const view = (item: ReportItem) =>
    item.view ? () => navigation.navigate(item.view!.name, item.view!.params) : undefined;

  const tabs = (
    <FilterTabs
      tabs={TABS}
      activeKey={queue.activeTab}
      onChange={queue.setActiveTab}
      counts={queue.counts}
    />
  );
  const sort = (
    <SortMenu value={queue.order} options={SUBMISSION_ORDER_OPTIONS} onChange={queue.setOrder} />
  );

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('AdminDashboard')}
      headerTitle={t('admin.reportsTitle')}
      headerSubtitle={t('admin.reportsSubtitle')}
      contentBg={isWebLayout ? undefined : isDarkMode ? 'bg-[#0f1621]' : 'bg-[#F5F7FA]'}>
      {!isWebLayout && tabs}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={isWebLayout}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? queue.loadMore() : undefined)}>
        {isWebLayout ? (
          <View
            style={[
              { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
              DROPDOWN_ANCHOR,
            ]}>
            <View style={{ flex: 1 }}>{tabs}</View>
            {sort}
          </View>
        ) : (
          <View
            style={[{ alignItems: 'flex-end', paddingHorizontal: gutter.value }, DROPDOWN_ANCHOR]}>
            {sort}
          </View>
        )}
        <View
          ref={listRef}
          style={{ paddingHorizontal: gutter.value, paddingTop: isWebLayout ? 4 : 12 }}>
          <ListState
            isLoading={queue.isLoading}
            error={queue.error}
            isEmpty={items.length === 0}
            emptyIcon="flag-outline"
            emptyMessage={
              queue.activeTab === 'open'
                ? t('admin.reportsEmptyOpen')
                : t('admin.reportsEmptyDecided')
            }>
            {isWebLayout ? (
              <>
                <ReportModerationListHeader />
                {items.map((item) => (
                  <ReportModerationRow
                    key={item.id}
                    item={item}
                    busy={busyId !== null}
                    onView={view(item)}
                    onResolve={() => setResolving(item)}
                    onDismiss={() => dismiss(item)}
                  />
                ))}
              </>
            ) : (
              items.map((item) => (
                <ReportModerationCard
                  key={item.id}
                  item={item}
                  busy={busyId !== null}
                  onView={view(item)}
                  onResolve={() => setResolving(item)}
                  onDismiss={() => dismiss(item)}
                />
              ))
            )}
          </ListState>
          {items.length > 0 && (
            <LoadMoreFooter
              loaded={items.length}
              total={queue.totalItems}
              hasMore={queue.hasMore}
              isLoadingMore={queue.isLoadingMore}
              onLoadMore={queue.loadMore}
            />
          )}
          {items.length > 0 && !queue.hasMore && !queue.isLoadingMore && (
            <Text className={`pt-4 text-center text-xs ${subtextColor}`}>
              {t('admin.endOfList', { count: queue.totalItems })}
            </Text>
          )}
        </View>
      </ScrollView>
      <ResolveReportDialog
        item={resolving}
        submitting={resolving !== null && busyId === resolving.id}
        onClose={() => setResolving(null)}
        onConfirm={(input) => resolving && decide(resolving, input)}
      />
    </ScreenLayout>
  );
}
