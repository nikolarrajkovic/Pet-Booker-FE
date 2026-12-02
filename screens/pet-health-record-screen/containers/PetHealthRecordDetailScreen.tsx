import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import TwoColumn from '../../../components/shared/TwoColumn';
import ListState, { MessageState } from '../../../components/shared/ListState';
import DueBadge from '../../../components/health/DueBadge';
import { recordIcon } from '../../../components/health/recordIcon';
import { recordSubject } from '../../../components/health/recordSubject';
import { formatRecordDate, recordFacts } from '../../../components/health/recordFacts';
import { dueWhen } from '../../../components/health/dueWhen';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import {
  PetHealthDueState,
  getPetHealthRecord,
  type PetHealthRecordDto,
} from '../../../services/pet-health-records';
import { useHealthOverview } from '../../health-records-screen/useHealthOverview';

/** A card section with a heading, the way the detail page groups what it shows. */
function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  const { hex } = useThemeColors();
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: hex.border,
        backgroundColor: hex.card,
        marginBottom: 12,
      }}>
      {title ? (
        <Text style={{ fontSize: 13, fontWeight: '700', color: hex.subtext, marginBottom: 8 }}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/**
 * One health record: what it was, everything written on it, and its due date if it has one
 * (backend `docs/community/health-records.md` §6.7). Read-only until the record form lands
 * (FE-H2: edit, delete, log the next one, remove the due date).
 */
export default function PetHealthRecordDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const petId = Number(route.params?.petId);
  const recordId = Number(route.params?.recordId);
  const headStart: PetHealthRecordDto | undefined = route.params?.record;
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile } = useAuth();
  const { t, tPlural, tEnum } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();

  const resource = useResource<PetHealthRecordDto>(
    ['pet-health-records', recordId],
    () => getPetHealthRecord(recordId),
    {
      enabled: !isProviderProfile && Number.isFinite(recordId),
      errorFallback: t('health.detailLoadFailed'),
    }
  );
  const record = resource.data ?? headStart;
  const overview = useHealthOverview(!!record?.nextDueOn);
  const earlier = useResource<PetHealthRecordDto>(
    ['pet-health-records', record?.followUpOfRecordId ?? 0],
    () => getPetHealthRecord(record!.followUpOfRecordId!),
    { enabled: !!record?.followUpOfRecordId }
  );

  const back = () => leaveTo('PetHealth', { petId });

  const main = record ? (
    <>
      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDarkMode ? '#243447' : '#E6FAF0',
            }}>
            <Ionicons name={recordIcon(record.type)} size={20} color={BRAND_GREEN} />
          </View>
          <Text style={{ marginLeft: 10, fontSize: 13, fontWeight: '600', color: hex.subtext }}>
            {tEnum('petHealthRecordType', record.type, '')}
          </Text>
        </View>
        <Text style={{ marginTop: 10, fontSize: 20, fontWeight: '700', color: hex.text }}>
          {recordSubject(tEnum, record)}
        </Text>
        <Text style={{ marginTop: 2, fontSize: 14, color: hex.subtext }}>
          {[record.petName, formatRecordDate(record.occurredOn)].filter(Boolean).join(' · ')}
        </Text>
        {record.followUpOfRecordId && earlier.data ? (
          <Pressable
            {...linkTo(navigation, 'PetHealthRecordDetail', {
              petId,
              recordId: earlier.data.id,
              record: earlier.data,
            })}
            accessibilityRole="link"
            style={{ marginTop: 8, alignSelf: 'flex-start' }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: BRAND_GREEN }}>
              {t('health.followUpOf', {
                subject: recordSubject(tEnum, earlier.data),
                date: formatRecordDate(earlier.data.occurredOn),
              })}
            </Text>
          </Pressable>
        ) : null}
      </Section>

      {recordFacts(record).length > 0 ? (
        <Section>
          {recordFacts(record).map((fact) => (
            <View key={fact.key} style={{ marginBottom: 10 }}>
              <Text style={{ fontSize: 12, color: hex.subtext }}>{t(fact.labelKey)}</Text>
              <Text style={{ fontSize: 15, color: hex.text, marginTop: 2 }}>{fact.value}</Text>
            </View>
          ))}
        </Section>
      ) : null}
    </>
  ) : null;

  const due =
    record?.nextDueOn && record.dueState !== PetHealthDueState.None ? (
      <Section title={t('health.nextDueOn')}>
        <DueBadge state={record.dueState} />
        <Text style={{ marginTop: 6, fontSize: 15, color: hex.text }}>
          {t('health.dueOn', { date: formatRecordDate(record.nextDueOn) })}
          {overview.data && record.dueState !== PetHealthDueState.Done
            ? ` · ${dueWhen(t, tPlural, record.nextDueOn, overview.data.today)}`
            : ''}
        </Text>
        {record.dueState === PetHealthDueState.Done && record.followedUpByRecordId ? (
          <Pressable
            {...linkTo(navigation, 'PetHealthRecordDetail', {
              petId,
              recordId: record.followedUpByRecordId,
            })}
            accessibilityRole="link"
            style={{ marginTop: 8, alignSelf: 'flex-start' }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: BRAND_GREEN }}>
              {t('health.followedUpBy')}
            </Text>
          </Pressable>
        ) : null}
      </Section>
    ) : null;

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={t('health.detailTitle')}>
      {isProviderProfile ? (
        <MessageState icon="lock-closed-outline" message={t('health.businessLogin')} />
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingTop: 16,
            paddingBottom: 32,
            paddingHorizontal: gutter.value,
          }}>
          <ListState
            isLoading={!record && resource.isLoading}
            error={record ? null : resource.error}>
            {isWebLayout && due ? (
              <TwoColumn aside={due} asideWidth={360}>
                {main}
              </TwoColumn>
            ) : (
              <>
                {main}
                {due}
              </>
            )}
          </ListState>
        </ScrollView>
      )}
    </ScreenLayout>
  );
}
