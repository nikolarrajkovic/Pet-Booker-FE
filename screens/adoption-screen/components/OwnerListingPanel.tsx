import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { linkTo } from '../../../navigation/links';
import { showAlert } from '../../../services/alert';
import { parseDateOnly } from '../../../services/date-only';
import { getErrorMessage } from '../../../services/http';
import { ApprovalStatus } from '../../../services/service-providers';
import {
  AdoptionListingStatus,
  confirmAdoptionListing,
  deleteAdoptionListing,
  withdrawAdoptionListing,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  completeAdoptionRequest,
} from '../../../services/adoption-requests';
import { confirmByDate, confirmDue, isFosterListing, isStale, readyDate } from '../adoptionFormat';

type Tone = 'info' | 'warn' | 'success' | 'muted';
const TONES: Record<Tone, { bg: string; fg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  info: { bg: '#EFF6FF', fg: '#1E40AF', icon: 'time-outline' },
  warn: { bg: '#FEF3C7', fg: '#92400E', icon: 'alert-circle-outline' },
  success: { bg: '#ECFDF5', fg: '#065F46', icon: 'checkmark-circle-outline' },
  muted: { bg: '#F3F4F6', fg: '#374151', icon: 'archive-outline' },
};

const showDate = (value: string | null | undefined) => {
  const date = parseDateOnly(value?.slice(0, 10));
  return date ? formatShortDate(date) : '';
};

const showInstant = (value: string | null | undefined) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? formatShortDate(date) : '';
};

/** The banner the lister sees above their own listing: its review and adoption state. */
export function ownerBanner(
  t: ReturnType<typeof useLocale>['t'],
  listing: AdoptionListingDto,
  today: string
): { tone: Tone; text: string } {
  const name = listing.name || listing.title;
  // The banner ends the sentence itself, so a reason's own full stop would double it.
  const reason = (listing.declineReason ?? '').trim().replace(/[.\s]+$/, '');
  if (listing.takenDown) return { tone: 'warn', text: t('adoption.bannerTakenDown', { reason }) };
  if (listing.status === AdoptionListingStatus.Adopted) {
    return {
      tone: 'success',
      text: t('adoption.bannerAdopted', { name, date: showDate(listing.closedAt) }),
    };
  }
  if (listing.status === AdoptionListingStatus.Withdrawn) {
    return { tone: 'muted', text: t('adoption.bannerWithdrawn') };
  }
  if (listing.approvalStatus === ApprovalStatus.Declined) {
    return { tone: 'warn', text: t('adoption.bannerDeclined', { reason }) };
  }
  if (listing.approvalStatus === ApprovalStatus.Pending) {
    return { tone: 'info', text: t('adoption.bannerPending') };
  }
  const foster = isFosterListing(listing);
  // Fostering (FE-FO1): the animal is in a temporary home until the stay's end date.
  if (listing.status === AdoptionListingStatus.Fostered) {
    const carer = listing.acceptedRequest?.requester?.displayName ?? t('community.deletedMember');
    const date = showDate(listing.stayUntil);
    return {
      tone: 'info',
      text: date
        ? t('adoption.bannerFostered', { name, carer, date })
        : t('adoption.bannerFosteredNoDate', { name, carer }),
    };
  }
  if (listing.status === AdoptionListingStatus.Reserved) {
    return {
      tone: 'info',
      text: t(foster ? 'adoption.bannerReservedFoster' : 'adoption.bannerReserved', {
        requester: listing.acceptedRequest?.requester?.displayName ?? '',
      }),
    };
  }
  // Unconfirmed for 45 days: off the public list until the lister confirms it (BE-7).
  if (isStale(listing, today)) return { tone: 'warn', text: t('adoption.bannerStale') };
  return {
    tone: 'success',
    text: t(foster ? 'adoption.bannerLiveFoster' : 'adoption.bannerLive', { name }),
  };
}

/**
 * The line under a live listing's banner (FE-A8): when the lister last confirmed it, or, once
 * "Still available?" is due, the date by which it leaves the list unless they do. Null where
 * freshness doesn't apply, and on a stale listing, whose banner already says it.
 */
export function freshnessLine(
  t: ReturnType<typeof useLocale>['t'],
  listing: AdoptionListingDto,
  today: string
): string | null {
  if (isStale(listing, today)) return null;
  const by = confirmByDate(listing, today);
  if (!by) return null;
  const name = listing.name || listing.title;
  return confirmDue(listing, today)
    ? t('adoption.confirmBy', { name, date: formatShortDate(by) })
    : t('adoption.confirmedOn', { date: showInstant(listing.lastConfirmedAt) });
}

/**
 * The lister's panel on their own listing (backend `docs/community/adoption-frontend.md` §4.1,
 * §4.2): where it stands, and Edit, See requests, Mark as adopted, Withdraw, Delete and List
 * again, each offered only where the API would take it. On a foster listing (FE-FO1) "Mark as
 * adopted" is the move-in, and while the animal is in a temporary home the panel opens the stay and
 * offers no Withdraw or Delete (the server refuses both during a stay).
 */
export default function OwnerListingPanel({
  listing,
  today,
  onChanged,
  onDeleted,
}: {
  listing: AdoptionListingDto;
  today: string;
  onChanged: (listing?: AdoptionListingDto) => void;
  onDeleted: () => void;
}) {
  const navigation = useNavigation<any>();
  const { t } = useLocale();
  const { showError, showSuccess } = useToast();
  const { subtextColor, linkText } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const banner = ownerBanner(t, listing, today);
  const tone = TONES[banner.tone];
  const name = listing.name || listing.title;
  const freshness = freshnessLine(t, listing, today);
  // "Still available" is offered once it is asked for: at 30 days, and on a stale listing first
  // of all. The server takes it at any time; earlier it would only be a button without a reason.
  const askConfirm = listing.isMine && (confirmDue(listing, today) || isStale(listing, today));

  const closed =
    listing.takenDown ||
    listing.status === AdoptionListingStatus.Adopted ||
    listing.status === AdoptionListingStatus.Withdrawn;
  const open = !closed;
  const foster = isFosterListing(listing);
  const fostered = listing.status === AdoptionListingStatus.Fostered;
  const accepted =
    listing.acceptedRequest?.status === AdoptionRequestStatus.Accepted
      ? listing.acceptedRequest
      : null;
  const stay = fostered ? listing.acceptedRequest : null;
  const ready = readyDate(listing);
  const notReadyYet = !!ready && ready > today;
  const requests = listing.openRequestCount ?? 0;
  const canDelete =
    listing.status !== AdoptionListingStatus.Adopted &&
    !fostered &&
    !listing.takenDown &&
    requests === 0;

  const run = async (action: () => Promise<unknown>, done: string, after?: () => void) => {
    setBusy(true);
    try {
      const result = await action();
      showSuccess(done);
      if (after) after();
      else onChanged((result as AdoptionListingDto | undefined) ?? undefined);
    } catch (error) {
      showError(getErrorMessage(error, t('adoption.actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  const confirm = (title: string, message: string, label: string, onYes: () => void) =>
    showAlert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: onYes },
    ]);

  // On a foster listing completing the accepted request is the move-in: the stay starts.
  const markAdopted = () =>
    accepted &&
    confirm(
      t(foster ? 'adoption.markMovedInTitle' : 'adoption.markAdoptedTitle'),
      t(foster ? 'adoption.markMovedInMsg' : 'adoption.markAdoptedMsg', {
        name,
        requester: accepted.requester?.displayName ?? '',
        n: listing.fosterWeeks ?? 0,
      }),
      t(foster ? 'adoption.markMovedIn' : 'adoption.markAdopted'),
      () =>
        run(
          () => completeAdoptionRequest(accepted.id),
          t(foster ? 'adoption.movedInToast' : 'adoption.completedToast'),
          () => navigation.replace('AdoptionRequestDetail', { requestId: accepted.id })
        )
    );
  const withdraw = () =>
    confirm(
      t('adoption.withdrawListingTitle'),
      t('adoption.withdrawListingMsg', { name }),
      t('adoption.withdrawListing'),
      () => run(() => withdrawAdoptionListing(listing.id), t('adoption.withdrawnToast'))
    );
  const stillAvailable = () =>
    run(() => confirmAdoptionListing(listing.id), t('adoption.stillAvailableDone', { name }));
  const remove = () =>
    confirm(
      t('adoption.deleteListingTitle'),
      t('adoption.deleteListingMsg'),
      t('adoption.deleteListing'),
      () => run(() => deleteAdoptionListing(listing.id), t('adoption.deletedToast'), onDeleted)
    );

  return (
    <View style={{ gap: 10 }} testID="owner-listing-panel">
      <View
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', padding: 12, borderRadius: 12, backgroundColor: tone.bg }}>
        <Ionicons name={tone.icon} size={18} color={tone.fg} />
        <Text style={{ flex: 1, marginLeft: 8, fontSize: 13, color: tone.fg }}>{banner.text}</Text>
      </View>
      {freshness ? (
        <Text testID="owner-listing-freshness" className={`text-xs ${subtextColor}`}>
          {freshness}
        </Text>
      ) : null}

      {askConfirm ? (
        <Button text={t('adoption.stillAvailable')} disabled={busy} onPress={stillAvailable} />
      ) : null}

      {open ? (
        <Button
          text={t('adoption.edit')}
          variant="outline"
          disabled={busy}
          {...linkTo(navigation, 'EditAdoptionListing', { listingId: listing.id, listing })}
        />
      ) : null}
      {open && requests > 0 ? (
        <Button
          text={t(foster ? 'adoption.seeOffers' : 'adoption.seeRequests', { n: requests })}
          variant="outline"
          disabled={busy}
          {...linkTo(navigation, 'MyAdoptions', { tab: 'received', listingId: listing.id })}
        />
      ) : null}
      {stay ? (
        <Button
          text={t('adoption.openTheStay')}
          disabled={busy}
          {...linkTo(navigation, 'AdoptionRequestDetail', { requestId: stay.id })}
        />
      ) : null}
      {open && accepted ? (
        <View>
          <Button
            text={t(foster ? 'adoption.markMovedIn' : 'adoption.markAdopted')}
            disabled={busy || notReadyYet}
            onPress={markAdopted}
          />
          {notReadyYet ? (
            <Text className={`mt-1 text-xs ${subtextColor}`}>
              {t('adoption.completeBlockedNotReady', { name, date: showDate(ready) })}
            </Text>
          ) : null}
          <Text
            accessibilityRole="link"
            {...linkTo(navigation, 'AdoptionRequestDetail', { requestId: accepted.id })}
            className={`mt-2 text-sm font-semibold ${linkText}`}>
            {t(foster ? 'adoption.openAcceptedOffer' : 'adoption.openAcceptedRequest')}
          </Text>
        </View>
      ) : null}
      {open && !fostered ? (
        <Button
          text={t('adoption.withdrawListing')}
          variant="ghost"
          disabled={busy}
          onPress={withdraw}
        />
      ) : null}
      {canDelete ? (
        <Button
          text={t('adoption.deleteListing')}
          variant="ghost"
          disabled={busy}
          onPress={remove}
        />
      ) : null}
      {closed ? (
        <Button
          text={t('adoption.listAgain')}
          disabled={busy}
          {...linkTo(navigation, 'CreateAdoptionListing', { fromListingId: listing.id })}
        />
      ) : null}
    </View>
  );
}
