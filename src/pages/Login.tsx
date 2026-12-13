import { useState } from 'react';
import { ArrowLeft, LogIn, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { signInCommitteeWithGoogle, signOutCommittee } from '../lib/firebase.ts';
import type { AuthSessionState } from '../lib/tournamentHooks.ts';

interface LoginProps {
  authSession: AuthSessionState;
  onGoHome: () => void;
  onGoDashboard: () => void;
}

export function Login({ authSession, onGoHome, onGoDashboard }: LoginProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInCommitteeWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan pop-up tidak diblokir.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-88px)] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 border border-[#E6EBE8] space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#385E72] text-white font-display font-extrabold text-lg flex items-center justify-center mx-auto">
            EP
          </div>
          <h1 className="text-2xl font-display font-extrabold text-[#1A1D1F]">
            Portal Panitia & Admin
          </h1>
          <p className="text-xs text-[#6F767E] leading-relaxed">
            Akses khusus panitia dan Super Admin yang emailnya telah didaftarkan pada SK Kepanitiaan resmi. Tidak tersedia pendaftaran publik.
          </p>
        </div>

        {authSession.user ? (
          authSession.checkingRole ? (
            <div className="p-4 rounded-2xl bg-[#F4F6F5] text-center text-xs font-medium text-[#6F767E]">
              Memverifikasi hak akses SK Kepanitiaan untuk{' '}
              <span className="font-bold text-[#1A1D1F]">{authSession.user.email}</span>...
            </div>
          ) : authSession.isAuthorized ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#EAF6ED] border border-[#CBE7D2] flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#2D7A42] shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold text-[#1D5C2E]">Akses Terverifikasi</p>
                  <p className="text-[#2D7A42]">
                    Email: {authSession.user.email} · Role: {authSession.role}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoDashboard}
                className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Buka Workspace Panitia
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-red-700">Email Belum Terdaftar</p>
                  <p className="text-red-600 leading-relaxed">
                    Akun <span className="font-semibold">{authSession.user.email}</span> belum didaftarkan oleh Admin pada modul SK & Panitia atau statusnya non-aktif.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void signOutCommittee()}
                className="w-full py-3 rounded-full bg-[#1A1D1F] hover:bg-[#313639] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Ganti Akun Email Google
              </button>
            </div>
          )
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleLogin()}
            className="w-full py-3.5 px-5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-sm font-bold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'Menghubungkan...' : 'Masuk dengan Email Google Terdaftar'}</span>
          </button>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="pt-2 border-t border-[#EEF2EF] text-center">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6F767E] hover:text-[#1A1D1F] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Klasemen Publik
          </button>
        </div>
      </div>
    </main>
  );
}
