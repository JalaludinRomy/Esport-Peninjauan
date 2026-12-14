import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import type { StoredDocumentMeta } from '../../types/database.ts';
import { fetchDocumentPreviewBlob } from '../../lib/storage.ts';

interface FilePreviewModalProps {
  fileId: string | null;
  onClose: () => void;
}

export function FilePreviewModal({ fileId, onClose }: FilePreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<StoredDocumentMeta | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fileId) return;
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setMeta(null);
    setObjectUrl(null);

    fetchDocumentPreviewBlob(fileId)
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.objectUrl);
          return;
        }
        createdUrl = res.objectUrl;
        setMeta(res.meta);
        setObjectUrl(res.objectUrl);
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Preview Dokumen"
    >
      <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden border border-[#E2E7EF] shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#EEF2F6]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#12161F] truncate">
                {meta?.fileName ?? 'Memuat Pratinjau Dokumen...'}
              </h3>
              <p className="text-xs text-[#64748B]">
                {meta
                  ? `${meta.mimeType === 'application/pdf' ? 'Dokumen PDF' : 'Gambar'} · ${(meta.fileSize / 1024).toFixed(1)} KB`
                  : 'Berkas Resmi Turnamen'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {objectUrl && meta && (
              <a
                href={objectUrl}
                download={meta.fileName}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup preview"
              className="p-2 rounded-full bg-[#F3F5F8] hover:bg-[#E2E7EF] text-[#12161F] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#F3F5F8] p-4 overflow-auto flex items-center justify-center min-h-[420px]">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-[#64748B]">
              <Loader2 className="w-7 h-7 animate-spin text-[#1D4ED8]" />
              <p className="text-sm font-medium">Menyiapkan dokumen...</p>
            </div>
          )}

          {!loading && error && (
            <div className="bg-white rounded-2xl p-6 border border-red-200 text-center max-w-md space-y-2">
              <p className="text-sm font-bold text-red-600">Tidak Dapat Membuka Dokumen</p>
              <p className="text-xs text-[#64748B]">{error}</p>
            </div>
          )}

          {!loading && !error && objectUrl && meta && (
            meta.mimeType === 'application/pdf' ? (
              <iframe
                src={objectUrl}
                title={meta.fileName}
                className="w-full h-[68vh] rounded-2xl bg-white border border-[#E2E7EF]"
              />
            ) : (
              <img
                src={objectUrl}
                alt={meta.fileName}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[68vh] rounded-2xl object-contain bg-white border border-[#E2E7EF]"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
