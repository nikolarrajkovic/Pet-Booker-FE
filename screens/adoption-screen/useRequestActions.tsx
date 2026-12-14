import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import { useResource } from '../../hooks/useResource';
import { showAlert } from '../../services/alert';
import { ApiError, getErrorMessage } from '../../services/http';
import { getUser } from '../../services/users';
import {
  acceptAdoptionRequest,
  completeAdoptionRequest,
  declineAdoptionRequest,
  releaseAdoptionRequest,
  withdrawAdoptionRequest,
  type AdoptionRequestDto,
} from '../../services/adoption-requests';
import AcceptRequestDialog from './components/AcceptRequestDialog';
import OptionalReasonDialog from './components/OptionalReasonDialog';
import { isFosterRequest } from './fosterStay';
import { animalName } from './requestActions';

type Options = {
  /** The request as the server returned it after the action. */
  onDone: (updated: AdoptionRequestDto) => void;
  /** The action lost a race or hit a closed request: re-read what is on screen. */
  onStale: () => void;
};

/**
 * Accept, decline, release, withdraw and "Mark as adopted" for one request at a time, with their
 * dialogs and confirms (backend `docs/community/adoption-frontend.md` §4.2), shared by the request
 * cards of My adoptions and the request page. On an offer of a temporary home the words follow
 * (FE-FO2): "Mark as moved in" starts the stay. Render `dialogs` once.
 */
export function useRequestActions({ onDone, onStale }: Options) {
  const { t } = useLocale();
  const { showError, showSuccess } = useToast();
  const { currentUser } = useAuth();
  const userId = currentUser?.id ?? 0;
  const [busyId, setBusyId] = useState<number | null>(null);
  const [accepting, setAccepting] = useState<AdoptionRequestDto | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [reasonFor, setReasonFor] = useState<{
    request: AdoptionRequestDto;
    kind: 'decline' | 'release';
  } | null>(null);

  // The lister's own phone and e-mail, offered as their reply: read only once Accept is pressed.
  const user = useResource(['users', userId], () => getUser(userId), {
    enabled: !!accepting && userId > 0,
    revalidate: false,
  });

  const names = (request: AdoptionRequestDto) => ({
    name: animalName(request.adoptionListing, t('adoption.thisAnimal')),
    requester: request.requester?.displayName ?? t('community.deletedMember'),
    giver: request.adoptionListing.listedBy?.displayName ?? t('community.deletedMember'),
  });

  const run = async (
    request: AdoptionRequestDto,
    action: () => Promise<AdoptionRequestDto>,
    done: string,
    keepOpenOn422?: (message: string) => void
  ): Promise<boolean> => {
    setBusyId(request.id);
    try {
      const updated = await action();
      showSuccess(done);
      onDone(updated);
      return true;
    } catch (error) {
      const message = getErrorMessage(error, t('adoption.actionFailed'));
      if (keepOpenOn422 && error instanceof ApiError && error.status === 422) {
        keepOpenOn422(message);
        return false;
      }
      showError(message);
      onStale();
      return true;
    } finally {
      setBusyId(null);
    }
  };

  const accept = (request: AdoptionRequestDto) => {
    setAcceptError(null);
    setAccepting(request);
  };
  const decline = (request: AdoptionRequestDto) => setReasonFor({ request, kind: 'decline' });
  const release = (request: AdoptionRequestDto) => setReasonFor({ request, kind: 'release' });

  const withdraw = (request: AdoptionRequestDto) =>
    showAlert(
      t(isFosterRequest(request) ? 'adoption.withdrawOfferTitle' : 'adoption.withdrawRequestTitle'),
      t(
        isFosterRequest(request) ? 'adoption.withdrawOfferMsg' : 'adoption.withdrawRequestMsg',
        names(request)
      ),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('adoption.withdrawRequest'),
          style: 'destructive',
          onPress: () =>
            void run(
              request,
              () => withdrawAdoptionRequest(request.id),
              t('adoption.requestWithdrawnToast')
            ),
        },
      ]
    );

  const complete = (request: AdoptionRequestDto) => {
    const foster = isFosterRequest(request);
    showAlert(
      t(foster ? 'adoption.markMovedInTitle' : 'adoption.markAdoptedTitle'),
      t(foster ? 'adoption.markMovedInMsg' : 'adoption.markAdoptedMsg', names(request)),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t(foster ? 'adoption.markMovedIn' : 'adoption.markAdopted'),
          onPress: () =>
            void run(
              request,
              () => completeAdoptionRequest(request.id),
              t(foster ? 'adoption.movedInToast' : 'adoption.completedToast')
            ),
        },
      ]
    );
  };

  const reasonCopy = reasonFor
    ? reasonFor.kind === 'decline'
      ? {
          title: t(
            isFosterRequest(reasonFor.request)
              ? 'adoption.declineOfferTitle'
              : 'adoption.declineTitle',
            names(reasonFor.request)
          ),
          subtitle: t('adoption.declineSubtitle', names(reasonFor.request)),
          confirmLabel: t('adoption.decline'),
        }
      : {
          title: t('adoption.releaseTitle', names(reasonFor.request)),
          subtitle: t(
            isFosterRequest(reasonFor.request)
              ? 'adoption.releaseSubtitleFoster'
              : 'adoption.releaseSubtitle',
            names(reasonFor.request)
          ),
          confirmLabel: t('adoption.release'),
        }
    : null;

  const dialogs = (
    <>
      <AcceptRequestDialog
        request={accepting}
        user={user.data}
        submitting={!!accepting && busyId === accepting.id}
        serverError={acceptError}
        onClose={() => setAccepting(null)}
        onConfirm={async (reply) => {
          if (!accepting) return;
          const closed = await run(
            accepting,
            () => acceptAdoptionRequest(accepting.id, reply),
            t('adoption.acceptedToast'),
            setAcceptError
          );
          if (closed) setAccepting(null);
        }}
      />
      <OptionalReasonDialog
        visible={!!reasonFor}
        title={reasonCopy?.title ?? ''}
        subtitle={reasonCopy?.subtitle}
        placeholder={t('adoption.reasonPlaceholder')}
        confirmLabel={reasonCopy?.confirmLabel ?? ''}
        submitting={!!reasonFor && busyId === reasonFor.request.id}
        onClose={() => setReasonFor(null)}
        onConfirm={async (reason) => {
          if (!reasonFor) return;
          const { request, kind } = reasonFor;
          await run(
            request,
            () =>
              kind === 'decline'
                ? declineAdoptionRequest(request.id, reason)
                : releaseAdoptionRequest(request.id, reason),
            kind === 'decline' ? t('adoption.declinedToast') : t('adoption.releasedToast')
          );
          setReasonFor(null);
        }}
      />
    </>
  );

  return { busyId, accept, decline, release, withdraw, complete, dialogs };
}
