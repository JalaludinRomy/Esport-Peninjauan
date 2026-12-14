import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { DocumentMimeType, GameSlug } from '../../types/database.ts';
import {
  deleteGoogleDriveFile,
  getGoogleDriveWebViewUrl,
  isGoogleDriveFileId,
  signInWithGoogleDrive,
  useGoogleDriveAuth,
} from '../../lib/googleDrive.ts';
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
    webViewLink?: string;
    source?: 'google_drive' | 'supabase_storage';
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
  allowPng = true,
  currentFileId,
  currentFileName,
  currentMimeType,
  onUploaded,
  onPreview,
  onClear,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const driveAuth = useGoogleDriveAuth();
  const [uploading, setUploading] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [confirmRemoveDrive, setConfirmRemoveDrive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [driveNotice, setDriveNotice] = useState<string | null>(null);

  const resolvedHelper =
    helperText ??
    (imageOnly
      ? 'Format .png, .jpg, atau .jpeg (Maks. 10 MB via Google Drive / 5 MB Lokal)'
      : 'Format .pdf, .jpg/.jpeg, atau .png (Maks. 10 MB via Google Drive)');

  const isDriveStored = isGoogleDriveFileId(currentFileId);

  const handleConnectDrive = async () => {
    setError(null);
    setDriveNotice(null);
    setConnectingDrive(true);
    try {
      const next = await signInWithGoogleDrive();
      setDriveNotice(
        `Google Drive terhubung (${next.userEmail ?? 'Akun Google'}). Upload berikutnya otomatis masuk ke Google Drive.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.',
      );
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setDriveNotice(null);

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
        webViewLink: result.webViewLink,
        source: result.source,
      });
      if (result.source === 'google_drive') {
        setDriveNotice('Berkas tersimpan aman di Google Drive Anda.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengunggah dokumen.',
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleConfirmClear = async (deleteOnDrive: boolean) => {
    setError(null);
    if (deleteOnDrive && currentFileId && isDriveStored && driveAuth.connected) {
      try {
        await deleteGoogleDriveFile(currentFileId);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal menghapus file di Google Drive.',
        );
        return;
      }
    }
    setConfirmRemoveDrive(false);
    onClear?.();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="block text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
          {label}
        </label>

        {driveAuth.configured && (
          driveAuth.connected ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-bold">
              <Cloud className="w-3 h-3" />
              Google Drive Aktif
            </span>
          ) : (
            <button
              type="button"
              disabled={connectingDrive || driveAuth.loading}
              onClick={() => void handleConnectDrive()}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white dark:bg-[#1A2430] hover:bg-[#EFF6FF] dark:hover:bg-[#243242] text-[#1D4ED8] dark:text-[#60A5FA] border border-[#CBD5E1] dark:border-[#334155] text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              {connectingDrive ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Cloud className="w-3 h-3" />
              )}
              Hubungkan Google Drive
            </button>
          )
        )}
      </div>

      {currentFileId && currentFileName ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#243242] flex items-center justify-center text-[#1D4ED8] dark:text-[#60A5FA] shrink-0">
                {currentMimeType === 'application/pdf' ? (
                  <FileText className="w-4 h-4" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  title={currentFileName}
                  className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate"
                >
                  {currentFileName}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {currentMimeType === 'application/pdf'
                    ? 'Dokumen PDF'
                    : currentMimeType === 'image/png'
                      ? 'Gambar PNG'
                      : 'Gambar JPEG'}{' '}
                  · {isDriveStored ? 'Google Drive' : 'Penyimpanan Cloud'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isDriveStored && (
                <a
                  href={getGoogleDriveWebViewUrl(currentFileId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka di Google Drive"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white dark:bg-[#131C26] hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-[#E2E7EF] dark:border-[#243242] text-[11px] font-semibold transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  Drive
                </a>
              )}
              {onPreview && (
                <button
                  type="button"
                  onClick={() => onPreview(currentFileId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#EFF6FF] dark:hover:bg-[#243242] text-[#1D4ED8] dark:text-[#60A5FA] border border-[#DBEAFE] dark:border-[#334155] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
              )}
              {onClear && (
                <button
                  type="button"
                  onClick={() => {
                    if (isDriveStored && driveAuth.connected) {
                      setConfirmRemoveDrive(true);
                    } else {
                      onClear();
                    }
                  }}
                  aria-label="Hapus dokumen"
                  className="p-1.5 rounded-full text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {confirmRemoveDrive && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-medium text-amber-900 dark:text-amber-200">
                Lepaskan lampiran atau hapus permanen dari Google Drive?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleConfirmClear(false)}
                  className="px-2.5 py-1 rounded-full bg-white dark:bg-[#131C26] border border-[#CBD5E1] dark:border-[#334155] text-[11px] font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                >
                  Lepas Saja
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmClear(true)}
                  className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Hapus di Drive
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveDrive(false)}
                  className="px-2 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-dashed transition-colors ${
            uploading
              ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 cursor-wait'
              : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1A2430] hover:border-[#2563EB] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#243242] cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#243242] flex items-center justify-center text-[#1D4ED8] dark:text-[#60A5FA] shrink-0">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                {uploading
                  ? driveAuth.connected
                    ? 'Mengunggah ke Google Drive...'
                    : 'Mengunggah berkas...'
                  : imageOnly
                    ? 'Pilih gambar (.png / .jpg / .jpeg)'
                    : 'Pilih berkas (.pdf / .jpg / .png)'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {resolvedHelper}
              </p>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-full bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0">
            Browse
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={
          imageOnly
            ? '.png,.jpg,.jpeg,image/png,image/jpeg'
            : '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
        }
        className="hidden"
        onChange={(e) => void handleFileChange(e.target.files?.[0])}
      />

      {driveNotice && (
        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{driveNotice}</span>
        </p>
      )}

      {error && (
        <p className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
