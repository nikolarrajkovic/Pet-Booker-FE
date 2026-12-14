import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrivateImage from '../../../components/shared/PrivateImage';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import {
  nextPickKey,
  pickHealthPdfs,
  pickHealthPhotos,
  type PickedFile,
} from '../../../services/attachment-picker';
import { formatFileSize } from '../../../services/open-document';
import {
  HEALTH_ATTACHMENT_MAX,
  HEALTH_ATTACHMENT_MAX_BYTES,
  isPdfAttachment,
  type AttachmentInput,
} from '../../../services/pet-health-records';
import { resolveImageUrl, thumbnailUrl } from '../../../services/service-providers';

type Props = {
  value: AttachmentInput[];
  onChange: (value: AttachmentInput[]) => void;
  disabled?: boolean;
};

const TILE = 96;

const nameOf = (item: AttachmentInput) =>
  item.kind === 'kept' ? item.attachment.name : item.fileName;
const keyOf = (item: AttachmentInput) =>
  item.kind === 'kept' ? `kept-${item.attachment.id}` : item.key;
const isPdf = (item: AttachmentInput) =>
  item.kind === 'kept' ? isPdfAttachment(item.attachment) : item.mimeType === 'application/pdf';
const sizeOf = (item: AttachmentInput) =>
  item.kind === 'kept' ? item.attachment.sizeBytes : item.sizeBytes;

/**
 * A health record's files in its form (FE-H3, backend `docs/community/health-records.md` §6.6): up to
 * ten photos and PDFs, 9 MB each, picked here and uploaded when the record is saved. Under them, the
 * privacy line and, always shown, the hint to cover the JMBG on a passport or registration form:
 * PetBooker never wants to hold it.
 */
export default function AttachmentPicker({ value, onChange, disabled }: Props) {
  const { t } = useLocale();
  const { showError, showInfo } = useToast();
  const { hex, isDarkMode } = useThemeColors();
  const room = HEALTH_ATTACHMENT_MAX - value.length;

  const add = async (pick: (limit: number) => Promise<PickedFile[] | null>) => {
    if (room <= 0) return;
    let files: PickedFile[] | null;
    try {
      files = await pick(room);
    } catch {
      return;
    }
    if (!files || files.length === 0) return;
    const accepted: AttachmentInput[] = [];
    for (const file of files) {
      if ((file.sizeBytes ?? 0) > HEALTH_ATTACHMENT_MAX_BYTES) {
        showError(t('health.attachmentTooBig', { name: file.fileName }));
        continue;
      }
      accepted.push({ kind: 'local', key: nextPickKey(), ...file });
    }
    const kept = accepted.slice(0, room);
    if (accepted.length > kept.length) showInfo(t('health.attachmentTooMany'));
    if (kept.length > 0) onChange([...value, ...kept]);
  };

  const remove = (key: string) => onChange(value.filter((item) => keyOf(item) !== key));

  const addButton = (
    icon: 'image-outline' | 'document-attach-outline',
    label: string,
    onPress: () => void
  ) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || room <= 0 }}
      disabled={disabled || room <= 0}
      onPress={onPress}
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: hex.border,
        backgroundColor: hex.card,
        opacity: disabled || room <= 0 ? 0.5 : 1,
      }}>
      <Ionicons name={icon} size={18} color={BRAND_GREEN} />
      <Text style={{ marginLeft: 8, fontSize: 14, fontWeight: '600', color: hex.text }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text }}>
        {t('health.attachments')}
      </Text>
      <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 2, marginBottom: 8 }}>
        {t('health.attachmentLimit')}
      </Text>

      {value.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          {value.map((item) => {
            const key = keyOf(item);
            const name = nameOf(item);
            const size = sizeOf(item);
            return (
              <View key={key} style={{ width: TILE }}>
                {isPdf(item) ? (
                  <View
                    style={{
                      width: TILE,
                      height: TILE,
                      borderRadius: 12,
                      padding: 8,
                      borderWidth: 1,
                      borderColor: hex.border,
                      backgroundColor: isDarkMode ? '#3B1D1D' : '#FEF2F2',
                      justifyContent: 'space-between',
                    }}>
                    <Ionicons name="document-text-outline" size={24} color="#DC2626" />
                    <View>
                      <Text
                        numberOfLines={2}
                        style={{ fontSize: 11, fontWeight: '600', color: hex.text }}>
                        {name}
                      </Text>
                      {size ? (
                        <Text style={{ fontSize: 10, color: hex.subtext }}>
                          {formatFileSize(size, t)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : item.kind === 'kept' ? (
                  <PrivateImage
                    uri={thumbnailUrl(resolveImageUrl(item.attachment.src), 240)}
                    accessibilityLabel={name}
                    resizeMode="cover"
                    style={{ width: TILE, height: TILE, borderRadius: 12 }}
                  />
                ) : (
                  <Image
                    source={{ uri: item.uri }}
                    accessibilityLabel={name}
                    style={{ width: TILE, height: TILE, borderRadius: 12 }}
                  />
                )}
                {!disabled ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('health.removeAttachment', { name })}
                    onPress={() => remove(key)}
                    hitSlop={6}
                    style={{ position: 'absolute', top: -8, right: -8 }}
                    className="h-6 w-6 items-center justify-center rounded-full bg-red-500">
                    <Ionicons name="close" size={16} color="white" />
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {addButton('image-outline', t('health.addPhoto'), () => add(pickHealthPhotos))}
        {addButton('document-attach-outline', t('health.addPdf'), () => add(pickHealthPdfs))}
      </View>

      <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 10 }}>
        {t('health.attachmentsPrivate')}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          marginTop: 8,
          padding: 10,
          borderRadius: 10,
          backgroundColor: isDarkMode ? '#3A2E12' : '#FEF3C7',
        }}>
        <Ionicons name="eye-off-outline" size={16} color="#B45309" style={{ marginTop: 1 }} />
        <Text
          style={{
            flex: 1,
            marginLeft: 8,
            fontSize: 12,
            color: isDarkMode ? '#FCD34D' : '#92400E',
          }}>
          {t('health.attachmentsJmbgHint')}
        </Text>
      </View>
    </View>
  );
}
