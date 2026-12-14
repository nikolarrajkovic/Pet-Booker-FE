import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { fileToDataUri, uploadSizeOf } from './files';

/**
 * Picking files for a health record (FE-H3, backend `docs/community/health-records.md` §6.6): photos
 * from the library, PDFs from the files app. A picked file stays on the device until the record is
 * saved. Photos come back as JPEG data URIs (no HEIC reaches the API); a PDF is a file URI on a
 * phone and, on the web, the browser's `File` read into a data URI, the form the web upload takes.
 *
 * In `services/` because the web differs only in capability (DocumentPicker hands a `File` there),
 * which the conventions scan of `screens/` and `components/` would otherwise have to allow.
 */

export type PickedFile = {
  uri: string;
  fileName: string;
  mimeType: string;
  /** Bytes, when the picker or the data URI tells; undefined for a native URI with no size. */
  sizeBytes?: number;
};

let picked = 0;
/** A key for a picked file that stays the same while the form lives (list keys, removal). */
export const nextPickKey = () => `picked-${Date.now()}-${(picked += 1)}`;

/** Up to `limit` photos; null when the person cancelled. */
export async function pickHealthPhotos(limit: number): Promise<PickedFile[] | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 0.8,
    base64: true,
  });
  if (result.canceled) return null;
  return result.assets.slice(0, limit).map((asset, i) => {
    const mimeType = asset.mimeType ?? 'image/jpeg';
    const uri = asset.base64 ? `data:${mimeType};base64,${asset.base64}` : asset.uri;
    const fileName = asset.fileName ?? `photo-${i + 1}.${mimeType === 'image/png' ? 'png' : 'jpg'}`;
    // A data URI's own length is what uploads (the picker re-encodes; `fileSize` is the original).
    const sizeBytes =
      uploadSizeOf(asset.base64 ? { uri } : { uri, sizeBytes: asset.fileSize ?? undefined }) ??
      undefined;
    return { uri, fileName, mimeType, sizeBytes };
  });
}

/** Up to `limit` PDFs; null when the person cancelled. */
export async function pickHealthPdfs(limit: number): Promise<PickedFile[] | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets) return null;
  const files: PickedFile[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    let uri = asset.uri;
    // On the web DocumentPicker exposes the browser's File: read it into a data URI.
    const webFile = (asset as { file?: File }).file;
    if (Platform.OS === 'web' && webFile) uri = await fileToDataUri(webFile);
    files.push({
      uri,
      fileName: asset.name ?? 'document.pdf',
      mimeType: asset.mimeType ?? 'application/pdf',
      sizeBytes: asset.size ?? uploadSizeOf({ uri }) ?? undefined,
    });
  }
  return files;
}
