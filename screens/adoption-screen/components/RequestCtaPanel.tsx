import React from 'react';
import { Text, View } from 'react-native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { parseDateOnly } from '../../../services/date-only';
import { formatShortDate } from '../../../i18n/dates';
import type { AdoptionListingDto } from '../../../services/adoption-listings';
import { isFosterListing, type RequestCta } from '../adoptionFormat';

type Props = {
  cta: RequestCta;
  listing: AdoptionListingDto;
  onRequest: () => void;
  onViewRequest: (requestId: number) => void;
};

/**
 * The listing page's call to action (frontend design §4.3): the button, or why there is none. A
 * disabled button carries its reason as the hint too.
 */
export default function RequestCtaPanel({ cta, listing, onRequest, onViewRequest }: Props) {
  const { t, tEnum } = useLocale();
  const { subtextColor, textColor } = useThemeColors();
  if (cta.kind === 'owner') return null;

  const params = {
    name: listing.name ?? listing.title,
    giver: listing.listedBy?.displayName ?? t('community.deletedMember'),
    status: cta.kind === 'viewRequest' ? tEnum('adoptionRequestStatus', cta.requestStatus, '') : '',
  };
  const reason = 'reason' in cta ? t(cta.reason, params) : null;
  // A foster listing asks for an offer of a temporary home (fostering.md §5.2).
  const askLabel = isFosterListing(listing)
    ? t('adoption.offerTemporaryHome')
    : t('adoption.requestAdoption');

  if (cta.kind === 'request') {
    const ready = cta.readyFrom ? parseDateOnly(cta.readyFrom) : null;
    return (
      <View>
        <Button text={askLabel} onPress={onRequest} />
        {ready ? (
          <Text className={`mt-2 text-center text-xs ${subtextColor}`}>
            {t('adoption.readyFromLine', { date: formatShortDate(ready) })}
          </Text>
        ) : null}
      </View>
    );
  }

  if (cta.kind === 'viewRequest') {
    return (
      <View>
        <Text className={`mb-2 text-sm ${textColor}`}>{reason}</Text>
        <Button
          text={cta.stay ? t('adoption.openTheStay') : t('adoption.viewMyRequest')}
          variant="outline"
          onPress={() => onViewRequest(cta.requestId)}
        />
      </View>
    );
  }

  return (
    <View>
      <Text className={`text-sm ${subtextColor}`}>{reason}</Text>
      {cta.kind === 'disabled' ? (
        <View className="mt-2">
          <Button
            text={askLabel}
            onPress={() => undefined}
            disabled
            accessibilityHint={reason ?? undefined}
          />
        </View>
      ) : null}
    </View>
  );
}
