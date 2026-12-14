import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Image as ImageIcon, X } from 'lucide-react';
import type {
  GameSlug,
  MlBracketMatch,
  Player,
  Season,
  SiteSettings,
  TeamStandingRow,
} from '../../types/database.ts';
import {
  buildPosterCaption,
  renderTournamentPoster,
  type PosterAspect,
  type PosterKind,
  type PosterTheme,
} from '../../lib/posterRenderer.ts';
import { useToast } from '../../lib/toast.tsx';

interface PosterStudioModalProps {
  open: boolean;
  game: GameSlug;
  season: Season | null;
  siteSettings?: SiteSettings | null;
  standings: TeamStandingRow[];
  players: Player[];
  mlMatches: MlBracketMatch[];
  onClose: () => void;
}

const POSTER_OPTIONS_BY_GAME: Record<
  GameSlug,
  Array<{ kind: PosterKind; label: string }>
> = {
  pubgm: [
    { kind: 'pubgm_standings', label: 'Poster Klasemen PUBGM' },
    { kind: 'pubgm_mvp', label: 'Poster MVP PUBGM' },
  ],
  ff: [
    { kind: 'ff_standings', label: 'Poster Klasemen Free Fire' },
    { kind: 'ff_mvp', label: 'Poster MVP Free Fire' },
  ],
  ml: [
    { kind: 'ml_bracket', label: 'Poster Sket Pertandingan ML' },
    { kind: 'ml_result', label: 'Poster Hasil Pertandingan ML' },
  ],
};

export function PosterStudioModal({
  open,
  game,
  season,
  siteSettings,
  standings,
  players,
  mlMatches,
  onClose,
}: PosterStudioModalProps) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const options = POSTER_OPTIONS_BY_GAME[game];
  const [kind, setKind] = useState<PosterKind>(options[0].kind);
  const [aspect, setAspect] = useState<PosterAspect>('portrait');
  const [theme, setTheme] = useState<PosterTheme>('dark');
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    mlMatches[0]?.id ?? '',
  );
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    setKind(POSTER_OPTIONS_BY_GAME[game][0].kind);
  }, [game]);

  useEffect(() => {
    if (!selectedMatchId && mlMatches[0]?.id) {
      setSelectedMatchId(mlMatches[0].id);
    }
  }, [selectedMatchId, mlMatches]);

  const selectedMlMatch = useMemo(
    () => mlMatches.find((m) => m.id === selectedMatchId) ?? mlMatches[0] ?? null,
    [mlMatches, selectedMatchId],
  );

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let cancelled = false;
    setRendering(true);
    renderTournamentPoster(canvasRef.current, {
      kind,
      aspect,
      theme,
      season,
      siteSettings,
      standings,
      players,
      mlMatches,
      selectedMlMatch,
    })
      .catch(() => {
        // Fallback canvas draw already safe
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    kind,
    aspect,
    theme,
    season,
    siteSettings,
    standings,
    players,
    mlMatches,
    selectedMlMatch,
  ]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `poster_${kind}_s${season?.seasonNumber ?? 1}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Poster siap post berhasil diunduh (.png)!');
    } catch {
      toast.error('Gagal mengekspor poster gambar.');
    }
  };

  const handleCopyCaption = async () => {
    const caption = buildPosterCaption({
      kind,
      aspect,
      theme,
      season,
      siteSettings,
      standings,
      players,
      mlMatches,
      selectedMlMatch,
    });
    try {
      await navigator.clipboard.writeText(caption);
      toast.success('Caption poster siap post disalin ke clipboard!');
    } catch {
      toast.error('Gagal menyalin caption.');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white dark:bg-[#131C26] rounded-3xl border border-[#E2E7EF] dark:border-[#243242] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 border-b border-[#E2E7EF] dark:border-[#243242] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#60A5FA] flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Studio Poster Siap Post
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Otomatis tersusun dari data live real-time · Format PNG HD siap unggah
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup studio poster"
            className="p-2 rounded-full hover:bg-[#F1F5F9] dark:hover:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Jenis Poster
              </label>
              <div className="grid grid-cols-1 gap-2">
                {options.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setKind(opt.kind)}
                    className={`px-4 py-2.5 rounded-2xl text-left text-xs font-bold border transition-colors cursor-pointer ${
                      kind === opt.kind
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-[#F8FAFC] dark:bg-[#1A2430] text-[#12161F] dark:text-[#F1F5F9] border-[#E2E7EF] dark:border-[#243242]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {kind === 'ml_result' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  Pilih Pertandingan Mobile Legends
                </label>
                <select
                  value={selectedMatchId}
                  onChange={(e) => setSelectedMatchId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
                >
                  {mlMatches.length === 0 ? (
                    <option value="">Belum ada pertandingan ML</option>
                  ) : (
                    mlMatches.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.stage}] {m.teamAName} {m.scoreA}-{m.scoreB} {m.teamBName}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  Rasio Ukuran
                </label>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAspect('portrait')}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      aspect === 'portrait'
                        ? 'bg-[#12161F] text-[#F2A900] border-[#12161F]'
                        : 'bg-[#F8FAFC] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] border-[#E2E7EF] dark:border-[#243242]'
                    }`}
                  >
                    Feed IG 4:5 (1080×1350)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAspect('square')}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      aspect === 'square'
                        ? 'bg-[#12161F] text-[#F2A900] border-[#12161F]'
                        : 'bg-[#F8FAFC] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] border-[#E2E7EF] dark:border-[#243242]'
                    }`}
                  >
                    Square 1:1 (1080×1080)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  Tema Poster
                </label>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-[#12161F] text-white border-[#12161F]'
                        : 'bg-[#F8FAFC] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] border-[#E2E7EF] dark:border-[#243242]'
                    }`}
                  >
                    Esport Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      theme === 'light'
                        ? 'bg-white text-[#0F172A] border-[#1D4ED8]'
                        : 'bg-[#F8FAFC] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] border-[#E2E7EF] dark:border-[#243242]'
                    }`}
                  >
                    Clean Light
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                disabled={rendering}
                onClick={handleDownload}
                className="w-full py-3 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Poster PNG Siap Post</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyCaption()}
                className="w-full py-2.5 rounded-full bg-[#F1F4F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-[#12161F] dark:text-[#F1F5F9] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                <span>Salin Caption Media Sosial</span>
              </button>
            </div>
          </div>

          {/* Live Poster Preview */}
          <div className="lg:col-span-7 bg-[#F1F5F9] dark:bg-[#0B111A] rounded-2xl p-4 flex items-center justify-center border border-[#E2E7EF] dark:border-[#243242]">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[520px] w-auto h-auto rounded-xl shadow-lg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
