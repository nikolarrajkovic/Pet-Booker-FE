import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import './global.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  getStateFromPath,
  getActionFromState,
  getPathFromState,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from './screens/home-screen/containers/HomeScreen';
import SearchScreen from './screens/search-screen/containers/SearchScreen';
import ProfileScreen from './screens/profile-screen/containers/ProfileScreen';
import ProviderDetailScreen from './screens/provider-detail-screen/containers/ProviderDetailScreen';
import ServiceDetailScreen from './screens/service-detail-screen/containers/ServiceDetailScreen';
import BookServiceScreen from './screens/book-service-screen/containers/BookServiceScreen';
import ReviewBookingScreen from './screens/review-booking-screen/containers/ReviewBookingScreen';
import BookingConfirmedScreen from './screens/booking-confirmed-screen/containers/BookingConfirmedScreen';
import MyPetsScreen from './screens/my-pets-screen/containers/MyPetsScreen';
import AddPetScreen from './screens/add-pet-screen/containers/AddPetScreen';
import HealthRecordsScreen from './screens/health-records-screen/containers/HealthRecordsScreen';
import PetHealthScreen from './screens/pet-health-screen/containers/PetHealthScreen';
import PetHealthRecordDetailScreen from './screens/pet-health-record-screen/containers/PetHealthRecordDetailScreen';
import PetHealthRecordFormScreen from './screens/pet-health-record-form-screen/containers/PetHealthRecordFormScreen';
import SettingsScreen from './screens/settings-screen/containers/SettingsScreen';
import AccountScreen from './screens/account-screen/containers/AccountScreen';
import ChangePasswordScreen from './screens/change-password-screen/containers/ChangePasswordScreen';
import ChangeEmailScreen from './screens/change-email-screen/containers/ChangeEmailScreen';
import ForgotPasswordScreen from './screens/forgot-password-screen/containers/ForgotPasswordScreen';
import AlertHost from './components/shared/AlertHost';
import AcceptInviteScreen from './screens/accept-invite-screen/containers/AcceptInviteScreen';
import MyBookingsScreen from './screens/my-bookings-screen/containers/MyBookingsScreen';
import BookingDetailsScreen from './screens/booking-details-screen/containers/BookingDetailsScreen';
import LegalScreen from './screens/legal-screen/containers/LegalScreen';
import HelpScreen from './screens/help-screen/containers/HelpScreen';
import PaymentMethodsScreen from './screens/payment-methods-screen/containers/PaymentMethodsScreen';
import NotificationsScreen from './screens/notifications-screen/containers/NotificationsScreen';
import ConversationsScreen from './screens/messages-screen/containers/ConversationsScreen';
import ChatScreen from './screens/messages-screen/containers/ChatScreen';
import NotificationSettingsScreen from './screens/notifications-screen/containers/NotificationSettingsScreen';
import CreateGroupRequestScreen from './screens/group-requests-screen/containers/CreateGroupRequestScreen';
import MyGroupRequestsScreen from './screens/group-requests-screen/containers/MyGroupRequestsScreen';
import LiveSessionScreen from './screens/live-session-screen/containers/LiveSessionScreen';
import LoginScreen from './screens/login-screen/containers/LoginScreen';
import RegisterScreen from './screens/register-screen/containers/RegisterScreen';
import VerifyEmailScreen from './screens/verify-email-screen/containers/VerifyEmailScreen';
import { lazyScreen } from './navigation/lazyScreen';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LocaleProvider, useLocale } from './context/LocaleContext';
import type { TranslationKey } from './i18n';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationsProvider, useNotifications } from './context/NotificationsContext';
import { MessagesProvider } from './context/MessagesContext';
import { EnumsProvider } from './context/EnumsContext';
import { PlaceProvider } from './context/PlaceContext';
import { BookingCartProvider } from './context/BookingCartContext';
import LanguagePicker from './components/shared/LanguagePicker';
import AppShell from './components/layout/AppShell';
import { useResponsive } from './hooks/useResponsive';
import { linking } from './navigation/linking';
import { navigationRef } from './navigation/navigationRef';
import {
  captureInitialDeepLink,
  clearPendingDeepLink,
  hasPendingDeepLink,
  rememberDeepLink,
  takePendingDeepLink,
} from './navigation/pendingDeepLink';
import { usePushNotifications } from './hooks/usePushNotifications';
import {
  NotificationType,
  getAppNotifications,
  markNotificationRead,
} from './services/app-notifications';
import PetLoader from './components/shared/PetLoader';
import TabBar from './components/shared/TabBar';
import { useTabSlideOptions } from './navigation/tabTransition';
import { enableDocumentScroll } from './styles/document-scroll';
import { enableScreens } from 'react-native-screens';

// Screens most visitors never open are fetched when first opened, so the web entry file carries
// none of their code (navigation/lazyScreen.tsx; review 2026-12-16, T21).
// Admin.
const AdminDashboardScreen = lazyScreen(
  () => import('./screens/admin-dashboard-screen/containers/AdminDashboardScreen')
);
const AdminNewRequestsScreen = lazyScreen(
  () => import('./screens/admin-new-requests-screen/containers/AdminNewRequestsScreen')
);
const ApplicationReviewScreen = lazyScreen(
  () => import('./screens/admin-new-requests-screen/containers/ApplicationReviewScreen')
);
const AdminPartnersScreen = lazyScreen(
  () => import('./screens/admin-partners-screen/containers/AdminPartnersScreen')
);
const AdminReportsScreen = lazyScreen(
  () => import('./screens/admin-reports-screen/containers/AdminReportsScreen')
);
const AdminReviewsScreen = lazyScreen(
  () => import('./screens/admin-reviews-screen/containers/AdminReviewsScreen')
);
const AdminAdoptionListingsScreen = lazyScreen(
  () => import('./screens/admin-adoption-listings-screen/containers/AdminAdoptionListingsScreen')
);
const PartnerDetailsScreen = lazyScreen(
  () => import('./screens/admin-partners-screen/containers/PartnerDetailsScreen')
);
const AdminBookingsScreen = lazyScreen(
  () => import('./screens/admin-bookings-screen/containers/AdminBookingsScreen')
);
const AdminCustomersScreen = lazyScreen(
  () => import('./screens/admin-customers-screen/containers/AdminCustomersScreen')
);
const AdminPaymentsScreen = lazyScreen(
  () => import('./screens/admin-payments-screen/containers/AdminPaymentsScreen')
);
const AdminGivingScreen = lazyScreen(
  () => import('./screens/admin-giving-screen/containers/AdminGivingScreen')
);
const AdminCustomerDetailsScreen = lazyScreen(
  () => import('./screens/admin-customers-screen/containers/AdminCustomerDetailsScreen')
);
const AdminAddPartnerScreen = lazyScreen(
  () => import('./screens/admin-add-partner-screen/containers/AdminAddPartnerScreen')
);
// Partners, and becoming one.
const BecomePartnerScreen = lazyScreen(
  () => import('./screens/become-partner-screen/containers/BecomePartnerScreen')
);
const PartnerApplicationScreen = lazyScreen(
  () => import('./screens/partner-application-screen/containers/PartnerApplicationScreen')
);
const ApplicationSubmittedScreen = lazyScreen(
  () => import('./screens/application-submitted-screen/containers/ApplicationSubmittedScreen')
);
const PartnerHubScreen = lazyScreen(
  () => import('./screens/partner-hub-screen/containers/PartnerHubScreen')
);
const PartnerWelcomeScreen = lazyScreen(
  () => import('./screens/partner-welcome-screen/containers/PartnerWelcomeScreen')
);
const MyScheduleScreen = lazyScreen(
  () => import('./screens/my-schedule-screen/containers/MyScheduleScreen')
);
const MyServicesScreen = lazyScreen(
  () => import('./screens/my-services-screen/containers/MyServicesScreen')
);
const BusinessProfileScreen = lazyScreen(
  () => import('./screens/business-profile-screen/containers/BusinessProfileScreen')
);
const AddEditServiceScreen = lazyScreen(
  () => import('./screens/my-services-screen/containers/AddEditServiceScreen')
);
const ServicePreviewScreen = lazyScreen(
  () => import('./screens/service-preview-screen/containers/ServicePreviewScreen')
);
const NewRequestsScreen = lazyScreen(
  () => import('./screens/new-requests-screen/containers/NewRequestsScreen')
);
const GroupRequestsScreen = lazyScreen(
  () => import('./screens/group-requests-screen/containers/GroupRequestsScreen')
);
const PromotionsScreen = lazyScreen(
  () => import('./screens/promotions-screen/containers/PromotionsScreen')
);
const CreatePromotionScreen = lazyScreen(
  () => import('./screens/promotions-screen/containers/CreatePromotionScreen')
);
const EditPromotionScreen = lazyScreen(
  () => import('./screens/promotions-screen/containers/EditPromotionScreen')
);
const PromotionAnalyticsScreen = lazyScreen(
  () => import('./screens/promotions-screen/containers/PromotionAnalyticsScreen')
);
const TimeOffScreen = lazyScreen(
  () => import('./screens/time-off-screen/containers/TimeOffScreen')
);
// Community: adoption, the forum, giving.
const CommunityScreen = lazyScreen(
  () => import('./screens/community-screen/containers/CommunityScreen')
);
const AdoptionAgreementScreen = lazyScreen(
  () => import('./screens/adoption-agreement-screen/containers/AdoptionAgreementScreen')
);
const AdoptionListScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/AdoptionListScreen')
);
const AdoptionListingDetailScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/AdoptionListingDetailScreen')
);
const ForumScreen = lazyScreen(() => import('./screens/forum-screen/containers/ForumScreen'));
const ForumTopicScreen = lazyScreen(
  () => import('./screens/forum-screen/containers/ForumTopicScreen')
);
const ForumTopicFormScreen = lazyScreen(
  () => import('./screens/forum-screen/containers/ForumTopicFormScreen')
);
const RequestAdoptionScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/RequestAdoptionScreen')
);
const MyAdoptionsScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/MyAdoptionsScreen')
);
const AdoptionRequestDetailScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/AdoptionRequestDetailScreen')
);
const AdoptionListingFormScreen = lazyScreen(
  () => import('./screens/adoption-screen/containers/AdoptionListingFormScreen')
);
const CommunityGivingScreen = lazyScreen(
  () => import('./screens/community-giving-screen/containers/CommunityGivingScreen')
);
const BlockedUsersScreen = lazyScreen(
  () => import('./screens/blocked-users-screen/containers/BlockedUsersScreen')
);

enableScreens();

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function AppContent() {
  const { isDarkMode } = useTheme();
  const { hasChosen, isLoading: localeLoading, language, setLanguage, t } = useLocale();
  const { isLoggedIn, isLoading, isPartner, currentUser } = useAuth();
  const { isWebLayout } = useResponsive();
  const { refreshUnreadCount } = useNotifications();
  // The app-level ref lives in its own module, so things outside the navigator (a tapped toast,
  // a device push) can route without a screen to hang `useNavigation` on.
  const [navReady, setNavReady] = useState(false);

  // Every screen is drawn on top of the navigator's own background, which react-navigation paints
  // from the active theme. Left at the default that is `rgb(242,242,242)` in BOTH modes, so any
  // frame in which a screen has not painted yet — the first frames of a push, while the incoming
  // screen mounts — shows light grey behind the transition, and in dark mode it is glaring.
  // Matching it to the app's own palette makes such a gap invisible instead.
  const navTheme = useMemo(() => {
    const base = isDarkMode ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        // Transparent on the web design: the shell paints the page ground and the pattern texture
        // behind the navigator, and an opaque scene background covers both — the navigator paints
        // one surface per screen across the whole content region. Safe there because web stack
        // transitions are `animation: 'none'`, so there is no in-between frame to hide — and
        // because the one thing that does animate, the tab slide, keeps the two scenes a full
        // scene-width apart, so neither is ever drawn over the other.
        background: isWebLayout ? 'transparent' : isDarkMode ? '#0f1621' : '#F1F8F4',
      },
    };
  }, [isDarkMode, isWebLayout]);

  // Device push: registers this handset while signed in and routes a tapped notification to the
  // screen it is about. Lives here rather than in a screen because a cold start from a
  // notification arrives before any screen is mounted.
  usePushNotifications(navReady);

  // After first render, not at import: RNW injects its own stylesheet lazily, and this rule
  // carries no `!important`, so it has to land after that to win. A no-op on native.
  useEffect(() => {
    enableDocumentScroll();
  }, []);

  // A link opened while signed out is kept and opened once the user signs in (see
  // navigation/pendingDeepLink). Captured before the session restore settles; if that restore
  // signs the user straight in, the navigator already resolved the link and it is dropped.
  useEffect(() => {
    captureInitialDeepLink();
  }, []);
  const restoreSettled = useRef(false);
  useEffect(() => {
    if (isLoading || restoreSettled.current) return;
    restoreSettled.current = true;
    if (isLoggedIn) clearPendingDeepLink();
  }, [isLoading, isLoggedIn]);
  useEffect(() => {
    if (isLoggedIn) return;
    const sub = Linking.addEventListener('url', ({ url }) => rememberDeepLink(url));
    return () => sub.remove();
  }, [isLoggedIn]);
  useEffect(() => {
    if (!navReady || !isLoggedIn) return;
    const path = takePendingDeepLink();
    if (!path || !linking.config) return;
    // Signing in from a guest page keeps that page in the history, so the user is already back
    // on it; pushing the link again would stack a second copy.
    const root = navigationRef.getRootState();
    const here = root ? getPathFromState(root as any, linking.config) : '';
    if (here.replace(/^\/+/, '') === path.replace(/^\/+/, '')) return;
    const state = getStateFromPath(path, linking.config);
    const action = state ? getActionFromState(state, linking.config) : undefined;
    // Pushed on top of the signed-in home, so Back from the linked screen still has somewhere
    // to go.
    if (action) navigationRef.dispatch(action);
  }, [navReady, isLoggedIn]);
  // A guest opened a link to something that needs an account (a booking, a chat): the guest
  // navigator can't show it, so it is held and they are asked to sign in.
  useEffect(() => {
    if (!navReady || isLoggedIn || !hasPendingDeepLink()) return;
    (navigationRef as any).navigate('Login');
  }, [navReady, isLoggedIn]);

  // Sign-in goes to Home (or Partner Hub for a managed provider account — see `MainTabs`),
  // with one exception: a partner who has an UNREAD "your application was approved"
  // notification waiting is taken straight to the celebration, and it is marked read on the
  // way so it happens exactly once.
  //
  // The unread flag is the gate because it is the one record of this that lives on the SERVER.
  // This used to be a per-device "seen" flag, which is a fact about the browser rather than
  // about the approval: a partner approved months ago met the confetti and a five-slide tour
  // again on every fresh browser, cleared profile or reinstall, standing between them and the
  // app they had signed in to use.
  const userId = currentUser?.id;
  useEffect(() => {
    if (!navReady || !isLoggedIn || !isPartner || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        // One row is enough — this only asks whether any is waiting.
        const [approval] = await getAppNotifications({
          userId,
          isRead: false,
          type: NotificationType.ServiceProviderApproved,
          perPage: 1,
        });
        if (cancelled || !approval?.id) return;
        // Read first, then navigate: a failed mark would otherwise replay the tour on the next
        // sign-in, and being shown the celebration IS having seen the notification.
        await markNotificationRead(approval.id);
        // The bell was seeded on sign-in, a moment before this; without re-reading it the
        // badge keeps counting a notification the user has just been shown.
        refreshUnreadCount();
        if (!cancelled) (navigationRef as any).navigate('PartnerWelcome');
      } catch {
        // Fail-soft by design: this is a flourish on top of a successful sign-in, and the
        // notification stays unread in the inbox, where tapping it opens the same screen.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navReady, isLoggedIn, isPartner, userId, refreshUnreadCount]);

  // The session restore and the deep-link resolve both show this, so a cold start on a link
  // doesn't flash a different-looking screen halfway through.
  const bootSplash = (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: isDarkMode ? '#0f1621' : '#ffffff',
      }}>
      <PetLoader size={150} surface={isDarkMode ? '#0f1621' : '#ffffff'} />
    </View>
  );

  if (isLoading || localeLoading) return bootSplash;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/*
        Android draws edge-to-edge from Expo SDK 54 on, which makes the manifest's `adjustResize`
        a no-op: the window no longer shrinks for the keyboard, so the IME just covers whatever is
        focused. This provider tracks the keyboard inset itself and is what makes every
        `KeyboardAvoidingView` below it work — without it they render but never move.
      */}
      <KeyboardProvider>
        <NavigationContainer
          ref={navigationRef}
          theme={navTheme}
          onReady={() => setNavReady(true)}
          // Gives each screen its own URL on web (and petbooker:// deep links on native). Without
          // it every screen shared `/`, so browser Back left the app rather than going back a
          // screen. See navigation/linking.ts for which screens are mapped and why some are not.
          linking={linking}
          // The browser tab, bookmarks and history all read document.title. React Navigation
          // defaults it to the ROUTE name, so those read "MyPets", "BookService", "MainTabs" —
          // internal identifiers leaking into the one piece of chrome the user keeps. Map each
          // route to its own localized screen title instead, suffixed with the app name the way
          // every other site does it.
          documentTitle={{
            formatter: (options, route) => {
              const name = route?.name ?? '';
              // One Legal route shows both documents; the Privacy Policy's tab said "Terms".
              const key =
                name === 'Legal' &&
                (route?.params as { doc?: string } | undefined)?.doc === 'privacy'
                  ? 'legal.privacyTitle'
                  : SCREEN_TITLE_KEYS[name];
              const title = key ? t(key) : (options?.title ?? '');
              return title ? `${title} · ${APP_NAME}` : APP_NAME;
            },
          }}
          // Rendered while the initial URL is resolved — the same splash the auth restore uses.
          fallback={bootSplash}>
          {/*
            The web design's chrome — sidebar + top bar — wraps the navigator rather than being
            drawn per screen, so it is mounted once and never animates in over itself. Renders
            `children` untouched on the phone design and for signed-out users, whose screens are
            full-page and have no navigation to offer. See components/layout/AppShell.tsx.
          */}
          <AppShell signedIn={isLoggedIn}>
            <Stack.Navigator
              screenOptions={{
                headerShown: false,
                // Sliding a screen in from the right is a phone gesture's visual echo; on a desktop
                // there is no gesture and the sidebar stays put, so the slide just makes every
                // navigation feel slow. Instant, like following a link.
                animation: isWebLayout ? 'none' : 'slide_from_right',
                animationDuration: 250,
              }}>
              {isLoggedIn ? (
                <>
                  <Stack.Screen
                    name="MainTabs"
                    component={MainTabs}
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen name="ProviderDetail" component={ProviderDetailScreen} />
                  <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} />
                  <Stack.Screen name="BookService" component={BookServiceScreen} />
                  <Stack.Screen name="ReviewBooking" component={ReviewBookingScreen} />
                  <Stack.Screen
                    name="BookingConfirmed"
                    component={BookingConfirmedScreen}
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen name="MyPets" component={MyPetsScreen} />
                  {/* Health records (Community), live since FE-C4. Registered for every signed-in
                      account; a business login has no pets, so nothing links it here. */}
                  <Stack.Screen name="HealthRecords" component={HealthRecordsScreen} />
                  <Stack.Screen name="PetHealth" component={PetHealthScreen} />
                  <Stack.Screen
                    name="PetHealthRecordDetail"
                    component={PetHealthRecordDetailScreen}
                  />
                  {/* One form, two addresses: a new record and an edit (FE-H2). */}
                  <Stack.Screen
                    name="AddPetHealthRecord"
                    component={PetHealthRecordFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen
                    name="EditPetHealthRecord"
                    component={PetHealthRecordFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen
                    name="AddPet"
                    component={AddPetScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  {/* The same form, editing: its own route so it has its own address. */}
                  <Stack.Screen
                    name="EditPet"
                    component={AddPetScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen name="Settings" component={SettingsScreen} />
                  {/* Community moderation (FE-M1): reached from Settings once adoption or the forum is live. */}
                  <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} />
                  <Stack.Screen name="Legal" component={LegalScreen} />
                  <Stack.Screen name="AdoptionAgreement" component={AdoptionAgreementScreen} />
                  {/* The giving pledge (Community FE-G1), readable signed in or out. */}
                  <Stack.Screen name="CommunityGiving" component={CommunityGivingScreen} />
                  <Stack.Screen name="AdoptionList" component={AdoptionListScreen} />
                  <Stack.Screen
                    name="AdoptionListingDetail"
                    component={AdoptionListingDetailScreen}
                  />
                  {/* One form, two addresses: a new listing (or List again) and an edit (FE-A3). */}
                  <Stack.Screen
                    name="CreateAdoptionListing"
                    component={AdoptionListingFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen
                    name="EditAdoptionListing"
                    component={AdoptionListingFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  {/* The forum (FE-F1): the list, a topic, and one form for a new topic and an edit. */}
                  <Stack.Screen name="Forum" component={ForumScreen} />
                  <Stack.Screen name="ForumTopic" component={ForumTopicScreen} />
                  <Stack.Screen
                    name="CreateForumTopic"
                    component={ForumTopicFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen
                    name="EditForumTopic"
                    component={ForumTopicFormScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  {/* Requests (FE-A5): asking to adopt, My adoptions and one request's page. */}
                  <Stack.Screen
                    name="RequestAdoption"
                    component={RequestAdoptionScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen name="MyAdoptions" component={MyAdoptionsScreen} />
                  <Stack.Screen
                    name="AdoptionRequestDetail"
                    component={AdoptionRequestDetailScreen}
                  />
                  <Stack.Screen name="Help" component={HelpScreen} />
                  <Stack.Screen name="PaymentMethods" component={PaymentMethodsScreen} />
                  <Stack.Screen name="BecomePartner" component={BecomePartnerScreen} />
                  <Stack.Screen name="PartnerApplication" component={PartnerApplicationScreen} />
                  <Stack.Screen
                    name="ApplicationSubmitted"
                    component={ApplicationSubmittedScreen}
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen
                    name="PartnerWelcome"
                    component={PartnerWelcomeScreen}
                    options={{ animation: 'fade', gestureEnabled: false }}
                  />
                  <Stack.Screen name="Account" component={AccountScreen} />
                  <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
                  <Stack.Screen name="ChangeEmail" component={ChangeEmailScreen} />
                  <Stack.Screen name="MyBookings" component={MyBookingsScreen} />
                  <Stack.Screen name="BookingDetails" component={BookingDetailsScreen} />
                  <Stack.Screen name="MySchedule" component={MyScheduleScreen} />
                  <Stack.Screen name="MyServices" component={MyServicesScreen} />
                  <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} />
                  <Stack.Screen
                    name="AddEditService"
                    component={AddEditServiceScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen
                    name="ServicePreview"
                    component={ServicePreviewScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen name="Notifications" component={NotificationsScreen} />
                  <Stack.Screen name="Messages" component={ConversationsScreen} />
                  <Stack.Screen name="Chat" component={ChatScreen} />
                  <Stack.Screen
                    name="NotificationSettings"
                    component={NotificationSettingsScreen}
                  />
                  <Stack.Screen name="NewRequests" component={NewRequestsScreen} />
                  <Stack.Screen name="CreateGroupRequest" component={CreateGroupRequestScreen} />
                  <Stack.Screen name="MyGroupRequests" component={MyGroupRequestsScreen} />
                  <Stack.Screen name="GroupRequests" component={GroupRequestsScreen} />
                  <Stack.Screen name="LiveSession" component={LiveSessionScreen} />
                  <Stack.Screen name="Promotions" component={PromotionsScreen} />
                  <Stack.Screen
                    name="CreatePromotion"
                    component={CreatePromotionScreen}
                    options={{ animation: 'slide_from_bottom' }}
                  />
                  <Stack.Screen name="EditPromotion" component={EditPromotionScreen} />
                  <Stack.Screen name="PromotionAnalytics" component={PromotionAnalyticsScreen} />
                  <Stack.Screen name="AdminNewRequests" component={AdminNewRequestsScreen} />
                  <Stack.Screen name="ApplicationReview" component={ApplicationReviewScreen} />
                  <Stack.Screen name="AdminPartners" component={AdminPartnersScreen} />
                  <Stack.Screen name="AdminReviews" component={AdminReviewsScreen} />
                  {/* Community content reports (FE-M2); linked once a Community area is live. */}
                  <Stack.Screen name="AdminContentReports" component={AdminReportsScreen} />
                  {/* Adoption moderation (Community FE-A4); no link until adoption is live. */}
                  <Stack.Screen
                    name="AdminAdoptionListings"
                    component={AdminAdoptionListingsScreen}
                  />
                  <Stack.Screen name="PartnerDetails" component={PartnerDetailsScreen} />
                  <Stack.Screen name="AdminAddPartner" component={AdminAddPartnerScreen} />
                  <Stack.Screen name="AdminBookings" component={AdminBookingsScreen} />
                  <Stack.Screen name="AdminCustomers" component={AdminCustomersScreen} />
                  <Stack.Screen name="AdminPayments" component={AdminPaymentsScreen} />
                  {/* The giving ledger (Community FE-G1); linked once a Community area is live. */}
                  <Stack.Screen name="AdminGiving" component={AdminGivingScreen} />
                  <Stack.Screen
                    name="AdminCustomerDetails"
                    component={AdminCustomerDetailsScreen}
                  />
                  <Stack.Screen name="TimeOff" component={TimeOffScreen} />
                </>
              ) : (
                <>
                  {/* A guest browses Home, Search and the service and partner pages (app review
                      G7); booking, messaging and the rest ask them to sign in first. */}
                  <Stack.Screen
                    name="MainTabs"
                    component={MainTabs}
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} />
                  <Stack.Screen name="ProviderDetail" component={ProviderDetailScreen} />
                  <Stack.Screen
                    name="Login"
                    component={LoginScreen}
                    options={{ animation: 'fade' }}
                  />
                  <Stack.Screen name="Register" component={RegisterScreen} />
                  <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
                  <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
                  <Stack.Screen name="AcceptInvite" component={AcceptInviteScreen} />
                  {/* Readable before an account exists: sign-up links to both. */}
                  <Stack.Screen name="Legal" component={LegalScreen} />
                  <Stack.Screen name="AdoptionAgreement" component={AdoptionAgreementScreen} />
                  {/* The giving pledge (Community FE-G1), readable signed in or out. */}
                  <Stack.Screen name="CommunityGiving" component={CommunityGivingScreen} />
                  <Stack.Screen name="AdoptionList" component={AdoptionListScreen} />
                  <Stack.Screen
                    name="AdoptionListingDetail"
                    component={AdoptionListingDetailScreen}
                  />
                  {/* The forum reads signed out; posting signs a guest in first (FE-F1). */}
                  <Stack.Screen name="Forum" component={ForumScreen} />
                  <Stack.Screen name="ForumTopic" component={ForumTopicScreen} />
                  <Stack.Screen name="Help" component={HelpScreen} />
                </>
              )}
            </Stack.Navigator>
          </AppShell>
        </NavigationContainer>
      </KeyboardProvider>
      {/* The web build's dialog for showAlert (see services/alert.web.ts). Harmless on native,
          where showAlert is the platform dialog and nothing ever reaches this host. */}
      <AlertHost />
      {/* First-run language chooser — asks the user before they interact. */}
      <LanguagePicker visible={!hasChosen} current={language} onSelect={setLanguage} />
      <StatusBar style={isDarkMode ? 'light' : 'auto'} />
    </GestureHandlerRootView>
  );
}

/** Web only: the app name that suffixes every browser tab title. */
const APP_NAME = 'PetBooker';

/**
 * Route name → the translation key for its human title.
 *
 * Only exists for the web build's `document.title`. React Navigation falls back to the raw route
 * name, which put internal identifiers — "MyPets", "BookService", "AdminNewRequests", "MainTabs" —
 * into the browser tab, the bookmark and the history entry. Routes left out here (a transient
 * step, or one with no natural title) just get the app name on its own.
 */
const SCREEN_TITLE_KEYS: Record<string, TranslationKey> = {
  // Tabs
  Home: 'tabs.home',
  Search: 'search.allServices',
  Community: 'community.title',
  PartnerHub: 'partnerHub.title',
  AdminDashboard: 'admin.dashboardTitle',
  Profile: 'profile.title',
  // Browse + booking
  ServiceDetail: 'serviceDetail.title',
  BookService: 'bookService.title',
  ReviewBooking: 'reviewBooking.title',
  MyBookings: 'myBookings.title',
  BookingDetails: 'bookingDetails.title',
  // Account
  MyPets: 'profile.pets',
  HealthRecords: 'health.title',
  PetHealth: 'health.title',
  PetHealthRecordDetail: 'health.detailTitle',
  AddPetHealthRecord: 'health.formTitleAdd',
  EditPetHealthRecord: 'health.formTitleEdit',
  AddPet: 'addPet.titleAdd',
  EditPet: 'addPet.titleEdit',
  Account: 'account.title',
  ChangePassword: 'changePassword.title',
  ChangeEmail: 'changeEmail.title',
  Settings: 'settings.title',
  Notifications: 'notifications.title',
  NotificationSettings: 'profile.notificationSettings',
  Messages: 'messages.title',
  Chat: 'messages.title',
  // Partner
  BecomePartner: 'becomePartner.title',
  PartnerApplication: 'partnerApplication.title',
  MySchedule: 'profile.schedule',
  MyServices: 'myServices.title',
  BusinessProfile: 'businessProfile.title',
  Legal: 'legal.termsTitle',
  AdoptionAgreement: 'agreement.title',
  CommunityGiving: 'giving.title',
  AdoptionList: 'adoption.title',
  AdoptionListingDetail: 'adoption.detailTitle',
  CreateAdoptionListing: 'adoption.formTitleCreate',
  EditAdoptionListing: 'adoption.formTitleEdit',
  RequestAdoption: 'adoption.requestPageTitle',
  MyAdoptions: 'adoption.myTitle',
  AdoptionRequestDetail: 'adoption.requestDetailTitle',
  Forum: 'forum.title',
  ForumTopic: 'forum.topicFallbackTitle',
  CreateForumTopic: 'forum.formNewTitle',
  EditForumTopic: 'forum.formEditTitle',
  Help: 'help.title',
  PaymentMethods: 'payments.methodsTitle',
  NewRequests: 'partnerHub.requests',
  Promotions: 'promotions.title',
  LiveSession: 'liveSession.title',
  // Admin
  AdminNewRequests: 'admin.requestsTitle',
  AdminPartners: 'admin.partners',
  AdminReviews: 'admin.reviewsTitle',
  AdminContentReports: 'admin.reportsTitle',
  BlockedUsers: 'community.blockedTitle',
  AdminAdoptionListings: 'admin.adoptionListingsTitle',
  AdminBookings: 'adminBookings.title',
  AdminCustomers: 'adminCustomers.title',
  AdminPayments: 'adminPayments.title',
  AdminGiving: 'giving.adminTitle',
  AdminCustomerDetails: 'adminCustomers.title',
  TimeOff: 'timeOff.title',
  // Signed out
  Login: 'login.signIn',
  Register: 'register.subtitle',
  VerifyEmail: 'verifyEmail.title',
  AcceptInvite: 'acceptInvite.title',
  ForgotPassword: 'forgotPassword.title',
};

function MainTabs() {
  // Tabs slide horizontally in the direction they sit in the bar — Search → Home brings Home in
  // from the left. See navigation/tabTransition.ts for why a slide, and why a full-width one.
  const slide = useTabSlideOptions();
  const { isProviderProfile, isPartner } = useAuth();

  // A managed ProviderProfile cannot book, so Home and Search are hidden for it (see
  // navigation/navItems.ts). They are still registered as screens — a deep link may target one,
  // and Home is the fallback for an unmapped URL — but the tab it OPENS on has to be one it can
  // use. Landing such an account on Home showed nothing but "Missing permission for command
  // 'HomeMostPopular'" as the first thing after signing in.
  //
  // A partner opens on the Partner Hub too (app review 2026-11-13, finding 33): their day starts
  // with requests and bookings, and Home is a customer's shop window. Home stays one tap away.
  const initialRouteName = isProviderProfile || isPartner ? 'PartnerHub' : 'Home';

  return (
    <Tab.Navigator
      initialRouteName={initialRouteName}
      // The bar is rendered here, once, rather than by each of the five tab screens: inside a
      // scene it would slide away with the page on every switch. See components/shared/TabBar.
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Keeps the built-in bar's measured height at 0. Our `tabBar` above replaces it outright,
        // but `BottomTabBarHeightContext` is still derived from this.
        tabBarStyle: { display: 'none' },
        ...slide,
      }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      {/* Registered for every account (a URL may target it); the bar shows it only once a
          Community area is live, and drops it first when an account has too many tabs. */}
      <Tab.Screen name="Community" component={CommunityScreen} />
      <Tab.Screen name="PartnerHub" component={PartnerHubScreen} />
      <Tab.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    /*
      Safe-area insets are read all over the app — by AppHeader for the status bar and camera
      cutout, by TabBar and StickyFooter for the Android navigation bar — and until now nothing
      here provided them. They resolved only because NativeStackView happens to mount a
      SafeAreaProviderCompat internally, which is an implementation detail of a navigator rather
      than a contract; anything rendered outside the navigator (the toast overlay, the first-run
      language chooser) had no insets at all.

      initialWindowMetrics is what makes the FIRST frame correct. Without it the provider starts at
      zero insets and corrects itself once native reports them, so a screen mounts with its header
      under the status bar and then jumps.
    */
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <LocaleProvider>
          <ToastProvider>
            <AuthProvider>
              <NotificationsProvider>
                <MessagesProvider>
                  <EnumsProvider>
                    <BookingCartProvider>
                      <PlaceProvider>
                        <AppContent />
                      </PlaceProvider>
                    </BookingCartProvider>
                  </EnumsProvider>
                </MessagesProvider>
              </NotificationsProvider>
            </AuthProvider>
          </ToastProvider>
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
