import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import TwoColumn from '../../../components/shared/TwoColumn';
import ListState, { MessageState } from '../../../components/shared/ListState';
import DueBadge from '../../../components/health/DueBadge';
import AttachmentGallery from '../../../components/health/AttachmentGallery';
import { recordIcon } from '../../../components/health/recordIcon';
import { recordSubject } from '../../../components/health/recordSubject';
import { formatRecordDate, recordFacts } from '../../../components/health/recordFacts';
import { dueWhen } from '../../../components/health/dueWhen';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import { showAlert } from '../../../services/alert';
import { getErrorMessage } from '../../../services/http';
import {
  PetHealthDueState,
  deletePetHealthRecord,
  getPetHealthRecord,
  toRecordBody,
  toRecordInput,
  updatePetHealthRecord,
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

/** A full-width action in the page's flow (at least 44 px): primary filled, secondary outlined. */
function ActionButton({
  label,
  icon,
  onPress,
  href,
  variant = 'secondary',
  destructive,
  busy,
  disabled,
  first,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: (event?: any) => void;
  href?: string;
  variant?: 'primary' | 'secondary';
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** The first thing in its card: no gap above it, so the card's padding is even. */
  first?: boolean;
}) {
  const { hex } = useThemeColors();
  const primary = variant === 'primary';
  const color = primary ? '#ffffff' : destructive ? '#DC2626' : hex.text;
  return (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      {...(href ? { href } : {})}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ hovered }: any) => ({
        minHeight: 44,
        marginTop: first ? 0 : 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: primary ? 0 : 1,
        borderColor: destructive ? '#FCA5A5' : hex.border,
        backgroundColor: primary ? BRAND_GREEN : hovered ? hex.inputBg : hex.card,
        opacity: disabled ? 0.6 : 1,
      })}>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Ionicons name={icon} size={18} color={color} />
      )}
      <Text style={{ fontSize: 15, fontWeight: '600', color }}>{label}</Text>
    </Pressable>
  );
}

/**
 * One health record: what it was, everything written on it, and its due date if it has one
 * (backend `docs/community/health-records.md` §6.7). The owner edits or deletes it here, and an
 * open due item offers "Log the next one" (a new record that completes it) and "Remove the due
 * date".
 */
export default function PetHealthRecordDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const petId = Number(route.params?.petId);
  const recordId = Number(route.params?.recordId);
  const headStart: PetHealthRecordDto | undefined = route.params?.record;
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile } = useAuth();
  const { showError, showSuccess } = useToast();
  const [busy, setBusy] = useState<'delete' | 'removeDue' | null>(null);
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

  const confirmDelete = () => {
    if (!record) return;
    const message = record.attachments?.length
      ? t('health.deleteConfirmMsgFiles')
      : t('health.deleteConfirmMsg');
    showAlert(t('health.deleteConfirmTitle'), message, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('health.delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          try {
            await deletePetHealthRecord(record.id);
            showSuccess(t('health.deleted'));
            back();
          } catch (error) {
            showError(getErrorMessage(error, t('health.deleteFailed')));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  const confirmRemoveDue = () => {
    if (!record) return;
    showAlert(t('health.removeDueConfirmTitle'), t('health.removeDueConfirmMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('health.removeDue'),
        onPress: async () => {
          setBusy('removeDue');
          try {
            // An update sends the whole record (the API maps every field), with no due date.
            await updatePetHealthRecord(record.id, {
              ...toRecordBody(toRecordInput(record), null),
              nextDueOn: null,
            });
            showSuccess(t('health.removeDueDone'));
            resource.refresh();
          } catch (error) {
            showError(getErrorMessage(error, t('health.saveFailed')));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  const isOpenDue =
    !!record?.nextDueOn &&
    record.dueState !== PetHealthDueState.Done &&
    record.dueState !== PetHealthDueState.None;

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
        {isOpenDue ? (
          <View style={{ marginTop: 4 }}>
            <ActionButton
              variant="primary"
              icon="add-circle-outline"
              label={t('health.logNext')}
              {...linkTo(navigation, 'AddPetHealthRecord', {
                petId,
                type: record.type,
                followUpOf: record.id,
              })}
              disabled={busy !== null}
            />
            <ActionButton
              icon="close-circle-outline"
              label={t('health.removeDue')}
              onPress={confirmRemoveDue}
              busy={busy === 'removeDue'}
              disabled={busy !== null}
            />
          </View>
        ) : null}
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

  // The record's files (FE-H3): photos open large, PDFs open through a five-minute link (B23).
  const files =
    record && record.attachments && record.attachments.length > 0 ? (
      <Section title={t('health.attachmentsCount', { n: record.attachments.length })}>
        <AttachmentGallery recordId={record.id} attachments={record.attachments} />
      </Section>
    ) : null;

  const actions = record ? (
    <Section>
      <ActionButton
        first
        icon="create-outline"
        label={t('health.edit')}
        {...linkTo(navigation, 'EditPetHealthRecord', { petId, recordId: record.id, record })}
        disabled={busy !== null}
      />
      <ActionButton
        icon="trash-outline"
        label={t('health.delete')}
        destructive
        onPress={confirmDelete}
        busy={busy === 'delete'}
        disabled={busy !== null}
      />
    </Section>
  ) : null;
  const aside =
    due || actions || files ? (
      <>
        {due}
        {actions}
        {files}
      </>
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
            {isWebLayout ? (
              <TwoColumn aside={aside} asideWidth={360}>
                {main}
              </TwoColumn>
            ) : (
              <>
                {main}
                {files}
                {due}
                {actions}
              </>
            )}
          </ListState>
        </ScrollView>
      )}
    </ScreenLayout>
  );
}
