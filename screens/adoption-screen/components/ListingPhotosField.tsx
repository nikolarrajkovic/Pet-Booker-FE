import React from 'react';
import { Image, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { apiFileUrl, uploadSizeOf } from '../../../services/files';
import {
  ADOPTION_MAX_PHOTOS,
  ADOPTION_MAX_PHOTO_BYTES,
  type ListingPhotoInput,
} from '../../../services/adoption-listings';

type Props = {
  photos: ListingPhotoInput[];
  onChange: (photos: ListingPhotoInput[]) => void;
  /** A photo was skipped for being over 10 MB. */
  onTooBig: () => void;
  disabled?: boolean;
  error?: string;
  note?: string;
};

// A saved photo's address is a stored `/files/…` path: give it the API's host.
const srcOf = (p: ListingPhotoInput) =>
  p.kind === 'local' ? p.uri : apiFileUrl(p.kind === 'kept' ? p.photo.src : p.src);

/**
 * A listing's photos (1–10): pick several at once, tap one to make it the cover, remove any.
 * Picked photos stay on the device as data URIs and upload when the form is sent.
 */
export default function ListingPhotosField({
  photos,
  onChange,
  onTooBig,
  disabled,
  error,
  note,
}: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const room = ADOPTION_MAX_PHOTOS - photos.length;

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      quality: 0.7,
      base64: true,
    });
    if (result.canceled) return;
    const picked: ListingPhotoInput[] = [];
    for (const asset of result.assets.slice(0, room)) {
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      const sizeBytes = uploadSizeOf({ uri, sizeBytes: asset.fileSize ?? undefined }) ?? undefined;
      if ((sizeBytes ?? 0) > ADOPTION_MAX_PHOTO_BYTES) {
        onTooBig();
        continue;
      }
      picked.push({
        kind: 'local',
        uri,
        fileName: asset.fileName ?? undefined,
        sizeBytes,
        isSelected: false,
      });
    }
    const next = [...photos, ...picked];
    if (next.length && !next.some((p) => p.isSelected)) next[0] = { ...next[0], isSelected: true };
    onChange(next);
  };

  const setCover = (index: number) =>
    onChange(photos.map((p, i) => ({ ...p, isSelected: i === index })));
  const remove = (index: number) => {
    const next = photos.filter((_, i) => i !== index);
    if (next.length && !next.some((p) => p.isSelected)) next[0] = { ...next[0], isSelected: true };
    onChange(next);
  };

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text }}>
        {t('adoption.photosLabel')} <Text style={{ color: '#EF4444' }}>*</Text>
      </Text>
      <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 2, marginBottom: 6 }}>
        {t('adoption.photosHint')}
      </Text>
      {note ? <Text style={{ fontSize: 13, color: hex.text, marginBottom: 6 }}>{note}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((photo, index) => (
          <View key={`${srcOf(photo)}-${index}`} style={{ width: '30%' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('adoption.photoN', { n: index + 1, total: photos.length })}
              accessibilityState={{ selected: photo.isSelected, disabled }}
              disabled={disabled}
              onPress={() => setCover(index)}>
              <Image
                source={{ uri: srcOf(photo) }}
                style={{
                  width: '100%',
                  height: 96,
                  borderRadius: 12,
                  borderWidth: photo.isSelected ? 2 : 0,
                  borderColor: BRAND_GREEN,
                }}
              />
            </Pressable>
            {photo.isSelected ? (
              <Text
                style={{
                  textAlign: 'center',
                  fontSize: 11,
                  fontWeight: '700',
                  color: BRAND_GREEN,
                  marginTop: 2,
                }}>
                {t('adoption.coverBadge')}
              </Text>
            ) : null}
            {!disabled ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('adoption.removePhoto')}
                onPress={() => remove(index)}
                style={{ position: 'absolute', top: -8, right: -8 }}
                className="h-6 w-6 items-center justify-center rounded-full bg-red-500">
                <Ionicons name="close" size={16} color="white" />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
        {room > 0 && !disabled ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('adoption.addPhotos')}
            onPress={pick}
            style={{
              width: '30%',
              height: 96,
              borderRadius: 12,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: error ? '#EF4444' : hex.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons
              name="cloud-upload-outline"
              size={26}
              color={error ? '#EF4444' : hex.subtext}
            />
            <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 4 }}>
              {t('adoption.addPhotos')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{error}</Text> : null}
    </View>
  );
}
