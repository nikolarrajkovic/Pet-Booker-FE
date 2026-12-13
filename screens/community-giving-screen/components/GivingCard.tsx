import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { useLocale } from '../../../context/LocaleContext';
import { linkTo } from '../../../navigation/links';
import { formatMoney } from '../../../services/currency';
import { CommunityAreaCard } from '../../community-screen/components';
import { formatPercent } from '../givingFormat';
import { useCommunityGiving } from '../useCommunityGiving';

/**
 * "PetBooker gives back" (FE-G1; backend `docs/community/fostering.md` §4): the pledge in one
 * line and what was given so far, a whole-card link to the giving page. It renders nothing until
 * the server shows the pledge (the owner has switched it on with a percentage), and nothing when
 * the read fails: it is never more than a card.
 */
export default function GivingCard({ enabled = true }: { enabled?: boolean }) {
  const navigation = useNavigation<any>();
  const { t } = useLocale();
  const { pledge } = useCommunityGiving(enabled);
  if (!pledge) return null;

  const lines =
    pledge.totalGiven > 0
      ? [t('giving.cardTotal', { amount: formatMoney(pledge.totalGiven, pledge.currency) })]
      : undefined;
  return (
    <CommunityAreaCard
      icon="gift-outline"
      title={t('giving.title')}
      body={t('giving.cardBody', { percent: formatPercent(pledge.percentOfRevenue) })}
      lines={lines}
      {...linkTo(navigation, 'CommunityGiving')}
    />
  );
}
