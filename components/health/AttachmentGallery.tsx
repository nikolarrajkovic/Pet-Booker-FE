import React, { useState } from 'react';
import { Pressable, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrivateImage from '../shared/PrivateImage';
import AttachmentViewer from './AttachmentViewer';
import { useLocale } from '../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { formatFileSize } from '../../services/open-document';
import { openPrivateFile } from '../../services/private-files';
import { resolveImageUrl, thumbnailUrl } from '../../services/service-providers';
import {
  getPetHealthAttachmentLink,
  isPdfAttachment,
  type PetHealthRecordAttachmentDto,
} from '../../services/pet-health-records';

type Props = {
  recordId: number;
  attachments: PetHealthRecordAttachmentDto[];
};

const TILE = 96;

/**
 * A health record's files on its page (FE-H3): photos as tiles that open large in
 * `AttachmentViewer`, PDFs as rows with "Open PDF". Every file is private to the pet's owner, so
 * tiles load with the session (`PrivateImage`), and opening an original asks the API for a
 * five-minute link first (`openPrivateFile`, behaviour B23).
 */
export default function AttachmentGallery({ recordId, attachments }: Props) {
  const { t } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const [viewing, setViewing] = useState<PetHealthRecordAttachmentDto | null>(null);

  const images = attachments.filter((a) => !isPdfAttachment(a));
  const pdfs = attachments.filter(isPdfAttachment);
  const open = (attachment: PetHealthRecordAttachmentDto) =>
    openPrivateFile(() => getPetHealthAttachmentLink(recordId, attachment.id), t);

  return (
    <View>
      {images.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((a) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={t('health.viewPhoto', { name: a.name })}
              onPress={() => setViewing(a)}
              style={({ hovered, pressed }: any) => ({
                width: TILE,
                height: TILE,
                borderRadius: 12,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: hovered ? BRAND_GREEN : hex.border,
                opacity: pressed ? 0.85 : 1,
                cursor: 'pointer',
              })}>
              <PrivateImage
                uri={thumbnailUrl(resolveImageUrl(a.src), 240)}
                resizeMode="cover"
                style={{ width: TILE, height: TILE }}
              />
            </Pressable>
          ))}
        </View>
      ) : null}

      {pdfs.map((a, index) => (
        <View
          key={a.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: images.length > 0 || index > 0 ? 10 : 0,
            padding: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: hex.border,
          }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDarkMode ? '#3B1D1D' : '#FEE2E2',
            }}>
            <Ionicons name="document-text-outline" size={20} color="#DC2626" />
          </View>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: '600', color: hex.text }}>
              {a.name}
            </Text>
            {a.sizeBytes ? (
              <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 2 }}>
                {formatFileSize(a.sizeBytes, t)}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('health.openPdfNamed', { name: a.name })}
            onPress={() => open(a)}
            style={{
              minHeight: 40,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: BRAND_GREEN,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: BRAND_GREEN }}>
              {t('health.openPdf')}
            </Text>
          </TouchableOpacity>
        </View>
      ))}

      <AttachmentViewer attachment={viewing} onClose={() => setViewing(null)} onOpen={open} />
    </View>
  );
}
