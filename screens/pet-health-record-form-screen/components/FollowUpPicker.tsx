import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SelectMenu from '../../../components/shared/SelectMenu';
import { anchorOf, type PopoverAnchor } from '../../../components/shared/AnchoredPopover';
import { recordSubject } from '../../../components/health/recordSubject';
import { formatRecordDate } from '../../../components/health/recordFacts';
import { useLocale } from '../../../context/LocaleContext';
import { useResource } from '../../../hooks/useResource';
import { useThemeColors } from '../../../hooks/useThemeColors';
import {
  getPetHealthRecord,
  getPetHealthRecordsPage,
  type PetHealthRecordDto,
} from '../../../services/pet-health-records';

type Props = {
  petId: number;
  type: number;
  /** The record being edited: it can't complete itself. */
  selfId?: number;
  value: number | null;
  onChange: (recordId: number | null) => void;
};

/**
 * "Completes": which of the pet's open due items of this kind the new record takes care of
 * (backend `docs/community/health-records.md` §6.6). Logging a booster against last year's rabies
 * shot closes it, so it stops showing as due. Hidden when nothing of this kind is due and nothing is
 * chosen.
 */
export default function FollowUpPicker({ petId, type, selfId, value, onChange }: Props) {
  const { t, tEnum } = useLocale();
  const { hex } = useThemeColors();
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);

  const open = useResource(
    ['pet-health-records', 'open-due', petId, type],
    () =>
      getPetHealthRecordsPage({
        petId,
        type,
        openDue: true,
        sort: 'DueSoonest',
        page: 1,
        perPage: 50,
      }),
    { enabled: Number.isFinite(petId) && type > 0 }
  );
  const candidates = (open.data?.items ?? []).filter((r) => r.id !== selfId);
  // The record this one already completes is no longer open, so it isn't in the list above.
  const chosenMissing = value != null && !candidates.some((r) => r.id === value);
  const chosen = useResource<PetHealthRecordDto>(
    ['pet-health-records', value ?? 0],
    () => getPetHealthRecord(value!),
    { enabled: chosenMissing }
  );
  const options = chosenMissing && chosen.data ? [chosen.data, ...candidates] : candidates;
  if (options.length === 0 && value == null) return null;

  const describe = (record: PetHealthRecordDto) =>
    record.nextDueOn
      ? `${recordSubject(tEnum, record)} · ${t('health.dueOn', { date: formatRecordDate(record.nextDueOn) })}`
      : recordSubject(tEnum, record);
  const current = options.find((r) => r.id === value);

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
        {t('health.completes')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('health.completes')}: ${current ? describe(current) : t('health.completesNone')}`}
        onPress={(e) => setAnchor(anchorOf(e) ?? ({} as PopoverAnchor))}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 48,
          borderRadius: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderWidth: 1,
          borderColor: hex.border,
          backgroundColor: hex.inputBg,
        }}>
        <Ionicons name="checkmark-done-outline" size={20} color={hex.subtext} />
        <Text numberOfLines={2} style={{ marginLeft: 10, flex: 1, fontSize: 15, color: hex.text }}>
          {current ? describe(current) : t('health.completesNone')}
        </Text>
        <Ionicons name="chevron-down" size={18} color={hex.subtext} />
      </Pressable>
      <Text style={{ marginTop: 6, fontSize: 12, color: hex.subtext }}>
        {t('health.completesHint')}
      </Text>
      <SelectMenu
        visible={anchor !== null}
        onClose={() => setAnchor(null)}
        anchor={anchor}
        title={t('health.completes')}
        options={[
          {
            key: 'none',
            label: t('health.completesNone'),
            selected: value == null,
            onSelect: () => onChange(null),
          },
          ...options.map((record) => ({
            key: String(record.id),
            label: describe(record),
            selected: record.id === value,
            onSelect: () => onChange(record.id),
          })),
        ]}
      />
    </View>
  );
}
