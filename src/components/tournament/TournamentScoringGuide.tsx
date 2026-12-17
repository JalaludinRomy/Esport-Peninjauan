import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ShieldCheck, Trophy } from 'lucide-react';
import { FF_PLACEMENT_POINTS, PUBGM_PLACEMENT_POINTS } from '../../lib/scoring.ts';

interface TournamentScoringGuideProps {
  game: 'pubgm' | 'ml' | 'ff';
}

export function TournamentScoringGuide({ game }: TournamentScoringGuideProps) {
  const [open, setOpen] = useState(true);

  const isPubgm = game === 'pubgm';
  const isFf = game === 'ff';
  const isMl = game === 'ml';

  const badgeTone = isPubgm
    ? 'bg-[#181A1F] text-[#F2A900] border-[#F2A900]/40'
    : isFf
      ? 'bg-[#EA580C]/15 text-[#EA580C] dark:text-[#FB923C] border-[#EA580C]/30'
      : 'bg-[#1D4ED8]/15 text-[#1D4ED8] dark:text-[#60A5FA] border-[#1D4ED8]/30';

  const gameTitle = isPubgm
    ? 'PUBG Mobile'
    : isFf
      ? 'Free Fire'
      : 'Mobile Legends: Bang Bang';

  const placementEntries = isPubgm
    ? Object.entries(PUBGM_PLACEMENT_POINTS)
    : isFf
      ? Object.entries(FF_PLACEMENT_POINTS)
      : [];

  return (
    <div className="bg-white dark:bg-[#121826] rounded-3xl border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] overflow-hidden">
      <div className="px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-2xl border flex items-center justify-center shrink-0 ${badgeTone}`}
          >
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
              Panduan Input Nilai &amp; Peraturan — {gameTitle}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              Acuan resmi perhitungan poin, batas anti-bentrok, dan penentuan peringkat tanpa seri.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] shrink-0 cursor-pointer"
        >
          <span>{open ? 'Tutup Panduan' : 'Lihat Panduan'}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {open && (
        <div className="px-6 pb-5 pt-3 border-t border-[#E6EAF2] dark:border-[#1F273B] grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Panduan Langkah Input */}
          <div className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-[#12161F] dark:text-[#F1F5F9]">
              <Trophy className="w-4 h-4 text-[#8652F0] dark:text-[#C4B5FD] shrink-0" />
              <span>Tata Cara Penginputan Nilai</span>
            </div>

            {isMl ? (
              <ol className="list-decimal pl-4 space-y-1.5 text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                <li>
                  Siapkan sket lewat tombol <strong className="text-[#12161F] dark:text-[#F1F5F9]">Buat Template 4-Tim</strong> atau <strong className="text-[#12161F] dark:text-[#F1F5F9]">Tambah Match Sket</strong>.
                </li>
                <li>
                  Klik <strong className="text-[#12161F] dark:text-[#F1F5F9]">Perbarui Skor</strong> pada kartu pertandingan yang akan diisi.
                </li>
                <li>
                  Pilih <strong className="text-[#12161F] dark:text-[#F1F5F9]">Tim A</strong> dan <strong className="text-[#12161F] dark:text-[#F1F5F9]">Tim B</strong>, lalu isi skor gim sesuai format <strong className="text-[#12161F] dark:text-[#F1F5F9]">Best Of (BO)</strong>.
                </li>
                <li>
                  Isi nama <strong className="text-[#12161F] dark:text-[#F1F5F9]">MVP Pertandingan</strong> agar tercatat pada klasemen MVP dan poster hasil.
                </li>
                <li>
                  Ubah status menjadi <strong className="text-[#12161F] dark:text-[#F1F5F9]">Selesai (Loloskan Pemenang)</strong>, lalu klik simpan.
                </li>
              </ol>
            ) : (
              <ol className="list-decimal pl-4 space-y-1.5 text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                <li>
                  Tentukan nomor <strong className="text-[#12161F] dark:text-[#F1F5F9]">{isPubgm ? 'Match' : 'Round'}</strong> dan pilih <strong className="text-[#12161F] dark:text-[#F1F5F9]">Map</strong> yang dimainkan.
                </li>
                <li>
                  Pilih <strong className="text-[#12161F] dark:text-[#F1F5F9]">Tim</strong> lalu isi <strong className="text-[#12161F] dark:text-[#F1F5F9]">Peringkat</strong> akhir tim pada {isPubgm ? 'match' : 'round'} tersebut.
                </li>
                <li>
                  Masukkan jumlah <strong className="text-[#12161F] dark:text-[#F1F5F9]">Kill</strong> masing-masing pemain; total poin dihitung otomatis secara langsung.
                </li>
                <li>
                  Klik <strong className="text-[#12161F] dark:text-[#F1F5F9]">Simpan Skor {isPubgm ? 'Match' : 'Round'}</strong>. Bila terjadi kekeliruan, hapus entri di tabel riwayat lalu input ulang.
                </li>
              </ol>
            )}
          </div>

          {/* Peraturan Pengambilan Nilai */}
          <div className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#12161F] dark:text-[#F1F5F9]">
              <ShieldCheck className="w-4 h-4 text-[#00B878] dark:text-[#50F020] shrink-0" />
              <span>Peraturan Pengambilan Nilai &amp; Anti-Bentrok</span>
            </div>

            {isMl ? (
              <div className="space-y-2 text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono-tabular text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]">
                    <span className="font-bold text-[#12161F] dark:text-[#F1F5F9]">BO1</span>: 1 Menang
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]">
                    <span className="font-bold text-[#12161F] dark:text-[#F1F5F9]">BO3</span>: 2 Menang
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]">
                    <span className="font-bold text-[#12161F] dark:text-[#F1F5F9]">BO5</span>: 3 Menang
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B]">
                    <span className="font-bold text-[#12161F] dark:text-[#F1F5F9]">BO7</span>: 4 Menang
                  </div>
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong className="text-[#12161F] dark:text-[#F1F5F9]">Anti-Seri:</strong> Status <em>Selesai</em> wajib memiliki pemenang (skor Tim A dan Tim B tidak boleh sama).
                  </li>
                  <li>
                    <strong className="text-[#12161F] dark:text-[#F1F5F9]">Lolos Otomatis:</strong> Pemenang otomatis mengisi slot babak selanjutnya (Semi Final / Grand Final) sesuai tautan node sket.
                  </li>
                </ul>
              </div>
            ) : (
              <div className="space-y-2.5 text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                <div className="flex flex-wrap gap-1.5 font-mono-tabular text-[11px]">
                  {placementEntries.map(([rank, pts]) => (
                    <span
                      key={rank}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] font-semibold text-[#12161F] dark:text-[#F1F5F9]"
                    >
                      #{rank}
                      {rank === '1' ? (isPubgm ? ' WWCD' : ' Booyah') : ''}:{' '}
                      <strong className="text-[#8652F0] dark:text-[#20D8CF]">{pts}</strong>
                    </span>
                  ))}
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    #{placementEntries.length + 1}+: 0
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-[#EA580C]/10 border border-[#EA580C]/30 font-bold text-[#EA580C] dark:text-[#FB923C]">
                    1 Kill = 1 Poin
                  </span>
                </div>

                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong className="text-[#12161F] dark:text-[#F1F5F9]">Anti-Bentrok:</strong> 1 tim hanya dapat diinput 1 kali per {isPubgm ? 'Match' : 'Round'}, dan 1 peringkat hanya untuk 1 tim.
                  </li>
                  <li>
                    <strong className="text-[#12161F] dark:text-[#F1F5F9]">Anti-Seri Klasemen:</strong> Jika total poin sama, urutan ditentukan bertahap oleh{' '}
                    {isPubgm ? 'WWCD' : 'Booyah'} → Poin Posisi → Total Kill → Skor {isPubgm ? 'Match' : 'Round'} Terbaik → Peringkat Terbaik → Peringkat Terakhir → Rata-rata Poin.
                  </li>
                  <li>
                    <strong className="text-[#12161F] dark:text-[#F1F5F9]">Aturan MVP:</strong> Total Kill → Rata-rata Kill/{isPubgm ? 'Match' : 'Round'} → Total Poin Tim → Peringkat Tim.
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
