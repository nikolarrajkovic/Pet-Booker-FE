import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import type { TranslationKey } from '../../../i18n';
import { formatShortDate } from '../../../i18n/dates';
import {
  ADOPTION_REQUEST_LAPSE_DAYS,
  AdoptionListingStatus,
} from '../../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import { unansweredDays } from '../adoptionFormat';
import { animalName } from '../requestActions';

type Tone = 'danger' | 'info';
const TONES: Record<Tone, { bg: string; fg: string; icon: 'warning-outline' | 'time-outline' }> = {
  danger: { bg: '#FEE2E2', fg: '#991B1B', icon: 'warning-outline' },
  info: { bg: '#EFF6FF', fg: '#1E40AF', icon: 'time-outline' },
};

/** The counted banners: `key` is the many form, the one the tests and the testID name. */
const COUNTED: Partial<
  Record<TranslationKey, { one: TranslationKey; few: TranslationKey; many: TranslationKey }>
> = {
  'adoption.noAnswerYet': {
    one: 'adoption.noAnswerYetOne',
    few: 'adoption.noAnswerYetFew',
    many: 'adoption.noAnswerYet',
  },
  'adoption.noAnswerLapsed': {
    one: 'adoption.noAnswerLapsedOne',
    few: 'adoption.noAnswerLapsedFew',
    many: 'adoption.noAnswerLapsed',
  },
};

export type RequestBanner = {
  tone: Tone;
  key: TranslationKey;
  /** The days a counted banner names. */
  days?: number;
  /** The date `{date}` names, already formatted for display. */
  date?: string;
};

/**
 * The one banner a request shows, first match wins (frontend design §6.3.6, FE-A8); null when
 * none. `today` is "YYYY-MM-DD".
 */
export function requestBanner(request: AdoptionRequestDto, today: string): RequestBanner | null {
  const card = request.adoptionListing;
  if (card.takenDown) {
    return request.isForMyListing
      ? { tone: 'info', key: 'adoption.listingTakenDownLister' }
      : { tone: 'danger', key: 'adoption.listingRemovedSafety' };
  }
  if (request.closedByModerator)
    return { tone: 'danger', key: 'adoption.requestClosedByModerators' };
  if (
    request.isMine &&
    request.status === AdoptionRequestStatus.Pending &&
    card.status === AdoptionListingStatus.Reserved
  ) {
    // Since when the request has been paused, from the card's `reservedAt` (FE-A8).
    const since = card.reservedAt ? new Date(card.reservedAt) : null;
    return since && !Number.isNaN(since.getTime())
      ? { tone: 'info', key: 'adoption.reservedForOtherSince', date: formatShortDate(since) }
      : { tone: 'info', key: 'adoption.reservedForOther' };
  }
  // The member's own request, unanswered for a week; after 30 days it no longer counts toward
  // their open requests (BE-7), which the card says so they know they may ask elsewhere.
  const days = unansweredDays(request, today);
  if (days != null) {
    return {
      tone: 'info',
      key: days >= ADOPTION_REQUEST_LAPSE_DAYS ? 'adoption.noAnswerLapsed' : 'adoption.noAnswerYet',
      days,
    };
  }
  return null;
}

/**
 * What happened to a request that the request itself can't say: moderators took the listing down
 * or closed the request (a safety warning: adoption is free), the animal is reserved for someone
 * else while this request waits, or the member's request has had no answer for a week.
 */
export default function RequestBanners({
  request,
  today,
  onReport,
}: {
  request: AdoptionRequestDto;
  /** "YYYY-MM-DD". */
  today: string;
  /** The safety banners offer "Report" (the request) when given. */
  onReport?: () => void;
}) {
  const { t, tPlural } = useLocale();
  const banner = requestBanner(request, today);
  if (!banner) return null;
  const tone = TONES[banner.tone];
  const params = {
    name: animalName(request.adoptionListing, t('adoption.thisAnimal')),
    ...(banner.date ? { date: banner.date } : {}),
  };
  const counted = COUNTED[banner.key];
  const text =
    counted && banner.days != null ? tPlural(banner.days, counted, params) : t(banner.key, params);
  return (
    <View
      accessibilityLiveRegion="polite"
      testID={`request-banner-${banner.key.split('.')[1]}`}
      style={{ flexDirection: 'row', padding: 12, borderRadius: 12, backgroundColor: tone.bg }}>
      <Ionicons name={tone.icon} size={18} color={tone.fg} />
      <View style={{ flex: 1, marginLeft: 8 }}>
        <Text style={{ fontSize: 13, color: tone.fg }}>{text}</Text>
        {onReport && banner.tone === 'danger' ? (
          <Pressable
            accessibilityRole="button"
            onPress={onReport}
            style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: tone.fg }}>
              {t('adoption.report')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
