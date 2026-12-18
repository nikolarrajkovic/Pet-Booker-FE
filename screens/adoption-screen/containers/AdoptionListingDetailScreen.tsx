import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import StickyFooter from '../../../components/shared/StickyFooter';
import TwoColumn from '../../../components/shared/TwoColumn';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import AdoptionAgreementCard from '../../../components/shared/AdoptionAgreementCard';
import MemberLine from '../../../components/community/MemberLine';
import NoticeContactLine from '../../../components/community/NoticeContactLine';
import ContentActionsMenu from '../../../components/community/ContentActionsMenu';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { formatDateOnly, parseDateOnly } from '../../../services/date-only';
import { ApiError } from '../../../services/http';
import { getUser } from '../../../services/users';
import { canShare, shareLink } from '../../../services/share';
import {
  getAdoptionListing,
  getAdoptionSummary,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import {
  isFosterListing,
  isUnder18,
  listingBadges,
  listingIsPublic,
  requestCtaOf,
  type BadgeTone,
} from '../adoptionFormat';
import BadgePill from '../components/BadgePill';
import OwnerListingPanel from '../components/OwnerListingPanel';
import AdminListingPanel from '../components/AdminListingPanel';
import ListingGallery from '../components/ListingGallery';
import RequestCtaPanel from '../components/RequestCtaPanel';
import { useAdoptionReportBlock } from '../useAdoptionReportBlock';
import { ListingBody, ListingNotices } from '../components/ListingSections';

/**
 * One animal looking for a home (`/community/adoption/:listingId`, backend
 * `docs/community/adoption-frontend.md` §6.3.2): its photos, what it is, temperament and health,
 * where it is, who listed it, and the call to action. Readable signed out. A listing that isn't
 * public for this viewer answers 404, read here as "no longer available". The owner's and the
 * lister's panel is `OwnerListingPanel` (FE-A3), an admin's `AdminListingPanel` (FE-A4); report and block with FE-A7.
 */
export default function AdoptionListingDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const listingId = Number(route.params?.listingId);
  const headStart: AdoptionListingDto | undefined = route.params?.listing;
  const { leaveTo } = useAppNavigation();
  const { isLoggedIn, isProviderProfile, isAdmin, currentUser } = useAuth();
  const { t } = useLocale();
  const locale = useLocale();
  const { showError, showSuccess } = useToast();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { textColor, subtextColor, cardBg, borderColor, linkText, hex } = useThemeColors();
  const communityAction = useCommunityAction();
  const viewerId = currentUser?.id ?? 0;
  const today = formatDateOnly(new Date());

  // A 404 is an answer, not a failure: the listing isn't (or is no longer) public for this viewer.
  const resource = useResource<AdoptionListingDto | null>(
    ['adoption-listings', listingId, viewerId],
    () =>
      getAdoptionListing(listingId).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
    { enabled: Number.isFinite(listingId), errorFallback: t('adoption.detailLoadFailed') }
  );
  const listing = resource.data === undefined ? headStart : (resource.data ?? undefined);
  const isMember = isLoggedIn && !isProviderProfile && viewerId > 0;
  const needsViewer = isMember && !!listing && !listing.isMine;
  const summary = useResource(['adoption-listings', 'summary', viewerId], getAdoptionSummary, {
    enabled: needsViewer,
  });
  const user = useResource(['users', viewerId], () => getUser(viewerId), {
    enabled: needsViewer,
    revalidate: false,
  });

  const back = () => leaveTo('AdoptionList');
  // After a block the lister's animals leave the list, this one included (FE-A7).
  const moderation = useAdoptionReportBlock({ onBlocked: back });

  let body: React.ReactNode;
  if (resource.data === null) {
    body = (
      <MessageState
        icon="heart-dislike-outline"
        message={t('adoption.notAvailable')}
        action={{ label: t('adoption.seeOtherAnimals'), onPress: back }}
      />
    );
  } else if (!listing) {
    body = resource.error ? (
      <MessageState
        icon="alert-circle-outline"
        tone="error"
        message={resource.error}
        action={{ label: t('adoption.refresh'), onPress: resource.refresh }}
      />
    ) : (
      <LoadingState />
    );
  }

  if (!listing || body) {
    return (
      <ScreenLayout
        headerVariant="standard"
        showBackButton
        onBackPress={back}
        headerTitle={t('adoption.detailTitle')}>
        {body}
      </ScreenLayout>
    );
  }

  const isPublic = listingIsPublic(listing, today);
  // A foster listing (FE-FO1): no agreement card, its own notice instead (fostering.md §5.2).
  const foster = isFosterListing(listing);
  const photoAccess = isPublic ? 'public' : listing.isMine || isAdmin ? 'private' : 'hidden';
  const cta = requestCtaOf(listing, {
    signedIn: isLoggedIn,
    isBusiness: isProviderProfile,
    isUnderage: isUnder18(user.data?.dateOfBirth, today),
    sentOpenTowardCap: summary.data?.sentOpenTowardCap ?? null,
    maxOpenRequests: summary.data?.maxOpenRequests ?? null,
    today,
  });
  const showCta = cta.kind !== 'owner' && !(isAdmin && !listing.isMine);
  const shareable = isPublic && canShare();
  // Report and Block: anyone but the lister, an admin (who has the panel) or a business login.
  const contentActions =
    listing.isMine || isAdmin || isProviderProfile
      ? []
      : [moderation.reportListing(listing.id), ...moderation.blockMember(listing.listedBy)];
  const badges = listingBadges(locale, listing, today);
  const place = [listing.city, listing.municipality].filter(Boolean).join(', ');
  const listedOn = parseDateOnly(listing.createdAt.slice(0, 10));

  const request = () =>
    communityAction(() => navigation.navigate('RequestAdoption', { listingId, listing }), {
      resumePath: `community/adoption/${listingId}/request`,
    });
  const viewRequest = (requestId: number) =>
    navigation.navigate('AdoptionRequestDetail', { requestId });
  const share = async () => {
    try {
      const outcome = await shareLink(listing.title, `community/adoption/${listing.id}`);
      if (outcome === 'copied') showSuccess(t('adoption.linkCopied'));
    } catch {
      showError(t('adoption.shareFailed'));
    }
  };

  const managePanel = listing.isMine ? (
    <OwnerListingPanel
      listing={listing}
      today={today}
      onChanged={() => resource.refresh()}
      onDeleted={() => leaveTo('AdoptionList')}
    />
  ) : isAdmin ? (
    <AdminListingPanel listing={listing} onChanged={() => resource.refresh()} />
  ) : null;

  const ctaPanel = showCta ? (
    <RequestCtaPanel cta={cta} listing={listing} onRequest={request} onViewRequest={viewRequest} />
  ) : null;

  const statusCard = (
    <View>
      {badges.length ? (
        <View className="mb-3 flex-row flex-wrap" style={{ gap: 6 }}>
          {badges.map((b) => (
            <BadgePill key={b.key} tone={b.tone as BadgeTone} label={b.label} />
          ))}
        </View>
      ) : null}
      <Text className={`mb-1 text-xs font-semibold uppercase ${subtextColor}`}>
        {t('adoption.listedBy')}
      </Text>
      <MemberLine
        member={listing.listedBy}
        caption={listedOn ? t('adoption.listedOn', { date: formatShortDate(listedOn) }) : undefined}
      />
    </View>
  );

  if (isWebLayout) {
    return (
      <ScreenLayout
        headerVariant="standard"
        showBackButton
        onBackPress={back}
        headerTitle={listing.title}
        headerSubtitle={place}>
        <View style={{ paddingHorizontal: gutter.value, paddingBottom: 32 }}>
          <TwoColumn
            asideWidth={360}
            aside={
              <View style={{ gap: 12 }}>
                <View className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
                  {statusCard}
                  {managePanel ? <View className="mt-4">{managePanel}</View> : null}
                  {ctaPanel ? <View className="mt-4">{ctaPanel}</View> : null}
                </View>
                {foster ? null : <AdoptionAgreementCard variant="listing" />}
                {shareable ? (
                  <Text
                    accessibilityRole="button"
                    onPress={share}
                    className={`text-sm font-semibold ${linkText}`}>
                    {t('adoption.share')}
                  </Text>
                ) : null}
                <ContentActionsMenu actions={contentActions} presentation="links" />
                <NoticeContactLine />
              </View>
            }>
            <View className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
              <ListingGallery photos={listing.photos} access={photoAccess} />
              <View className="mt-4">
                <ListingBody listing={listing} today={today} />
                <ListingNotices foster={foster} />
              </View>
            </View>
          </TwoColumn>
        </View>
        {moderation.dialog}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={listing.title}
      headerSubtitle={place}
      rightAction={
        shareable || contentActions.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {shareable ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('adoption.share')}
                onPress={share}
                className="h-10 w-10 items-center justify-center rounded-full bg-white/20">
                <Ionicons name="share-outline" size={20} color={hex.onHeader} />
              </TouchableOpacity>
            ) : null}
            <ContentActionsMenu actions={contentActions} presentation="header" />
          </View>
        ) : undefined
      }
      footer={ctaPanel ? <StickyFooter>{ctaPanel}</StickyFooter> : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <ListingGallery photos={listing.photos} access={photoAccess} />
        <View style={{ paddingHorizontal: gutter.value, paddingTop: 16 }}>
          <Text className={`mb-3 text-xl font-bold ${textColor}`}>{listing.title}</Text>
          <View className="mb-4">{statusCard}</View>
          {managePanel ? <View className="mb-4">{managePanel}</View> : null}
          <ListingBody listing={listing} today={today} />
          <ListingNotices foster={foster} />
          {foster ? null : <AdoptionAgreementCard variant="listing" />}
          <View style={{ marginTop: 16 }}>
            <NoticeContactLine />
          </View>
        </View>
      </ScrollView>
      {moderation.dialog}
    </ScreenLayout>
  );
}
