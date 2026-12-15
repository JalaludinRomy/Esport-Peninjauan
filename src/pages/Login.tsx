import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  apiPost,
  logoutAuthSession,
  setAuthSession,
  type AuthUserProfile,
} from '../lib/api.ts';
import { useToast } from '../lib/toast.tsx';
import type { AuthSessionState } from '../lib/tournamentHooks.ts';
import { WebBrandLogo } from '../components/shared/GameLogo.tsx';

interface LoginProps {
  authSession: AuthSessionState;
  onGoHome: () => void;
  onGoDashboard: () => void;
}

export function Login({ authSession, onGoHome, onGoDashboard }: LoginProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [website, setWebsite] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Reset Email & Password form state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCurrentPassword, setResetCurrentPassword] = useState('');
  const [resetNewEmail, setResetNewEmail] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  // First-run admin setup
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupDisplayName, setSetupDisplayName] = useState('Super Admin');
  const [setupPassword, setSetupPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (setupUsername.trim().length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }
    if (setupPassword.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiPost<{ token: string; user: AuthUserProfile }>(
        '/api/auth/bootstrap-admin',
        {
          username: setupUsername.trim(),
          displayName: setupDisplayName.trim() || 'Super Admin',
          password: setupPassword,
          website,
        },
      );
      setAuthSession(res.token, res.user);
      await queryClient.invalidateQueries({ queryKey: ['auth_status'] });
      toast.success('Akun Admin diaktifkan', `Selamat datang, ${res.user.displayName}!`);
      onGoDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan akun Admin awal.';
      setError(msg);
      toast.error('Aktivasi Admin gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!identifier.trim() || !password) {
      setError('Masukkan username atau email serta password Anda.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiPost<{ token: string; user: AuthUserProfile }>(
        '/api/auth/login',
        {
          identifier: identifier.trim(),
          password,
          website,
        },
      );
      setAuthSession(res.token, res.user);
      toast.success('Berhasil login', `Selamat datang, ${res.user.displayName}.`);
      onGoDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke portal panitia.';
      setError(msg);
      toast.error('Login gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanId = resetIdentifier.trim().toLowerCase();
    const cleanEmail = resetNewEmail.trim().toLowerCase();

    if (!cleanId || !resetCurrentPassword) {
      setError('Masukkan username/email akun serta password saat ini untuk verifikasi.');
      return;
    }
    if (!cleanEmail && !resetNewPassword) {
      setError('Isi minimal salah satu: email baru atau password baru.');
      return;
    }
    if (resetNewPassword && resetNewPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiPost<{ ok: boolean; message: string }>(
        '/api/auth/reset-credentials',
        {
          identifier: cleanId,
          currentPassword: resetCurrentPassword,
          newEmail: cleanEmail,
          newPassword: resetNewPassword,
          website,
        },
      );
      setSuccessMsg(res.message);
      toast.success('Kredensial diperbarui', res.message);
      setIdentifier(cleanEmail || cleanId);
      setPassword('');
      setResetCurrentPassword('');
      setResetNewEmail('');
      setResetNewPassword('');
      setMode('login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mereset email & password.';
      setError(msg);
      toast.error('Reset kredensial gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-140px)] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white dark:bg-[#131C26] rounded-3xl p-8 border border-[#E2E7EF] dark:border-[#243242] space-y-6 shadow-sm">
        <div className="space-y-2 text-center">
          <div className="flex justify-center">
            <WebBrandLogo size="xl" />
          </div>
          <h1 className="text-2xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
            {mode === 'reset'
              ? 'Reset Email & Password'
              : 'Portal Panitia & Admin'}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
            {mode === 'reset'
              ? 'Perbarui alamat email login atau password akun Anda dengan verifikasi password saat ini.'
              : 'Masuk menggunakan Username atau Email dan Password resmi yang telah ditetapkan pada SK Kepanitiaan.'}
          </p>
        </div>

        {authSession.authStatusError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            <p className="font-bold">Koneksi Server API Belum Tersedia</p>
            <p className="mt-0.5">{authSession.authStatusError}</p>
          </div>
        )}

        {authSession.ephemeralStorageWarning && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
            <p className="font-bold">Database Supabase Belum Terhubung di Vercel</p>
            <p>
              Di Vercel Environment Variables Anda baru ada <span className="font-mono-tabular font-semibold">VITE_SUPABASE_*</span>. Tambahkan <span className="font-mono-tabular font-semibold">SUPABASE_URL</span>, <span className="font-mono-tabular font-semibold">SUPABASE_SERVICE_ROLE_KEY</span>, <span className="font-mono-tabular font-semibold">ADMIN_USERNAME</span>, dan <span className="font-mono-tabular font-semibold">ADMIN_PASSWORD</span> lalu Redeploy agar login tersimpan permanen.
            </p>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-2xl bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 text-xs font-semibold text-[#1D4ED8] dark:text-[#93C5FD] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {authSession.user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                  Sesi Aktif Terverifikasi
                </p>
                <p className="text-[#1D4ED8] dark:text-[#BFDBFE]">
                  {authSession.user.displayName} (@{authSession.user.username}) · {authSession.role}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoDashboard}
              className="w-full py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Buka Workspace Panitia
            </button>

            <button
              type="button"
              onClick={() => {
                void logoutAuthSession();
                void queryClient.invalidateQueries({ queryKey: ['auth_status'] });
              }}
              className="w-full py-2.5 rounded-full bg-[#F3F5F8] dark:bg-[#1A2430] hover:bg-[#E7ECF3] dark:hover:bg-[#243242] text-[#12161F] dark:text-[#F1F5F9] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        ) : authSession.authStatusLoading ? (
          <div className="py-10 flex flex-col items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <Loader2 className="w-5 h-5 animate-spin text-[#1D4ED8] dark:text-[#60A5FA]" />
            <span>Memeriksa status database...</span>
          </div>
        ) : authSession.needsAdminSetup ? (
          <form onSubmit={handleBootstrapAdmin} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 text-xs text-[#1E3A8A] dark:text-[#BFDBFE] space-y-1">
              <p className="font-bold">Aktivasi Akun Admin Awal</p>
              <p className="leading-relaxed">
                Belum ada akun Super Admin terdaftar. Tetapkan username (misal: <span className="font-mono-tabular font-semibold">admin</span>) dan password sementara untuk mengklaim akses Admin.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Username Admin
              </label>
              <input
                type="text"
                required
                value={setupUsername}
                onChange={(e) => setSetupUsername(e.target.value)}
                placeholder="admin"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Nama Tampilan
              </label>
              <input
                type="text"
                required
                value={setupDisplayName}
                onChange={(e) => setSetupDisplayName(e.target.value)}
                placeholder="Super Admin"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Password Admin (Min. 6 Karakter)
              </label>
              <div className="relative">
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Masukkan password admin pilihan Anda"
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] cursor-pointer"
                >
                  {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{loading ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai Admin'}</span>
            </button>
          </form>
        ) : mode === 'reset' ? (
          <form onSubmit={handleResetCredentials} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Username atau Email Akun
              </label>
              <input
                type="text"
                required
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                placeholder="admin atau panitia@esportpeninjauan.id"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Password Saat Ini (atau Kunci Pemulihan Admin)
              </label>
              <div className="relative">
                <input
                  type={showResetPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={resetCurrentPassword}
                  onChange={(e) => setResetCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                Email Baru (Opsional)
              </label>
              <input
                type="email"
                value={resetNewEmail}
                onChange={(e) => setResetNewEmail(e.target.value)}
                placeholder="Kosongkan jika tidak mengubah email"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Password Baru (Opsional · Min. 6 Karakter)
              </label>
              <input
                type={showResetPw ? 'text' : 'password'}
                minLength={6}
                autoComplete="new-password"
                value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)}
                placeholder="Kosongkan jika tidak mengubah password"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-full bg-[#12161F] hover:bg-[#1E293B] text-[#F2A900] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{loading ? 'Memproses...' : 'Simpan Reset Email & Password'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('login');
              }}
              className="w-full py-2 rounded-full bg-[#F3F5F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
            >
              Kembali ke Form Login
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="hp-website">Website</label>
              <input
                id="hp-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Username atau Email
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin atau panitia@esportpeninjauan.id"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none transition-colors"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setResetIdentifier(identifier);
                    setMode('reset');
                  }}
                  className="text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Reset Email / Password?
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
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#EA580C] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Portal'}</span>
            </button>
          </form>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            {error}
          </div>
        )}

        <div className="pt-2 border-t border-[#EEF2F6] dark:border-[#243242] text-center">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Klasemen Publik
          </button>
        </div>
      </div>
    </main>
  );
}
