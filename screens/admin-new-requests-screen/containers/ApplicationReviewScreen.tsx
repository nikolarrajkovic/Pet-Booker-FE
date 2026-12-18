import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import { getErrorMessage } from '../../../services/http';
import { formatFileSize, openDocument } from '../../../services/open-document';
import {
  providerTypeValue,
  getServiceProvider,
  providerAddress,
  type ServiceProviderDto,
} from '../../../services/service-providers';
import LocationCard from '../../../components/shared/LocationCard';
import { exactPlace } from '../../../services/place-map';
import { providerToApplication } from '../providerToApplication';
import type { PartnerApplication, ApplicationStatus, ApplicationImage } from '../components';
import { useResponsive } from '../../../hooks/useResponsive';
import BackLink from '../../../components/shared/BackLink';
import { useEscapeToClose } from '../../../hooks/useEscapeToClose';
import { showAlert } from '../../../services/alert';
import {
  approveServiceProvider,
  declineServiceProvider,
  approveCertificate,
} from '../../../services/admin';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { certificateDates } from '../../../services/certificate-dates';
import PrivateImage from '../../../components/shared/PrivateImage';

// Labels are translation keys, resolved with t() at render.
const STATUS_CONFIG: Record<
  ApplicationStatus,
  { labelKey: string; bg: string; text: string; borderColor: string }
> = {
  pending: {
    labelKey: 'admin.statusPending',
    bg: '#FEF9C3',
    text: '#A16207',
    borderColor: '#FDE047',
  },
  approved: {
    labelKey: 'admin.statusApproved',
    bg: '#DCFCE7',
    text: '#15803D',
    borderColor: '#86EFAC',
  },
  rejected: {
    labelKey: 'admin.statusRejected',
    bg: '#FEE2E2',
    text: '#B91C1C',
    borderColor: '#FCA5A5',
  },
};

export default function ApplicationReviewScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { isDarkMode, hex } = useThemeColors();
  const { showError } = useToast();
  const { t, tPlural, tEnum } = useLocale();
  const { isWebLayout } = useResponsive();
  const insets = useSafeAreaInsets();

  // The list row opens the screen at once; the full record replaces it as soon as it loads. The
  // row alone is not enough to review: list rows never carry the government-ID images (or the
  // applicant's phone and motivation), so this screen used to tell the admin "No government ID
  // uploaded" while two were on file.
  const routeApplication: PartnerApplication | undefined = route.params?.application;
  const [application, setApplication] = useState<PartnerApplication | undefined>(routeApplication);
  const [isLoadingFull, setIsLoadingFull] = useState(!!routeApplication?.providerId);
  // The record itself, for the address on a map (the application view model keeps it as text).
  const [record, setRecord] = useState<ServiceProviderDto | null>(null);
  useEffect(() => {
    const id = routeApplication?.providerId;
    if (!id) return;
    let cancelled = false;
    getServiceProvider(id)
      .then((dto) => {
        if (!cancelled) {
          setApplication(providerToApplication(dto));
          setRecord(dto);
        }
      })
      .catch((e) => {
        if (!cancelled) showError(getErrorMessage(e, t('admin.applicationLoadFailed')));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingFull(false);
      });
    return () => {
      cancelled = true;
    };
    // Once per opened application.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeApplication?.providerId]);
  const [idFrontRevealed, setIdFrontRevealed] = useState(false);
  const [idBackRevealed, setIdBackRevealed] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [status, setStatus] = useState<ApplicationStatus>(application?.status ?? 'pending');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Esc dismisses the document viewer. Declared here, above the `!application` guard: a hook
  // after a conditional return runs in a different order between renders.
  useEscapeToClose(!!viewerUri, () => setViewerUri(null));

  if (!application) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>{t('admin.applicationNotFound')}</Text>
      </View>
    );
  }

  const cfg = STATUS_CONFIG[status];
  const bgColor = hex.bg;
  const textColor = hex.text;
  const subTextColor = hex.subtext;
  const borderColor = hex.border;
  const sectionBg = hex.card;
  const dividerColor = isDarkMode ? '#2d3748' : '#F3F4F6';

  const docs = application.documents;
  const providerId = application.providerId ?? Number(application.id);

  const handleApprove = async () => {
    if (!providerId) return;
    setIsSubmitting(true);
    try {
      await approveServiceProvider(providerId);
      await Promise.all((application.certificateIds ?? []).map((cid) => approveCertificate(cid)));
      setStatus('approved');
      navigation.goBack();
    } catch (e) {
      showError(getErrorMessage(e, t('admin.approveFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = () => {
    if (!providerId) return;
    showAlert(t('admin.rejectTitle'), t('admin.rejectMsg', { name: application.applicantName }), [
      { text: t('admin.cancel'), style: 'cancel' },
      {
        text: t('admin.reject'),
        style: 'destructive',
        onPress: async () => {
          setIsSubmitting(true);
          try {
            await declineServiceProvider(providerId, t('admin.declinedByAdmin'));
            setStatus('rejected');
            navigation.goBack();
          } catch (e) {
            showError(getErrorMessage(e, t('admin.rejectFailed')));
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  };

  return (
    <View
      // Transparent on the web design, not the page ground: the shell already paints that ground
      // and the pattern texture behind every screen, and repainting it here covers both.
      style={{ flex: 1, backgroundColor: isWebLayout ? 'transparent' : BRAND_GREEN }}>
      {/* ── Header ── green slab on a phone, a plain page title on the web design ── */}
      <View
        style={{
          backgroundColor: isWebLayout ? 'transparent' : BRAND_GREEN,
          paddingHorizontal: gutter.value,
          paddingTop: isWebLayout ? 32 : insets.top + 12,
          paddingBottom: isWebLayout ? 12 : 28,
          width: '100%',
        }}>
        {isWebLayout && <BackLink />}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          {!isWebLayout && (
            <TouchableOpacity
              accessibilityLabel={t('common.back')}
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: 'rgba(255,255,255,0.25)',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 12,
              }}>
              <Ionicons name="arrow-back" size={20} color={ON_BRAND_GREEN} />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: isWebLayout ? hex.text : ON_BRAND_GREEN,
                fontSize: isWebLayout ? 28 : 20,
                fontWeight: '700',
              }}>
              {t('admin.applicationReview')}
            </Text>
            <Text style={{ color: isWebLayout ? hex.subtext : ON_BRAND_GREEN, fontSize: 13 }}>
              {t('admin.applicationId', { id: application.id })}
            </Text>
          </View>
        </View>
      </View>

      {/* ── Scrollable content ── */}
      <View
        style={{
          flex: 1,
          // Same reason as the root: on the web design the shell's ground and pattern show
          // through, and an opaque sheet here would hide the texture on this screen only.
          backgroundColor: isWebLayout ? 'transparent' : bgColor,
          borderTopLeftRadius: isWebLayout ? 0 : 24,
          borderTopRightRadius: isWebLayout ? 0 : 24,
          marginTop: isWebLayout ? 0 : -20,
        }}>
        <ScrollView
          contentContainerStyle={
            isWebLayout
              ? {
                  paddingHorizontal: gutter.value,
                  paddingTop: 8,
                  paddingBottom: 60,
                  width: '100%',
                }
              : {
                  paddingHorizontal: gutter.value,
                  paddingTop: 20,
                  paddingBottom: 100 + insets.bottom,
                }
          }
          showsVerticalScrollIndicator={false}>
          {/* ── Applicant summary card ── */}
          <View
            style={{
              backgroundColor: sectionBg,
              borderRadius: 16,
              padding: 16,
              marginBottom: 16,
              borderWidth: 1,
              borderColor,
            }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
              }}>
              {/* Avatar (profile photo) + name */}
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                {docs.profilePhoto ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.85}
                    onPress={() => setViewerUri(docs.profilePhoto!.src)}
                    style={{ marginRight: 12 }}>
                    <Image
                      source={{ uri: docs.profilePhoto.src }}
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 26,
                        backgroundColor: dividerColor,
                      }}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : (
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      backgroundColor: dividerColor,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: 12,
                    }}>
                    <Ionicons name="person" size={24} color={subTextColor} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: textColor, fontSize: 18, fontWeight: '700' }}>
                    {application.applicantName}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <Ionicons name="calendar-outline" size={13} color={subTextColor} />
                    <Text style={{ color: subTextColor, fontSize: 12, marginLeft: 4 }}>
                      {t('admin.submittedAt', {
                        date: application.submittedDate,
                        time: application.submittedTime,
                      })}
                    </Text>
                  </View>
                </View>
              </View>
              <View
                style={{
                  backgroundColor: cfg.bg,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderWidth: 1,
                  borderColor: cfg.borderColor,
                  marginLeft: 8,
                }}>
                <Text style={{ color: cfg.text, fontSize: 12, fontWeight: '700' }}>
                  {t(cfg.labelKey as any)}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
              {application.services.map((svc) => (
                <View
                  key={svc}
                  style={{
                    backgroundColor: isDarkMode ? '#1e3a2f' : '#E8F5EF',
                    borderRadius: 20,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                  }}>
                  <Text style={{ color: hex.link, fontSize: 11, fontWeight: '500' }}>
                    {(() => {
                      const v = providerTypeValue(svc);
                      return v != null ? tEnum('serviceProviderType', v, svc) : svc;
                    })()}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* ── Personal Information ── */}
          <SectionCard
            icon="person-outline"
            title={t('admin.personalInformation')}
            sectionBg={sectionBg}
            borderColor={borderColor}
            textColor={textColor}>
            <LabelValueRow
              icon="mail-outline"
              label={t('admin.email')}
              value={application.email}
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <LabelValueRow
              icon="call-outline"
              label={t('admin.phone')}
              value={application.phone}
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <LabelValueRow
              icon="location-outline"
              label={t('admin.address')}
              value={application.address}
              textColor={textColor}
              subTextColor={subTextColor}
            />
            {/* Where the applicant says they are, so a reviewer can see it is a real place. */}
            {record && providerAddress(record) ? (
              <View style={{ marginTop: 12 }}>
                <LocationCard
                  detailed
                  height={180}
                  title={application.applicantName}
                  places={[
                    {
                      ...exactPlace('application', 'business', providerAddress(record))!,
                      label: record.isAddressInherited
                        ? t('placeMap.accountAddress')
                        : t('placeMap.businessAddress'),
                    },
                  ]}
                />
              </View>
            ) : null}
          </SectionCard>

          {/* ── Service Information ── */}
          <SectionCard
            icon="briefcase-outline"
            title={t('admin.serviceInformation')}
            sectionBg={sectionBg}
            borderColor={borderColor}
            textColor={textColor}>
            <View style={{ marginBottom: 10 }}>
              <Text
                style={{ color: subTextColor, fontSize: 11, fontWeight: '600', marginBottom: 2 }}>
                {t('admin.experience')}
              </Text>
              <Text style={{ color: textColor, fontSize: 13 }}>
                {application.yearsOfExperience != null
                  ? tPlural(application.yearsOfExperience, {
                      one: 'admin.yearsValueOne',
                      few: 'admin.yearsValueFew',
                      many: 'admin.yearsValue',
                    })
                  : '—'}
              </Text>
            </View>
            <View style={{ height: 1, backgroundColor: dividerColor, marginBottom: 10 }} />
            <View style={{ marginBottom: 10 }}>
              <Text
                style={{ color: subTextColor, fontSize: 11, fontWeight: '600', marginBottom: 4 }}>
                {t('admin.about')}
              </Text>
              <Text style={{ color: textColor, fontSize: 13, lineHeight: 19 }}>
                {application.bio}
              </Text>
            </View>
            {application.certifications ? (
              <>
                <View style={{ height: 1, backgroundColor: dividerColor, marginBottom: 10 }} />
                <View style={{ marginBottom: 10 }}>
                  <Text
                    style={{
                      color: subTextColor,
                      fontSize: 11,
                      fontWeight: '600',
                      marginBottom: 2,
                    }}>
                    {t('admin.certifications')}
                  </Text>
                  <Text style={{ color: textColor, fontSize: 13 }}>
                    {application.certifications}
                  </Text>
                </View>
              </>
            ) : null}
            <View style={{ height: 1, backgroundColor: dividerColor, marginBottom: 10 }} />
            <View>
              <Text
                style={{ color: subTextColor, fontSize: 11, fontWeight: '600', marginBottom: 2 }}>
                {t('admin.motivation')}
              </Text>
              <Text style={{ color: textColor, fontSize: 13, lineHeight: 19 }}>
                {application.motivation || '—'}
              </Text>
            </View>
          </SectionCard>

          {/* ── Documents & Photos ── */}
          <SectionCard
            icon="document-text-outline"
            title={t('admin.documentsPhotos')}
            sectionBg={sectionBg}
            borderColor={borderColor}
            textColor={textColor}>
            {/* Profile Photo */}
            <DocBlock
              title={t('admin.profilePhoto')}
              icon="person-circle-outline"
              iconBg="#E8F5EF"
              iconColor={BRAND_GREEN}
              isDarkMode={isDarkMode}
              borderColor={borderColor}
              textColor={textColor}>
              {docs.profilePhoto ? (
                <ViewableImage
                  uri={docs.profilePhoto.src}
                  height={180}
                  onPress={() => setViewerUri(docs.profilePhoto!.src)}
                />
              ) : (
                <EmptyDoc text={t('admin.noProfilePhoto')} subTextColor={subTextColor} />
              )}
            </DocBlock>

            {/* Pet Photos */}
            <DocBlock
              title={
                docs.petPhotos.length
                  ? t('admin.petPhotosCount', { n: docs.petPhotos.length })
                  : t('admin.petPhotos')
              }
              icon="paw-outline"
              iconBg="#FEF3C7"
              iconColor="#D97706"
              isDarkMode={isDarkMode}
              borderColor={borderColor}
              textColor={textColor}>
              {docs.petPhotos.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {docs.petPhotos.map((p, i) => (
                    <TouchableOpacity
                      accessibilityRole="button"
                      key={`${p.src}-${i}`}
                      activeOpacity={0.85}
                      onPress={() => setViewerUri(p.src)}
                      style={{ width: '31.7%', aspectRatio: 1 }}>
                      <Image
                        source={{ uri: p.src }}
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: 10,
                          backgroundColor: isDarkMode ? '#1a2332' : '#fff',
                        }}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <EmptyDoc text={t('admin.noPetPhotos')} subTextColor={subTextColor} />
              )}
            </DocBlock>

            {/* Government ID — front & back */}
            <DocBlock
              title={t('admin.governmentId')}
              icon="shield-checkmark-outline"
              iconBg="#EEF2FF"
              iconColor="#6366F1"
              isDarkMode={isDarkMode}
              borderColor={borderColor}
              textColor={textColor}>
              {docs.governmentIdFront || docs.governmentIdBack ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <IdSide
                    label={t('admin.front')}
                    img={docs.governmentIdFront}
                    revealed={idFrontRevealed}
                    onReveal={() => setIdFrontRevealed(true)}
                    onView={setViewerUri}
                    isDarkMode={isDarkMode}
                    textColor={textColor}
                    subTextColor={subTextColor}
                  />
                  <IdSide
                    label={t('admin.back')}
                    img={docs.governmentIdBack}
                    revealed={idBackRevealed}
                    onReveal={() => setIdBackRevealed(true)}
                    onView={setViewerUri}
                    isDarkMode={isDarkMode}
                    textColor={textColor}
                    subTextColor={subTextColor}
                  />
                </View>
              ) : (
                <EmptyDoc
                  text={isLoadingFull ? t('admin.loadingDocuments') : t('admin.noGovernmentId')}
                  subTextColor={subTextColor}
                />
              )}
            </DocBlock>

            {/* Certificates */}
            <DocBlock
              title={
                docs.certificates.length
                  ? t('admin.certificatesCount', { n: docs.certificates.length })
                  : t('admin.certificates')
              }
              icon="ribbon-outline"
              iconBg="#E8F5EF"
              iconColor={BRAND_GREEN}
              isDarkMode={isDarkMode}
              borderColor={borderColor}
              textColor={textColor}
              last>
              {docs.certificates.length ? (
                docs.certificates.map((c, i) => (
                  <View key={`${c.fileSrc}-${i}`} style={{ marginTop: i === 0 ? 0 : 12 }}>
                    <Text style={{ color: textColor, fontSize: 12, fontWeight: '600' }}>
                      {c.name}
                    </Text>
                    {c.issuer ? (
                      <Text style={{ color: subTextColor, fontSize: 11 }}>{c.issuer}</Text>
                    ) : null}
                    {certificateDates(t, c) ? (
                      <Text style={{ color: subTextColor, fontSize: 11 }}>
                        {certificateDates(t, c)}
                      </Text>
                    ) : null}
                    <View style={{ height: 6 }} />
                    {c.isImage ? (
                      <ViewableImage
                        uri={c.fileSrc}
                        height={150}
                        onPress={() => setViewerUri(c.fileSrc)}
                      />
                    ) : (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: isDarkMode ? '#1a2332' : 'white',
                          borderRadius: 8,
                          padding: 10,
                          borderWidth: 1,
                          borderColor,
                        }}>
                        <Ionicons name="document-text-outline" size={22} color={subTextColor} />
                        <View style={{ marginLeft: 10, flex: 1 }}>
                          <Text
                            style={{ color: textColor, fontSize: 12, fontWeight: '500' }}
                            numberOfLines={1}>
                            {c.fileName}
                          </Text>
                          <Text style={{ color: subTextColor, fontSize: 11 }}>
                            {[formatFileSize(c.sizeBytes, t), c.mimeType]
                              .filter(Boolean)
                              .join(' • ')}
                          </Text>
                        </View>
                        <TouchableOpacity
                          accessibilityLabel={t('common.openDocument')}
                          accessibilityRole="button"
                          activeOpacity={0.8}
                          onPress={() => openDocument(c.fileSrc, t)}
                          style={{ padding: 8 }}>
                          <Ionicons name="open-outline" size={20} color={BRAND_GREEN} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))
              ) : (
                <EmptyDoc text={t('admin.noCertificates')} subTextColor={subTextColor} />
              )}
            </DocBlock>
          </SectionCard>

          {/* ── Background Check info box ── */}
          <View
            style={{
              backgroundColor: isDarkMode ? '#1a2d3e' : '#EFF6FF',
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
              flexDirection: 'row',
              alignItems: 'flex-start',
              borderWidth: 1,
              borderColor: isDarkMode ? '#1e40af44' : '#BFDBFE',
            }}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#3B82F6"
              style={{ marginTop: 1 }}
            />
            <View style={{ flex: 1, marginLeft: 10 }}>
              {/* Describes what approving actually does. The previous copy promised "a background
                  check will be conducted as part of the approval process" — a process that does
                  not exist anywhere in the system, stated to the admin as though it were a
                  safeguard they could rely on. What approval really does is publish the provider
                  AND approve every certificate attached to the application in one go. */}
              <Text style={{ color: '#1D4ED8', fontSize: 13, fontWeight: '700', marginBottom: 3 }}>
                {t('admin.beforeYouApprove')}
              </Text>
              <Text
                style={{ color: isDarkMode ? '#93C5FD' : '#3B82F6', fontSize: 12, lineHeight: 18 }}>
                {t('admin.beforeYouApproveMsg')}
              </Text>
            </View>
          </View>
        </ScrollView>

        {/* ── Sticky footer buttons ── */}
        {status === 'pending' && (
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: sectionBg,
              paddingHorizontal: gutter.value,
              paddingTop: 12,
              paddingBottom: insets.bottom > 0 ? insets.bottom : 16,
              borderTopWidth: 1,
              borderTopColor: borderColor,
              flexDirection: 'row',
              gap: 12,
            }}>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.8}
              disabled={isSubmitting}
              onPress={handleReject}
              style={{
                flex: 1,
                paddingVertical: 14,
                borderRadius: 12,
                borderWidth: 1.5,
                borderColor: '#EF4444',
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                opacity: isSubmitting ? 0.6 : 1,
              }}>
              <Ionicons
                name="close-circle-outline"
                size={18}
                color="#EF4444"
                style={{ marginRight: 6 }}
              />
              <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '700' }}>
                {t('admin.reject')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.8}
              disabled={isSubmitting}
              onPress={handleApprove}
              style={{
                flex: 2,
                paddingVertical: 14,
                borderRadius: 12,
                backgroundColor: BRAND_GREEN,
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                opacity: isSubmitting ? 0.7 : 1,
              }}>
              {isSubmitting ? (
                <ActivityIndicator color={ON_BRAND_GREEN} />
              ) : (
                <>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={18}
                    color={ON_BRAND_GREEN}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={{ color: ON_BRAND_GREEN, fontSize: 15, fontWeight: '700' }}>
                    {t('admin.approveApplication')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Status banner for already-processed applications */}
        {status !== 'pending' && (
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: STATUS_CONFIG[status].bg,
              paddingHorizontal: gutter.value,
              paddingTop: 14,
              paddingBottom: insets.bottom > 0 ? insets.bottom : 16,
              borderTopWidth: 1,
              borderTopColor: STATUS_CONFIG[status].borderColor,
              alignItems: 'center',
            }}>
            <Text style={{ color: STATUS_CONFIG[status].text, fontSize: 15, fontWeight: '700' }}>
              {t('admin.applicationStatus', { status: t(STATUS_CONFIG[status].labelKey as any) })}
            </Text>
          </View>
        )}
      </View>

      {/* ── Full-screen image viewer ── */}
      <Modal
        visible={!!viewerUri}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerUri(null)}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setViewerUri(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.93)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}>
          {viewerUri ? (
            // With the session: the viewer also opens the ID, which an anonymous request cannot read.
            <PrivateImage
              uri={viewerUri}
              style={{ width: '100%', height: '82%' }}
              resizeMode="contain"
            />
          ) : null}
          <TouchableOpacity
            accessibilityLabel={t('common.close')}
            accessibilityRole="button"
            onPress={() => setViewerUri(null)}
            style={{
              position: 'absolute',
              top: insets.top + 14,
              right: 18,
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: 'rgba(255,255,255,0.18)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name="close" size={26} color={ON_BRAND_GREEN} />
          </TouchableOpacity>
          <Text
            style={{
              position: 'absolute',
              bottom: insets.bottom + 22,
              color: 'rgba(255,255,255,0.7)',
              fontSize: 12,
            }}>
            Tap anywhere to close
          </Text>
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── Helper components ──────────────────────────────────────────────────────────
function SectionCard({
  icon,
  title,
  children,
  sectionBg,
  borderColor,
  textColor,
}: {
  icon: any;
  title: string;
  children: React.ReactNode;
  sectionBg: string;
  borderColor: string;
  textColor: string;
}) {
  return (
    <View
      style={{
        backgroundColor: sectionBg,
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            backgroundColor: '#E8F5EF',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 10,
          }}>
          <Ionicons name={icon} size={16} color={BRAND_GREEN} />
        </View>
        <Text style={{ color: textColor, fontSize: 15, fontWeight: '700' }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function LabelValueRow({
  icon,
  label,
  value,
  textColor,
  subTextColor,
}: {
  icon: any;
  label: string;
  value: string;
  textColor: string;
  subTextColor: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 }}>
      <Ionicons name={icon} size={16} color={subTextColor} style={{ marginTop: 1 }} />
      <View style={{ marginLeft: 10, flex: 1 }}>
        <Text style={{ color: subTextColor, fontSize: 11, fontWeight: '600', marginBottom: 1 }}>
          {label}
        </Text>
        <Text style={{ color: textColor, fontSize: 13 }}>{value || '—'}</Text>
      </View>
    </View>
  );
}

/** A labelled grey block grouping one document type inside the Documents card. */
function DocBlock({
  title,
  icon,
  iconBg,
  iconColor,
  children,
  isDarkMode,
  borderColor,
  textColor,
  last,
}: {
  title: string;
  icon: any;
  iconBg: string;
  iconColor: string;
  children: React.ReactNode;
  isDarkMode: boolean;
  borderColor: string;
  textColor: string;
  last?: boolean;
}) {
  return (
    <View
      style={{
        backgroundColor: isDarkMode ? '#243447' : '#F9FAFB',
        borderRadius: 12,
        padding: 14,
        marginBottom: last ? 0 : 12,
        borderWidth: 1,
        borderColor,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            backgroundColor: iconBg,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 10,
          }}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        <Text style={{ color: textColor, fontSize: 13, fontWeight: '600' }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** A tappable image that opens the full-screen viewer, with a small "expand" hint. */
function ViewableImage({
  uri,
  height,
  onPress,
}: {
  uri: string;
  height: number;
  onPress: () => void;
}) {
  const { t } = useLocale();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.9}
      onPress={onPress}
      style={{ position: 'relative' }}>
      <Image
        source={{ uri }}
        style={{ width: '100%', height, borderRadius: 10 }}
        resizeMode="cover"
      />
      <View
        style={{
          position: 'absolute',
          bottom: 8,
          right: 8,
          backgroundColor: 'rgba(0,0,0,0.55)',
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
        }}>
        <Ionicons name="expand-outline" size={13} color="white" />
        <Text style={{ color: 'white', fontSize: 11, marginLeft: 4 }}>{t('admin.tapToView')}</Text>
      </View>
    </TouchableOpacity>
  );
}

/** One side (front/back) of the government ID — blurred until revealed, then tappable to view full. */
function IdSide({
  label,
  img,
  revealed,
  onReveal,
  onView,
  isDarkMode,
  textColor,
  subTextColor,
}: {
  label: string;
  img: ApplicationImage | null;
  revealed: boolean;
  onReveal: () => void;
  onView: (uri: string) => void;
  isDarkMode: boolean;
  textColor: string;
  subTextColor: string;
}) {
  const { t } = useLocale();
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: subTextColor, fontSize: 11, fontWeight: '600', marginBottom: 6 }}>
        {label}
      </Text>
      {img ? (
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.9}
          onPress={() => (revealed ? onView(img.src) : onReveal())}
          style={{ position: 'relative' }}>
          {/* The ID is served to the owner or an admin only, so it loads with the session. */}
          <PrivateImage
            uri={img.src}
            style={{ width: '100%', height: 110, borderRadius: 10 }}
            resizeMode="cover"
            blurRadius={revealed ? 0 : 14}
          />
          <View
            style={{
              position: 'absolute',
              bottom: 6,
              right: 6,
              backgroundColor: 'rgba(0,0,0,0.55)',
              borderRadius: 7,
              paddingHorizontal: 7,
              paddingVertical: 3,
              flexDirection: 'row',
              alignItems: 'center',
            }}>
            <Ionicons name={revealed ? 'expand-outline' : 'eye-outline'} size={12} color="white" />
            <Text style={{ color: 'white', fontSize: 10, marginLeft: 3 }}>
              {revealed ? t('admin.view') : t('admin.reveal')}
            </Text>
          </View>
        </TouchableOpacity>
      ) : (
        <View
          style={{
            height: 110,
            borderRadius: 10,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: isDarkMode ? '#4B5563' : '#D1D5DB',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="image-outline" size={20} color={subTextColor} />
          <Text style={{ color: subTextColor, fontSize: 11, marginTop: 4 }}>
            {t('admin.notProvided')}
          </Text>
        </View>
      )}
    </View>
  );
}

function EmptyDoc({ text, subTextColor }: { text: string; subTextColor: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
      <Ionicons name="close-circle-outline" size={16} color={subTextColor} />
      <Text style={{ color: subTextColor, fontSize: 12, marginLeft: 6 }}>{text}</Text>
    </View>
  );
}
