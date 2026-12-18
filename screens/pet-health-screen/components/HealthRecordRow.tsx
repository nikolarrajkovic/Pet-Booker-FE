import React from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import DueBadge from '../../../components/health/DueBadge';
import { recordIcon } from '../../../components/health/recordIcon';
import { recordSubject } from '../../../components/health/recordSubject';
import { formatRecordDate } from '../../../components/health/recordFacts';
import { formatNumber } from '../../../i18n/numbers';
import { PetHealthDueState, type PetHealthRecordDto } from '../../../services/pet-health-records';

type Props = {
  record: PetHealthRecordDto;
  href?: string;
  onPress: (event?: GestureResponderEvent) => void;
};

/** One line under a record's subject: where, what or how much, whichever it has. */
function subLine(record: PetHealthRecordDto, subject: string): string {
  const product = record.productName?.trim();
  if (record.clinic?.trim()) return record.clinic.trim();
  if (product && product !== subject) return product;
  if (record.dosage?.trim()) return record.dosage.trim();
  if (record.weightKg && !subject.endsWith('kg')) return `${formatNumber(record.weightKg)} kg`;
  return '';
}

/** A record on a pet's timeline: a link to the record, with its due state when it has one. */
function HealthRecordRow({ record, href, onPress }: Props) {
  const { t, tEnum } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const subject = recordSubject(tEnum, record);
  const detail = subLine(record, subject);
  const hasDue = record.dueState != null && record.dueState !== PetHealthDueState.None;
  const files = record.attachments?.length ?? 0;

  return (
    <Pressable
      {...({ href } as object)}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${tEnum('petHealthRecordType', record.type, '')}: ${subject}`}
      style={({ hovered, pressed }: any) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 10,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: hovered ? BRAND_GREEN : hex.border,
        backgroundColor: hex.card,
        opacity: pressed ? 0.85 : 1,
        cursor: 'pointer',
      })}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isDarkMode ? '#243447' : '#E6FAF0',
        }}>
        <Ionicons name={recordIcon(record.type)} size={18} color={BRAND_GREEN} />
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: '600', color: hex.text }}>
          {subject}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
          <Text style={{ fontSize: 12, color: hex.subtext }}>
            {[tEnum('petHealthRecordType', record.type, ''), formatRecordDate(record.occurredOn)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {files > 0 ? (
            // A paperclip and how many files the record carries (FE-H3).
            <View
              accessible
              accessibilityLabel={t('health.attachmentsCount', { n: files })}
              style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
              <Ionicons name="attach-outline" size={14} color={hex.subtext} />
              <Text style={{ fontSize: 12, color: hex.subtext }}>{formatNumber(files)}</Text>
            </View>
          ) : null}
        </View>
        {detail ? (
          <Text numberOfLines={1} style={{ fontSize: 12, color: hex.subtext, marginTop: 2 }}>
            {detail}
          </Text>
        ) : null}
        {hasDue && record.nextDueOn ? (
          <View style={{ marginTop: 6, gap: 2 }}>
            <DueBadge state={record.dueState} />
            <Text style={{ fontSize: 12, color: hex.subtext }}>
              {t('health.dueOn', { date: formatRecordDate(record.nextDueOn) })}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(HealthRecordRow);
