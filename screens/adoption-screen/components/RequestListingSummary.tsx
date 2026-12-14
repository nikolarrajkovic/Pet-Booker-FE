import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import PrivateImage from '../../../components/shared/PrivateImage';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { speciesLabel } from '../../../services/pets';
import {
  AdoptionListingStatus,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import type { AdoptionListingCardDto } from '../../../services/adoption-requests';
import { ApprovalStatus } from '../../../services/service-providers';

type Props = {
  card: AdoptionListingCardDto;
  /** The requester's view: a listing that isn't public any more shows no photo. */
  asRequester: boolean;
  /** Opens the listing; absent when it may not be opened from here. */
  link?: { href?: string; onPress: (event?: any) => void };
  size?: number;
};

/** A whole listing read as the card a request carries (the request form's header). */
export function toListingCard(dto: AdoptionListingDto): AdoptionListingCardDto {
  return {
    id: dto.id,
    title: dto.title,
    name: dto.name,
    species: dto.species,
    speciesDetail: dto.speciesDetail,
    breed: dto.breed,
    sex: dto.sex,
    city: dto.city,
    photoUrl: dto.photoUrl,
    status: dto.status,
    approvalStatus: dto.approvalStatus,
    takenDown: dto.takenDown,
    reservedAt: dto.reservedAt,
    listedBy: dto.listedBy,
    purpose: dto.purpose,
    fosterWeeks: dto.fosterWeeks,
  };
}

/** Whether the listing behind a request is public, so its photo loads for anyone. */
export function cardIsPublic(card: AdoptionListingCardDto): boolean {
  return (
    card.approvalStatus === ApprovalStatus.Approved &&
    !card.takenDown &&
    card.status !== AdoptionListingStatus.Withdrawn &&
    // A foster listing whose animal is in a temporary home is not public (fostering.md §3.6).
    card.status !== AdoptionListingStatus.Fostered
  );
}

/**
 * The animal a request is about: a thumb, the title and what it is. For the requester of a
 * taken-down listing the server sends no title, city or photo, and the row says the listing was
 * removed by moderators, with only the species.
 */
export default function RequestListingSummary({ card, asRequester, link, size = 56 }: Props) {
  const { t, tEnum } = useLocale();
  const { textColor, subtextColor, hex } = useThemeColors();
  const removed = asRequester && card.takenDown;
  const isPublic = cardIsPublic(card);
  const title = removed ? t('adoption.removedListing') : (card.title ?? t('adoption.thisAnimal'));
  const facts = [
    speciesLabel(tEnum, card.species, card.speciesDetail),
    removed ? null : card.breed?.trim(),
    removed ? null : card.city,
  ]
    .filter(Boolean)
    .join(' · ');
  const thumbStyle = { width: size, height: size, borderRadius: 12 };

  const thumb =
    card.photoUrl && !isPublic && !asRequester ? (
      <PrivateImage uri={card.photoUrl} style={thumbStyle} resizeMode="cover" />
    ) : (
      <ServicePhoto
        uri={removed || (!isPublic && asRequester) ? null : card.photoUrl}
        fit="cover"
        thumbWidth={240}
        radiusClass="rounded-xl"
        iconSize={20}
        style={thumbStyle}
      />
    );

  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {thumb}
      <View style={{ flex: 1 }}>
        <Text className={`text-base font-semibold ${textColor}`} numberOfLines={2}>
          {title}
        </Text>
        {facts ? (
          <Text className={`mt-0.5 text-sm ${subtextColor}`} numberOfLines={1}>
            {facts}
          </Text>
        ) : null}
      </View>
      {link ? <Ionicons name="chevron-forward" size={18} color={hex.subtext} /> : null}
    </View>
  );

  if (!link) return body;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      {...(link.href ? { href: link.href } : {})}
      onPress={link.onPress}
      style={({ hovered }: any) => ({ opacity: hovered ? 0.85 : 1, minHeight: 44 })}>
      {body}
    </Pressable>
  );
}
