import { getStorage, ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { initializeApp, getApps } from 'firebase/app';
import firebaseConfig from '../../firebase-applet-config.json';
import { compressImageFile } from './utils';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function getStorageInstance() {
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  return getStorage(app);
}

export interface UploadResult {
  url: string;
  storageMode: 'storage' | 'inline';
}

/**
 * Uploads an image file to Firebase Storage with progress tracking.
 * If Storage rules or bucket permissions block the upload, gracefully validates,
 * compresses, and returns a safe JPEG Data URL so flows remain operational in dev/preview.
 */
export async function uploadImageWithProgress(
  file: File,
  folderPath: string,
  options?: {
    maxDim?: number;
    quality?: number;
    onProgress?: (percent: number) => void;
  }
): Promise<UploadResult> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Format gambar harus JPG, PNG, atau WebP.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file maksimal 5 MB.');
  }

  const maxDim = options?.maxDim ?? 800;
  const quality = options?.quality ?? 0.74;
  const onProgress = options?.onProgress;

  onProgress?.(10);

  // Attempt Firebase Storage upload first with a short stall timeout
  try {
    const storage = getStorageInstance();
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const storageRef = ref(storage, `${folderPath}/${safeName}`);

    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, {
        contentType: file.type,
        cacheControl: 'public,max-age=86400',
      });

      const timer = window.setTimeout(() => {
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(new Error('storage_timeout'));
      }, 6500);

      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            const pct = Math.min(95, Math.max(15, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
            onProgress?.(pct);
          }
        },
        (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
        async () => {
          window.clearTimeout(timer);
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            onProgress?.(100);
            resolve(downloadUrl);
          } catch (e) {
            reject(e);
          }
        }
      );
    });

    return { url, storageMode: 'storage' };
  } catch {
    // Graceful fallback: compressed JPEG Data URL saved safely inside Firestore limits
    onProgress?.(45);
    const dataUrl = await compressImageFile(file, maxDim, quality);
    onProgress?.(100);
    return { url: dataUrl, storageMode: 'inline' };
  }
}

export function exportRowsToCsv(rows: Record<string, string | number>[], filename: string): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ];
  const blob = new Blob([`\uFEFF${csvLines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
