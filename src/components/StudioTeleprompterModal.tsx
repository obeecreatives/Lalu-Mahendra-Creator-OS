import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal2,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Square,
  Tablet,
  X,
} from 'lucide-react';
import { PILLAR_META, type ContentItem, type ContentStage } from '../types/creator';

type ColumnWidthPreset = 'tablet' | 'balanced' | 'monitor';

interface StudioTeleprompterModalProps {
  isOpen: boolean;
  queue: ContentItem[];
  initialItemId: string;
  onClose: () => void;
  onChangeStage?: (itemId: string, nextStage: ContentStage) => Promise<void>;
}

const WIDTH_CLASS_MAP: Record<ColumnWidthPreset, string> = {
  tablet: 'max-w-lg',
  balanced: 'max-w-2xl',
  monitor: 'max-w-4xl',
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudioTeleprompterModal({
  isOpen,
  queue,
  initialItemId,
  onClose,
  onChangeStage,
}: StudioTeleprompterModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1.8); // lines/sec feel (0.5 to 5.0)
  const [fontSize, setFontSize] = useState(44); // px: 28 to 76
  const [widthPreset, setWidthPreset] = useState<ColumnWidthPreset>('tablet');
  const [mirrorX, setMirrorX] = useState(false);
  const [useCountdown, setUseCountdown] = useState(true);
  const [markingStage, setMarkingStage] = useState(false);
  const [markedIds, setMarkedIds] = useState<Record<string, boolean>>({});

  // Optional 1-Phone Front Camera + Recording mode
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Initialize active index when opened
  useEffect(() => {
    if (!isOpen) return;
    const found = queue.findIndex((i) => i.id === initialItemId);
    setActiveIndex(found >= 0 ? found : 0);
    setIsPlaying(false);
    setCountdown(null);
    setMarkedIds({});
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [isOpen, initialItemId, queue]);

  const activeItem = queue[activeIndex] || null;

  // Reset scroll position when switching scripts
  useEffect(() => {
    setIsPlaying(false);
    setCountdown(null);
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeIndex, activeItem?.id]);

  // Screen Wake Lock so tablet / laptop never sleeps mid-take
  useEffect(() => {
    if (!isOpen) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          const sentinel = await nav.wakeLock.request('screen');
          if (cancelled) {
            await sentinel.release();
          } else {
            wakeLock = sentinel;
          }
        }
      } catch {
        // Ignore if battery saver / unsupported browser blocks Wake Lock
      }
    };

    void acquire();
    return () => {
      cancelled = true;
      if (wakeLock) {
        void wakeLock.release();
      }
    };
  }, [isOpen]);

  // Camera stream lifecycle
  const stopCameraStream = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    if (!isOpen || !cameraEnabled) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Browser ini tidak mendukung akses kamera langsung.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Izin kamera atau mikrofon ditolak oleh browser.'
          );
          setCameraEnabled(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, cameraEnabled, stopCameraStream]);

  // Clean up recorded blob URL on unmount/reset
  useEffect(() => {
    return () => {
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [recordedUrl]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    setRecordSeconds(0);
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Countdown tick (3 -> 2 -> 1 -> play)
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      setIsPlaying(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 850);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  // Smooth RAF auto-scroll loop
  useEffect(() => {
    if (!isOpen || !isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const step = (timestamp: number) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      if (lastFrameRef.current !== null) {
        const dtSec = Math.min(0.1, (timestamp - lastFrameRef.current) / 1000);
        // Scale scroll velocity gently with speed & font size (~32px/sec at 1.0x, 44px font)
        const pxPerSecond = speed * 32 * Math.max(0.8, fontSize / 44);
        scrollPosRef.current += pxPerSecond * dtSec;

        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        if (scrollPosRef.current >= maxScroll) {
          container.scrollTop = maxScroll;
          scrollPosRef.current = maxScroll;
          setIsPlaying(false);
          return;
        }
        container.scrollTop = scrollPosRef.current;
      }

      lastFrameRef.current = timestamp;
      rafRef.current = requestAnimationFrame(step);
    };

    if (scrollContainerRef.current) {
      scrollPosRef.current = scrollContainerRef.current.scrollTop;
    }
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [isOpen, isPlaying, speed, fontSize]);

  const handleTogglePlay = useCallback(() => {
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (useCountdown) {
      setCountdown(3);
    } else {
      setIsPlaying(true);
    }
  }, [countdown, isPlaying, useCountdown]);

  const handleResetScroll = useCallback(() => {
    setIsPlaying(false);
    setCountdown(null);
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Keyboard shortcuts for studio monitor / laptop control
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setSpeed((s) => Math.min(5, Number((s + 0.2).toFixed(1))));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setSpeed((s) => Math.max(0.4, Number((s - 0.2).toFixed(1))));
      } else if (e.key === 'm' || e.key === 'M') {
        setMirrorX((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetScroll();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleTogglePlay, handleResetScroll, onClose]);

  const handleToggleRecording = () => {
    if (!streamRef.current) return;

    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    chunksRef.current = [];

    const preferredTypes = [
      'video/mp4;codecs=avc1',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

    const recorder = mimeType
      ? new MediaRecorder(streamRef.current, { mimeType })
      : new MediaRecorder(streamRef.current);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);
  };

  const handleMarkRecorded = async () => {
    if (!activeItem || !onChangeStage || activeItem.id.startsWith('draft-')) return;
    setMarkingStage(true);
    try {
      await onChangeStage(activeItem.id, 'editing');
      setMarkedIds((prev) => ({ ...prev, [activeItem.id]: true }));
      if (activeIndex < queue.length - 1) {
        setActiveIndex((idx) => idx + 1);
      }
    } finally {
      setMarkingStage(false);
    }
  };

  const estimatedSeconds = useMemo(() => {
    if (!activeItem) return 0;
    const words = `${activeItem.hook3s} ${activeItem.body30s} ${activeItem.cta15s}`
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return Math.max(10, Math.round((words / 135) * 60));
  }, [activeItem]);

  if (!isOpen || !activeItem) return null;

  const isAlreadyEditing =
    markedIds[activeItem.id] ||
    activeItem.stage === 'editing' ||
    activeItem.stage === 'ready' ||
    activeItem.stage === 'published';

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0B0A09] text-[#FAF8F5] flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Teleprompter"
    >
      {/* Background Optional Front-Camera Preview (1-HP Self Record Mode) */}
      {cameraEnabled && (
        <div className="absolute inset-0 z-0 overflow-hidden bg-black pointer-events-none">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover opacity-55"
            style={{ transform: 'scaleX(-1)' }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/45 to-black/80" />
        </div>
      )}

      {/* Top Studio Control Bar */}
      <header className="relative z-20 px-3 sm:px-5 py-2.5 bg-[#161412]/95 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 max-w-full sm:max-w-[42%]">
          <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#1E3A8A] text-white shrink-0">
            Teleprompter
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              {activeItem.title}
            </p>
            <p className="text-[11px] text-stone-400 truncate">
              {PILLAR_META[activeItem.pillar].shortLabel} · {activeItem.targetAccount} · Est.{' '}
              {estimatedSeconds} dtk
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Width / Display Target Presets (Tablet vs Monitor) */}
          <div
            className="hidden md:inline-flex items-center border border-stone-700 bg-stone-900"
            title="Lebar kolom baca"
          >
            <button
              type="button"
              onClick={() => setWidthPreset('tablet')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] cursor-pointer ${
                widthPreset === 'tablet' ? 'bg-stone-100 text-stone-900 font-semibold' : 'text-stone-300'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tablet</span>
            </button>
            <button
              type="button"
              onClick={() => setWidthPreset('balanced')}
              className={`px-2.5 py-1.5 text-[11px] border-l border-stone-700 cursor-pointer ${
                widthPreset === 'balanced'
                  ? 'bg-stone-100 text-stone-900 font-semibold'
                  : 'text-stone-300'
              }`}
            >
              Sedang
            </button>
            <button
              type="button"
              onClick={() => setWidthPreset('monitor')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] border-l border-stone-700 cursor-pointer ${
                widthPreset === 'monitor'
                  ? 'bg-stone-100 text-stone-900 font-semibold'
                  : 'text-stone-300'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Monitor</span>
            </button>
          </div>

          {/* Mirror Mode for Glass Teleprompter Rig */}
          <button
            type="button"
            onClick={() => setMirrorX((v) => !v)}
            title="Balik horizontal untuk kaca teleprompter studio (Tombol M)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer min-h-[36px] ${
              mirrorX
                ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Mirror</span>
          </button>

          {/* Optional 1-Phone Front Camera */}
          <button
            type="button"
            onClick={() => setCameraEnabled((v) => !v)}
            title="Mode opsional rekam langsung pakai kamera depan HP"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer min-h-[36px] ${
              cameraEnabled
                ? 'bg-red-700 text-white border-red-500 font-semibold'
                : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{cameraEnabled ? 'Kamera Aktif' : 'Kamera HP'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup teleprompter"
            className="inline-flex items-center justify-center p-2 text-stone-300 hover:text-white hover:bg-stone-800 border border-stone-700 cursor-pointer min-h-[36px] min-w-[36px]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Camera Recording Strip (only when Camera HP is enabled) */}
      {(cameraEnabled || cameraError || recordedUrl) && (
        <div className="relative z-20 px-4 py-2 bg-stone-950/90 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          {cameraError ? (
            <p className="text-red-400">{cameraError}</p>
          ) : (
            <div className="flex items-center gap-3">
              {cameraEnabled && (
                <button
                  type="button"
                  onClick={handleToggleRecording}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold cursor-pointer ${
                    isRecording
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-white text-stone-950 hover:bg-stone-200'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Stop Rekam ({formatDuration(recordSeconds)})</span>
                    </>
                  ) : (
                    <>
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600" aria-hidden="true" />
                      <span>Rekam Kamera Depan</span>
                    </>
                  )}
                </button>
              )}

              {recordedUrl && (
                <a
                  href={recordedUrl}
                  download={`${activeItem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.webm`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E3A8A] text-white font-semibold hover:bg-[#172D6B]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh Video Rekaman</span>
                </a>
              )}
            </div>
          )}
          <span className="text-[11px] text-stone-400 hidden sm:inline">
            Mode DSLR/Mirrorless? Matikan &ldquo;Kamera HP&rdquo; untuk fokus layar hitam kontras penuh.
          </span>
        </div>
      )}

      {/* Main Teleprompter Reading Viewport */}
      <div className="relative flex-1 overflow-hidden">
        {/* Eye-Line Guide Band (~24% from top so gaze stays aligned with lens/monitor) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[22%] h-20 border-y border-amber-400/25 bg-amber-400/[0.03] z-10 flex items-center justify-between px-3 sm:px-6"
        >
          <span className="text-amber-400/70 text-xs font-mono">▶</span>
          <span className="text-amber-400/70 text-xs font-mono">◀</span>
        </div>

        {/* 3-2-1 Countdown Overlay */}
        {countdown !== null && countdown > 0 && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/70 backdrop-blur-xs">
            <p className="text-xs uppercase tracking-widest text-amber-400 mb-2">
              Fokus ke Lensa · Mulai Dalam
            </p>
            <div className="font-mono text-8xl font-bold text-white">{countdown}</div>
            <button
              type="button"
              onClick={() => setCountdown(null)}
              className="mt-6 px-4 py-2 text-xs text-stone-300 border border-stone-600 hover:bg-stone-800 cursor-pointer"
            >
              Batalkan Hitung Mundur
            </button>
          </div>
        )}

        {/* Scrollable Script Column (Tap to Play/Pause) */}
        <div
          ref={scrollContainerRef}
          onClick={handleTogglePlay}
          onScroll={(e) => {
            scrollPosRef.current = e.currentTarget.scrollTop;
          }}
          className="relative z-10 h-full overflow-y-auto px-5 sm:px-10 cursor-pointer"
          style={{
            transform: mirrorX ? 'scaleX(-1)' : undefined,
          }}
        >
          <div
            className={`mx-auto ${WIDTH_CLASS_MAP[widthPreset]} pt-[22vh] pb-[65vh] space-y-10`}
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: 1.42,
            }}
          >
            {/* Segment 1: 0-3s Hook */}
            <section className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
                [0–3 DETIK · HOOK PEMBUKA — NADA TEGAS TANPA BASA-BASI]
              </div>
              <p className="font-serif font-semibold text-amber-200 whitespace-pre-line">
                {activeItem.hook3s.trim() ||
                  'Hook 0–3 detik belum diisi. Tambahkan hook di tab Skrip 3-30-15.'}
              </p>
            </section>

            {/* Segment 2: 3-35s Body */}
            <section className="space-y-2 pt-4 border-t border-stone-800/80">
              <div className="text-xs font-mono uppercase tracking-widest text-stone-400">
                [3–35 DETIK · ISI MATERI &amp; ARAHAN B-ROLL]
              </div>
              <p className="font-sans font-medium text-[#FAF8F5] whitespace-pre-line">
                {activeItem.body30s.trim() ||
                  'Isi materi utama belum diisi. Silakan lengkapi atau gunakan Generate Skrip AI.'}
              </p>
            </section>

            {/* Segment 3: 15s CTA */}
            <section className="space-y-2 pt-4 border-t border-stone-800/80">
              <div className="text-xs font-mono uppercase tracking-widest text-sky-400">
                [15 DETIK AKHIR · INSIGHT &amp; CTA]
              </div>
              <p className="font-sans font-medium text-sky-100 whitespace-pre-line">
                {activeItem.cta15s.trim() ||
                  'Simpan dan bagikan video ini ke tim atau rekan kreator Anda.'}
              </p>
            </section>

            <div className="pt-8 text-center text-xs font-mono uppercase tracking-widest text-stone-500">
              — AKHIR NASKAH · TAP LAYAR ATAU TEKAN SPASI —
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Studio Control Deck */}
      <footer className="relative z-20 px-3 sm:px-5 py-3 bg-[#161412]/95 border-t border-stone-800 pb-safe space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Play / Pause / Reset + Countdown */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px] ${
                isPlaying
                  ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                  : 'bg-[#1E3A8A] text-white hover:bg-[#172D6B]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>{countdown !== null ? `Mulai (${countdown})` : 'Mulai Gulir'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetScroll}
              title="Kembali ke awal naskah (Tombol R)"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium bg-stone-900 text-stone-200 border border-stone-700 hover:bg-stone-800 cursor-pointer min-h-[42px]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Ulang Awal</span>
            </button>

            <label className="hidden sm:inline-flex items-center gap-1.5 text-xs text-stone-300 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={useCountdown}
                onChange={(e) => setUseCountdown(e.target.checked)}
                className="accent-[#1E3A8A]"
              />
              <span>Hitung 3-2-1</span>
            </label>
          </div>

          {/* Speed & Font Sliders */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-stone-400 whitespace-nowrap">Kecepatan</span>
              <input
                type="range"
                aria-label="Kecepatan scroll teleprompter"
                min={0.5}
                max={5}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-24 sm:w-28 accent-[#1E3A8A] cursor-pointer"
              />
              <span className="font-mono tabular-nums text-stone-200 w-9">
                {speed.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-stone-400 whitespace-nowrap">Ukuran Teks</span>
              <input
                type="range"
                aria-label="Ukuran huruf teleprompter"
                min={28}
                max={76}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-24 sm:w-28 accent-[#1E3A8A] cursor-pointer"
              />
              <span className="font-mono tabular-nums text-stone-200 w-10">
                {fontSize}px
              </span>
            </div>
          </div>

          {/* Batch Queue Switcher + Mark Recorded */}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {queue.length > 1 && (
              <div className="inline-flex items-center border border-stone-700 bg-stone-900">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  aria-label="Skrip sebelumnya"
                  className="p-2 text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="px-2.5 text-xs font-mono tabular-nums text-stone-300">
                  {activeIndex + 1}/{queue.length}
                </span>
                <button
                  type="button"
                  disabled={activeIndex >= queue.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(queue.length - 1, i + 1))}
                  aria-label="Skrip berikutnya"
                  className="p-2 text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {onChangeStage && !activeItem.id.startsWith('draft-') && (
              <button
                type="button"
                disabled={markingStage || isAlreadyEditing}
                onClick={() => void handleMarkRecorded()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                  isAlreadyEditing
                    ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-700/70'
                    : 'bg-emerald-700 text-white hover:bg-emerald-600'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {markingStage
                    ? 'Memindahkan...'
                    : isAlreadyEditing
                      ? 'Sudah Masuk Editing ✓'
                      : 'Selesai Rekam → Editing'}
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
