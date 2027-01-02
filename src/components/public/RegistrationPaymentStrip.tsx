import { MessageCircle, Wallet } from 'lucide-react';
import type { SiteSettings } from '../../types/database.ts';
import { useToast } from '../../lib/toast.tsx';

interface RegistrationPaymentStripProps {
  siteSettings?: SiteSettings | null;
}

function safeExternalHref(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function BrimoBadge() {
  return (
    <div
      title="Pembayaran via BRImo"
      className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#0F172A] border border-[#00529C]/25 dark:border-[#38BDF8]/30 shadow-xs flex items-center gap-2 shrink-0 select-none"
    >
      <svg
        viewBox="0 0 32 32"
        className="w-6 h-6 shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="#00529C" />
        <path
          d="M9 9.5h7.2c2.8 0 4.5 1.4 4.5 3.6 0 1.4-.7 2.4-1.9 2.9 1.6.4 2.6 1.7 2.6 3.4 0 2.5-1.9 4.1-5.1 4.1H9v-14Zm4 5.4h2.6c1 0 1.6-.5 1.6-1.3s-.6-1.3-1.6-1.3H13v2.6Zm0 5.6h3c1.2 0 1.8-.6 1.8-1.5s-.7-1.5-1.8-1.5h-3v3Z"
          fill="#FFFFFF"
        />
        <circle cx="24" cy="23" r="3" fill="#F37021" />
      </svg>
      <span className="font-display font-extrabold text-[15px] tracking-tight leading-none">
        <span className="text-[#00529C] dark:text-[#60A5FA]">BRI</span>
        <span className="text-[#F37021]">mo</span>
      </span>
    </div>
  );
}

function DanaBadge() {
  return (
    <div
      title="Pembayaran via DANA"
      className="h-10 px-3.5 rounded-xl bg-[#118EEA] border border-[#118EEA] shadow-xs flex items-center gap-2 shrink-0 select-none"
    >
      <svg
        viewBox="0 0 28 20"
        className="w-6 h-4.5 shrink-0"
        aria-hidden="true"
      >
        <path
          d="M2 5.2C2 3.4 3.4 2 5.2 2h17.6C24.6 2 26 3.4 26 5.2v9.6c0 1.8-1.4 3.2-3.2 3.2H5.2C3.4 18 2 16.6 2 14.8V5.2Z"
          fill="#FFFFFF"
          fillOpacity="0.2"
        />
        <path
          d="M2 9.2c4.4 2.1 8.5 2.4 12.2.2 3.8-2.2 7.4-2.1 11.8.1v5.3c0 1.8-1.4 3.2-3.2 3.2H5.2C3.4 18 2 16.6 2 14.8V9.2Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="font-display font-extrabold text-[14px] tracking-wide text-white leading-none">
        DANA
      </span>
    </div>
  );
}

function GopayBadge() {
  return (
    <div
      title="Pembayaran via GoPay"
      className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#0F172A] border border-[#00AED6]/30 dark:border-[#22D3EE]/35 shadow-xs flex items-center gap-2 shrink-0 select-none"
    >
      <svg
        viewBox="0 0 28 28"
        className="w-6 h-6 shrink-0"
        aria-hidden="true"
      >
        <rect width="28" height="28" rx="8" fill="#00AED6" />
        <rect x="6" y="8" width="16" height="12" rx="3" fill="#FFFFFF" />
        <path d="M16 12h6v4h-6a2 2 0 1 1 0-4Z" fill="#00AED6" />
        <circle cx="18" cy="14" r="1.2" fill="#FFFFFF" />
      </svg>
      <span className="font-display font-extrabold text-[15px] tracking-tight leading-none text-[#006980] dark:text-[#67E8F9]">
        gopay
      </span>
    </div>
  );
}

export function RegistrationPaymentStrip({
  siteSettings,
}: RegistrationPaymentStripProps) {
  const toast = useToast();
  const whatsappHref = safeExternalHref(siteSettings?.whatsappUrl);

  const whatsappSvg = (
    <svg
      viewBox="0 0 24 24"
      className="w-4 h-4 fill-current shrink-0"
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 0 0-8.54 15.22L2 22l4.94-1.39A10 10 0 1 0 12 2Zm5.13 14.12c-.22.61-1.27 1.17-1.76 1.24-.45.07-1.02.1-1.64-.1a14.8 14.8 0 0 1-1.5-.55c-2.64-1.14-4.37-3.82-4.5-4-.13-.18-1.08-1.44-1.08-2.74s.68-1.94.92-2.21c.24-.27.53-.34.7-.34h.5c.16 0 .38-.06.6.46.22.53.75 1.83.82 1.96.07.13.11.29.02.47-.09.18-.13.29-.27.45-.13.16-.28.35-.4.47-.13.13-.27.28-.12.55.15.27.68 1.12 1.46 1.81 1 .89 1.85 1.17 2.12 1.3.27.13.42.11.58-.07.16-.18.67-.78.85-1.05.18-.27.36-.22.6-.13.24.09 1.56.74 1.83.87.27.13.44.2.5.31.07.11.07.64-.15 1.25Z" />
    </svg>
  );

  return (
    <section
      aria-label="Informasi Pendaftaran Online dan Offline"
      className="px-4 sm:px-6 xl:px-8 pt-2 pb-1"
    >
      <div className="w-full max-w-[1600px] mx-auto ep-bento-card rounded-2xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Online Registration & Payment Logos */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#7B44EB]/12 dark:bg-[#8652F0]/22 text-[#6B35D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-display font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                Daftar via Online
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-tight mt-0.5">
                Transfer &amp; e-wallet resmi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <BrimoBadge />
            <DanaBadge />
            <GopayBadge />
          </div>
        </div>

        <span
          aria-hidden="true"
          className="hidden lg:block h-10 w-px bg-[#8652F0]/20 dark:bg-[#20D8CF]/22 shrink-0"
        />

        {/* Offline Registration via Committee WhatsApp */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#8652F0]/15 dark:border-[#20D8CF]/18">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-display font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                Daftar Offline
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-tight mt-0.5">
                Hubungi panitia via WhatsApp
              </p>
            </div>
          </div>

          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0"
            >
              {whatsappSvg}
              <span>Hubungi Panitia WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                toast.info(
                  'Kontak Panitia WhatsApp',
                  'Nomor/tautan WhatsApp panitia dapat diatur Admin melalui menu Pengaturan Website.',
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {whatsappSvg}
              <span>Hubungi Panitia WhatsApp</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
