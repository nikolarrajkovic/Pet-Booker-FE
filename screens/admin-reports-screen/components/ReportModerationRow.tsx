import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import {
  WebListCell,
  WebListHeader,
  WebListRow,
  WebRowButton,
  useShowsAllColumns,
  type WebColumn,
} from '../../../components/shared/WebListRow';
import type { ReportItem } from '../reportToItem';
import { ReasonChips, ReportPills, ShowReports } from './ReportPieces';

export const REPORT_COLUMNS = {
  content: { labelKey: 'admin.reportColContent', flex: 3 },
  author: { labelKey: 'admin.reportColAuthor', flex: 1.1 },
  reasons: { labelKey: 'admin.reportColReasons', flex: 1.6 },
  reported: { labelKey: 'admin.reportColReported', width: 130 },
  actions: { width: 250, align: 'right' },
} satisfies Record<string, WebColumn>;

export function ReportModerationListHeader() {
  const allColumns = useShowsAllColumns();
  const c = REPORT_COLUMNS;
  return (
    <WebListHeader
      columns={
        allColumns
          ? [c.content, c.author, c.reasons, c.reported, c.actions]
          : [c.content, c.reported, c.actions]
      }
    />
  );
}

type Props = {
  item: ReportItem;
  busy?: boolean;
  onView?: () => void;
  onResolve: () => void;
  onDismiss: () => void;
};

/** A report case on the web queue: the content, who wrote it, the reasons, when, the decision. */
function ReportModerationRowItem({ item, busy, onView, onResolve, onDismiss }: Props) {
  const allColumns = useShowsAllColumns();
  const { t } = useLocale();
  const { textColor, subtextColor, hex } = useThemeColors();
  const c = REPORT_COLUMNS;

  const content = (
    <View style={{ alignSelf: 'stretch', minWidth: 0, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={item.kindIcon} size={14} color={hex.subtext} />
        <Text className={`text-xs font-semibold ${subtextColor}`}>{item.kindLabel}</Text>
      </View>
      <Text className={`text-[14px] font-bold ${textColor}`} numberOfLines={1}>
        {item.title}
      </Text>
      {item.excerpt ? (
        <Text className={`text-[13px] ${subtextColor}`} numberOfLines={2}>
          {item.excerpt}
        </Text>
      ) : null}
      <ReportPills item={item} />
      {item.decided ? (
        <Text className={`text-xs font-semibold ${subtextColor}`}>{item.decided}</Text>
      ) : null}
      <ShowReports item={item} />
    </View>
  );
  const details = (
    <View style={{ gap: 4 }}>
      <ReasonChips item={item} />
      <Text className={`text-xs ${subtextColor}`}>{item.author}</Text>
    </View>
  );
  const actions = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {onView ? (
        <WebRowButton label={t('admin.reportView')} onPress={onView} tone="neutral" />
      ) : null}
      {item.isOpen ? (
        <>
          <WebRowButton
            label={t('admin.reportDismiss')}
            onPress={onDismiss}
            tone="neutral"
            disabled={busy}
          />
          <WebRowButton
            label={t('admin.reportResolve')}
            onPress={onResolve}
            tone="danger"
            disabled={busy}
          />
        </>
      ) : null}
    </View>
  );

  return (
    <WebListRow
      hasActions
      footer={!allColumns ? <View style={{ marginTop: 8 }}>{details}</View> : undefined}>
      <WebListCell column={c.content}>{content}</WebListCell>
      {allColumns ? (
        <>
          <WebListCell column={c.author}>
            <Text className={`text-[13px] ${textColor}`} numberOfLines={2}>
              {item.author}
            </Text>
          </WebListCell>
          <WebListCell column={c.reasons}>
            <ReasonChips item={item} />
          </WebListCell>
        </>
      ) : null}
      <WebListCell column={c.reported}>
        <Text className={`text-[13px] font-medium ${textColor}`}>{item.firstReported}</Text>
        <Text className={`text-xs ${subtextColor}`}>{item.countLabel}</Text>
      </WebListCell>
      <WebListCell column={c.actions}>{actions}</WebListCell>
    </WebListRow>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export const ReportModerationRow = React.memo(ReportModerationRowItem);
