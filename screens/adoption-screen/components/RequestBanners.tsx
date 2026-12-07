import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import type { TranslationKey } from '../../../i18n';
import { AdoptionListingStatus } from '../../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import { animalName } from '../requestActions';

type Tone = 'danger' | 'info';
const TONES: Record<Tone, { bg: string; fg: string; icon: 'warning-outline' | 'time-outline' }> = {
  danger: { bg: '#FEE2E2', fg: '#991B1B', icon: 'warning-outline' },
  info: { bg: '#EFF6FF', fg: '#1E40AF', icon: 'time-outline' },
};

/** The one banner a request shows, first match wins (frontend design §6.3.6); null when none. */
export function requestBanner(
  request: AdoptionRequestDto
): { tone: Tone; key: TranslationKey } | null {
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
    return { tone: 'info', key: 'adoption.reservedForOther' };
  }
  return null;
}

/**
 * What happened to a request that the request itself can't say: moderators took the listing down
 * or closed the request (a safety warning: adoption is free), or the animal is reserved for
 * someone else while this request waits. Report from a banner comes with FE-A7.
 */
export default function RequestBanners({
  request,
  onReport,
}: {
  request: AdoptionRequestDto;
  /** The safety banners offer "Report" (the request) when given. */
  onReport?: () => void;
}) {
  const { t } = useLocale();
  const banner = requestBanner(request);
  if (!banner) return null;
  const tone = TONES[banner.tone];
  return (
    <View
      accessibilityLiveRegion="polite"
      testID={`request-banner-${banner.key.split('.')[1]}`}
      style={{ flexDirection: 'row', padding: 12, borderRadius: 12, backgroundColor: tone.bg }}>
      <Ionicons name={tone.icon} size={18} color={tone.fg} />
      <View style={{ flex: 1, marginLeft: 8 }}>
        <Text style={{ fontSize: 13, color: tone.fg }}>
          {t(banner.key, { name: animalName(request.adoptionListing, t('adoption.thisAnimal')) })}
        </Text>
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
