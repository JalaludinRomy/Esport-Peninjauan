import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  apiPost,
  clearAuthSession,
  setAuthSession,
  type AuthUserProfile,
} from '../lib/api.ts';
import type { AuthSessionState } from '../lib/tournamentHooks.ts';

interface LoginProps {
  authSession: AuthSessionState;
  onGoHome: () => void;
  onGoDashboard: () => void;
}

export function Login({ authSession, onGoHome, onGoDashboard }: LoginProps) {
  const queryClient = useQueryClient();

  // Standard login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run admin setup state (shown only when no admin credential exists yet)
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupDisplayName, setSetupDisplayName] = useState('Super Admin');
  const [setupPassword, setSetupPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
        },
      );
      setAuthSession(res.token, res.user);
      await queryClient.invalidateQueries({ queryKey: ['auth_status'] });
      onGoDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengaktifkan akun Admin awal.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
        },
      );
      setAuthSession(res.token, res.user);
      onGoDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal masuk ke portal panitia.',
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
            Masuk menggunakan Username atau Email dan Password resmi yang telah ditetapkan pada SK Kepanitiaan.
          </p>
        </div>

        {authSession.authStatusError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
            <p className="font-bold">Koneksi Server API Belum Tersedia</p>
            <p className="mt-0.5">{authSession.authStatusError}</p>
          </div>
        )}

        {authSession.ephemeralStorageWarning && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
            <p className="font-bold">Database Supabase Belum Terhubung</p>
            <p className="mt-0.5">
              Tambahkan <span className="font-mono-tabular font-semibold">SUPABASE_URL</span> dan <span className="font-mono-tabular font-semibold">SUPABASE_SERVICE_ROLE_KEY</span> di Vercel Environment Variables serta jalankan <span className="font-mono-tabular font-semibold">supabase/schema.sql</span> agar akun login tersimpan permanen.
            </p>
          </div>
        )}

        {authSession.user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#EAF6ED] border border-[#CBE7D2] flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2D7A42] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-[#1D5C2E]">Sesi Aktif Terverifikasi</p>
                <p className="text-[#2D7A42]">
                  Akun: {authSession.user.username} · Role: {authSession.role}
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

            <button
              type="button"
              onClick={() => clearAuthSession()}
              className="w-full py-2.5 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] text-[#1A1D1F] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        ) : authSession.needsAdminSetup ? (
          <form onSubmit={handleBootstrapAdmin} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#E9F1F5] border border-[#CFDDE4] text-xs text-[#2B4B5C] space-y-1">
              <p className="font-bold">Aktivasi Akun Admin Awal</p>
              <p className="leading-relaxed">
                Belum ada akun Super Admin terdaftar. Tetapkan username (misal: <span className="font-mono-tabular font-semibold">admin</span>) dan password sementara untuk mengklaim akses Admin.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1A1D1F]">
                Username Admin
              </label>
              <input
                type="text"
                required
                value={setupUsername}
                onChange={(e) => setSetupUsername(e.target.value)}
                placeholder="admin"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1A1D1F]">
                Nama Tampilan
              </label>
              <input
                type="text"
                required
                value={setupDisplayName}
                onChange={(e) => setSetupDisplayName(e.target.value)}
                placeholder="Super Admin"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1A1D1F]">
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
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F767E] hover:text-[#1A1D1F] cursor-pointer"
                >
                  {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{loading ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai Admin'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1A1D1F]">
                Username atau Email
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin atau panitia@esportpeninjauan.id"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none transition-colors"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1A1D1F]">
                Password
              </label>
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
              disabled={loading}
              className="w-full py-3 px-5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Portal'}</span>
            </button>
          </form>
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
