import React from 'react';
import { View } from 'react-native';
import PrivateImage from '../../../components/shared/PrivateImage';
import ServicePhoto from '../../../components/shared/ServicePhoto';

/**
 * One listing photo in the admin queue: a plain image while the listing is public, else through
 * `PrivateImage` with the admin's token (a listing in review is not public, so its files answer
 * 404 to a plain image once BE-H0 gates them).
 */
export default function ListingThumb({
  src,
  isPublic,
  size,
  label,
}: {
  src: string | null | undefined;
  isPublic: boolean;
  size: number;
  label?: string;
}) {
  const style = { width: size, height: size, borderRadius: 10, overflow: 'hidden' as const };
  if (src && !isPublic) {
    return <PrivateImage uri={src} accessibilityLabel={label} resizeMode="cover" style={style} />;
  }
  return (
    <View style={style} accessible={!!label} accessibilityLabel={label}>
      <ServicePhoto uri={src} thumbWidth={240} radiusClass="rounded-none" style={{ flex: 1 }} />
    </View>
  );
}
