import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import FormIssues from '../../../components/shared/FormIssues';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';
import {
  EMPTY_CONTACT,
  contactValue,
  type ContactChoice,
  type ContactUser,
} from '../contactChoice';
import { isFosterRequest } from '../fosterStay';
import { animalName } from '../requestActions';
import ContactChoiceChips from './ContactChoiceChips';

export const CONTACT_REPLY_MIN = 5;
export const CONTACT_REPLY_MAX = 200;

/** The accept dialog's rule: a chosen contact of 5 to 200 characters. */
export function validateContactReply(
  choice: ContactChoice,
  user: ContactUser
): TranslationKey | null {
  if (choice.kind == null) return 'adoption.errReplyChoose';
  const reply = contactValue(choice, user);
  return reply.length < CONTACT_REPLY_MIN || reply.length > CONTACT_REPLY_MAX
    ? 'adoption.errReplyLength'
    : null;
}

type Props = {
  request: AdoptionRequestDto | null;
  user: ContactUser;
  submitting: boolean;
  /** A message from the server for the reply ("no links or sale terms"), shown under it. */
  serverError?: string | null;
  onClose: () => void;
  onConfirm: (contactReply: string) => void;
};

/**
 * Accept an adoption request (backend `docs/community/adoption-frontend.md` §6.4): what accepting
 * does, and the lister's contact for the requester, chosen with nothing preselected.
 */
export default function AcceptRequestDialog({
  request,
  user,
  submitting,
  serverError,
  onClose,
  onConfirm,
}: Props) {
  const { t } = useLocale();
  const { hex, textColor, subtextColor, borderColor } = useThemeColors();
  const [choice, setChoice] = useState<ContactChoice>(EMPTY_CONTACT);
  const [attempted, setAttempted] = useState(false);
  const visible = !!request;

  useEffect(() => {
    if (visible) {
      setChoice(EMPTY_CONTACT);
      setAttempted(false);
    }
  }, [visible, request?.id]);

  const requester = request?.requester?.displayName ?? t('community.deletedMember');
  const name = request ? animalName(request.adoptionListing, t('adoption.thisAnimal')) : '';
  const foster = !!request && isFosterRequest(request);
  const problem = validateContactReply(choice, user);
  const error = attempted && problem ? t(problem, { requester }) : (serverError ?? undefined);

  const confirm = () => {
    setAttempted(true);
    if (problem || submitting) return;
    onConfirm(contactValue(choice, user));
  };

  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={520}
      dismissOnBackdropPress={false}>
      <View style={{ backgroundColor: hex.card, padding: 20 }}>
        <Text
          accessibilityRole="header"
          style={{ color: hex.text, fontSize: 18, fontWeight: '700', marginBottom: 6 }}>
          {t(foster ? 'adoption.acceptOfferTitle' : 'adoption.acceptTitle', { requester })}
        </Text>
        <Text className={subtextColor} style={{ fontSize: 13, marginBottom: 16 }}>
          {t(foster ? 'adoption.acceptBodyFoster' : 'adoption.acceptBody', { name, requester })}
        </Text>
        <ContactChoiceChips
          label={t('adoption.contactReplyLabel', { requester })}
          user={user}
          value={choice}
          onChange={setChoice}
          otherMax={CONTACT_REPLY_MAX}
          otherMultiline
          otherPlaceholder={t('adoption.contactReplyPlaceholder')}
          error={error}
        />
        <FormIssues compact issues={error ? [{ message: error }] : []} className="mb-2" />
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            disabled={submitting}
            activeOpacity={0.7}
            className={borderColor}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              borderWidth: 1,
              paddingVertical: 12,
            }}>
            <Text className={textColor} style={{ fontWeight: '600' }}>
              {t('common.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={confirm}
            disabled={submitting}
            activeOpacity={0.7}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: BRAND_GREEN,
              paddingVertical: 12,
              opacity: submitting ? 0.6 : 1,
            }}>
            {submitting ? (
              <ActivityIndicator color={ON_BRAND_GREEN} />
            ) : (
              <Text style={{ color: ON_BRAND_GREEN, fontWeight: '600' }}>
                {t('adoption.accept')}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
