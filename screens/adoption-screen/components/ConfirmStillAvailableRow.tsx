import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import {
  confirmAdoptionListing,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import { getErrorMessage } from '../../../services/http';

/**
 * The row under a My-listings card whose "Still available?" is due (backend
 * `docs/community/adoption-frontend.md` §6.3.5, FE-A8): one press confirms the listing, which stays
 * in (or comes back to) the public list, and the card takes the listing the server returns.
 */
export default function ConfirmStillAvailableRow({
  listing,
  onConfirmed,
}: {
  listing: AdoptionListingDto;
  onConfirmed: (listing: AdoptionListingDto) => void;
}) {
  const { t } = useLocale();
  const { showError, showSuccess } = useToast();
  const { textColor, cardBg, borderColor } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const name = listing.name || listing.title;

  const confirm = async () => {
    setBusy(true);
    try {
      const updated = await confirmAdoptionListing(listing.id);
      showSuccess(t('adoption.stillAvailableDone', { name }));
      onConfirmed(updated);
    } catch (error) {
      showError(getErrorMessage(error, t('adoption.actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      testID={`confirm-still-available-${listing.id}`}
      className={`flex-row items-center rounded-2xl border px-3 py-2 ${cardBg} ${borderColor}`}
      style={{ gap: 12 }}>
      <Text className={`flex-1 text-sm ${textColor}`}>{t('adoption.stillLooking')}</Text>
      <Button text={t('adoption.stillAvailable')} disabled={busy} onPress={confirm} />
    </View>
  );
}
