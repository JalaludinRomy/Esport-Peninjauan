import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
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
  const authErrToastRef = useRef<string | null>(null);

  useEffect(() => {
    if (authSession.authStatusError && authErrToastRef.current !== authSession.authStatusError) {
      authErrToastRef.current = authSession.authStatusError;
      toast.error('Koneksi Server Belum Siap', authSession.authStatusError);
    }
  }, [authSession.authStatusError, toast]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (setupUsername.trim().length < 3) {
      toast.error('Data Belum Lengkap', 'Nama pengguna minimal 3 karakter.');
      return;
    }
    if (setupPassword.length < 6) {
      toast.error('Data Belum Lengkap', 'Kata sandi minimal 6 karakter.');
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
      toast.success('Akun Admin Aktif', `Berhasil masuk, ${res.user.displayName}.`);
      onGoDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan akun Admin awal.';
      toast.error('Aktivasi Admin Gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error('Data Belum Lengkap', 'Masukkan nama pengguna atau surel serta kata sandi.');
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
      toast.success('Berhasil Masuk', `Selamat bertugas, ${res.user.displayName}.`);
      onGoDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke portal panitia.';
      toast.error('Masuk Gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetCredentials = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanId = resetIdentifier.trim().toLowerCase();
    const cleanEmail = resetNewEmail.trim().toLowerCase();

    if (!cleanId || !resetCurrentPassword) {
      toast.error('Data Belum Lengkap', 'Masukkan akun dan kata sandi saat ini untuk verifikasi.');
      return;
    }
    if (!cleanEmail && !resetNewPassword) {
      toast.error('Data Belum Lengkap', 'Isi minimal satu kolom: surel baru atau kata sandi baru.');
      return;
    }
    if (resetNewPassword && resetNewPassword.length < 6) {
      toast.error('Data Belum Valid', 'Kata sandi baru minimal 6 karakter.');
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
      toast.success('Akun Diperbarui', res.message);
      setIdentifier(cleanEmail || cleanId);
      setPassword('');
      setResetCurrentPassword('');
      setResetNewEmail('');
      setResetNewPassword('');
      setMode('login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui akun.';
      toast.error('Pembaruan Gagal', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white dark:bg-[#121826] rounded-3xl overflow-hidden border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_16px_44px_rgba(134,82,240,0.12)]">
        <div className="h-1.5 w-full ep-header-gradient" />

        <div className="p-7 sm:p-8 space-y-6">
          <div className="space-y-2.5 text-center">
            <div className="flex justify-center">
              <WebBrandLogo size="xl" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#8652F0]/10 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Esport Peninjauan · Portal Resmi</span>
            </div>
            <h1 className="text-2xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
              {mode === 'reset'
                ? 'Ubah Email & Kata Sandi'
                : 'Masuk Portal Panitia'}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {mode === 'reset'
                ? 'Perbarui alamat email atau kata sandi akun Anda.'
                : 'Masuk dengan nama pengguna atau email resmi panitia Esport Peninjauan.'}
            </p>
          </div>

          {authSession.authStatusError && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              <p className="font-bold">Koneksi Server Belum Tersedia</p>
              <p className="mt-0.5">{authSession.authStatusError}</p>
            </div>
          )}

          {authSession.ephemeralStorageWarning && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
              <p className="font-bold">Basis Data Supabase Belum Terhubung</p>
              <p>
                Tambahkan <span className="font-mono-tabular font-semibold">SUPABASE_URL</span>, <span className="font-mono-tabular font-semibold">SUPABASE_SERVICE_ROLE_KEY</span>, <span className="font-mono-tabular font-semibold">ADMIN_USERNAME</span>, dan <span className="font-mono-tabular font-semibold">ADMIN_PASSWORD</span> di Vercel lalu Deploy Ulang.
              </p>
            </div>
          )}

          {authSession.user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#8652F0]/10 dark:bg-[#8652F0]/20 border border-[#8652F0]/30 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#8652F0] dark:text-[#C4B5FD] shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Sesi Aktif Terverifikasi
                  </p>
                  <p className="text-[#8652F0] dark:text-[#C4B5FD] font-semibold">
                    {authSession.user.displayName} (@{authSession.user.username})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onGoDashboard}
                className="w-full py-3 rounded-full ep-btn-gradient text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
              >
                Buka Dasbor Panitia
              </button>

              <button
                type="button"
                onClick={() => {
                  void logoutAuthSession();
                  void queryClient.invalidateQueries({ queryKey: ['auth_status'] });
                }}
                className="w-full py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#243242] text-[#12161F] dark:text-[#F1F5F9] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          ) : authSession.authStatusLoading ? (
            <div className="py-10 flex flex-col items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <Loader2 className="w-5 h-5 animate-spin text-[#8652F0]" />
              <span>Memeriksa status database...</span>
            </div>
          ) : authSession.needsAdminSetup ? (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="hp-website-setup">Website</label>
                <input
                  id="hp-website-setup"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>
              <div className="p-3.5 rounded-2xl bg-[#8652F0]/10 dark:bg-[#8652F0]/20 border border-[#8652F0]/30 text-xs text-[#12161F] dark:text-[#F1F5F9] space-y-1">
                <p className="font-bold text-[#8652F0] dark:text-[#C4B5FD]">
                  Aktivasi Akun Admin Awal
                </p>
                <p className="leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  Belum ada akun Super Admin terdaftar. Tetapkan username (misal: <span className="font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9]">admin</span>) dan password sementara untuk mengklaim akses Admin.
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
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Kata Sandi Admin (Min. 6 Karakter)
                </label>
                <div className="relative">
                  <input
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Masukkan kata sandi admin"
                    className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                className="w-full py-3 px-5 rounded-full ep-btn-gradient text-white text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer shadow-sm"
              >
                <UserCheck className="w-4 h-4" />
                <span>{loading ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai Admin'}</span>
              </button>
            </form>
          ) : mode === 'reset' ? (
            <form onSubmit={handleResetCredentials} className="space-y-4">
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="hp-website-reset">Website</label>
                <input
                  id="hp-website-reset"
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
                  Username atau Email Akun
                </label>
                <input
                  type="text"
                  required
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="admin atau panitia@esportpeninjauan.id"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Kata Sandi Saat Ini
                </label>
                <div className="relative">
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={resetCurrentPassword}
                    onChange={(e) => setResetCurrentPassword(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini"
                    className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                    aria-label="Tampilkan atau sembunyikan kata sandi"
                  >
                    {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#8652F0]" />
                  Email Baru (Opsional)
                </label>
                <input
                  type="email"
                  value={resetNewEmail}
                  onChange={(e) => setResetNewEmail(e.target.value)}
                  placeholder="Kosongkan jika tidak diubah"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Kata Sandi Baru (Opsional · Min. 6 Karakter)
                </label>
                <input
                  type={showResetPw ? 'text' : 'password'}
                  minLength={6}
                  autoComplete="new-password"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Kosongkan jika tidak diubah"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-5 rounded-full bg-[#00B878] hover:bg-[#00A56B] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{loading ? 'Memproses...' : 'Simpan Pembaruan Akun'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
              >
                Kembali ke Masuk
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
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none transition-colors"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetIdentifier(identifier);
                      setMode('reset');
                    }}
                    className="text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD] hover:underline cursor-pointer"
                  >
                    Ubah Email / Kata Sandi
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-5 rounded-full ep-btn-gradient text-white text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer shadow-sm"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#E6EAF2] dark:border-[#1F273B] text-center">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#8652F0] dark:hover:text-[#C4B5FD] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Klasemen Publik
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
