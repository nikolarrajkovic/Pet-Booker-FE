import { Platform } from 'react-native';
import { ApiError, apiAuthFetch, getApiBaseUrl, parseApiError } from './http';

/**
 * Maps a MIME type to a file extension.
 */
function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'application/pdf': 'pdf',
  };
  return map[mime] ?? mime.split('/')[1] ?? 'bin';
}

/**
 * Converts a base64 data URI (e.g. "data:image/jpeg;base64,/9j/...") into a
 * File object without making any network/blob-URL request.
 */
function dataUriToFile(dataUri: string, name: string): File {
  const [header, base64] = dataUri.split(',');
  const type = header.split(':')[1].split(';')[0];
  const ext = mimeToExt(type);
  // Ensure the name always carries the correct extension.
  const nameWithExt = name.includes('.') ? name : `${name}.${ext}`;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], nameWithExt, { type });
}

/**
 * A stored file's address as an image can load it. The API answers a file's address as a path on
 * itself (`/files/abc.png`), and the web app runs on another host (the Sandbox serves it from
 * `app.…`), so a relative path is asked of the web server, which answers with the app's own page:
 * an image that never draws. Until 2026-12-15 the Community screens passed those paths through, so
 * no adoption, forum or report photo showed on the web. A path starting with `/` gets the API's
 * origin; an absolute address and a `data:`, `file:` or `blob:` URI (a photo picked on this device)
 * pass through untouched, and so does an empty one.
 */
export function apiFileUrl<T extends string | null | undefined>(src: T): T | string {
  if (!src || !src.startsWith('/') || src.startsWith('//')) return src;
  try {
    return `${getApiBaseUrl()}${src}`;
  } catch {
    return src;
  }
}

/**
 * Reads a browser `File` (what DocumentPicker hands back on the web) as a base64 data URI with
 * FileReader: in memory, no network. The web upload path takes data URIs.
 */
export function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export type UploadedFile = {
  id: string;
  src: string;
  originalName: string;
  // Backend enum (0=Unknown, 1=JPEG, 2=PNG, 3=WebP) — often 0; prefer mimeType
  contentType: number;
  mimeType: string;
  sizeBytes: number;
};

/**
 * Uploads an image (or any file) to /files/upload.
 *
 * @param uri      - Local file URI from expo-image-picker / expo-document-picker
 * @param fileName - Original file name (e.g. "photo.jpg"). Falls back to the last segment of the URI.
 * @param mimeType - MIME type (e.g. "image/jpeg"). Defaults to "image/jpeg".
 */
export async function uploadFile(
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<UploadedFile> {
  const url = `${getApiBaseUrl()}/files/upload`;

  const formData = new FormData();
  if (Platform.OS === 'web') {
    const detectedMime = uri.split(',')[0].split(':')[1].split(';')[0];
    const ext = mimeToExt(detectedMime);
    const webName = fileName ?? `upload.${ext}`;
    const file = dataUriToFile(uri, webName);
    formData.append('file', file);
  } else {
    // React Native requires the { uri, name, type } object shape when appending a file
    const name = fileName ?? uri.split('/').pop() ?? 'upload';
    const type = mimeType ?? 'image/jpeg';
    formData.append('file', { uri, name, type } as unknown as Blob);
  }

  const response = await apiAuthFetch(url, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseApiError(response, `File upload failed (${response.status}).`, 'uploadFile')
    );
  }

  return response.json() as Promise<UploadedFile>;
}

/**
 * Uploads multiple files to /files/upload/bulk in a single request.
 *
 * @param files - Array of { uri, fileName?, mimeType? } descriptors
 */
export async function uploadFilesBulk(
  files: { uri: string; fileName?: string; mimeType?: string }[]
): Promise<UploadedFile[]> {
  const url = `${getApiBaseUrl()}/files/upload/bulk`;

  const formData = new FormData();

  if (Platform.OS === 'web') {
    for (const { uri, fileName } of files) {
      const mimeType = uri.split(',')[0].split(':')[1].split(';')[0];
      const ext = mimeToExt(mimeType);
      const name = fileName ?? `upload.${ext}`;
      const file = dataUriToFile(uri, name);
      formData.append('files', file);
    }
  } else {
    files.forEach(({ uri, fileName, mimeType }) => {
      const name = fileName ?? uri.split('/').pop() ?? 'upload';
      const type = mimeType ?? 'image/jpeg';
      formData.append('files', { uri, name, type } as unknown as Blob);
    });
  }

  const response = await apiAuthFetch(url, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    // An ApiError carries the status, so a caller can tell the edge's 413 (an HTML body, nothing
    // readable in it) from a refusal the API explained.
    throw new ApiError(
      await parseApiError(
        response,
        `Bulk file upload failed (${response.status}).`,
        'uploadFilesBulk'
      ),
      response.status
    );
  }

  return response.json() as Promise<UploadedFile[]>;
}

export type UploadSource = {
  uri: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
};

/**
 * A file's size in bytes: the picker's `sizeBytes`, else the decoded length of a data URI (the
 * web's picked files); null when neither is known (a native file URI without a size).
 */
export function uploadSizeOf(file: UploadSource): number | null {
  if (file.sizeBytes != null && file.sizeBytes >= 0) return file.sizeBytes;
  const comma = file.uri.startsWith('data:') ? file.uri.indexOf(',') : -1;
  if (comma < 0) return null;
  const base64 = file.uri.slice(comma + 1).replace(/=+$/, '');
  return Math.ceil((base64.length * 3) / 4);
}

/**
 * Groups files, in input order, into batches whose summed size stays at or under `maxBytes`. A
 * file of unknown size, or one larger than `maxBytes`, goes in a batch of its own. Returns the
 * input indexes of each batch.
 */
export function uploadBatches(files: UploadSource[], maxBytes: number): number[][] {
  const batches: number[][] = [];
  let current: number[] = [];
  let currentBytes = 0;
  files.forEach((file, index) => {
    const size = uploadSizeOf(file);
    if (size == null || size > maxBytes) {
      if (current.length > 0) batches.push(current);
      batches.push([index]);
      current = [];
      currentBytes = 0;
      return;
    }
    if (current.length > 0 && currentBytes + size > maxBytes) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(index);
    currentBytes += size;
  });
  if (current.length > 0) batches.push(current);
  return batches;
}

/**
 * Uploads files through `/files/upload/bulk` in batches of at most `maxBytes` each, one batch after
 * another, so no request passes the API edge's 12 MB limit. Results come back in input order.
 * Listings use it (10 photos of a phone camera are well over 12 MB together).
 */
export async function uploadFilesInBatches(
  files: UploadSource[],
  maxBytes = 10 * 1024 * 1024
): Promise<UploadedFile[]> {
  const results: UploadedFile[] = new Array(files.length);
  for (const batch of uploadBatches(files, maxBytes)) {
    const uploaded = await uploadFilesBulk(
      batch.map((i) => ({
        uri: files[i].uri,
        fileName: files[i].fileName,
        mimeType: files[i].mimeType,
      }))
    );
    batch.forEach((fileIndex, i) => {
      results[fileIndex] = uploaded[i];
    });
  }
  return results;
}
