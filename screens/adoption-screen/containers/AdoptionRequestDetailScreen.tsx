import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import TwoColumn from '../../../components/shared/TwoColumn';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import MemberLine from '../../../components/community/MemberLine';
import ContentActionsMenu from '../../../components/community/ContentActionsMenu';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { linkTo } from '../../../navigation/links';
import { formatDateOnly, parseDateOnly } from '../../../services/date-only';
import { ApiError } from '../../../services/http';
import { getPets } from '../../../services/pets';
import { getAdoptionListing } from '../../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  getAdoptionRequest,
  type AdoptionRequestDto,
} from '../../../services/adoption-requests';
import { readyDate, requestBadge } from '../adoptionFormat';
import BadgePill from '../components/BadgePill';
import CompletedActions from '../components/CompletedActions';
import ContactCard from '../components/ContactCard';
import FosterStayBlock from '../components/FosterStayBlock';
import RequestActionButtons from '../components/RequestActionButtons';
import RequestAnswers from '../components/RequestAnswers';
import RequestBanners from '../components/RequestBanners';
import RequestListingSummary from '../components/RequestListingSummary';
import { isAdoptedRequest, isFosterRequest, requestStatusLabel } from '../fosterStay';
import { animalName, canOpenListing } from '../requestActions';
import { useRequestActions } from '../useRequestActions';
import { useAdoptionReportBlock } from '../useAdoptionReportBlock';

const shortDate = (instant: string | null | undefined) => {
  if (!instant) return '';
  const date = new Date(instant);
  return Number.isNaN(date.getTime()) ? '' : formatShortDate(date);
};

/**
 * One adoption request (`/community/adoption/requests/:requestId`, backend
 * `docs/community/adoption-frontend.md` §6.3.6), for its two parties and admins: what moderators
 * did to it, the animal, where it stands, the contacts once accepted (with the agreement's
 * handover card), the completed adoption's next steps, the message and answers, and the actions
 * the viewer may take. Report and block come with FE-A7. An offer of a temporary home that became
 * a stay shows the stay block (FE-FO2): its dates, and the lister's Extend and End the stay or the
 * carer's "I can't continue".
 */
export default function AdoptionRequestDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { leaveTo } = useAppNavigation();
  const { currentUser } = useAuth();
  const locale = useLocale();
  const { t } = locale;
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const requestId = Number(route.params?.requestId);
  const headStart: AdoptionRequestDto | undefined = route.params?.request;
  const userId = currentUser?.id ?? 0;
  const today = formatDateOnly(new Date());

  // A 404 is an answer: the request isn't (or is no longer) this viewer's to read.
  const resource = useResource<AdoptionRequestDto | null>(
    ['adoption-requests', requestId, userId],
    () =>
      getAdoptionRequest(requestId).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
    { enabled: Number.isFinite(requestId) && userId > 0, errorFallback: t('adoption.loadFailed') }
  );
  const request = resource.data === undefined ? headStart : (resource.data ?? undefined);

  // The lister of an accepted or completed request also reads the listing: its ready and hold
  // dates gate "Mark as adopted", and its pet link offers "Remove from My Pets". In a stay, both
  // sides read it: what the lister provides, and whether the carer may keep the animal.
  const isLister = !!request?.isForMyListing;
  const decided =
    request?.status === AdoptionRequestStatus.Accepted ||
    request?.status === AdoptionRequestStatus.Completed;
  const inStay = !!request?.stay?.inProgress;
  const listing = useResource(
    ['adoption-listings', request?.adoptionListingId ?? 0, userId],
    () => getAdoptionListing(request!.adoptionListingId),
    { enabled: (isLister && decided) || (!!request?.isMine && inStay) }
  );
  const adopted = !!request && isAdoptedRequest(request);
  const pets = useResource(['pets', userId], () => getPets(userId), {
    enabled: isLister && adopted && listing.data?.petId != null,
  });

  const actions = useRequestActions({
    onDone: () => resource.refresh(),
    onStale: () => resource.refresh(),
  });

  // A block closes the open requests between the two: re-read this one (FE-A7).
  const moderation = useAdoptionReportBlock({ onBlocked: () => resource.refresh() });

  const tab = request?.isMine ? 'sent' : 'received';
  const back = () => leaveTo('MyAdoptions', request ? { tab } : undefined);

  if (!request) {
    return (
      <ScreenLayout
        headerVariant="standard"
        showBackButton
        onBackPress={back}
        headerTitle={t('adoption.requestDetailTitle')}>
        {resource.data === null ? (
          <MessageState
            icon="mail-open-outline"
            message={t('adoption.requestNotAvailable')}
            action={{ label: t('adoption.myTitle'), onPress: back }}
          />
        ) : resource.error ? (
          <MessageState
            icon="alert-circle-outline"
            tone="error"
            message={resource.error}
            action={{ label: t('adoption.refresh'), onPress: resource.refresh }}
          />
        ) : (
          <LoadingState />
        )}
      </ScreenLayout>
    );
  }

  const name = animalName(request.adoptionListing, t('adoption.thisAnimal'));
  const requester = request.requester?.displayName ?? t('community.deletedMember');
  const foster = isFosterRequest(request);
  const title = isLister
    ? t(foster ? 'adoption.offerFromTitle' : 'adoption.requestFromTitle', { name: requester })
    : request.isMine
      ? t(foster ? 'adoption.yourOfferTitle' : 'adoption.yourRequestTitle', { name })
      : t(foster ? 'adoption.offerDetailTitle' : 'adoption.requestDetailTitle');
  const ready = listing.data ? readyDate(listing.data) : null;
  const notReadyUntil =
    ready && ready > today ? formatShortDate(parseDateOnly(ready) ?? new Date()) : null;
  const withheld = request.answersWithheld && !request.closedByModerator;
  const showsAnswers = !request.closedByModerator && !request.answersWithheld;
  // Report and Block, for the two parties only; the requester may also report the listing.
  const other = request.isMine ? request.adoptionListing.listedBy : request.requester;
  const contentActions =
    request.isMine || isLister
      ? [
          moderation.reportRequest(request.id, other),
          ...(request.isMine ? [moderation.reportListing(request.adoptionListingId)] : []),
          ...moderation.blockMember(other),
        ]
      : [];
  const reportFromBanner =
    request.isMine || isLister ? () => moderation.openRequestReport(request.id, other) : undefined;

  const summary = (
    <RequestListingSummary
      card={request.adoptionListing}
      asRequester={request.isMine}
      link={
        canOpenListing(request)
          ? linkTo(navigation, 'AdoptionListingDetail', { listingId: request.adoptionListingId })
          : undefined
      }
    />
  );
  const status = (
    <View>
      <View className="flex-row flex-wrap items-center" style={{ gap: 8 }}>
        <BadgePill
          tone={request.stay?.inProgress ? 'green' : requestBadge(request.status)}
          label={requestStatusLabel(locale, request)}
        />
        <Text className={`text-xs ${subtextColor}`}>
          {t('adoption.sentOn', { date: shortDate(request.createdAt) })}
          {request.decidedAt
            ? ` · ${t('adoption.decidedOn', { date: shortDate(request.decidedAt) })}`
            : ''}
        </Text>
      </View>
      {isLister || !request.isMine ? (
        <View className="mt-3">
          <MemberLine member={request.requester} />
        </View>
      ) : null}
      {request.declineReason && request.status === AdoptionRequestStatus.Declined ? (
        <Text className={`mt-3 text-sm ${textColor}`}>
          {t('adoption.reason', { reason: request.declineReason })}
        </Text>
      ) : null}
    </View>
  );
  const contact = decided ? <ContactCard request={request} /> : null;
  const stayBlock = request.stay ? (
    <FosterStayBlock
      request={request}
      listing={listing.data}
      today={today}
      onChanged={() => resource.refresh()}
      onStale={() => resource.refresh()}
    />
  ) : null;
  const completedBlock = adopted ? (
    <CompletedActions
      request={request}
      listingPetId={listing.data?.petId}
      pets={pets.data}
      onPetRemoved={() => pets.refresh()}
    />
  ) : null;
  const message = showsAnswers ? (
    <View style={{ gap: 12 }}>
      {request.message ? (
        <View>
          <Text
            accessibilityRole="header"
            className={`mb-1 text-sm font-semibold uppercase ${subtextColor}`}>
            {request.isMine ? t('adoption.yourMessage') : t('adoption.theirMessage')}
          </Text>
          <Text selectable className={`text-base leading-6 ${textColor}`}>
            {request.message}
          </Text>
        </View>
      ) : null}
      <View>
        <Text
          accessibilityRole="header"
          className={`mb-1 text-sm font-semibold uppercase ${subtextColor}`}>
          {request.isMine ? t('adoption.yourAnswers') : t('adoption.answersTitle')}
        </Text>
        <RequestAnswers request={request} />
      </View>
    </View>
  ) : withheld ? (
    <Text className={`text-sm ${subtextColor}`}>{t('adoption.answersWithheldNote')}</Text>
  ) : null;
  const buttons = (
    <RequestActionButtons
      request={request}
      actions={actions}
      notReadyUntil={notReadyUntil}
      layout="stack"
    />
  );
  const card = (children: React.ReactNode) => (
    <View className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>{children}</View>
  );

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={title}
      headerSubtitle={request.adoptionListing.city ?? undefined}
      rightAction={
        !isWebLayout && contentActions.length > 0 ? (
          <ContentActionsMenu actions={contentActions} presentation="header" />
        ) : undefined
      }>
      {isWebLayout ? (
        <View style={{ paddingHorizontal: gutter.value, paddingBottom: 32 }}>
          <TwoColumn
            asideWidth={360}
            aside={
              <View style={{ gap: 12 }}>
                {card(
                  <View style={{ gap: 16 }}>
                    {summary}
                    {status}
                    {buttons}
                    <ContentActionsMenu actions={contentActions} presentation="links" />
                  </View>
                )}
                {contact}
              </View>
            }>
            <View style={{ gap: 16 }}>
              <RequestBanners request={request} today={today} onReport={reportFromBanner} />
              {stayBlock}
              {completedBlock}
              {message ? card(message) : null}
            </View>
          </TwoColumn>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: gutter.value,
            paddingTop: 16,
            paddingBottom: 32,
            gap: 16,
          }}>
          <RequestBanners request={request} today={today} onReport={reportFromBanner} />
          {stayBlock}
          {completedBlock}
          {card(
            <View style={{ gap: 16 }}>
              {summary}
              {status}
            </View>
          )}
          {contact}
          {message ? card(message) : null}
          {buttons}
        </ScrollView>
      )}
      {actions.dialogs}
      {moderation.dialog}
    </ScreenLayout>
  );
}
