import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { ListingModerationItem, ModerationStatus } from '../listingToModerationItem';
import ListingThumb from './ListingThumb';

const STATUS_STYLE: Record<ModerationStatus, { labelKey: string; color: string; bg: string }> = {
  pending: { labelKey: 'admin.statusPending', color: '#A16207', bg: '#FEF9C3' },
  approved: { labelKey: 'admin.statusApproved', color: '#15803D', bg: '#DCFCE7' },
  rejected: { labelKey: 'admin.statusDeclined', color: '#B91C1C', bg: '#FEE2E2' },
};

export function StatusPill({ status }: { status: ModerationStatus }) {
  const { t } = useLocale();
  const s = STATUS_STYLE[status];
  return (
    <View
      style={{
        backgroundColor: s.bg,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}>
      <Text style={{ color: s.color, fontSize: 11, fontWeight: '700' }}>
        {t(s.labelKey as 'admin.statusPending')}
      </Text>
    </View>
  );
}

/** The scanner's flags as small amber chips. */
export function FlagList({ flags }: { flags: string[] }) {
  if (flags.length === 0) return null;
  return (
    // The column's width, so a flag that doesn't fit starts a new line and a long one wraps
    // inside its chip rather than running into the next column (the 1024px queue, 2026-12-15).
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignSelf: 'stretch' }}>
      {flags.map((label) => (
        <View
          key={label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            paddingHorizontal: 7,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: '#FEF3C7',
            maxWidth: '100%',
          }}>
          <Ionicons name="flag-outline" size={11} color="#92400E" />
          <Text style={{ fontSize: 11, fontWeight: '600', color: '#92400E', flexShrink: 1 }}>
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

type Props = {
  item: ListingModerationItem;
  busy?: boolean;
  onOpen: () => void;
  onApprove: () => void;
  onDecline: () => void;
};

/**
 * A listing on the phone queue: the first three photos, the title and facts, the flags, who and
 * where, three lines of the description, and the decisions.
 */
function AdoptionListingModerationCardItem({ item, busy, onOpen, onApprove, onDecline }: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const muted = { color: hex.subtext, fontSize: 12 };

  return (
    <View
      testID={`listing-moderation-${item.id}`}
      style={{
        backgroundColor: hex.card,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: hex.border,
        padding: 16,
        marginBottom: 12,
        gap: 10,
      }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(item.photos.length ? item.photos : [null]).map((src, i) => (
          <ListingThumb key={`${src}-${i}`} src={src} isPublic={item.isPublic} size={84} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <Text style={{ flex: 1, color: hex.text, fontSize: 16, fontWeight: '700' }}>
          {item.title}
        </Text>
        <StatusPill status={item.status} />
      </View>
      <Text style={{ color: hex.text, fontSize: 13 }}>
        {[item.kind, item.facts].filter(Boolean).join(' · ')}
      </Text>
      <FlagList flags={item.flags} />
      <Text style={muted}>
        {item.lister} · {item.city} · {item.submitted}
      </Text>
      <Text style={{ color: hex.text, fontSize: 13 }} numberOfLines={3}>
        {item.description}
      </Text>
      {item.takenDownOn ? (
        <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '600' }}>
          {t('admin.takenDownOn', { date: item.takenDownOn })}
        </Text>
      ) : item.status === 'rejected' && item.declineReason ? (
        <Text style={{ color: '#B91C1C', fontSize: 12 }}>
          {t('admin.declineReason')}: {item.declineReason}
        </Text>
      ) : null}

      {item.canApprove || item.canDecline ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {item.canDecline ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onDecline}
              disabled={busy}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                borderWidth: 1.5,
                borderColor: '#FCA5A5',
                opacity: busy ? 0.5 : 1,
              }}>
              <Text style={{ color: '#DC2626', fontWeight: '700' }}>{t('admin.decline')}</Text>
            </TouchableOpacity>
          ) : null}
          {item.canApprove ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onApprove}
              disabled={busy}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                backgroundColor: BRAND_GREEN,
                opacity: busy ? 0.5 : 1,
              }}>
              <Text style={{ color: ON_BRAND_GREEN, fontWeight: '700' }}>{t('admin.approve')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      <Text
        accessibilityRole="link"
        onPress={onOpen}
        style={{ color: hex.link, fontWeight: '600', fontSize: 14 }}>
        {t('admin.openListing')}
      </Text>
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export const AdoptionListingModerationCard = React.memo(AdoptionListingModerationCardItem);
