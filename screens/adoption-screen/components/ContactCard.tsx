import React from 'react';
import { Linking, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../../components/shared/Button';
import AdoptionAgreementCard from '../../../components/shared/AdoptionAgreementCard';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';
import { contactLink } from '../adoptionFormat';
import { isFosterRequest } from '../fosterStay';

type Props = {
  request: AdoptionRequestDto;
  /** My adoptions' cards: the contact and its links only, no tips and no agreement card. */
  compact?: boolean;
};

/**
 * The contacts an accepted request reveals (backend `docs/community/adoption-frontend.md` §6.3.6):
 * the other side's, with Call or E-mail when the value is a phone number or an address, and what
 * the viewer shared. On the request page it adds the safety tips and, under the contacts, the
 * agreement's handover card; an offer of a temporary home, which has no agreement, the reminder to
 * write down what the two agree. Nothing renders while the other side's contact is not readable
 * (before acceptance, across a block, or removed by moderators).
 */
export default function ContactCard({ request, compact }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const asLister = request.isForMyListing;
  const theirs = asLister ? request.requesterContact : request.listerContactReply;
  const mine = asLister ? request.listerContactReply : request.requesterContact;
  const other = asLister
    ? (request.requester?.displayName ?? t('community.deletedMember'))
    : (request.adoptionListing.listedBy?.displayName ?? t('community.deletedMember'));
  if (!theirs) return null;
  const foster = isFosterRequest(request);
  const link = contactLink(theirs);
  const isMail = link?.startsWith('mailto:');

  return (
    <View testID="adoption-contact-card">
      <View
        className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}
        style={{ borderLeftWidth: 4, borderLeftColor: BRAND_GREEN }}>
        <Text accessibilityRole="header" className={`text-base font-semibold ${textColor}`}>
          {t('adoption.contactTitle', { name: other })}
        </Text>
        <Text selectable className={`mt-1 text-lg font-semibold ${textColor}`}>
          {theirs}
        </Text>
        {link ? (
          <View className="mt-3">
            <Button
              text={isMail ? t('adoption.email') : t('adoption.call')}
              variant="outline"
              icon={
                <Ionicons
                  name={isMail ? 'mail-outline' : 'call-outline'}
                  size={18}
                  color={BRAND_GREEN}
                />
              }
              onPress={() => void Linking.openURL(link)}
            />
          </View>
        ) : null}
        {mine ? (
          <Text className={`mt-3 text-xs ${subtextColor}`} selectable>
            {t('adoption.youShared', { value: mine })}
          </Text>
        ) : null}
        {compact ? null : (
          <Text className={`mt-3 text-sm leading-5 ${subtextColor}`}>
            {t(foster ? 'adoption.safetyTipsFoster' : 'adoption.safetyTips')}
          </Text>
        )}
        {!compact && foster ? (
          <Text testID="foster-agree-notice" className={`mt-2 text-sm leading-5 ${textColor}`}>
            {t('adoption.fosterAgreeNotice')}
          </Text>
        ) : null}
      </View>
      {compact || foster ? null : (
        <AdoptionAgreementCard variant="handover" style={{ marginTop: 12 }} />
      )}
    </View>
  );
}
