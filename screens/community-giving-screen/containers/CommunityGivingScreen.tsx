import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import ListState, { MessageState } from '../../../components/shared/ListState';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { formatMoney } from '../../../services/currency';
import { parseDateOnly } from '../../../services/date-only';
import type { CommunityGivingPublicEntry } from '../../../services/community-giving';
import { formatPercent, GIFTS_COUNT } from '../givingFormat';
import { useCommunityGiving } from '../useCommunityGiving';

const showDay = (day: string | null | undefined) => {
  const date = parseDateOnly(day);
  return date ? formatShortDate(date) : '';
};

/**
 * "PetBooker gives back" (`/community/giving`, guests too; FE-G1, backend
 * `docs/community/fostering.md` §4): the pledge, what was given in all and per purpose, and the
 * newest gifts, each with who received it, when, how much and for what. While the server doesn't
 * show the pledge the page says there is nothing yet: the app never states a pledge the owner
 * hasn't made.
 */
export default function CommunityGivingScreen() {
  const { goUp } = useAppNavigation();
  const { t, tEnum, tPlural } = useLocale();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { hex, bgColor } = useThemeColors();
  const { data, pledge, isLoading, error } = useCommunityGiving();

  const section = (title: string) => (
    <Text
      style={{ color: hex.text, fontSize: 16, fontWeight: '700', marginTop: 24, marginBottom: 10 }}>
      {title}
    </Text>
  );

  const entryRow = (entry: CommunityGivingPublicEntry, currency: string) => (
    <View
      key={entry.id}
      testID={`giving-entry-${entry.id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: 12,
        borderTopWidth: 1,
        borderColor: hex.border,
        gap: 12,
      }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: hex.text, fontSize: 14, fontWeight: '600' }}>
          {entry.organisationName}
        </Text>
        <Text style={{ color: hex.subtext, fontSize: 12, marginTop: 2 }}>
          {[showDay(entry.givenOn), tEnum('communityGivingPurpose', entry.purpose, '')]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {entry.note ? (
          <Text style={{ color: hex.text, fontSize: 13, marginTop: 4 }}>{entry.note}</Text>
        ) : null}
      </View>
      <Text style={{ color: hex.text, fontSize: 14, fontWeight: '700' }}>
        {formatMoney(entry.amount, currency)}
      </Text>
    </View>
  );

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('Community')}
      headerTitle={t('giving.title')}
      contentBg={bgColor}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingBottom: 32,
          paddingHorizontal: isWebLayout ? gutter.value : 0,
        }}>
        <ListState
          isLoading={isLoading && !data}
          error={error && !data ? t('giving.loadFailed') : null}
          isEmpty={false}>
          {!pledge ? (
            <MessageState icon="gift-outline" message={t('giving.unavailable')} />
          ) : (
            <FormCard>
              <View className={`${isWebLayout ? '' : gutter.px} py-6`} testID="giving-page">
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <Ionicons name="gift-outline" size={28} color={BRAND_GREEN} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: hex.text, fontSize: 15, lineHeight: 22 }}>
                      {t('giving.pledge', { percent: formatPercent(pledge.percentOfRevenue) })}
                      {pledge.since ? ` ${t('giving.since', { date: showDay(pledge.since) })}` : ''}
                    </Text>
                    <Text style={{ color: hex.subtext, fontSize: 13, marginTop: 6 }}>
                      {t('giving.noMoney')} {t('giving.proof')}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    marginTop: 20,
                    padding: 16,
                    borderRadius: 14,
                    backgroundColor: hex.card,
                    borderWidth: 1,
                    borderColor: hex.border,
                  }}>
                  <Text style={{ color: hex.subtext, fontSize: 13 }}>{t('giving.totalGiven')}</Text>
                  <Text
                    testID="giving-total"
                    style={{ color: hex.text, fontSize: 28, fontWeight: '800', marginTop: 2 }}>
                    {formatMoney(pledge.totalGiven, pledge.currency)}
                  </Text>
                  <Text style={{ color: hex.subtext, fontSize: 13, marginTop: 2 }}>
                    {tPlural(pledge.entryCount, GIFTS_COUNT)}
                  </Text>
                </View>

                {pledge.byPurpose.length > 0 ? (
                  <>
                    {section(t('giving.byPurpose'))}
                    {pledge.byPurpose.map((row) => (
                      <View
                        key={row.purpose}
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          paddingVertical: 6,
                        }}>
                        <Text style={{ color: hex.text, fontSize: 14 }}>
                          {tEnum('communityGivingPurpose', row.purpose, '')}
                        </Text>
                        <Text style={{ color: hex.text, fontSize: 14, fontWeight: '600' }}>
                          {formatMoney(row.total, pledge.currency)}
                        </Text>
                      </View>
                    ))}
                  </>
                ) : null}

                {section(t('giving.latest'))}
                {pledge.latest.length > 0 ? (
                  pledge.latest.map((entry) => entryRow(entry, pledge.currency))
                ) : (
                  <Text style={{ color: hex.subtext, fontSize: 13 }}>{t('giving.noEntries')}</Text>
                )}
              </View>
            </FormCard>
          )}
        </ListState>
      </ScrollView>
    </ScreenLayout>
  );
}
