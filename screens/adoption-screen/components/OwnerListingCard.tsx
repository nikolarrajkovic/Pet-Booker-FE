import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import PrivateImage from '../../../components/shared/PrivateImage';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import type { AdoptionListingDto } from '../../../services/adoption-listings';
import { ApprovalStatus } from '../../../services/service-providers';
import { isStale, listingIsPublic, type BadgeTone } from '../adoptionFormat';
import BadgePill from './BadgePill';

type Props = {
  listing: AdoptionListingDto;
  today: string;
  href?: string;
  onPress: (event?: any) => void;
  /** Shown under the card, outside its link: the "Still available?" row (FE-A8). */
  below?: React.ReactNode;
};

/**
 * One of the member's own listings in My adoptions (backend `docs/community/adoption-frontend.md`
 * §6.3.5): a whole-card link to its page with where it stands (in review, declined, taken down, or
 * its adoption status) and how many people are waiting for an answer. A listing that isn't public
 * loads its photo with the member's session; one hidden for want of a confirmation says so.
 */
function OwnerListingCard({ listing, today, href, onPress, below }: Props) {
  const { t, tEnum, tPlural } = useLocale();
  const { textColor, subtextColor, cardBg, borderColor, hex } = useThemeColors();
  const isPublic = listingIsPublic(listing, today);
  const badges: { key: string; tone: BadgeTone; label: string }[] = [];
  if (listing.takenDown) {
    badges.push({ key: 'takenDown', tone: 'red', label: t('adoption.takenDownBadge') });
  } else {
    if (listing.approvalStatus === ApprovalStatus.Pending) {
      badges.push({ key: 'review', tone: 'blue', label: t('adoption.inReviewBadge') });
    } else if (listing.approvalStatus === ApprovalStatus.Declined) {
      badges.push({ key: 'declined', tone: 'red', label: t('adoption.declinedBadge') });
    }
    badges.push({
      key: 'status',
      tone: 'grey',
      label: tEnum('adoptionListingStatus', listing.status, ''),
    });
    if (isStale(listing, today)) {
      badges.push({ key: 'stale', tone: 'amber', label: t('adoption.staleBadge') });
    }
  }
  const open = listing.openRequestCount ?? 0;
  const thumbStyle = { width: 72, height: 72, borderRadius: 12 };

  return (
    <View style={{ marginBottom: 12, gap: 8 }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[listing.title, ...badges.map((b) => b.label)].join(', ')}
        {...(href ? { href } : {})}
        onPress={onPress}
        style={({ hovered }: any) => ({ opacity: hovered ? 0.92 : 1 })}
        className={`rounded-2xl border p-3 ${cardBg} ${borderColor}`}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          {listing.photoUrl && !isPublic ? (
            <PrivateImage uri={listing.photoUrl} style={thumbStyle} resizeMode="cover" />
          ) : (
            <ServicePhoto
              uri={listing.photoUrl}
              fit="cover"
              thumbWidth={240}
              radiusClass="rounded-xl"
              iconSize={22}
              style={thumbStyle}
            />
          )}
          <View style={{ flex: 1 }}>
            <Text className={`text-base font-semibold ${textColor}`} numberOfLines={2}>
              {listing.title}
            </Text>
            <View className="mt-1 flex-row flex-wrap" style={{ gap: 6 }}>
              {badges.map((b) => (
                <BadgePill key={b.key} tone={b.tone} label={b.label} />
              ))}
              {open > 0 ? (
                <BadgePill
                  tone="brand"
                  label={tPlural(open, {
                    one: 'adoption.requestsCountOne',
                    few: 'adoption.requestsCountFew',
                    many: 'adoption.requestsCount',
                  })}
                />
              ) : null}
            </View>
            {listing.city ? (
              <Text className={`mt-1 text-xs ${subtextColor}`} numberOfLines={1}>
                {[listing.city, listing.municipality].filter(Boolean).join(', ')}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={hex.subtext} />
        </View>
      </Pressable>
      {below}
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(OwnerListingCard);
