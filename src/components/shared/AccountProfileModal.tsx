import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RotateCcw,
  Save,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { DocumentMimeType } from '../../types/database.ts';
import { apiPatch, setAuthSession, type AuthUserProfile } from '../../lib/api.ts';
import { isGoogleDriveFileId } from '../../lib/googleDrive.ts';
import { useToast } from '../../lib/toast.tsx';
import { FileUploader } from './FileUploader.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface AccountProfileModalProps {
  open: boolean;
  user: AuthUserProfile | null;
  onClose: () => void;
}

export function AccountProfileModal({
  open,
  user,
  onClose,
}: AccountProfileModalProps) {
  const toast = useToast();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarFileId, setAvatarFileId] = useState<string | null>(null);
  const [avatarFileName, setAvatarFileName] = useState<string | null>(null);
  const [avatarMime, setAvatarMime] = useState<DocumentMimeType | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(user.displayName ?? '');
    setEmail(user.email ?? '');
    setAvatarUrl(user.avatarUrl ?? '');
    setAvatarFileId(user.avatarFileId ?? null);
    setAvatarFileName(user.avatarFileId ? 'foto-profil.jpg' : null);
    setAvatarMime(user.avatarFileId ? 'image/jpeg' : null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccess(null);
  }, [open, user]);

  if (!open || !user) return null;

  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();
  const passwordChanged = newPassword.length > 0;
  const requiresVerification = emailChanged || passwordChanged;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanName = displayName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError('Nama tampilan minimal 2 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Format email tidak valid.');
      return;
    }
    if (passwordChanged && newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (passwordChanged && newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    if (requiresVerification && !currentPassword) {
      setError('Masukkan password saat ini untuk mengonfirmasi perubahan email atau password.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiPatch<{ token: string; user: AuthUserProfile }>(
        '/api/auth/profile',
        {
          displayName: cleanName,
          email: cleanEmail,
          avatarFileId,
          avatarUrl: avatarFileId ? null : avatarUrl.trim() || null,
          currentPassword: requiresVerification ? currentPassword : '',
          newPassword: passwordChanged ? newPassword : '',
        },
      );
      setAuthSession(res.token, res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const driveTag = isGoogleDriveFileId(avatarFileId)
        ? 'Foto profil tersimpan di Google Drive.'
        : avatarFileId
          ? 'Foto profil tersimpan di Cloud Web (aktifkan Drive di Pengaturan agar masuk Drive).'
          : 'Profil & kredensial akun berhasil disimpan.';
      setSuccess(`Profil akun diperbarui. ${driveTag}`);
      toast.success('Profil diperbarui', driveTag);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui profil akun.';
      setError(msg);
      toast.error('Gagal memperbarui profil', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#12161F]/65 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Akun & Reset Email Password"
    >
      <div className="bg-white dark:bg-[#131C26] rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto border border-[#E2E7EF] dark:border-[#243242] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2F6] dark:border-[#243242] sticky top-0 bg-white dark:bg-[#131C26] z-10">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              name={displayName || user.displayName}
              avatarUrl={avatarFileId ? null : avatarUrl.trim() || null}
              avatarFileId={avatarFileId}
              size="md"
            />
            <div className="min-w-0">
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                Profil Akun & Reset Kredensial
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono-tabular truncate">
                @{user.username}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan profil"
            className="p-2 rounded-full bg-[#F3F5F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {success && (
            <div className="p-3 rounded-2xl bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 text-xs font-semibold text-[#1D4ED8] dark:text-[#93C5FD] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Foto User */}
          <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={displayName || user.displayName}
                  avatarUrl={avatarFileId ? null : avatarUrl.trim() || null}
                  avatarFileId={avatarFileId}
                  size="lg"
                />
                <div>
                  <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Foto Profil Akun
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Tampil di sudut kanan atas & Bento Grid dashboard
                  </p>
                </div>
              </div>
              {(avatarFileId || avatarUrl.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarFileId(null);
                    setAvatarFileName(null);
                    setAvatarMime(null);
                    setAvatarUrl('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Hapus Foto
                </button>
              )}
            </div>

            <FileUploader
              label="Unggah Foto Profil (.jpg / .jpeg / .png)"
              category="user_avatar"
              game="all"
              seasonId="profile"
              imageOnly
              allowPng
              currentFileId={avatarFileId}
              currentFileName={avatarFileName}
              currentMimeType={avatarMime}
              onUploaded={(meta) => {
                setAvatarFileId(meta.fileId);
                setAvatarFileName(meta.fileName);
                setAvatarMime(meta.mimeType);
                setAvatarUrl('');
              }}
              onClear={() => {
                setAvatarFileId(null);
                setAvatarFileName(null);
                setAvatarMime(null);
              }}
            />

            <input
              type="url"
              value={avatarUrl}
              onChange={(e) => {
                setAvatarUrl(e.target.value);
                if (e.target.value.trim()) {
                  setAvatarFileId(null);
                  setAvatarFileName(null);
                }
              }}
              placeholder="Atau tempel URL foto profil (https://...)"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#2563EB]"
            />
          </div>

          {/* Nama & Email */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                Nama Tampilan User
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm font-medium text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                Reset / Alamat Email Login
              </label>
              <input
                type="email"
                required
                maxLength={140}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@esportpeninjauan.id"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F8] dark:bg-[#1A2430] border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>
          </div>

          {/* Reset Password */}
          <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] space-y-3">
            <div className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#EA580C]" />
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Reset Password (Opsional)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 6 karakter"
                    className="w-full pl-3.5 pr-9 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] focus:border-[#2563EB] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                    aria-label="Lihat password baru"
                  >
                    {showNewPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Ulangi Password Baru
                </label>
                <input
                  type={showNewPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password baru"
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] focus:border-[#2563EB] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                />
              </div>
            </div>

            {requiresVerification && (
              <div className="space-y-1 pt-1">
                <label className="text-[11px] font-bold text-[#9A3412] dark:text-[#FDBA74]">
                  Verifikasi Password Saat Ini (Wajib untuk ubah Email / Password)
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password Anda saat ini"
                    className="w-full pl-3.5 pr-9 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#FDBA74] dark:border-[#EA580C]/60 focus:border-[#EA580C] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                    aria-label="Lihat password saat ini"
                  >
                    {showCurrentPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#F3F5F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {saving ? 'Menyimpan...' : 'Simpan Perubahan Akun'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
