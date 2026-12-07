import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { usePagedList, type PagedListState } from './usePagedList';
import { subscribeResource } from '../services/cache';
import type { PagedResult } from '../services/http';
import {
  ApprovalStatus,
  SubmissionOrder,
  type SubmissionOrderValue,
} from '../services/service-providers';

/** The three tabs the approval queues have (applications, reviews, adoption listings). */
export type ModerationTab = 'pending' | 'approved' | 'rejected';

/** One tab of a moderation queue: its key, the status it lists, and its order until changed. */
export type ModerationTabSpec<K extends string> = {
  key: K;
  status: number;
  defaultOrder: SubmissionOrderValue;
};

/**
 * Each tab's order until the reviewer picks another.
 *
 * A pending queue is worked oldest first — whoever has waited longest is next, and a newest-first
 * queue buries the applicant who applied a week ago under everyone who applied since. Decisions
 * already made are read the other way: the one you want is almost always the one just made.
 */
export const APPROVAL_TABS: readonly ModerationTabSpec<ModerationTab>[] = [
  { key: 'pending', status: ApprovalStatus.Pending, defaultOrder: SubmissionOrder.OldestFirst },
  { key: 'approved', status: ApprovalStatus.Approved, defaultOrder: SubmissionOrder.NewestFirst },
  { key: 'rejected', status: ApprovalStatus.Declined, defaultOrder: SubmissionOrder.NewestFirst },
];

/** The content reports queue's tabs (`ContentReportStatus`: Open 0, Resolved 1, Dismissed 2). */
export type ReportTab = 'open' | 'resolved' | 'dismissed';
export const REPORT_TABS: readonly ModerationTabSpec<ReportTab>[] = [
  { key: 'open', status: 0, defaultOrder: SubmissionOrder.OldestFirst },
  { key: 'resolved', status: 1, defaultOrder: SubmissionOrder.NewestFirst },
  { key: 'dismissed', status: 2, defaultOrder: SubmissionOrder.NewestFirst },
];

const ordersOf = <K extends string>(tabs: readonly ModerationTabSpec<K>[]) =>
  Object.fromEntries(tabs.map((tab) => [tab.key, tab.defaultOrder])) as Record<
    K,
    SubmissionOrderValue
  >;

export const DEFAULT_TAB_ORDER: Record<ModerationTab, SubmissionOrderValue> =
  ordersOf(APPROVAL_TABS);

/** The sort choices a moderation list offers. */
export const SUBMISSION_ORDER_OPTIONS = [
  { value: SubmissionOrder.NewestFirst, labelKey: 'admin.sortNewestFirst' },
  { value: SubmissionOrder.OldestFirst, labelKey: 'admin.sortOldestFirst' },
] as const;

export const MODERATION_PAGE_SIZE = 20;

export type ModerationPageQuery = {
  /** The active tab's status. */
  status: number;
  /** @deprecated The same value as `status`, kept for the approval queues' services. */
  approvalStatus: number;
  order: SubmissionOrderValue;
  page: number;
  perPage: number;
};

export type ModerationQueueState<T, K extends string = ModerationTab> = PagedListState<T> & {
  activeTab: K;
  setActiveTab: (tab: K) => void;
  /** The active tab's order. */
  order: SubmissionOrderValue;
  setOrder: (order: SubmissionOrderValue) => void;
  /** How many items each tab holds — the server's count, not the rows loaded so far. */
  counts: Record<K, number>;
};

/**
 * A moderation list on the web design: pending / approved / declined tabs, each paging itself from
 * the server as the reviewer scrolls, in its own order.
 *
 * The screens used to read *everything* up front and split it into tabs on the client — for
 * applications that was every provider in the system, one 200-row page after another, and for
 * reviews the first 200 only, so anything past that was unreachable. Here each tab asks the
 * server for its own status, one page at a time, and the badges ask for a count (one row each).
 *
 * `resource` keeps it current: an approve or decline — from this list or from the detail screen —
 * invalidates it, which refreshes the loaded pages in place and re-reads the counts.
 */
export function useModerationQueue<T, K extends string = ModerationTab>({
  fetchPage,
  count,
  resource,
  errorFallback,
  tabs = APPROVAL_TABS as unknown as readonly ModerationTabSpec<K>[],
}: {
  /** Must be stable (`useCallback` / a module function). */
  fetchPage: (query: ModerationPageQuery) => Promise<PagedResult<T>>;
  /** Must be stable. How many items carry this status. */
  count: (status: number) => Promise<number>;
  resource: string;
  errorFallback: string;
  /** The tabs, first is the starting one; default the approval triad. Must be stable. */
  tabs?: readonly ModerationTabSpec<K>[];
}): ModerationQueueState<T, K> {
  const [activeTab, setActiveTab] = useState<K>(tabs[0].key);
  // Per tab, so picking an order on one tab does not reorder the others behind the reviewer's back.
  const [orders, setOrders] = useState(() => ordersOf(tabs));
  const order = orders[activeTab];
  const statusOf = useCallback((key: K) => tabs.find((tab) => tab.key === key)!.status, [tabs]);

  const fetchTabPage = useCallback(
    (page: number) =>
      fetchPage({
        status: statusOf(activeTab),
        approvalStatus: statusOf(activeTab),
        order,
        page,
        perPage: MODERATION_PAGE_SIZE,
      }),
    [fetchPage, activeTab, order, statusOf]
  );
  const list = usePagedList<T>(fetchTabPage, { errorFallback, resource });

  const [counts, setCounts] = useState<Record<K, number>>(
    () => Object.fromEntries(tabs.map((tab) => [tab.key, 0])) as Record<K, number>
  );
  const refreshCounts = useCallback(() => {
    Promise.all(tabs.map((tab) => count(tab.status)))
      .then((values) =>
        setCounts(
          Object.fromEntries(tabs.map((tab, i) => [tab.key, values[i]])) as Record<K, number>
        )
      )
      // Fail-soft: a badge is a hint, and the list below reports its own load errors.
      .catch(() => {});
  }, [count, tabs]);

  // Returning from the detail screen, where a decision may just have been made.
  useFocusEffect(refreshCounts);
  // A decision made anywhere moves an item between tabs.
  useEffect(() => subscribeResource(resource, refreshCounts), [resource, refreshCounts]);

  const setOrder = useCallback(
    (next: SubmissionOrderValue) => setOrders((prev) => ({ ...prev, [activeTab]: next })),
    [activeTab]
  );

  return { ...list, activeTab, setActiveTab, order, setOrder, counts };
}
