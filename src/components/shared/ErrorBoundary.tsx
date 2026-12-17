import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          parsedMsg = `${parsed.error} (${parsed.operationType ?? 'read'} pada ${parsed.path ?? 'database'})`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div className="min-h-screen bg-[#F4F5FA] dark:bg-[#0B0F1A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#121826] rounded-3xl p-8 border border-[#E6EAF2] dark:border-[#1F273B] text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Terjadi Gangguan Sistem
            </h2>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed break-words">
              {parsedMsg || 'Gagal memuat data turnamen. Silakan muat ulang halaman.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full ep-btn-gradient text-white text-sm font-bold transition-all cursor-pointer shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
