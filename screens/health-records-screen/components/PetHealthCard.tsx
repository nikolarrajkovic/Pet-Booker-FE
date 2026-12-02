import React from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import DueBadge from '../../../components/health/DueBadge';
import { recordSubject } from '../../../components/health/recordSubject';
import { formatRecordDate } from '../../../components/health/recordFacts';
import { speciesLabel } from '../../../services/pets';
import { resolveImageUrl } from '../../../services/service-providers';
import type { PetHealthOverviewPetDto } from '../../../services/pet-health-records';

type Props = {
  pet: PetHealthOverviewPetDto;
  href?: string;
  onPress: (event?: GestureResponderEvent) => void;
};

/**
 * One pet on the health home: what is due next, the last record, and the counts. The whole card is
 * a link to the pet's timeline and holds no button of its own.
 */
export default function PetHealthCard({ pet, href, onPress }: Props) {
  const { t, tPlural, tEnum } = useLocale();
  const { hex } = useThemeColors();
  const species = speciesLabel(tEnum, pet.petType ?? null, pet.petSpeciesDetail);
  const adopted = !!pet.adoptedAt;

  return (
    <Pressable
      {...({ href } as object)}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${t('health.title')}: ${pet.petName}`}
      style={({ hovered, pressed }: any) => ({
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: hovered ? BRAND_GREEN : hex.border,
        backgroundColor: hex.card,
        opacity: pressed ? 0.85 : 1,
        cursor: 'pointer',
      })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ServicePhoto
          uri={resolveImageUrl(pet.petPhotoUrl ?? undefined)}
          fit="cover"
          thumbWidth={240}
          style={{ width: 56, height: 56 }}
          radiusClass="rounded-xl"
        />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: hex.text }}>
            {pet.petName}
          </Text>
          {species ? (
            <Text numberOfLines={1} style={{ fontSize: 13, color: hex.subtext, marginTop: 1 }}>
              {species}
            </Text>
          ) : null}
          <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 2 }}>
            {pet.recordCount > 0
              ? tPlural(pet.recordCount, {
                  one: 'health.recordCountOne',
                  few: 'health.recordCountFew',
                  many: 'health.recordCount',
                })
              : t('health.noRecordsYet')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
      </View>

      {adopted ? (
        <Text style={{ marginTop: 10, fontSize: 13, color: hex.subtext }}>
          {t('health.adoptedShort', { date: formatRecordDate(pet.adoptedAt!.slice(0, 10)) })}
        </Text>
      ) : (
        <>
          {pet.nextDue?.nextDueOn ? (
            <View style={{ marginTop: 10 }}>
              <Text numberOfLines={2} style={{ fontSize: 13, color: hex.text }}>
                {t('health.next', {
                  subject: recordSubject(tEnum, pet.nextDue),
                  date: formatRecordDate(pet.nextDue.nextDueOn),
                })}
              </Text>
              <View style={{ marginTop: 4 }}>
                <DueBadge state={pet.nextDue.dueState} />
              </View>
            </View>
          ) : null}
          {pet.overdueCount > 0 || pet.dueSoonCount > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {pet.overdueCount > 0 ? (
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#B91C1C' }}>
                  {tPlural(pet.overdueCount, {
                    one: 'health.overdueCountOne',
                    few: 'health.overdueCountFew',
                    many: 'health.overdueCount',
                  })}
                </Text>
              ) : null}
              {pet.dueSoonCount > 0 ? (
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#B45309' }}>
                  {tPlural(pet.dueSoonCount, {
                    one: 'health.dueSoonCountOne',
                    few: 'health.dueSoonCountFew',
                    many: 'health.dueSoonCount',
                  })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </>
      )}

      {pet.lastRecord ? (
        <Text numberOfLines={2} style={{ marginTop: 8, fontSize: 13, color: hex.subtext }}>
          {t('health.last', {
            subject: recordSubject(tEnum, pet.lastRecord),
            date: formatRecordDate(pet.lastRecord.occurredOn),
          })}
        </Text>
      ) : null}
    </Pressable>
  );
}
