import { useRef, useState } from 'react';
import { Eye, FileText, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import type { DocumentMimeType, GameSlug } from '../../types/database.ts';
import { uploadTournamentDocument, validateDocumentFile } from '../../lib/storage.ts';

interface FileUploaderProps {
  label: string;
  helperText?: string;
  category:
    | 'sk'
    | 'team_doc'
    | 'post_image'
    | 'player_photo'
    | 'brand_logo'
    | 'user_avatar';
  game: GameSlug | 'all';
  seasonId: string;
  imageOnly?: boolean;
  allowPng?: boolean;
  currentFileId?: string | null;
  currentFileName?: string | null;
  currentMimeType?: DocumentMimeType | null;
  onUploaded: (meta: {
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  }) => void;
  onPreview?: (fileId: string) => void;
  onClear?: () => void;
}

export function FileUploader({
  label,
  helperText,
  category,
  game,
  seasonId,
  imageOnly = false,
  allowPng = false,
  currentFileId,
  currentFileName,
  currentMimeType,
  onUploaded,
  onPreview,
  onClear,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedHelper =
    helperText ??
    (imageOnly
      ? allowPng
        ? 'Format .png, .jpg, .jpeg, atau .webp (Maks. 5 MB)'
        : 'Format .jpg atau .jpeg (Maks. 5 MB)'
      : 'Format .jpg, .jpeg, atau .pdf (Maks. 5 MB)');

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    const check = validateDocumentFile(file, imageOnly, allowPng);
    if (!check.valid) {
      setError(check.error ?? 'File tidak valid.');
      return;
    }

    setUploading(true);
    try {
      const result = await uploadTournamentDocument({
        file,
        category,
        game,
        seasonId,
        imageOnly,
        allowPng,
      });
      onUploaded({
        fileId: result.fileId,
        fileName: result.fileName,
        mimeType: result.mimeType,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengunggah dokumen.',
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#12161F]">
        {label}
      </label>

      {currentFileId && currentFileName ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F3F5F8] border border-[#E2E7EF]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E7EF] flex items-center justify-center text-[#1D4ED8] shrink-0">
              {currentMimeType === 'application/pdf' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#12161F] truncate">
                {currentFileName}
              </p>
              <p className="text-[11px] text-[#64748B]">
                {currentMimeType === 'application/pdf' ? 'Dokumen PDF' : 'Gambar'} · Tersimpan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onPreview && (
              <button
                type="button"
                onClick={() => onPreview(currentFileId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#EFF6FF] text-[#1D4ED8] border border-[#DBEAFE] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
            )}
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                aria-label="Hapus dokumen"
                className="p-1.5 rounded-full text-[#64748B] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-dashed transition-colors ${
            uploading
              ? 'border-[#2563EB] bg-[#EFF6FF] cursor-wait'
              : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#2563EB] hover:bg-[#EFF6FF]/60 cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E7EF] flex items-center justify-center text-[#1D4ED8] shrink-0">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#12161F]">
                {uploading
                  ? 'Mengunggah...'
                  : imageOnly
                    ? allowPng
                      ? 'Pilih logo (.png / .jpg / .webp)'
                      : 'Pilih foto (.jpg / .jpeg)'
                    : 'Pilih atau unggah berkas (.jpg / .pdf)'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{resolvedHelper}</p>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-full bg-white border border-[#E2E7EF] text-xs font-semibold text-[#12161F] whitespace-nowrap shrink-0">
            Browse
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={
          imageOnly
            ? allowPng
              ? '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp'
              : '.jpg,.jpeg,image/jpeg'
            : '.jpg,.jpeg,.pdf,image/jpeg,application/pdf'
        }
        className="hidden"
        onChange={(e) => void handleFileChange(e.target.files?.[0])}
      />

      {error && (
        <p className="text-xs font-medium text-red-600">{error}</p>
      )}
    </div>
  );
}
