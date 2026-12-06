import React from 'react';
import { Text, View } from 'react-native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { ApprovalStatus } from '../../../services/service-providers';
import type { AdoptionListingDto } from '../../../services/adoption-listings';
import { canApprove, canDecline } from '../listingModeration';
import { useListingModeration } from '../useListingModeration';
import ModerationFlagChips from './ModerationFlagChips';

const STATUS_KEY = {
  [ApprovalStatus.Pending]: 'admin.statusPending',
  [ApprovalStatus.Approved]: 'admin.statusApproved',
  [ApprovalStatus.Declined]: 'admin.statusDeclined',
} as const;

/**
 * An admin's panel on someone else's listing (backend `docs/community/adoption-frontend.md`
 * §6.3.2): its review state, the scanner's flags, whether an admin created it for the member,
 * and Approve / Decline with the queue's calls. A taken-down listing shows the date and nothing
 * to do.
 */
export default function AdminListingPanel({
  listing,
  onChanged,
}: {
  listing: AdoptionListingDto;
  onChanged: () => void;
}) {
  const { t } = useLocale();
  const { textColor, subtextColor } = useThemeColors();
  const moderation = useListingModeration({ onDecided: onChanged, onStale: onChanged });
  const busy = moderation.busyId !== null;
  const takenDownOn = listing.takenDownAt ? new Date(listing.takenDownAt) : null;

  return (
    <View style={{ gap: 10 }} testID="admin-listing-panel">
      <Text
        accessibilityRole="header"
        className={`text-xs font-semibold uppercase ${subtextColor}`}>
        {t('admin.adminListingPanel')}
      </Text>
      <Text className={`text-sm font-semibold ${textColor}`}>
        {t(STATUS_KEY[listing.approvalStatus as keyof typeof STATUS_KEY] ?? 'admin.statusPending')}
      </Text>
      {listing.declineReason ? (
        <Text className="text-sm" style={{ color: '#B91C1C' }}>
          {t('admin.declineReason')}: {listing.declineReason}
        </Text>
      ) : null}
      <ModerationFlagChips flags={listing.moderationFlags} />
      {listing.createdByAdminUserId ? (
        <Text className={`text-sm ${subtextColor}`}>{t('admin.createdByAdmin')}</Text>
      ) : null}

      {listing.takenDown ? (
        <Text className={`text-sm font-semibold ${textColor}`}>
          {t('admin.takenDownOn', { date: takenDownOn ? formatShortDate(takenDownOn) : '' })}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canApprove(listing) ? (
            <View style={{ flex: 1 }}>
              <Button
                text={t('admin.approve')}
                disabled={busy}
                onPress={() => moderation.approve(listing)}
              />
            </View>
          ) : null}
          {canDecline(listing) ? (
            <View style={{ flex: 1 }}>
              <Button
                text={t('admin.decline')}
                variant="outline"
                disabled={busy}
                onPress={() => moderation.openDecline(listing)}
              />
            </View>
          ) : null}
        </View>
      )}
      {moderation.dialog}
    </View>
  );
}
