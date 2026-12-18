import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import { MessageState } from '../../../components/shared/ListState';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useResponsive } from '../../../hooks/useResponsive';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useTabBarSpacing } from '../../../hooks/useSafeAreaSpacing';
import { useCommunityAction } from '../../../hooks/useCommunityAction';
import { isCommunityAreaShown } from '../../../navigation/communityAreas';
import { linkTo, screenHref } from '../../../navigation/links';
import { CommunityAreaCard, CommunityQuickActions, type CommunityQuickAction } from '../components';
import { useHealthSummary } from '../../health-records-screen/useHealthSummary';
import { adoptionTileTarget, useAdoptionCounts } from '../../adoption-screen/useAdoptionCounts';
import { dueWhen } from '../../../components/health/dueWhen';
import { useForumNewReplies } from '../../forum-screen/useForumNewReplies';
import { NEW_TOPIC_REPLIES } from '../../forum-screen/forumFormat';
import GivingCard from '../../community-giving-screen/components/GivingCard';
import { useThemeColors } from '../../../hooks/useThemeColors';

/**
 * The Community tab: one card per live area (adoption, health records, forum) and the shortcuts
 * under them. Backend `docs/community/foundations.md` §6.4.
 *
 * It fetches nothing of its own: each area adds its counts to its card as it goes live (the
 * adoption summary, the next health item, forum replies), and a card then opens where its count
 * points. A failing count drops its line, never the card.
 *
 * Reachable with no area live only by typing `/community` (the tab and sidebar item are hidden
 * then), which shows "not available yet".
 */
export default function CommunityScreen() {
  const { hex } = useThemeColors();
  const navigation = useNavigation<any>();
  const { isLoggedIn, isProviderProfile } = useAuth();
  const { t, tPlural } = useLocale();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const tabBarSpacing = useTabBarSpacing();
  const communityAction = useCommunityAction();

  // Adoption and the forum hide in a public build without a support address (communityAreas.ts).
  const adoptionLive = isCommunityAreaShown('adoption');
  // Health records are private to the pet's owner: a business login has no pets, so no card.
  const healthLive = !isProviderProfile;
  const forumLive = isCommunityAreaShown('forum');
  // An area this account can use. With health the only live area, a business login (which may
  // still open the hub by URL) has none, and gets "not available yet" rather than an empty page.
  const anyLive = adoptionLive || healthLive || forumLive;

  // The forum card's line: the member's topics with replies they haven't seen; with any, the card
  // opens My topics.
  const forumNew = useForumNewReplies(forumLive);
  const forumLines = forumNew ? [tPlural(forumNew, NEW_TOPIC_REPLIES)] : undefined;

  // The health card's line: the next due item across the member's pets, from the same cached
  // overview the health screens read. Fetched only while health is live and there is a member.
  const health = useHealthSummary(healthLive && isLoggedIn);
  const healthLines = health
    ? [
        health.next
          ? t('health.hubNext', {
              pet: health.next.petName,
              subject: health.next.subject,
              when: dueWhen(t, tPlural, health.next.nextDueOn, health.today),
            })
          : t('health.hubNothingDue'),
      ]
    : undefined;

  // The adoption card's lines and destination: what waits for the member's answer, or a request
  // of theirs that was accepted. Fail-soft: a failed summary drops the lines and keeps the card.
  const adoption = useAdoptionCounts(adoptionLive);
  const adoptionLines = [
    adoption.receivedPending
      ? tPlural(adoption.receivedPending, {
          one: 'community.adoptionNewRequestsOne',
          few: 'community.adoptionNewRequestsFew',
          many: 'community.adoptionNewRequests',
        })
      : null,
    adoption.staysEndingSoon
      ? tPlural(adoption.staysEndingSoon, {
          one: 'community.adoptionStaysEndingOne',
          few: 'community.adoptionStaysEndingFew',
          many: 'community.adoptionStaysEnding',
        })
      : null,
    adoption.sentAccepted
      ? tPlural(adoption.sentAccepted, {
          one: 'community.adoptionAcceptedOne',
          few: 'community.adoptionAcceptedFew',
          many: 'community.adoptionAccepted',
        })
      : null,
  ].filter((line): line is string => !!line);
  const adoptionTarget = adoptionTileTarget(adoption);

  const quickActions: CommunityQuickAction[] = [];
  if (adoptionLive) {
    quickActions.push({
      key: 'list-animal',
      icon: 'add-circle-outline',
      label: t('community.listAnimal'),
      href: isLoggedIn ? screenHref('CreateAdoptionListing') : undefined,
      onPress: () =>
        communityAction(() => navigation.navigate('CreateAdoptionListing'), {
          resumePath: 'community/adoption/new',
        }),
    });
  }
  if (forumLive) {
    quickActions.push({
      key: 'start-topic',
      icon: 'create-outline',
      label: t('community.startTopic'),
      href: isLoggedIn ? screenHref('CreateForumTopic') : undefined,
      onPress: () =>
        communityAction(() => navigation.navigate('CreateForumTopic'), {
          resumePath: 'community/forum/new',
        }),
    });
  }
  if (adoptionLive) {
    quickActions.push({
      key: 'agreement',
      icon: 'document-text-outline',
      label: t('community.agreementLink'),
      ...linkTo(navigation, 'AdoptionAgreement'),
    });
  }

  return (
    <ScreenLayout
      headerVariant="large"
      // A tab on the phone and a sidebar destination on the web: top-level in both, so
      // ScreenLayout suppresses the back affordance either way.
      showBackButton
      headerTitle={isWebLayout ? t('community.title') : undefined}
      headerSubtitle={isWebLayout ? t('community.subtitle') : undefined}
      headerChildren={
        isWebLayout ? undefined : (
          // `marginBottom: 32` clears the content sheet that ScreenLayout pulls up over the slab
          // (see AdminDashboardScreen).
          <View style={{ marginBottom: 32 }}>
            <Text
              style={{ color: hex.onHeader, fontSize: 26, fontWeight: '700', letterSpacing: -0.5 }}>
              {t('community.title')}
            </Text>
            <Text style={{ color: hex.onHeader, fontSize: 14, marginTop: 2 }}>
              {t('community.subtitle')}
            </Text>
          </View>
        )
      }>
      {anyLive ? (
        <ScrollView
          contentContainerStyle={{
            paddingTop: 24,
            paddingBottom: isWebLayout ? 40 : tabBarSpacing,
            paddingHorizontal: gutter.value,
          }}
          showsVerticalScrollIndicator={false}>
          <ResponsiveGrid columns={{ mobile: 1, tablet: 2, desktop: 3 }} gap={12} rowGap={0}>
            {adoptionLive ? (
              <CommunityAreaCard
                icon="heart-outline"
                title={t('adoption.title')}
                body={t('community.adoptionBody')}
                lines={adoptionLines.length ? adoptionLines : undefined}
                {...linkTo(navigation, adoptionTarget.name, adoptionTarget.params)}
              />
            ) : null}
            {healthLive ? (
              isLoggedIn ? (
                <CommunityAreaCard
                  icon="medkit-outline"
                  title={t('health.title')}
                  body={t('community.healthBody')}
                  lines={healthLines}
                  {...linkTo(navigation, 'HealthRecords')}
                />
              ) : (
                // Not a link for a guest: it asks them to sign in, then opens Health records.
                <CommunityAreaCard
                  icon="medkit-outline"
                  title={t('health.title')}
                  body={t('community.healthGuestBody')}
                  onPress={() =>
                    communityAction(() => navigation.navigate('HealthRecords'), {
                      resumePath: 'community/health',
                    })
                  }
                />
              )
            ) : null}
            {forumLive ? (
              <CommunityAreaCard
                icon="chatbox-ellipses-outline"
                title={t('forum.title')}
                body={t('community.forumBody')}
                lines={forumLines}
                {...linkTo(navigation, 'Forum', forumNew ? { view: 'mine' } : undefined)}
              />
            ) : null}
            {/* The giving pledge (FE-G1): there only while the server shows it. */}
            <GivingCard />
          </ResponsiveGrid>
          <CommunityQuickActions actions={quickActions} />
        </ScrollView>
      ) : (
        <MessageState icon="earth-outline" message={t('community.unavailable')} />
      )}
    </ScreenLayout>
  );
}
