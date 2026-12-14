import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Button from '../../../components/shared/Button';
import ContentActionsMenu, {
  type ContentAction,
} from '../../../components/community/ContentActionsMenu';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { linkTo } from '../../../navigation/links';
import { ADOPTION_FOSTER_ENDING_SOON_DAYS } from '../../../services/adoption-listings';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';
import { parseDateOnly } from '../../../services/date-only';
import { stayRole, stayTiming } from '../fosterStay';
import { animalName, canOpenListing } from '../requestActions';
import BadgePill from './BadgePill';
import RequestListingSummary from './RequestListingSummary';

type Props = {
  request: AdoptionRequestDto;
  today: string;
  /** Report and Block, in the card's corner. */
  contentActions?: ContentAction[];
};

const showDate = (value: string | null | undefined) => {
  const date = parseDateOnly(value?.slice(0, 10));
  return date ? formatShortDate(date) : '';
};

/**
 * One stay in progress in My adoptions → Fostering (backend `docs/community/fostering.md` §5.2,
 * FE-FO2): the animal, the other side of the stay, "until {date}" with the days left (or "ended on
 * {date}, not closed yet"), and the carer's "can't continue" when they said it. Opens the stay.
 */
export default function FosterStayCard({ request, today, contentActions = [] }: Props) {
  const navigation = useNavigation<any>();
  const { t, tPlural } = useLocale();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const stay = request.stay;
  if (!stay) return null;

  const role = stayRole(request);
  const names = {
    name: animalName(request.adoptionListing, t('adoption.thisAnimal')),
    carer: request.requester?.displayName ?? t('community.deletedMember'),
    lister: request.adoptionListing.listedBy?.displayName ?? t('community.deletedMember'),
  };
  const timing = stayTiming(stay.until, today);
  const timingText = !timing
    ? null
    : timing.kind === 'endsToday'
      ? t('adoption.stayEndsToday')
      : timing.kind === 'endsIn'
        ? tPlural(timing.days, {
            one: 'adoption.stayEndsInOne',
            few: 'adoption.stayEndsInFew',
            many: 'adoption.stayEndsIn',
          })
        : t('adoption.stayOverdue', { date: showDate(stay.until) });
  const soon =
    timing && (timing.kind !== 'endsIn' || timing.days <= ADOPTION_FOSTER_ENDING_SOON_DAYS);

  return (
    <View
      testID={`foster-stay-card-${request.id}`}
      className={`mb-3 rounded-2xl border p-4 ${cardBg} ${borderColor}`}
      style={{ gap: 10 }}>
      {contentActions.length > 0 ? (
        <View style={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}>
          <ContentActionsMenu actions={contentActions} />
        </View>
      ) : null}
      <View style={{ paddingRight: 40 }}>
        <RequestListingSummary
          card={request.adoptionListing}
          asRequester={request.isMine}
          link={
            canOpenListing(request)
              ? linkTo(navigation, 'AdoptionListingDetail', {
                  listingId: request.adoptionListingId,
                })
              : undefined
          }
        />
        <Text className={`mt-2 text-sm ${subtextColor}`} numberOfLines={1}>
          {role === 'lister'
            ? t('adoption.stayCarerLine', names)
            : role === 'carer'
              ? t('adoption.stayListerLine', names)
              : `${t('adoption.stayListerLine', names)} · ${t('adoption.stayCarerLine', names)}`}
        </Text>
      </View>

      <View className="flex-row flex-wrap items-center" style={{ gap: 6 }}>
        <BadgePill tone="green" label={t('adoption.stayInProgressBadge')} />
        {stay.carerCannotContinueAt ? (
          <BadgePill
            tone="amber"
            label={
              role === 'carer'
                ? t('adoption.stayYouToldBadge')
                : t('adoption.stayCannotContinueBadge')
            }
          />
        ) : null}
      </View>

      <View>
        <Text className={`text-sm font-medium ${textColor}`}>
          {t('adoption.stayUntilLine', { date: showDate(stay.until) })}
        </Text>
        {timingText ? (
          <Text
            testID="stay-timing"
            className="text-xs"
            style={{
              marginTop: 2,
              color: timing?.kind === 'overdue' ? '#B45309' : undefined,
              fontWeight: soon ? '600' : '400',
            }}>
            <Text className={timing?.kind === 'overdue' ? '' : subtextColor}>{timingText}</Text>
          </Text>
        ) : null}
      </View>

      <Button
        text={t('adoption.openTheStay')}
        variant="ghost"
        {...linkTo(navigation, 'AdoptionRequestDetail', { requestId: request.id, request })}
      />
    </View>
  );
}
