import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  FileText,
  FlipHorizontal2,
  Minus,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  RotateCw,
  Smartphone,
  Timer,
  Wifi,
  X,
} from 'lucide-react';
import { QrScannerOverlay } from './QrScannerOverlay';
import {
  saveTeleprompterRemoteState,
  subscribeTeleprompterRemote,
} from '../services/firestoreService';
import type {
  TeleprompterRemoteCommand,
  TeleprompterRemoteState,
  TeleprompterTextAlign,
} from '../types/creator';

interface TeleprompterRemoteControllerProps {
  isOpen: boolean;
  workspaceId: string;
  onSwitchWorkspace?: (workspaceId: string) => void;
  onClose: () => void;
}

const DEFAULT_REMOTE_VIEW: Omit<
  TeleprompterRemoteState,
  'workspaceId' | 'ownerId' | 'updatedAt'
> = {
  activeItemId: '',
  activeItemTitle: 'Menunggu Teleprompter Tablet dibuka...',
  queueIndex: 0,
  queueTotal: 0,
  isPlaying: false,
  speed: 1.8,
  fontSize: 44,
  textAlign: 'left',
  mirrorX: false,
  useCountdown: true,
  cleanMode: false,
  hideVisualCues: true,
  commandSeq: 0,
  commandType: 'none',
  updatedByDevice: 'remote-init',
};

export function TeleprompterRemoteController({
  isOpen,
  workspaceId,
  onSwitchWorkspace,
  onClose,
}: TeleprompterRemoteControllerProps) {
  const [remoteState, setRemoteState] = useState<TeleprompterRemoteState | null>(null);
  const [connected, setConnected] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sendingCmd, setSendingCmd] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [scanSuccessNotice, setScanSuccessNotice] = useState<string | null>(null);

  const deviceIdRef = useRef(
    `remote-${Math.random().toString(36).slice(2, 8)}`
  );

  // Keep phone screen awake while acting as remote controller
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
        // Ignore if unsupported
      }
    };
    void acquire();
    return () => {
      cancelled = true;
      if (wakeLock) void wakeLock.release();
    };
  }, [isOpen]);

  // Real-time subscription to workspace teleprompter state
  useEffect(() => {
    if (!isOpen || !workspaceId) return;
    setSyncError(null);
    const unsubscribe = subscribeTeleprompterRemote(
      workspaceId,
      (state) => {
        setConnected(true);
        setRemoteState(state);
      },
      (err) => {
        setConnected(false);
        setSyncError(err.message);
      }
    );
    return unsubscribe;
  }, [isOpen, workspaceId]);

  const current = useMemo(
    () => ({
      ...DEFAULT_REMOTE_VIEW,
      ...(remoteState || {}),
    }),
    [remoteState]
  );

  const dispatchPatch = async (
    patch: Partial<Omit<TeleprompterRemoteState, 'workspaceId' | 'ownerId' | 'updatedAt'>>,
    commandType: TeleprompterRemoteCommand = 'none'
  ) => {
    if (!workspaceId) return;
    setSendingCmd(true);
    setSyncError(null);
    const nextSeq = (current.commandSeq || 0) + (commandType !== 'none' ? 1 : 0);
    const nextPayload: Omit<TeleprompterRemoteState, 'workspaceId' | 'ownerId' | 'updatedAt'> = {
      activeItemId: current.activeItemId,
      activeItemTitle: current.activeItemTitle,
      queueIndex: current.queueIndex,
      queueTotal: current.queueTotal,
      isPlaying: current.isPlaying,
      speed: current.speed,
      fontSize: current.fontSize,
      textAlign: current.textAlign,
      mirrorX: current.mirrorX,
      useCountdown: current.useCountdown,
      cleanMode: current.cleanMode,
      hideVisualCues: current.hideVisualCues ?? true,
      ...patch,
      commandSeq: nextSeq,
      commandType,
      updatedByDevice: deviceIdRef.current,
    };

    try {
      await saveTeleprompterRemoteState(workspaceId, nextPayload);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Gagal mengirim perintah ke tablet.');
    } finally {
      setSendingCmd(false);
    }
  };

  if (!isOpen) return null;

  const hasActiveSession = Boolean(remoteState?.activeItemId || remoteState?.activeItemTitle);

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0B0A09] text-[#FAF8F5] flex flex-col select-none overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Remote Control Teleprompter"
    >
      {/* Top Status Bar */}
      <header className="px-4 py-3 bg-[#161412] border-b border-stone-800 flex items-center justify-between gap-3 sticky top-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 bg-[#1E3A8A] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Remote Teleprompter
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                <Wifi className="w-3 h-3" aria-hidden="true" />
                {connected ? 'Live Sync' : 'Menghubungkan...'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-white truncate">
              {current.activeItemTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setQrScannerOpen(true)}
            title="Scan QR Code Remote langsung pakai kamera di dalam aplikasi"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#1E3A8A] text-white hover:bg-[#172D6B] cursor-pointer"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>Scan QR</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup remote teleprompter"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-stone-300 hover:text-white border border-stone-700 hover:bg-stone-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Tutup</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto p-4 space-y-4 pb-10">
        {scanSuccessNotice && (
          <div className="p-3 bg-emerald-950/70 border border-emerald-700 text-xs text-emerald-200">
            {scanSuccessNotice}
          </div>
        )}

        {!hasActiveSession && (
          <div className="p-3.5 bg-amber-950/50 border border-amber-700/70 space-y-2.5 text-xs text-amber-100 leading-relaxed">
            <p>
              Buka <strong>Studio Teleprompter</strong> di tablet/komputer Anda (<strong>Batching &amp; Jadwal → Buka Teleprompter</strong>). Jika memakai akun Google yang sama, HP ini langsung terhubung otomatis—atau tekan tombol di bawah untuk scan QR dari layar Tablet.
            </p>
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#1E3A8A] text-white hover:bg-[#172D6B] cursor-pointer"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              <span>Scan QR di Layar Tablet</span>
            </button>
          </div>
        )}

        {syncError && (
          <div className="p-3 bg-red-950/70 border border-red-700 text-xs text-red-200">
            {syncError}
          </div>
        )}

        {/* 1. Primary Play / Pause Big Studio Button */}
        <button
          type="button"
          disabled={sendingCmd}
          onClick={() =>
            void dispatchPatch(
              { isPlaying: !current.isPlaying },
              current.isPlaying ? 'pause' : 'play'
            )
          }
          className={`w-full py-6 px-5 flex items-center justify-center gap-3 text-lg font-bold tracking-wide transition-colors cursor-pointer disabled:opacity-70 ${
            current.isPlaying
              ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
              : 'bg-[#1E3A8A] text-white hover:bg-[#172D6B]'
          }`}
        >
          {current.isPlaying ? (
            <>
              <Pause className="w-7 h-7 fill-current" aria-hidden="true" />
              <span>JEDA GULIR (PAUSE)</span>
            </>
          ) : (
            <>
              <Play className="w-7 h-7 fill-current" aria-hidden="true" />
              <span>MULAI GULIR NASKAH</span>
            </>
          )}
        </button>

        {/* 2. Quick Retake & Scrubbing Controls */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void dispatchPatch({}, 'nudge-back')}
            className="py-3.5 px-2 bg-[#161412] border border-stone-700 hover:bg-stone-800 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-stone-100 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Mundur 4 dtk</span>
          </button>

          <button
            type="button"
            onClick={() => void dispatchPatch({ isPlaying: false }, 'reset')}
            className="py-3.5 px-2 bg-[#161412] border border-stone-700 hover:bg-stone-800 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-amber-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Ulang Awal</span>
          </button>

          <button
            type="button"
            onClick={() => void dispatchPatch({}, 'nudge-forward')}
            className="py-3.5 px-2 bg-[#161412] border border-stone-700 hover:bg-stone-800 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-stone-100 cursor-pointer"
          >
            <RotateCw className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Maju 4 dtk</span>
          </button>
        </div>

        {/* 3. Jump Directly to Script Segment */}
        <div className="p-3 bg-[#161412] border border-stone-800 space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
            Lompat ke Bagian Naskah
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void dispatchPatch({}, 'jump-hook')}
              className="py-2.5 px-2 bg-stone-900 border border-stone-700 hover:border-amber-400 text-xs font-semibold text-amber-200 cursor-pointer"
            >
              0–3s Hook
            </button>
            <button
              type="button"
              onClick={() => void dispatchPatch({}, 'jump-body')}
              className="py-2.5 px-2 bg-stone-900 border border-stone-700 hover:border-stone-400 text-xs font-semibold text-stone-100 cursor-pointer"
            >
              3–35s Body
            </button>
            <button
              type="button"
              onClick={() => void dispatchPatch({}, 'jump-cta')}
              className="py-2.5 px-2 bg-stone-900 border border-stone-700 hover:border-sky-400 text-xs font-semibold text-sky-200 cursor-pointer"
            >
              15s CTA
            </button>
          </div>
        </div>

        {/* 4. Speed & Font Steppers (Large Tap Targets) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 bg-[#161412] border border-stone-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-400 uppercase font-mono text-[11px]">Kecepatan Gulir</span>
              <span className="font-mono font-bold text-sky-300 text-sm">
                {current.speed.toFixed(1)}x
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={current.speed <= 0.4}
                onClick={() =>
                  void dispatchPatch({
                    speed: Math.max(0.4, Number((current.speed - 0.2).toFixed(1))),
                  })
                }
                className="py-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
                <span>Pelankan</span>
              </button>
              <button
                type="button"
                disabled={current.speed >= 5.0}
                onClick={() =>
                  void dispatchPatch({
                    speed: Math.min(5.0, Number((current.speed + 0.2).toFixed(1))),
                  })
                }
                className="py-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Cepatkan</span>
              </button>
            </div>
          </div>

          <div className="p-3 bg-[#161412] border border-stone-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-400 uppercase font-mono text-[11px]">Ukuran Teks</span>
              <span className="font-mono font-bold text-white text-sm">{current.fontSize}px</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={current.fontSize <= 24}
                onClick={() =>
                  void dispatchPatch({
                    fontSize: Math.max(24, current.fontSize - 4),
                  })
                }
                className="py-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
                <span>Kecil</span>
              </button>
              <button
                type="button"
                disabled={current.fontSize >= 80}
                onClick={() =>
                  void dispatchPatch({
                    fontSize: Math.min(80, current.fontSize + 4),
                  })
                }
                className="py-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Besar</span>
              </button>
            </div>
          </div>
        </div>

        {/* 5. Display Toggles: Dialog Saja, Layar Bersih, Mirror, Countdown & Alignment */}
        <div className="p-3 bg-[#161412] border border-stone-800 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() =>
                void dispatchPatch({ hideVisualCues: !(current.hideVisualCues ?? true) })
              }
              className={`py-2.5 px-2 border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                current.hideVisualCues ?? true
                  ? 'bg-emerald-700 border-emerald-500 text-white'
                  : 'bg-stone-900 border-stone-700 text-stone-300'
              }`}
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Dialog Saja</span>
            </button>

            <button
              type="button"
              onClick={() => void dispatchPatch({ cleanMode: !current.cleanMode })}
              className={`py-2.5 px-2 border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                current.cleanMode
                  ? 'bg-emerald-800/80 border-emerald-500 text-white'
                  : 'bg-stone-900 border-stone-700 text-stone-300'
              }`}
            >
              <EyeOff className="w-4 h-4" aria-hidden="true" />
              <span>Layar Bersih</span>
            </button>

            <button
              type="button"
              onClick={() => void dispatchPatch({ mirrorX: !current.mirrorX })}
              className={`py-2.5 px-2 border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                current.mirrorX
                  ? 'bg-amber-500 border-amber-400 text-stone-950'
                  : 'bg-stone-900 border-stone-700 text-stone-300'
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
              <span>Mirror</span>
            </button>

            <button
              type="button"
              onClick={() => void dispatchPatch({ useCountdown: !current.useCountdown })}
              className={`py-2.5 px-2 border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                current.useCountdown
                  ? 'bg-stone-800 border-amber-400/70 text-amber-300'
                  : 'bg-stone-900 border-stone-700 text-stone-400'
              }`}
            >
              <Timer className="w-4 h-4" aria-hidden="true" />
              <span>Jeda 3-2-1</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-800">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
              Rata Teks
            </span>
            <div className="inline-flex border border-stone-700 bg-stone-900">
              {(
                [
                  { id: 'left', label: 'Kiri', icon: AlignLeft },
                  { id: 'center', label: 'Tengah', icon: AlignCenter },
                  { id: 'right', label: 'Kanan', icon: AlignRight },
                  { id: 'justify', label: 'Rata', icon: AlignJustify },
                ] as const
              ).map((opt, idx) => {
                const Icon = opt.icon;
                const active = current.textAlign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={opt.label}
                    onClick={() =>
                      void dispatchPatch({ textAlign: opt.id as TeleprompterTextAlign })
                    }
                    className={`px-3 py-2 cursor-pointer ${
                      idx > 0 ? 'border-l border-stone-700' : ''
                    } ${active ? 'bg-stone-100 text-stone-950' : 'text-stone-300'}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 6. Batch Queue Switcher & Mark Recorded */}
        <div className="p-3 bg-[#161412] border border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
              Antrean Episode Syuting
            </span>
            <span className="font-mono text-stone-300">
              {current.queueTotal > 0
                ? `${current.queueIndex + 1} / ${current.queueTotal}`
                : '0 / 0'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={current.queueIndex <= 0}
              onClick={() => void dispatchPatch({ isPlaying: false }, 'prev-script')}
              className="py-3 px-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Naskah Sebelumnya</span>
            </button>

            <button
              type="button"
              disabled={
                current.queueTotal === 0 || current.queueIndex >= current.queueTotal - 1
              }
              onClick={() => void dispatchPatch({ isPlaying: false }, 'next-script')}
              className="py-3 px-3 bg-stone-900 border border-stone-700 hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <span>Naskah Berikutnya</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={!current.activeItemId || current.activeItemId.startsWith('draft-')}
            onClick={() => void dispatchPatch({ isPlaying: false }, 'mark-recorded')}
            className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Tandai Selesai Rekam → Lanjut Editing</span>
          </button>
        </div>
      </main>

      <QrScannerOverlay
        isOpen={qrScannerOpen}
        fallbackWorkspaceId={workspaceId}
        onClose={() => setQrScannerOpen(false)}
        onDetectedWorkspace={(scannedWs) => {
          setQrScannerOpen(false);
          if (onSwitchWorkspace) {
            onSwitchWorkspace(scannedWs);
          }
          setScanSuccessNotice(
            'QR Code berhasil dipindai. Remote tersambung ke Teleprompter Tablet.'
          );
          window.setTimeout(() => setScanSuccessNotice(null), 4000);
        }}
      />
    </div>
  );
}
