import React from 'react';
import { Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ResponsiveModal from '../shared/ResponsiveModal';
import PrivateImage from '../shared/PrivateImage';
import { useLocale } from '../../context/LocaleContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useBottomInset, useTopInset } from '../../hooks/useSafeAreaSpacing';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { resolveImageUrl } from '../../services/service-providers';
import type { PetHealthRecordAttachmentDto } from '../../services/pet-health-records';

type Props = {
  attachment: PetHealthRecordAttachmentDto | null;
  onClose: () => void;
  /** Opens the original through a signed link (B23): a new tab on the web, the browser on a phone. */
  onOpen: (attachment: PetHealthRecordAttachmentDto) => void;
};

/**
 * One photo of a health record, large: a full-screen sheet on a phone, a dialog on the web. The
 * image loads with the session (`PrivateImage`); "Open" hands the original to the browser, where it
 * can be zoomed or saved.
 */
export default function AttachmentViewer({ attachment, onClose, onOpen }: Props) {
  const { t } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { height: windowHeight } = useWindowDimensions();
  // The web dialog is at most 90% of the window less the backdrop's 24 px padding on each side:
  // the image takes what the header and the Open button leave (about 150 px), up to 560 px, so
  // Open is never cut off on a short window.
  const webImageHeight = Math.max(200, Math.min(560, Math.round((windowHeight - 48) * 0.9) - 150));

  return (
    <ResponsiveModal visible={attachment !== null} onClose={onClose} dialogWidth={900}>
      {attachment ? (
        <View style={{ flex: isWebLayout ? undefined : 1 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 16,
              paddingVertical: 12,
              paddingTop: isWebLayout ? 12 : topInset + 12,
              borderBottomWidth: 1,
              borderBottomColor: hex.border,
            }}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={{
                flex: 1,
                marginRight: 12,
                fontSize: 16,
                fontWeight: '700',
                color: hex.text,
              }}>
              {attachment.name}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={onClose}
              hitSlop={8}
              style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={24} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
            </TouchableOpacity>
          </View>
          <View
            style={{
              flex: isWebLayout ? undefined : 1,
              height: isWebLayout ? webImageHeight : undefined,
              padding: 12,
              backgroundColor: isDarkMode ? '#0B1220' : '#F3F4F6',
            }}>
            <PrivateImage
              uri={resolveImageUrl(attachment.src)}
              accessibilityLabel={attachment.name}
              resizeMode="contain"
              style={{ width: '100%', height: '100%' }}
            />
          </View>
          <View
            style={{
              padding: 16,
              paddingBottom: isWebLayout ? 16 : bottomInset + 16,
              borderTopWidth: 1,
              borderTopColor: hex.border,
            }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => onOpen(attachment)}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 14,
                backgroundColor: BRAND_GREEN,
              }}>
              <Ionicons name="open-outline" size={18} color={ON_BRAND_GREEN} />
              <Text
                style={{ marginLeft: 8, fontSize: 15, fontWeight: '700', color: ON_BRAND_GREEN }}>
                {t('health.open')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </ResponsiveModal>
  );
}
