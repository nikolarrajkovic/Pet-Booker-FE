import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { ReportItem } from '../reportToItem';
import { ReasonChips, ReportPills, ShowReports } from './ReportPieces';

type Props = {
  item: ReportItem;
  busy?: boolean;
  onView?: () => void;
  onResolve: () => void;
  onDismiss: () => void;
};

/** A report case on the phone queue. */
function ReportModerationCardItem({ item, busy, onView, onResolve, onDismiss }: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  return (
    <View
      testID={`report-${item.id}`}
      style={{
        backgroundColor: hex.card,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: hex.border,
        padding: 16,
        marginBottom: 12,
        gap: 8,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={item.kindIcon} size={16} color={hex.subtext} />
        <Text style={{ color: hex.subtext, fontSize: 12, fontWeight: '600' }}>
          {item.kindLabel}
        </Text>
      </View>
      <Text style={{ color: hex.text, fontSize: 16, fontWeight: '700' }} numberOfLines={2}>
        {item.title}
      </Text>
      {item.excerpt ? (
        <Text style={{ color: hex.text, fontSize: 13 }} numberOfLines={3}>
          {item.excerpt}
        </Text>
      ) : null}
      <ReportPills item={item} />
      <ReasonChips item={item} />
      <Text style={{ color: hex.subtext, fontSize: 12 }}>
        {item.author} · {item.countLabel} · {item.firstReported}
      </Text>
      {item.decided ? (
        <Text style={{ color: hex.subtext, fontSize: 12, fontWeight: '600' }}>{item.decided}</Text>
      ) : null}
      {item.isOpen ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onDismiss}
            disabled={busy}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              borderWidth: 1.5,
              borderColor: hex.border,
              opacity: busy ? 0.5 : 1,
            }}>
            <Text style={{ color: hex.text, fontWeight: '700' }}>{t('admin.reportDismiss')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onResolve}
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
            <Text style={{ color: ON_BRAND_GREEN, fontWeight: '700' }}>
              {t('admin.reportResolve')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        {onView ? (
          <Text
            accessibilityRole="link"
            onPress={onView}
            style={{ color: hex.link, fontWeight: '600', fontSize: 14 }}>
            {t('admin.reportView')}
          </Text>
        ) : null}
      </View>
      <ShowReports item={item} />
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export const ReportModerationCard = React.memo(ReportModerationCardItem);
