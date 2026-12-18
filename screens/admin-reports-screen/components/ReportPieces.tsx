import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrivateImage from '../../../components/shared/PrivateImage';
import { useLocale } from '../../../context/LocaleContext';
import { useResource } from '../../../hooks/useResource';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { ContentReportView, getContentReportsPage } from '../../../services/content-reports';
import type { ReportItem } from '../reportToItem';

type Tone = 'amber' | 'red' | 'grey' | 'blue';
const TONE: Record<Tone, { bg: string; fg: string }> = {
  amber: { bg: '#FEF3C7', fg: '#92400E' },
  red: { bg: '#FEE2E2', fg: '#B91C1C' },
  grey: { bg: '#F3F4F6', fg: '#374151' },
  blue: { bg: '#DBEAFE', fg: '#1E40AF' },
};

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View
      style={{
        backgroundColor: TONE[tone].bg,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
        alignSelf: 'flex-start',
        // Never wider than its column: a long label wraps inside the pill rather than running
        // into the next column (the 1024px queue, local member run 2026-12-15).
        maxWidth: '100%',
      }}>
      <Text style={{ color: TONE[tone].fg, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** The case's pills: hidden or deleted content, waiting after an auto-hide, overdue. */
export function ReportPills({ item }: { item: ReportItem }) {
  const { t } = useLocale();
  const pills: { key: string; label: string; tone: Tone }[] = [];
  if (item.isDeleted) pills.push({ key: 'd', label: t('admin.reportDeletedPill'), tone: 'grey' });
  else if (item.isHidden)
    pills.push({ key: 'h', label: t('admin.reportHiddenPill'), tone: 'blue' });
  if (item.isOpen && item.priority)
    pills.push({ key: 'p', label: t('admin.reportPriority'), tone: 'amber' });
  if (item.isOpen && item.overdue)
    pills.push({ key: 'o', label: t('admin.reportOverdue'), tone: 'red' });
  if (pills.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {pills.map((p) => (
        <Pill key={p.key} label={p.label} tone={p.tone} />
      ))}
    </View>
  );
}

/** The reasons in the case, and "Flagged automatically" for the content filter's own report. */
export function ReasonChips({ item }: { item: ReportItem }) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  return (
    // The column's width, so a chip that doesn't fit starts a new line and a long one wraps.
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignSelf: 'stretch' }}>
      {item.reasons.map((r) => (
        <View
          key={r}
          style={{
            borderRadius: 999,
            paddingHorizontal: 7,
            paddingVertical: 2,
            backgroundColor: hex.inputBg,
            maxWidth: '100%',
          }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: hex.text }}>{r}</Text>
        </View>
      ))}
      {item.automatic ? <Pill label={t('admin.reportAutomatic')} tone="grey" /> : null}
    </View>
  );
}

/**
 * "Show reports": the single reports of a case (`View=All` on the target), each with who reported
 * it, the reason and details, the date and what they saw; the photos kept as evidence.
 */
export function ReportDetails({ item }: { item: ReportItem }) {
  const { t, tEnum } = useLocale();
  const { hex, textColor, subtextColor } = useThemeColors();
  const reports = useResource(
    ['content-reports', 'case', item.report.targetType, item.report.targetId],
    () =>
      getContentReportsPage({
        view: ContentReportView.All,
        targetType: item.report.targetType,
        targetId: item.report.targetId,
        perPage: 50,
      })
  );
  if (reports.isLoading) return <ActivityIndicator color="#9CA3AF" style={{ margin: 8 }} />;
  if (reports.error) return <Text className="text-xs text-red-500">{reports.error}</Text>;
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {(reports.data?.items ?? []).map((r) => (
        <View key={r.id} style={{ borderRadius: 10, padding: 10, backgroundColor: hex.inputBg }}>
          <Text className={`text-xs font-semibold ${textColor}`}>
            {t('admin.reportReportedBy', {
              name: r.isAutomatic
                ? t('admin.reportAutomatic')
                : (r.reporter?.displayName ?? t('community.deletedMember')),
            })}
            {' · '}
            {tEnum('contentReportReason', r.reason, '')}
            {' · '}
            {formatShortDate(new Date(r.createdAt))}
          </Text>
          {r.details ? <Text className={`mt-1 text-xs ${textColor}`}>{r.details}</Text> : null}
          {r.contentSnapshot ? (
            <Text className={`mt-1 text-xs italic ${subtextColor}`} numberOfLines={4}>
              {t('admin.reportSnapshot')}: {r.contentSnapshot}
            </Text>
          ) : null}
        </View>
      ))}
      {item.heldPhotos.length > 0 ? (
        <View>
          <Text className={`mb-1 text-xs font-semibold ${textColor}`}>
            <Ionicons name="lock-closed-outline" size={11} /> {t('admin.reportHeldPhotos')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {item.heldPhotos.map((src) => (
              <PrivateImage
                key={src}
                uri={src}
                style={{ width: 64, height: 64, borderRadius: 8 }}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** A "Show reports" toggle and, open, the case's reports. */
export function ShowReports({ item }: { item: ReportItem }) {
  const { linkText } = useThemeColors();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Text
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        className={`text-sm font-semibold ${linkText}`}>
        {open ? t('admin.reportHideReports') : t('admin.reportShowReports')} · {item.countLabel}
      </Text>
      {open ? <ReportDetails item={item} /> : null}
    </View>
  );
}
