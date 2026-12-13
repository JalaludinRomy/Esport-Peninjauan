import { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  resendCommitteeVerification,
  resetCommitteePassword,
  signInCommitteeWithEmailPassword,
  signInCommitteeWithGoogle,
  signOutCommittee,
} from '../lib/firebase.ts';
import type { AuthSessionState } from '../lib/tournamentHooks.ts';

interface LoginProps {
  authSession: AuthSessionState;
  onGoHome: () => void;
  onGoDashboard: () => void;
}

function mapAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Email atau password salah. Periksa kembali kredensial yang diberikan Admin.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan login. Tunggu beberapa menit lalu coba lagi.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Metode login Email/Password belum diaktifkan di Firebase Console. Admin dapat mengaktifkannya di menu Authentication > Sign-in method, atau masuk menggunakan Google.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Pop-up login Google ditutup sebelum selesai.';
  }
  return err instanceof Error ? err.message : 'Gagal melakukan autentikasi.';
}

export function Login({ authSession, onGoHome, onGoDashboard }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [reloadingStatus, setReloadingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setError('Masukkan email dan password terlebih dahulu.');
      return;
    }

    setLoadingEmail(true);
    try {
      await signInCommitteeWithEmailPassword(email, password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoadingEmail(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfoMsg(null);
    const targetEmail = email.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Masukkan alamat email terlebih dahulu untuk mengirim tautan reset password.');
      return;
    }
    try {
      await resetCommitteePassword(targetEmail);
      setInfoMsg(`Tautan atur ulang password telah dikirim ke ${targetEmail}.`);
    } catch (err) {
      setError(mapAuthError(err));
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfoMsg(null);
    setLoadingGoogle(true);
    try {
      await signInCommitteeWithGoogle();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setInfoMsg(null);
    setResendingVerify(true);
    try {
      await resendCommitteeVerification();
      setInfoMsg('Email verifikasi baru telah dikirim. Periksa kotak masuk atau folder Spam.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setResendingVerify(false);
    }
  };

  const handleReloadVerification = async () => {
    setError(null);
    setInfoMsg(null);
    setReloadingStatus(true);
    try {
      if (auth.currentUser) {
        await auth.currentUser.reload();
        await auth.currentUser.getIdToken(true);
        if (auth.currentUser.emailVerified) {
          window.location.reload();
        } else {
          setInfoMsg('Status email belum terverifikasi. Klik tautan pada email Anda terlebih dahulu.');
        }
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setReloadingStatus(false);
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
            Masuk menggunakan Email & Password atau Akun Google yang telah didaftarkan Admin pada SK Kepanitiaan resmi.
          </p>
        </div>

        {authSession.user ? (
          !authSession.emailVerified ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-amber-900">Verifikasi Email Diperlukan</p>
                  <p className="text-amber-800 leading-relaxed">
                    Akun <span className="font-semibold">{authSession.user.email}</span> belum memverifikasi alamat email. Buka tautan verifikasi di kotak masuk email Anda untuk membuka akses workspace.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={reloadingStatus}
                  onClick={() => void handleReloadVerification()}
                  className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reloadingStatus ? 'animate-spin' : ''}`} />
                  {reloadingStatus ? 'Memeriksa Status...' : 'Saya Sudah Verifikasi (Muat Ulang)'}
                </button>

                <button
                  type="button"
                  disabled={resendingVerify}
                  onClick={() => void handleResendVerification()}
                  className="w-full py-2.5 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] text-[#1A1D1F] text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {resendingVerify ? 'Mengirim Ulang...' : 'Kirim Ulang Email Verifikasi'}
                </button>

                <button
                  type="button"
                  onClick={() => void signOutCommittee()}
                  className="w-full py-2.5 rounded-full border border-[#E6EBE8] text-[#6F767E] hover:text-[#1A1D1F] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar / Ganti Akun
                </button>
              </div>
            </div>
          ) : authSession.checkingRole ? (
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
                Keluar & Ganti Akun
              </button>
            </div>
          )
        ) : (
          <div className="space-y-5">
            {/* Email & Password Form */}
            <form onSubmit={handleEmailLogin} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1A1D1F]">
                  Email Panitia / Admin
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="panitia@esportpeninjauan.id"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none transition-colors"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#1A1D1F]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleResetPassword()}
                    className="text-[11px] font-semibold text-[#385E72] hover:underline cursor-pointer"
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password akun"
                    className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F767E] hover:text-[#1A1D1F] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loadingEmail || loadingGoogle}
                className="w-full py-3 px-5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loadingEmail ? 'Memverifikasi...' : 'Masuk dengan Email & Password'}</span>
              </button>
            </form>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#EAEFED] w-full" />
              <span className="bg-white px-3 text-[11px] font-medium text-[#6F767E] whitespace-nowrap">
                atau masuk dengan Google
              </span>
              <div className="border-t border-[#EAEFED] w-full" />
            </div>

            <button
              type="button"
              disabled={loadingEmail || loadingGoogle}
              onClick={() => void handleGoogleLogin()}
              className="w-full py-3 px-5 rounded-full bg-[#385E72] hover:bg-[#2F5062] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{loadingGoogle ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}</span>
            </button>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-2xl bg-[#EAF6ED] border border-[#CBE7D2] text-xs text-[#2D7A42]">
            {infoMsg}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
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
