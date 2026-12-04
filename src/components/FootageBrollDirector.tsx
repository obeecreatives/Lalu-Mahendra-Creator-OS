import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Film,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  requestFootageAnalysis,
  type BrollClipMotionEffect,
  type FootageAnalysisResult,
  type FootageRecommendation,
} from '../services/aiService';
import type { TargetAccount } from '../types/creator';
import {
  extractStoryboardFrames,
  formatTimecode,
  readVideoMetadata,
  renderDynamicBrollClip,
  type ClipOutputRatio,
  type RenderedBrollClip,
} from '../utils/videoBrollEngine';

const MOTION_EFFECT_LABELS: Array<{ id: BrollClipMotionEffect; label: string }> = [
  { id: 'zoom-in', label: 'Zoom-In Halus (Push-In)' },
  { id: 'zoom-out', label: 'Zoom-Out Reveal' },
  { id: 'pan-sweep', label: 'Pan Sweep Horizontal' },
  { id: 'punch-zoom', label: 'Punch Cut Zoom (Reels)' },
  { id: 'clean-cut', label: 'Potong Bersih (Tanpa Zoom)' },
];

export function formatFootageAnalysisForStorage(
  analysis: FootageAnalysisResult,
  fileName: string
): string {
  const header = [
    `[TIMECODE B-ROLL FOOTAGE · ${fileName || 'Rekaman Asli'}]`,
    analysis.footageSummaryId ? `Ringkasan: ${analysis.footageSummaryId}` : '',
    analysis.editingPacingNoteId ? `Pacing: ${analysis.editingPacingNoteId}` : '',
    '',
  ].filter((line) => line !== '');

  const lines = analysis.recommendations.map((rec) =>
    [
      `${String(rec.clipOrder).padStart(2, '0')}. ${rec.timeRangeLabel} (${rec.scriptPlacement}) · ${rec.recommendedMotion} ${rec.recommendedSpeed}x`,
      `Alasan: ${rec.visualReasonId}`,
      `Overlay: "${rec.overlayTextId}" · Cue: ${rec.editorCueId}`,
    ].join('\n')
  );

  return [...header, ...lines].join('\n\n').trim().slice(0, 3000);
}

export interface FootageBrollDirectorProps {
  title: string;
  targetAccount: TargetAccount;
  pillarLabel: string;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  contextNote?: string;
  onApplyTimecodesToCard?: (formattedBrief: string) => void;
  onSaveAsNewCard?: (payload: {
    title: string;
    aspectRatio: ClipOutputRatio;
    formattedBrief: string;
    firstOverlayText: string;
    summary: string;
  }) => Promise<void>;
}

export function FootageBrollDirector({
  title,
  targetAccount,
  pillarLabel,
  hook3s = '',
  body30s = '',
  cta15s = '',
  contextNote = '',
  onApplyTimecodesToCard,
  onSaveAsNewCard,
}: FootageBrollDirectorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceFileName, setSourceFileName] = useState('');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<{
    durationSec: number;
    width: number;
    height: number;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState('');
  const [analysis, setAnalysis] = useState<FootageAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [savingNewCard, setSavingNewCard] = useState(false);

  // Auto-Clipper controls (works standalone or populated by AI)
  const [clipStartSec, setClipStartSec] = useState<number>(0);
  const [clipEndSec, setClipEndSec] = useState<number>(5);
  const [aspectRatio, setAspectRatio] = useState<ClipOutputRatio>('9:16');
  const [motionEffect, setMotionEffect] = useState<BrollClipMotionEffect>('zoom-in');
  const [speedRate, setSpeedRate] = useState<1 | 1.25 | 1.5>(1.25);
  const [overlayText, setOverlayText] = useState('');
  const [keepAudio, setKeepAudio] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [clipError, setClipError] = useState<string | null>(null);
  const [renderedClips, setRenderedClips] = useState<RenderedBrollClip[]>([]);

  const renderedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    renderedUrlsRef.current = renderedClips.map((c) => c.blobUrl);
  }, [renderedClips]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      renderedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);

    setSourceFileName(file.name);
    setVideoUrl(nextUrl);
    setAnalysis(null);
    setAnalysisError(null);
    setClipError(null);
    setSavedToast(false);

    try {
      const meta = await readVideoMetadata(nextUrl);
      setVideoMeta(meta);
      setClipStartSec(0);
      setClipEndSec(Math.min(Math.round(meta.durationSec * 10) / 10, 5));
    } catch (err) {
      setVideoMeta(null);
      setClipError(
        err instanceof Error ? err.message : 'Gagal membaca metadata video di browser.'
      );
    }
  };

  const handleAnalyzeFootage = async () => {
    if (!videoUrl) {
      setAnalysisError('Pilih file video footage rekaman Anda terlebih dahulu.');
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);
    setSavedToast(false);

    try {
      setAnalysisStep('Mengambil cuplikan frame dari footage lokal...');
      const extracted = await extractStoryboardFrames(videoUrl, 10);
      setVideoMeta({
        durationSec: extracted.durationSec,
        width: extracted.width,
        height: extracted.height,
      });

      setAnalysisStep('AI membaca isi visual & mencocokkan dengan naskah 3-30-15...');
      const res = await requestFootageAnalysis({
        title: title || sourceFileName,
        targetAccount,
        pillar: pillarLabel,
        durationSec: extracted.durationSec,
        hook3s: hook3s || undefined,
        body30s: body30s || undefined,
        cta15s: cta15s || undefined,
        contextNote: contextNote || undefined,
        frames: extracted.frames,
      });

      setAnalysis(res);
      if (res.recommendations[0]) {
        applyRecommendationToClipper(res.recommendations[0], false);
      }
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Gagal menganalisis footage dengan AI. Anda tetap bisa memakai Auto-Clipper manual di bawah.'
      );
    } finally {
      setAnalyzing(false);
      setAnalysisStep('');
    }
  };

  const applyRecommendationToClipper = (
    rec: FootageRecommendation,
    seekPlayer = true
  ) => {
    setClipStartSec(rec.startSec);
    setClipEndSec(rec.endSec);
    setMotionEffect(rec.recommendedMotion);
    setSpeedRate(rec.recommendedSpeed);
    setOverlayText(rec.overlayTextId);
    if (seekPlayer && videoRef.current) {
      videoRef.current.currentTime = rec.startSec;
    }
  };

  const runClipper = async (override?: {
    startSec: number;
    endSec: number;
    motion: BrollClipMotionEffect;
    speed: 1 | 1.25 | 1.5;
    overlay: string;
    label: string;
  }) => {
    if (!videoUrl) {
      setClipError('Pilih file video footage terlebih dahulu.');
      return;
    }

    const start = override ? override.startSec : clipStartSec;
    const end = override ? override.endSec : clipEndSec;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start + 0.3) {
      setClipError('Durasi klip minimal 0,5 detik dan Detik Selesai harus lebih besar dari Mulai.');
      return;
    }

    setRendering(true);
    setRenderProgress(0);
    setClipError(null);

    try {
      const rendered = await renderDynamicBrollClip({
        videoUrl,
        startSec: start,
        endSec: end,
        aspectRatio,
        motionEffect: override ? override.motion : motionEffect,
        speedRate: override ? override.speed : speedRate,
        keepAudio,
        overlayText: override ? override.overlay : overlayText,
        label: override?.label,
        onProgress: setRenderProgress,
      });

      setRenderedClips((prev) => [rendered, ...prev]);
    } catch (err) {
      setClipError(
        err instanceof Error ? err.message : 'Gagal memotong dan merender klip B-Roll.'
      );
    } finally {
      setRendering(false);
    }
  };

  const handleSaveTimecodes = () => {
    if (!analysis || !onApplyTimecodesToCard) return;
    onApplyTimecodesToCard(formatFootageAnalysisForStorage(analysis, sourceFileName));
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2600);
  };

  const handleCreateNewCard = async () => {
    if (!analysis || !onSaveAsNewCard) return;
    setSavingNewCard(true);
    setAnalysisError(null);
    try {
      await onSaveAsNewCard({
        title: title || `B-Roll Footage · ${sourceFileName.replace(/\.[^.]+$/, '')}`,
        aspectRatio: aspectRatio === '16:9' ? '16:9' : '9:16',
        formattedBrief: formatFootageAnalysisForStorage(analysis, sourceFileName),
        firstOverlayText: analysis.recommendations[0]?.overlayTextId || '',
        summary: analysis.footageSummaryId,
      });
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Gagal menyimpan kartu konten baru.'
      );
    } finally {
      setSavingNewCard(false);
    }
  };

  const maxDur = videoMeta?.durationSec ?? 60;

  return (
    <div className="space-y-4">
      {/* File Picker */}
      <div className="p-4 bg-[#F4F0E8]/80 border border-stone-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-stone-900">
              1. Pilih Video Footage Rekaman Asli dari Perangkat
            </p>
            <p className="text-xs text-stone-600">
              Pemotongan klip berjalan 100% lokal di browser memakai file asli Anda. Untuk Analisis
              AI, hanya cuplikan frame ringan yang dikirim ke Gemini.
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              onChange={(e) => void handleSelectFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{videoUrl ? 'Ganti File Video' : 'Pilih Video Footage'}</span>
            </button>
          </div>
        </div>

        {videoUrl && (
          <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 pt-2 border-t border-stone-200 items-start">
            <div className="bg-stone-900 border border-stone-300 overflow-hidden">
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                className="w-full max-h-[260px] object-contain mx-auto"
              />
            </div>

            <div className="space-y-3">
              <div className="text-xs text-stone-600 font-mono tabular-nums space-y-1">
                <p className="font-sans font-semibold text-stone-900 truncate">
                  {sourceFileName}
                </p>
                {videoMeta && (
                  <p>
                    Durasi: {formatTimecode(videoMeta.durationSec)} ({videoMeta.durationSec.toFixed(1)} dtk) · Resolusi: {videoMeta.width}×{videoMeta.height}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={analyzing || rendering}
                  onClick={() => void handleAnalyzeFootage()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {analyzing
                      ? 'Menganalisis Footage...'
                      : 'Analisis Footage dengan AI (Cari Detik B-Roll)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    const t = Math.round(videoRef.current.currentTime * 10) / 10;
                    setClipStartSec(t);
                    if (clipEndSec <= t + 0.5) {
                      setClipEndSec(Math.min(maxDur, Math.round((t + 4) * 10) / 10));
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:border-stone-500 cursor-pointer whitespace-nowrap"
                >
                  Set Mulai dari Player
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    const t = Math.round(videoRef.current.currentTime * 10) / 10;
                    setClipEndSec(Math.max(clipStartSec + 0.5, t));
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:border-stone-500 cursor-pointer whitespace-nowrap"
                >
                  Set Selesai dari Player
                </button>
              </div>

              {analyzing && analysisStep && (
                <p className="text-xs text-[#1E3A8A] font-medium">{analysisStep}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {analysisError && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
          {analysisError}
        </div>
      )}

      {/* AI Footage Analysis Results */}
      {analysis && (
        <div className="p-4 bg-[#F4F0E8] border border-stone-300 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-stone-900">
                Rekomendasi Timecode B-Roll AI ({analysis.recommendations.length} Segmen)
              </p>
              <p className="text-xs text-stone-700 mt-0.5">{analysis.footageSummaryId}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onApplyTimecodesToCard && (
                <button
                  type="button"
                  onClick={handleSaveTimecodes}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                >
                  {savedToast && <Check className="w-3.5 h-3.5 text-green-800" aria-hidden="true" />}
                  <span>
                    {savedToast ? 'Timecode Masuk ke Brief' : 'Simpan Timecode ke Kartu Konten'}
                  </span>
                </button>
              )}

              {onSaveAsNewCard && (
                <button
                  type="button"
                  disabled={savingNewCard}
                  onClick={() => void handleCreateNewCard()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {savingNewCard ? 'Menyimpan...' : 'Simpan Jadi Kartu Konten Baru'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {analysis.editingPacingNoteId && (
            <p className="text-xs text-stone-600">
              <strong className="text-stone-800">Arahan Ritme Editor:</strong>{' '}
              {analysis.editingPacingNoteId}
            </p>
          )}

          <div className="space-y-2.5">
            {analysis.recommendations.map((rec, idx) => (
              <div
                key={`${rec.clipOrder}-${idx}`}
                className="p-3 bg-white border border-stone-200 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono tabular-nums text-stone-600">
                    <span className="font-sans font-semibold text-stone-900">
                      {String(rec.clipOrder).padStart(2, '0')}. {rec.timeRangeLabel}
                    </span>{' '}
                    · {rec.scriptPlacement} · {rec.recommendedMotion} {rec.recommendedSpeed}x
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyRecommendationToClipper(rec, true)}
                      className="px-2.5 py-1 text-xs font-medium text-[#1E3A8A] bg-[#F4F0E8] hover:bg-stone-200/70 cursor-pointer whitespace-nowrap"
                    >
                      Muat ke Auto-Clipper
                    </button>
                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => {
                        applyRecommendationToClipper(rec, true);
                        void runClipper({
                          startSec: rec.startSec,
                          endSec: rec.endSec,
                          motion: rec.recommendedMotion,
                          speed: rec.recommendedSpeed,
                          overlay: rec.overlayTextId,
                          label: `${rec.timeRangeLabel} · ${rec.scriptPlacement}`,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Scissors className="w-3 h-3" aria-hidden="true" />
                      <span>Potong &amp; Render Sekarang</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-stone-700 leading-relaxed">{rec.visualReasonId}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                  <span>
                    <strong className="text-stone-800">Teks Layar:</strong> &ldquo;
                    {rec.overlayTextId}&rdquo;
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-stone-800">Transisi / SFX:</strong> {rec.editorCueId}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Standalone / Connected Browser Auto-Clipper */}
      <div className="p-4 bg-white border border-stone-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-stone-900">
              2. Auto-Clipper &amp; Dynamic Crop di Browser (Berdiri Sendiri atau dari Hasil AI)
            </p>
            <p className="text-xs text-stone-600">
              Potong segmen footage menjadi klip B-Roll vertikal/landscape dengan gerakan kamera
              dinamis, tanpa mengunggah video besar ke server.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Detik Mulai
            </label>
            <input
              type="number"
              min={0}
              max={maxDur}
              step={0.1}
              value={clipStartSec}
              onChange={(e) => setClipStartSec(Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm font-mono tabular-nums text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Detik Selesai
            </label>
            <input
              type="number"
              min={0.5}
              max={maxDur}
              step={0.1}
              value={clipEndSec}
              onChange={(e) => setClipEndSec(Math.max(0.5, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm font-mono tabular-nums text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Rasio Output
            </label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as ClipOutputRatio)}
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="9:16">9:16 Vertikal (Reels)</option>
              <option value="16:9">16:9 Landscape</option>
              <option value="1:1">1:1 Square</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Kecepatan
            </label>
            <select
              value={speedRate}
              onChange={(e) => setSpeedRate(Number(e.target.value) as 1 | 1.25 | 1.5)}
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm font-mono tabular-nums text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value={1}>1.0x Normal</option>
              <option value={1.25}>1.25x Dinamis</option>
              <option value={1.5}>1.5x Cepat</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Efek Gerak Kamera Dinamis
            </label>
            <select
              value={motionEffect}
              onChange={(e) => setMotionEffect(e.target.value as BrollClipMotionEffect)}
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            >
              {MOTION_EFFECT_LABELS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
              Teks Layar Safe-Zone (Opsional · Kosongkan untuk B-Roll Polos)
            </label>
            <input
              type="text"
              maxLength={80}
              value={overlayText}
              onChange={(e) => setOverlayText(e.target.value)}
              placeholder="Misal: Kesalahan fatal kemasan UMKM"
              className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={keepAudio}
              onChange={(e) => setKeepAudio(e.target.checked)}
              className="accent-[#1E3A8A]"
            />
            <span>Pertahankan audio asli (nonaktifkan untuk B-Roll bisu di atas A-Roll)</span>
          </label>

          <button
            type="button"
            disabled={!videoUrl || rendering}
            onClick={() => void runClipper()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {rendering
                ? `Merender Klip (${renderProgress}%)...`
                : 'Potong & Render Klip B-Roll'}
            </span>
          </button>
        </div>

        {rendering && (
          <div className="w-full h-1.5 bg-stone-200 overflow-hidden">
            <div
              className="h-full bg-[#1E3A8A] transition-all duration-150"
              style={{ width: `${renderProgress}%` }}
            />
          </div>
        )}

        {clipError && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
            {clipError}
          </div>
        )}
      </div>

      {/* Rendered Clips Output */}
      {renderedClips.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-stone-200">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
            <Film className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>Klip B-Roll Siap Unduh ({renderedClips.length})</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {renderedClips.map((clip) => (
              <div
                key={clip.id}
                className="p-3 bg-white border border-stone-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-900 truncate">{clip.label}</span>
                  <span className="font-mono tabular-nums text-stone-500 shrink-0">
                    {clip.durationSec}s · {clip.sizeKb} KB
                  </span>
                </div>

                <video
                  src={clip.blobUrl}
                  controls
                  loop
                  playsInline
                  className="w-full max-h-[240px] bg-stone-900 object-contain"
                />

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-stone-500 truncate">
                    {clip.aspectRatio} · {clip.motionEffect} · {clip.speedRate}x
                  </span>
                  <a
                    href={clip.blobUrl}
                    download={clip.fileName}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-stone-900 hover:bg-stone-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unduh .{clip.fileExtension}</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
