import React from 'react';
import { Text, View } from 'react-native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';
import { isFosterRequest } from '../fosterStay';
import { animalName, requestActionsFor } from '../requestActions';
import type { useRequestActions } from '../useRequestActions';

type Props = {
  request: AdoptionRequestDto;
  actions: ReturnType<typeof useRequestActions>;
  /** "Mark as adopted" waits for this date (the later of the ready and hold dates), when known. */
  notReadyUntil?: string | null;
  /** Two buttons side by side (cards) or stacked full width (the request page). */
  layout?: 'row' | 'stack';
};

/**
 * The buttons of §4.2 for the viewer of one request: Accept and Decline, Mark as adopted and
 * Release for the lister; Withdraw for the requester; nothing for an admin or a closed request.
 * A blocked button stays visible, disabled, with its reason under it.
 */
export default function RequestActionButtons({
  request,
  actions,
  notReadyUntil,
  layout = 'row',
}: Props) {
  const { t } = useLocale();
  const { subtextColor } = useThemeColors();
  const can = requestActionsFor(request);
  const busy = actions.busyId !== null;
  const name = animalName(request.adoptionListing, t('adoption.thisAnimal'));
  const buttons: React.ReactNode[] = [];
  const reasons: string[] = [];

  if (can.accept) {
    buttons.push(
      <Button
        key="accept"
        text={t('adoption.accept')}
        disabled={busy || can.acceptBlockedReserved}
        accessibilityHint={
          can.acceptBlockedReserved ? t('adoption.acceptBlockedReserved', { name }) : undefined
        }
        onPress={() => actions.accept(request)}
      />
    );
    if (can.acceptBlockedReserved) reasons.push(t('adoption.acceptBlockedReserved', { name }));
  }
  if (can.decline) {
    buttons.push(
      <Button
        key="decline"
        text={t('adoption.decline')}
        variant="outline"
        disabled={busy}
        onPress={() => actions.decline(request)}
      />
    );
  }
  if (can.complete) {
    buttons.push(
      <Button
        key="complete"
        text={t(isFosterRequest(request) ? 'adoption.markMovedIn' : 'adoption.markAdopted')}
        disabled={busy || !!notReadyUntil}
        onPress={() => actions.complete(request)}
      />
    );
    if (notReadyUntil) {
      reasons.push(
        t(
          isFosterRequest(request)
            ? 'adoption.moveInBlockedNotReady'
            : 'adoption.completeBlockedNotReady',
          { name, date: notReadyUntil }
        )
      );
    }
  }
  if (can.release) {
    buttons.push(
      <Button
        key="release"
        text={t('adoption.release')}
        variant="outline"
        disabled={busy}
        onPress={() => actions.release(request)}
      />
    );
  }
  if (can.withdraw) {
    buttons.push(
      <Button
        key="withdraw"
        text={t('adoption.withdrawRequest')}
        variant="outline"
        disabled={busy}
        onPress={() => actions.withdraw(request)}
      />
    );
  }
  if (buttons.length === 0) return null;

  return (
    <View>
      <View
        style={
          layout === 'row' ? { flexDirection: 'row', gap: 8 } : { flexDirection: 'column', gap: 8 }
        }>
        {buttons.map((button, i) => (
          <View key={i} style={layout === 'row' ? { flex: 1 } : undefined}>
            {button}
          </View>
        ))}
      </View>
      {reasons.map((reason) => (
        <Text key={reason} className={`mt-2 text-xs ${subtextColor}`}>
          {reason}
        </Text>
      ))}
    </View>
  );
}
