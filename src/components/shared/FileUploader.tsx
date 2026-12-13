import { useRef, useState } from 'react';
import { Eye, FileText, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import type { GameSlug } from '../../types/database.ts';
import { uploadTournamentDocument, validateDocumentFile } from '../../lib/storage.ts';

interface FileUploaderProps {
  label: string;
  helperText?: string;
  category: 'sk' | 'team_doc' | 'post_image' | 'player_photo';
  game: GameSlug | 'all';
  seasonId: string;
  imageOnly?: boolean;
  currentFileId?: string | null;
  currentFileName?: string | null;
  currentMimeType?: 'image/jpeg' | 'application/pdf' | null;
  onUploaded: (meta: {
    fileId: string;
    fileName: string;
    mimeType: 'image/jpeg' | 'application/pdf';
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
      ? 'Format .jpg atau .jpeg (Maks. 5 MB)'
      : 'Format .jpg, .jpeg, atau .pdf (Maks. 5 MB)');

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    const check = validateDocumentFile(file, imageOnly);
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
      <label className="block text-xs font-semibold text-[#1A1D1F]">
        {label}
      </label>

      {currentFileId && currentFileName ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F4F6F5] border border-[#E2E8E4]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#385E72] shrink-0">
              {currentMimeType === 'application/pdf' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1A1D1F] truncate">
                {currentFileName}
              </p>
              <p className="text-[11px] text-[#6F767E]">
                {currentMimeType === 'application/pdf' ? 'Dokumen PDF' : 'Gambar JPG'} · Tersimpan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onPreview && (
              <button
                type="button"
                onClick={() => onPreview(currentFileId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#EAF6ED] text-[#2D7A42] border border-[#D8E5DC] text-xs font-semibold transition-colors cursor-pointer"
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
                className="p-1.5 rounded-full text-[#6F767E] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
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
              ? 'border-[#74C686] bg-[#F1FAF3] cursor-wait'
              : 'border-[#CFD8D3] bg-[#F8FAF9] hover:border-[#74C686] hover:bg-[#F3FAF5] cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#74C686] shrink-0">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1A1D1F]">
                {uploading
                  ? 'Mengunggah...'
                  : imageOnly
                    ? 'Pilih foto (.jpg / .jpeg)'
                    : 'Pilih atau unggah berkas (.jpg / .pdf)'}
              </p>
              <p className="text-[11px] text-[#6F767E] truncate">{resolvedHelper}</p>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-full bg-white border border-[#E2E8E4] text-xs font-semibold text-[#1A1D1F] whitespace-nowrap shrink-0">
            Browse
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={
          imageOnly
            ? '.jpg,.jpeg,image/jpeg'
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
