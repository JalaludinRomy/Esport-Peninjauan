import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'> & { durationMs?: number }) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({
      variant,
      title,
      description,
      durationMs = 4200,
    }: Omit<ToastItem, 'id'> & { durationMs?: number }) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, variant, title, description }]);
      window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      pushToast,
      success: (title, description) =>
        pushToast({ variant: 'success', title, description }),
      error: (title, description) =>
        pushToast({ variant: 'error', title, description, durationMs: 5200 }),
      info: (title, description) =>
        pushToast({ variant: 'info', title, description }),
    }),
    [pushToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Bottom-right notification toast stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[100] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const isSuccess = item.variant === 'success';
          const isError = item.variant === 'error';
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-[0_14px_34px_rgba(15,23,42,0.16)] backdrop-blur-md transition-all animate-[ep-toast-in_220ms_ease-out] ${
                isSuccess
                  ? 'bg-white/95 dark:bg-[#121826]/95 border-[#00B878]/50 text-[#12161F] dark:text-[#F1F5F9]'
                  : isError
                    ? 'bg-white/95 dark:bg-[#121826]/95 border-red-300 dark:border-red-800/70 text-[#12161F] dark:text-[#F1F5F9]'
                    : 'bg-white/95 dark:bg-[#121826]/95 border-[#8652F0]/45 text-[#12161F] dark:text-[#F1F5F9]'
              }`}
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  isSuccess
                    ? 'bg-[#00B878]/15 text-[#009A63] dark:bg-[#00B878]/20 dark:text-[#20D8CF]'
                    : isError
                      ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300'
                      : 'bg-[#8652F0]/12 text-[#8652F0] dark:bg-[#8652F0]/25 dark:text-[#C4B5FD]'
                }`}
              >
                {isSuccess ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : isError ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <Info className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold leading-snug">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Tutup notifikasi"
                className="shrink-0 rounded-lg p-1 text-[#94A3B8] hover:bg-[#F3F5F8] hover:text-[#12161F] dark:hover:bg-[#1E293B] dark:hover:text-[#F1F5F9]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
