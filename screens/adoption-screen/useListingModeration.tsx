import React, { useState } from 'react';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import { approveAdoptionListing, declineAdoptionListing } from '../../services/admin';
import { ApiError, getErrorMessage } from '../../services/http';
import type { AdoptionListingDto } from '../../services/adoption-listings';
import DeclineListingDialog from './components/DeclineListingDialog';
import { mustTakeDown } from './listingModeration';

type Decided = { id: number; kind: 'approved' | 'declined' | 'takenDown' };

/**
 * An admin's two decisions on an adoption listing, shared by the queue and the listing's admin
 * panel: Approve at once, Decline through `DeclineListingDialog`. One decision at a time
 * (`busyId`). When a request arrived while a needs-changes decline was on its way, the server
 * answers 400 `Error_AdoptionListingHasOpenRequests`: the dialog stays open with "Take down"
 * forced, and `onStale` reloads the row.
 */
export function useListingModeration({
  onDecided,
  onStale,
}: {
  onDecided: (decided: Decided) => void;
  onStale?: (id: number) => void;
}) {
  const { t } = useLocale();
  const { showError, showSuccess } = useToast();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [target, setTarget] = useState<AdoptionListingDto | null>(null);
  const [forceTakeDown, setForceTakeDown] = useState(false);

  const approve = async (listing: AdoptionListingDto) => {
    if (busyId !== null) return;
    setBusyId(listing.id);
    try {
      await approveAdoptionListing(listing.id);
      showSuccess(t('admin.listingApproved'));
      onDecided({ id: listing.id, kind: 'approved' });
    } catch (e) {
      showError(getErrorMessage(e, t('admin.approveListingFailed')));
    } finally {
      setBusyId(null);
    }
  };

  const openDecline = (listing: AdoptionListingDto) => {
    if (busyId !== null) return;
    setForceTakeDown(false);
    setTarget(listing);
  };

  const confirmDecline = async (reason: string, takeDown: boolean) => {
    if (!target) return;
    const id = target.id;
    setBusyId(id);
    try {
      await declineAdoptionListing(id, reason, takeDown);
      showSuccess(takeDown ? t('admin.listingTakenDown') : t('admin.listingDeclined'));
      setTarget(null);
      onDecided({ id, kind: takeDown ? 'takenDown' : 'declined' });
    } catch (e) {
      showError(getErrorMessage(e, t('admin.declineListingFailed')));
      if (e instanceof ApiError && e.hasCode('Error_AdoptionListingHasOpenRequests')) {
        setForceTakeDown(true);
        onStale?.(id);
      }
    } finally {
      setBusyId(null);
    }
  };

  const dialog = (
    <DeclineListingDialog
      visible={target !== null}
      mustTakeDown={forceTakeDown || (target ? mustTakeDown(target) : false)}
      submitting={target !== null && busyId === target.id}
      onClose={() => setTarget(null)}
      onConfirm={confirmDecline}
    />
  );

  return { busyId, approve, openDecline, dialog };
}
