import React from 'react';
import { Text, View } from 'react-native';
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
import type { ListingModerationItem } from '../listingToModerationItem';
import { FlagList, StatusPill } from './AdoptionListingModerationCard';
import ListingThumb from './ListingThumb';

/** The columns of the web queue, shared by the header and every row. */
export const LISTING_COLUMNS = {
  animal: { labelKey: 'admin.colAnimal', flex: 2.4 },
  flags: { labelKey: 'admin.colFlags', flex: 1.6 },
  lister: { labelKey: 'admin.colLister', flex: 1.1 },
  city: { labelKey: 'admin.colCity', flex: 1 },
  submitted: { labelKey: 'admin.colSubmitted', width: 110 },
  actions: { width: 260, align: 'right' },
} satisfies Record<string, WebColumn>;

export function AdoptionListingModerationListHeader() {
  const allColumns = useShowsAllColumns();
  const c = LISTING_COLUMNS;
  const columns: WebColumn[] = allColumns
    ? [c.animal, c.flags, c.lister, c.city, c.submitted, c.actions]
    : [c.animal, c.submitted, c.actions];
  return <WebListHeader columns={columns} />;
}

type Props = {
  item: ListingModerationItem;
  busy?: boolean;
  /** Shows the approval state on each row (the Flagged view mixes them). */
  showStatus?: boolean;
  onOpen: () => void;
  onApprove: () => void;
  onDecline: () => void;
};

/**
 * A listing on the web queue: the animal, the scanner's flags, who listed it, where, when, and the
 * decisions on the same line. In a narrower window (`ALL_COLUMNS_MIN_WIDTH`) the flags, lister and
 * city move to a second line.
 */
function AdoptionListingModerationRowItem({
  item,
  busy,
  showStatus,
  onOpen,
  onApprove,
  onDecline,
}: Props) {
  const allColumns = useShowsAllColumns();
  const { textColor, subtextColor } = useThemeColors();
  const { t } = useLocale();
  const c = LISTING_COLUMNS;

  const animal = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' }}>
      <ListingThumb src={item.cover} isPublic={item.isPublic} size={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text className={`text-[14px] font-bold ${textColor}`} numberOfLines={2}>
          {item.title}
        </Text>
        <Text className={`mt-0.5 text-xs ${subtextColor}`} numberOfLines={1}>
          {item.kind}
        </Text>
        {showStatus ? (
          <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
            <StatusPill status={item.status} />
          </View>
        ) : null}
        {item.takenDownOn ? (
          <Text className="mt-1 text-xs" style={{ color: '#B91C1C' }}>
            {t('admin.takenDownOn', { date: item.takenDownOn })}
          </Text>
        ) : item.status === 'rejected' && item.declineReason ? (
          <Text className="mt-1 text-xs" style={{ color: '#B91C1C' }} numberOfLines={1}>
            {t('admin.declineReason')}: {item.declineReason}
          </Text>
        ) : null}
      </View>
    </View>
  );

  const details = (
    <View style={{ gap: 4 }}>
      <FlagList flags={item.flags} />
      <Text className={`text-xs ${subtextColor}`} numberOfLines={1}>
        {item.lister} · {item.city}
      </Text>
    </View>
  );

  const actions = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <WebRowButton label={t('admin.open')} onPress={onOpen} tone="neutral" />
      {item.canDecline ? (
        <WebRowButton
          label={t('admin.decline')}
          onPress={onDecline}
          tone="danger"
          disabled={busy}
        />
      ) : null}
      {item.canApprove ? (
        <WebRowButton
          label={t('admin.approve')}
          icon="checkmark-circle-outline"
          onPress={onApprove}
          tone="primary"
          disabled={busy}
        />
      ) : null}
    </View>
  );

  return (
    <WebListRow
      hasActions
      footer={
        !allColumns ? <View style={{ marginTop: 10, paddingLeft: 60 }}>{details}</View> : undefined
      }>
      <WebListCell column={c.animal}>{animal}</WebListCell>
      {allColumns ? (
        <>
          <WebListCell column={c.flags}>
            <FlagList flags={item.flags} />
          </WebListCell>
          <WebListCell column={c.lister}>
            <Text className={`text-[13px] ${textColor}`} numberOfLines={2}>
              {item.lister}
            </Text>
          </WebListCell>
          <WebListCell column={c.city}>
            <Text className={`text-[13px] ${textColor}`} numberOfLines={2}>
              {item.city}
            </Text>
          </WebListCell>
        </>
      ) : null}
      <WebListCell column={c.submitted}>
        <Text className={`text-[13px] font-medium ${textColor}`}>{item.submitted}</Text>
      </WebListCell>
      <WebListCell column={c.actions}>{actions}</WebListCell>
    </WebListRow>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export const AdoptionListingModerationRow = React.memo(AdoptionListingModerationRowItem);
