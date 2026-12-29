import React, { useRef, useState } from 'react';
import { Upload, X, Image as ImageIcon } from 'lucide-react';
import { compressImageFile, isSafeUrl } from '../lib/utils';
import { uploadImageWithProgress } from '../lib/storage';
import { useToast } from './Toast';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  helper?: string;
  maxDim?: number;
  aspect?: 'square' | 'wide';
  uploadFolder?: string;
  hideUrlInput?: boolean;
  previewClassName?: string;
}

export const ImagePickerField: React.FC<ImagePickerFieldProps> = ({
  label,
  value,
  onChange,
  helper = 'JPG, PNG, atau WebP (maks. 5 MB). Gambar otomatis dioptimalkan.',
  maxDim = 640,
  aspect = 'square',
  uploadFolder,
  hideUrlInput = false,
  previewClassName,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const { showToast } = useToast();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setProgress(5);
    try {
      if (uploadFolder) {
        const result = await uploadImageWithProgress(file, uploadFolder, {
          maxDim,
          quality: 0.74,
          onProgress: (pct) => setProgress(pct),
        });
        onChange(result.url);
        showToast('Gambar berhasil diunggah.');
      } else {
        setProgress(40);
        const compressed = await compressImageFile(file, maxDim, 0.72);
        setProgress(100);
        onChange(compressed);
        showToast('Gambar berhasil diunggah dan dioptimalkan.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'error');
    } finally {
      window.setTimeout(() => {
        setLoading(false);
        setProgress(0);
      }, 250);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#0F1F18]">{label}</label>
      <div className="flex items-start gap-3">
        <div
          className={`shrink-0 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] overflow-hidden flex items-center justify-center relative ${
            previewClassName || (aspect === 'wide' ? 'w-32 h-20' : 'w-20 h-20')
          }`}
        >
          {value && isSafeUrl(value) ? (
            <>
              <img
                src={value}
                alt={label}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => onChange('')}
                className="absolute top-1 right-1 p-0.5 rounded bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                aria-label="Hapus gambar"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <ImageIcon className="w-6 h-6 text-[#7B8E85]" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {loading ? `Mengunggah ${progress}%...` : value ? 'Ganti Gambar' : 'Pilih Gambar'}
            </button>
          </div>
          {loading && (
            <div className="w-full h-1.5 rounded-full bg-[#EEF2F0] overflow-hidden">
              <div
                className="h-full bg-[#0D4A35] transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          {!hideUrlInput && (
            <input
              type="url"
              value={value.startsWith('data:') ? '' : value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Atau tempel URL gambar https://..."
              className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-xs text-[#0F1F18] placeholder:text-[#7B8E85] focus:outline-none focus:ring-2 focus:ring-[#0D4A35]/20 focus:border-[#0D4A35]"
            />
          )}
          <p className="text-[11px] text-[#7B8E85]">{helper}</p>
        </div>
      </div>
    </div>
  );
};
