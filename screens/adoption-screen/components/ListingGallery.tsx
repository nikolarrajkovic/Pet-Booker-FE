import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import PrivateImage from '../../../components/shared/PrivateImage';
import { useLocale } from '../../../context/LocaleContext';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { AdoptionPhotoDto } from '../../../services/adoption-listings';

type Props = {
  photos: AdoptionPhotoDto[];
  /**
   * `public`: plain images. `private`: the lister's and admins' view of a listing that is not
   * public (`PrivateImage`, with their token). `hidden`: anyone else's view of such a listing,
   * whose photos the API refuses: one placeholder saying why.
   */
  access: 'public' | 'private' | 'hidden';
};

/**
 * A listing's photos, the cover first. Phone: swipe between pages with dots. Web: the main photo
 * with thumbnails under it.
 */
export default function ListingGallery({ photos, access }: Props) {
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const { width } = useWindowDimensions();
  const { hex, subtextColor } = useThemeColors();
  const ordered = [...photos].sort((a, b) => Number(b.isSelected) - Number(a.isSelected));
  const [index, setIndex] = useState(0);

  if (access === 'hidden' || ordered.length === 0) {
    return (
      <View
        style={{ aspectRatio: 4 / 3, maxHeight: 340, backgroundColor: hex.inputBg }}
        className="items-center justify-center rounded-2xl px-6">
        <Ionicons name="images-outline" size={36} color={hex.subtext} />
        {access === 'hidden' ? (
          <Text className={`mt-2 text-center text-sm ${subtextColor}`}>
            {t('adoption.photosUnavailable')}
          </Text>
        ) : null}
      </View>
    );
  }

  const page = (photo: AdoptionPhotoDto, i: number, style: object) => {
    const label = t('adoption.photoN', { n: i + 1, total: ordered.length });
    return access === 'private' ? (
      <PrivateImage
        key={photo.id}
        uri={photo.src}
        accessibilityLabel={label}
        resizeMode="contain"
        style={[style, { backgroundColor: hex.inputBg }]}
      />
    ) : (
      <View key={photo.id} accessible accessibilityLabel={label} style={style}>
        <ServicePhoto
          uri={photo.src}
          fit="contain"
          radiusClass="rounded-none"
          style={{ flex: 1 }}
        />
      </View>
    );
  };

  if (isWebLayout) {
    const current = ordered[Math.min(index, ordered.length - 1)];
    return (
      <View>
        <View className="overflow-hidden rounded-2xl">
          {page(current, index, { width: '100%', aspectRatio: 4 / 3 })}
        </View>
        {ordered.length > 1 ? (
          <View className="mt-2 flex-row flex-wrap" style={{ gap: 8 }}>
            {ordered.map((photo, i) => (
              <Pressable
                key={photo.id}
                accessibilityRole="button"
                accessibilityLabel={t('adoption.photoN', { n: i + 1, total: ordered.length })}
                aria-pressed={i === index}
                accessibilityState={{ selected: i === index }}
                onPress={() => setIndex(i)}
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 10,
                  overflow: 'hidden',
                  borderWidth: 2,
                  borderColor: i === index ? BRAND_GREEN : 'transparent',
                }}>
                {access === 'private' ? (
                  <PrivateImage uri={photo.src} style={{ width: '100%', height: '100%' }} />
                ) : (
                  <ServicePhoto
                    uri={photo.src}
                    fit="cover"
                    thumbWidth={240}
                    radiusClass="rounded-none"
                    style={{ width: '100%', height: '100%' }}
                  />
                )}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  const height = Math.min(width * 0.75, 340);
  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {ordered.map((photo, i) => page(photo, i, { width, height }))}
      </ScrollView>
      {ordered.length > 1 ? (
        <View className="mt-2 flex-row justify-center" style={{ gap: 6 }}>
          {ordered.map((photo, i) => (
            <View
              key={photo.id}
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: i === index ? BRAND_GREEN : hex.border,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
