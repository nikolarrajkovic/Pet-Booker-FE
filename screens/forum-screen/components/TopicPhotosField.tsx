import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { apiFileUrl, uploadSizeOf } from '../../../services/files';
import {
  FORUM_MAX_PHOTOS,
  FORUM_MAX_PHOTO_BYTES,
  type TopicPhotoInput,
} from '../../../services/forum';

type Props = {
  photos: TopicPhotoInput[];
  onChange: (photos: TopicPhotoInput[]) => void;
  /** A photo was skipped for being over 10 MB. */
  onTooBig: () => void;
  disabled?: boolean;
};

// A saved photo's address is a stored `/files/…` path: give it the API's host.
const srcOf = (p: TopicPhotoInput) => (p.kind === 'local' ? p.uri : apiFileUrl(p.photo.src));

/**
 * A topic's photos (optional, up to four; forum.md §6.3): pick several at once, remove any. The
 * first shows in the list. Picked photos stay on the device and upload when the topic is posted.
 */
export default function TopicPhotosField({ photos, onChange, onTooBig, disabled }: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const room = FORUM_MAX_PHOTOS - photos.length;

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      quality: 0.7,
      base64: true,
    });
    if (result.canceled) return;
    const picked: TopicPhotoInput[] = [];
    for (const asset of result.assets.slice(0, room)) {
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      const sizeBytes = uploadSizeOf({ uri, sizeBytes: asset.fileSize ?? undefined }) ?? undefined;
      if ((sizeBytes ?? 0) > FORUM_MAX_PHOTO_BYTES) {
        onTooBig();
        continue;
      }
      picked.push({ kind: 'local', uri, fileName: asset.fileName ?? undefined, sizeBytes });
    }
    onChange([...photos, ...picked]);
  };

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text }}>{t('forum.photos')}</Text>
      <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 2, marginBottom: 6 }}>
        {t('forum.photosHint')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((photo, index) => (
          <View key={`${srcOf(photo)}-${index}`} style={{ width: 96 }}>
            <Image
              source={{ uri: srcOf(photo) }}
              style={{ width: 96, height: 96, borderRadius: 12 }}
            />
            {!disabled ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('forum.removePhoto')}
                onPress={() => onChange(photos.filter((_, i) => i !== index))}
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
            accessibilityLabel={t('forum.addPhoto')}
            onPress={pick}
            style={{
              width: 96,
              height: 96,
              borderRadius: 12,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: hex.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name="image-outline" size={26} color={hex.subtext} />
            <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 4 }}>
              {t('forum.addPhoto')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
