import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { FosterEndOutcome, type AdoptionListingDto } from '../../../services/adoption-listings';
import {
  carerCannotContinue,
  endFosterStay,
  extendFosterStay,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import { parseDateOnly } from '../../../services/date-only';
import { ApiError, getErrorMessage } from '../../../services/http';
import { SUPPORT_EMAIL, emailSupport } from '../../../services/support';
import { fosterProvisionLabels } from '../adoptionFormat';
import { stayActionsFor, stayRole, stayTiming } from '../fosterStay';
import { animalName } from '../requestActions';
import BadgePill from './BadgePill';
import { CannotContinueDialog, EndStayDialog, ExtendStayDialog } from './StayDialogs';

type Props = {
  request: AdoptionRequestDto;
  /** The listing as the viewer reads it: what the lister provides, whether the carer may keep it. */
  listing?: AdoptionListingDto | null;
  today: string;
  /** The request as the server returned it after a change. */
  onChanged: (updated: AdoptionRequestDto) => void;
  /** A change lost a race or met a stay that already moved on: re-read the page. */
  onStale: () => void;
};

const showDate = (value: string | null | undefined) => {
  const date = parseDateOnly(value?.slice(0, 10));
  return date ? formatShortDate(date) : '';
};
const showInstant = (value: string | null | undefined) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? formatShortDate(date) : '';
};

/**
 * A foster stay on its request's page (backend `docs/community/fostering.md` §5.2, FE-FO2): when
 * the animal moved in and until when, with the days left or past; what the lister provides; the
 * carer's "I can't continue" as both sides see it; and the actions: the lister's **Extend** and
 * **End the stay**, the carer's **I can't continue** (only the lister ends a stay). An ended stay
 * shows how it ended and the lister's note. Renders nothing for a request that never became a stay.
 */
export default function FosterStayBlock({ request, listing, today, onChanged, onStale }: Props) {
  const locale = useLocale();
  const { t, tEnum, tPlural } = locale;
  const { showError, showSuccess } = useToast();
  const { textColor, subtextColor, cardBg, borderColor, hex } = useThemeColors();
  const [dialog, setDialog] = useState<'extend' | 'end' | 'cannot' | null>(null);
  const [busy, setBusy] = useState(false);
  const [cannotError, setCannotError] = useState<string | null>(null);
  const stay = request.stay;
  if (!stay) return null;

  const role = stayRole(request);
  const names = {
    name: animalName(request.adoptionListing, t('adoption.thisAnimal')),
    carer: request.requester?.displayName ?? t('community.deletedMember'),
    lister: request.adoptionListing.listedBy?.displayName ?? t('community.deletedMember'),
  };
  const can = stayActionsFor(request, today, listing);
  const timing = stay.inProgress ? stayTiming(stay.until, today) : null;

  const run = async (
    action: () => Promise<AdoptionRequestDto>,
    done: string,
    keepOpenOn422?: (message: string) => void
  ) => {
    setBusy(true);
    try {
      const updated = await action();
      showSuccess(done);
      setDialog(null);
      onChanged(updated);
    } catch (error) {
      const message = getErrorMessage(error, t('adoption.actionFailed'));
      if (keepOpenOn422 && error instanceof ApiError && error.status === 422) {
        keepOpenOn422(message);
        return;
      }
      showError(message);
      setDialog(null);
      onStale();
    } finally {
      setBusy(false);
    }
  };

  const fact = (label: string, value: React.ReactNode, testID?: string) => (
    <View testID={testID} style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      <Text className={`text-sm ${subtextColor}`} style={{ width: 130 }}>
        {label}
      </Text>
      <View style={{ flex: 1 }}>
        {typeof value === 'string' ? (
          <Text className={`text-sm font-medium ${textColor}`}>{value}</Text>
        ) : (
          value
        )}
      </View>
    </View>
  );
  const notice = (tone: 'warning' | 'info', text: string, testID: string, detail?: string) => (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        marginTop: 12,
        backgroundColor: tone === 'warning' ? '#FEF3C7' : '#EFF6FF',
      }}>
      <Ionicons
        name={tone === 'warning' ? 'alert-circle-outline' : 'information-circle-outline'}
        size={18}
        color={tone === 'warning' ? '#92400E' : '#1E40AF'}
      />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, color: tone === 'warning' ? '#92400E' : '#1E40AF' }}>
          {text}
        </Text>
        {/* The member's own words on a line of their own, so their punctuation stands alone. */}
        {detail ? (
          <Text
            selectable
            style={{
              fontSize: 13,
              marginTop: 4,
              color: tone === 'warning' ? '#92400E' : '#1E40AF',
              fontStyle: 'italic',
            }}>
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );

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
  const provides =
    listing && listing.fosterProvides != null
      ? fosterProvisionLabels(locale, listing.fosterProvides)
      : null;

  // The carer said they can't continue: the lister is asked to arrange the return.
  const cannotNotice = stay.carerCannotContinueAt
    ? role === 'carer'
      ? notice(
          'info',
          t('adoption.stayYouCannotContinue', {
            ...names,
            date: showInstant(stay.carerCannotContinueAt),
          }),
          'stay-cannot-continue'
        )
      : notice(
          'warning',
          t(stay.inProgress ? 'adoption.stayCarerCannotContinue' : 'adoption.stayCarerCouldNot', {
            ...names,
            date: showInstant(stay.carerCannotContinueAt),
          }),
          'stay-cannot-continue',
          stay.carerCannotContinueReason
            ? t('adoption.reason', { reason: stay.carerCannotContinueReason })
            : undefined
        )
    : null;

  // Across a block (or a closed account) the two can't see each other's contact: point to support.
  const theirContact =
    role === 'lister'
      ? request.requesterContact
      : role === 'carer'
        ? request.listerContactReply
        : '';
  const noContact =
    stay.inProgress && role !== 'observer' && !theirContact && !request.closedByModerator;

  const header = stay.inProgress
    ? role === 'carer'
      ? t('adoption.stayWithYou', names)
      : t('adoption.stayWithCarer', names)
    : t('adoption.stayEnded');
  const endedLine =
    !stay.inProgress && stay.outcome != null
      ? t(
          stay.outcome === FosterEndOutcome.KeptByCarer
            ? 'adoption.stayEndedKept'
            : stay.outcome === FosterEndOutcome.Returned
              ? 'adoption.stayEndedReturned'
              : 'adoption.stayEndedClosed',
          { ...names, date: showInstant(stay.endedAt) }
        )
      : null;

  return (
    <View
      testID="foster-stay-block"
      className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}
      style={{ borderLeftWidth: 4, borderLeftColor: stay.inProgress ? BRAND_GREEN : hex.border }}>
      <View className="flex-row flex-wrap items-center" style={{ gap: 8 }}>
        <Ionicons
          name="home-outline"
          size={18}
          color={stay.inProgress ? BRAND_GREEN : hex.subtext}
        />
        <Text accessibilityRole="header" className={`flex-1 text-lg font-bold ${textColor}`}>
          {header}
        </Text>
        {!stay.inProgress && stay.outcome != null ? (
          <BadgePill tone="grey" label={tEnum('fosterEndOutcome', stay.outcome, '')} />
        ) : null}
      </View>
      {endedLine ? <Text className={`mt-2 text-sm ${textColor}`}>{endedLine}</Text> : null}

      <View style={{ marginTop: 8 }}>
        {fact(t('adoption.stayMovedIn'), showDate(stay.startedOn), 'stay-started')}
        {fact(
          stay.inProgress ? t('adoption.stayUntil') : t('adoption.stayPlannedUntil'),
          <View>
            <Text className={`text-sm font-medium ${textColor}`}>{showDate(stay.until)}</Text>
            {timingText ? (
              <Text
                testID="stay-timing"
                style={{
                  fontSize: 12,
                  marginTop: 2,
                  color: timing?.kind === 'overdue' ? '#B45309' : hex.subtext,
                  fontWeight: timing?.kind === 'endsIn' ? '400' : '600',
                }}>
                {timingText}
              </Text>
            ) : null}
          </View>,
          'stay-until'
        )}
        {provides
          ? fact(
              t('adoption.fosterProvidesLabel'),
              provides.length ? provides.join(', ') : t('adoption.fosterProvidesNothing')
            )
          : null}
      </View>

      {stay.endNote ? (
        <Text selectable className={`mt-3 text-sm ${textColor}`} testID="stay-end-note">
          {t('adoption.stayEndNote', { ...names, note: stay.endNote })}
        </Text>
      ) : null}
      {cannotNotice}
      {noContact ? (
        <View>
          {notice('info', t('adoption.stayNoContact'), 'stay-no-contact')}
          {SUPPORT_EMAIL ? (
            <View style={{ marginTop: 8 }}>
              <Button text={t('adoption.emailSupport')} variant="ghost" onPress={emailSupport} />
            </View>
          ) : null}
        </View>
      ) : null}

      {can.extend || can.end ? (
        <View style={{ marginTop: 16, gap: 8 }}>
          <Button
            text={t('adoption.extendStay')}
            variant="outline"
            disabled={busy || can.extendMaxWeeks < 1}
            onPress={() => setDialog('extend')}
          />
          {can.extendMaxWeeks < 1 ? (
            <Text className={`text-xs ${subtextColor}`}>{t('adoption.extendAtCeiling')}</Text>
          ) : null}
          <Button text={t('adoption.endStay')} disabled={busy} onPress={() => setDialog('end')} />
        </View>
      ) : null}
      {can.cannotContinue ? (
        <View style={{ marginTop: 16, gap: 6 }}>
          <Button
            text={t('adoption.cannotContinue')}
            variant="outline"
            disabled={busy}
            onPress={() => {
              setCannotError(null);
              setDialog('cannot');
            }}
          />
          <Text className={`text-xs ${subtextColor}`}>{t('adoption.onlyListerEnds', names)}</Text>
        </View>
      ) : null}

      <ExtendStayDialog
        visible={dialog === 'extend'}
        until={stay.until}
        maxWeeks={can.extendMaxWeeks}
        names={names}
        submitting={busy}
        onClose={() => setDialog(null)}
        onConfirm={(weeks) =>
          void run(() => extendFosterStay(request.id, weeks), t('adoption.stayExtendedToast'))
        }
      />
      <EndStayDialog
        visible={dialog === 'end'}
        actions={can}
        names={names}
        submitting={busy}
        onClose={() => setDialog(null)}
        onConfirm={(end) =>
          void run(() => endFosterStay(request.id, end), t('adoption.stayEndedToast'))
        }
      />
      <CannotContinueDialog
        visible={dialog === 'cannot'}
        names={names}
        submitting={busy}
        serverError={cannotError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) =>
          void run(
            () => carerCannotContinue(request.id, reason),
            t('adoption.cannotContinueToast', names),
            setCannotError
          )
        }
      />
    </View>
  );
}
