import { useEffect, useState } from 'react';
import { Cloud, Download, ExternalLink, FileText, Loader2, X } from 'lucide-react';
import type { StoredDocumentMeta } from '../../types/database.ts';
import { isGoogleDriveFileId } from '../../lib/googleDrive.ts';
import { fetchDocumentPreviewBlob } from '../../lib/storage.ts';

interface FilePreviewModalProps {
  fileId: string | null;
  onClose: () => void;
}

function safePreviewUrl(
  raw: string | null | undefined,
  allowBlob: boolean,
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (allowBlob && trimmed.startsWith('blob:')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' ||
        parsed.hostname === 'docs.google.com' ||
        parsed.hostname.endsWith('.googleusercontent.com'))
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function FilePreviewModal({ fileId, onClose }: FilePreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<StoredDocumentMeta | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [webViewLink, setWebViewLink] = useState<string | null>(null);
  const [isExternalEmbed, setIsExternalEmbed] = useState(false);

  useEffect(() => {
    if (!fileId) return;
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setMeta(null);
    setObjectUrl(null);
    setWebViewLink(null);
    setIsExternalEmbed(false);

    fetchDocumentPreviewBlob(fileId)
      .then((res) => {
        if (!active) {
          if (!res.isExternalEmbed && res.objectUrl.startsWith('blob:')) {
            URL.revokeObjectURL(res.objectUrl);
          }
          return;
        }
        const safeObject = safePreviewUrl(res.objectUrl, !res.isExternalEmbed);
        const safeWebView = safePreviewUrl(res.webViewLink, false);
        if (!res.isExternalEmbed && safeObject?.startsWith('blob:')) {
          createdUrl = safeObject;
        }
        if (!safeObject) {
          setError('Tautan pratinjau dokumen tidak memenuhi validasi keamanan.');
          return;
        }
        setMeta(res.meta);
        setObjectUrl(safeObject);
        setWebViewLink(safeWebView);
        setIsExternalEmbed(Boolean(res.isExternalEmbed));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat dokumen.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [fileId]);

  if (!fileId) return null;

  const isDrive = isGoogleDriveFileId(fileId);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Dokumen"
    >
      <div className="bg-white dark:bg-[#121826] rounded-3xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden border border-[#E6EAF2] dark:border-[#1F273B] shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E6EAF2] dark:border-[#1F273B]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              {isDrive ? <Cloud className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                {meta?.fileName ?? 'Memuat Pratinjau Dokumen...'}
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {meta
                  ? `${
                      meta.mimeType === 'application/pdf'
                        ? 'Dokumen PDF'
                        : meta.mimeType === 'image/png'
                          ? 'Gambar PNG'
                          : 'Gambar JPEG'
                    }${meta.fileSize > 0 ? ` · ${(meta.fileSize / 1024).toFixed(1)} KB` : ''}${isDrive ? ' · Google Drive' : ''}`
                  : 'Berkas Resmi Turnamen'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {webViewLink && (
              <a
                href={webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00B878] hover:bg-[#009E66] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka di Drive
              </a>
            )}
            {objectUrl && meta && !isExternalEmbed && (
              <a
                href={objectUrl}
                download={meta.fileName}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full ep-btn-gradient text-white text-xs font-semibold transition-all whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-[#12161F] dark:text-[#F1F5F9] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#F4F5FA] dark:bg-[#0B0F1A] p-4 overflow-auto flex items-center justify-center min-h-[420px]">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-[#64748B] dark:text-[#94A3B8]">
              <Loader2 className="w-7 h-7 animate-spin text-[#8652F0]" />
              <p className="text-sm font-medium">Menyiapkan dokumen...</p>
            </div>
          )}

          {!loading && error && (
            <div className="bg-white dark:bg-[#121826] rounded-2xl p-6 border border-red-200 dark:border-red-500/30 text-center max-w-md space-y-2">
              <p className="text-sm font-bold text-red-600 dark:text-red-400">
                Tidak Dapat Membuka Dokumen
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{error}</p>
            </div>
          )}

          {!loading && !error && objectUrl && meta && (
            meta.mimeType === 'application/pdf' || isExternalEmbed ? (
              <iframe
                src={objectUrl}
                title={meta.fileName}
                className="w-full h-[68vh] rounded-2xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]"
              />
            ) : (
              <img
                src={objectUrl}
                alt={meta.fileName}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[68vh] rounded-2xl object-contain bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
