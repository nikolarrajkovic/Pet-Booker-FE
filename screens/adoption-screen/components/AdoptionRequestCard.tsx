import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Button from '../../../components/shared/Button';
import MemberLine from '../../../components/community/MemberLine';
import ContentActionsMenu, {
  type ContentAction,
} from '../../../components/community/ContentActionsMenu';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { formatDateOnly } from '../../../services/date-only';
import { linkTo } from '../../../navigation/links';
import {
  AdoptionRequestStatus,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import { requestBadge } from '../adoptionFormat';
import { isFosterRequest, requestStatusLabel } from '../fosterStay';
import { canOpenListing } from '../requestActions';
import type { useRequestActions } from '../useRequestActions';
import BadgePill from './BadgePill';
import ContactCard from './ContactCard';
import RequestActionButtons from './RequestActionButtons';
import RequestBanners from './RequestBanners';
import RequestListingSummary from './RequestListingSummary';

type Props = {
  request: AdoptionRequestDto;
  /** `lister`: a request received on the member's listing; `requester`: one they sent. */
  role: 'lister' | 'requester';
  actions: ReturnType<typeof useRequestActions>;
  /** Report and Block (FE-A7), shown as a menu in the card's corner. */
  contentActions?: ContentAction[];
};

const shortDate = (instant: string | null | undefined) => {
  if (!instant) return '';
  const date = new Date(instant);
  return Number.isNaN(date.getTime()) ? '' : formatShortDate(date);
};

/**
 * One request in My adoptions (backend `docs/community/adoption-frontend.md` §6.3.5). Not a link,
 * because it holds buttons: "View request" opens its page. A received request shows who asked; a
 * sent one shows the animal and its giver, and once accepted the giver's contact.
 */
function AdoptionRequestCard({ request, role, actions, contentActions = [] }: Props) {
  const navigation = useNavigation<any>();
  const locale = useLocale();
  const { t } = locale;
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const card = request.adoptionListing;
  const withheld = request.closedByModerator || request.answersWithheld;
  const accepted =
    request.status === AdoptionRequestStatus.Accepted ||
    request.status === AdoptionRequestStatus.Completed;

  return (
    <View
      testID={`adoption-request-card-${request.id}`}
      className={`mb-3 rounded-2xl border p-4 ${cardBg} ${borderColor}`}
      style={{ gap: 12 }}>
      {contentActions.length > 0 ? (
        <View style={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}>
          <ContentActionsMenu actions={contentActions} />
        </View>
      ) : null}
      {role === 'lister' ? (
        <View style={{ paddingRight: 40 }}>
          <MemberLine
            member={request.requester}
            caption={t('adoption.sentOn', { date: shortDate(request.createdAt) })}
          />
          <Text className={`mt-2 text-sm ${subtextColor}`} numberOfLines={1}>
            {t('adoption.forListing', { title: card.title ?? t('adoption.thisAnimal') })}
          </Text>
        </View>
      ) : (
        <View style={{ paddingRight: 40 }}>
          <RequestListingSummary
            card={card}
            asRequester
            link={
              canOpenListing(request)
                ? linkTo(navigation, 'AdoptionListingDetail', { listingId: card.id })
                : undefined
            }
          />
          <Text className={`mt-2 text-sm ${subtextColor}`}>
            {t('adoption.giverLine', {
              giver: card.listedBy?.displayName ?? t('community.deletedMember'),
              date: shortDate(request.createdAt),
            })}
          </Text>
        </View>
      )}

      <View className="flex-row flex-wrap" style={{ gap: 6 }}>
        <BadgePill
          tone={request.stay?.inProgress ? 'green' : requestBadge(request.status)}
          label={requestStatusLabel(locale, request)}
        />
      </View>

      <RequestBanners request={request} today={formatDateOnly(new Date())} />

      {!withheld && request.message ? (
        <Text className={`text-sm ${textColor}`} numberOfLines={2}>
          {request.message}
        </Text>
      ) : null}

      {role === 'requester' && accepted ? <ContactCard request={request} compact /> : null}

      <RequestActionButtons request={request} actions={actions} />

      <Button
        text={
          request.stay?.inProgress
            ? t('adoption.openTheStay')
            : role === 'requester' && request.status === AdoptionRequestStatus.Accepted
              ? t(isFosterRequest(request) ? 'adoption.beforeMoveIn' : 'adoption.beforeHandover')
              : t(isFosterRequest(request) ? 'adoption.viewOffer' : 'adoption.viewRequest')
        }
        variant="ghost"
        {...linkTo(navigation, 'AdoptionRequestDetail', { requestId: request.id, request })}
      />
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(AdoptionRequestCard);
