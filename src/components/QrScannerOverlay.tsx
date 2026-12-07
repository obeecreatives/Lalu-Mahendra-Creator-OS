import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, RefreshCw, X } from 'lucide-react';

interface QrScannerOverlayProps {
  isOpen: boolean;
  fallbackWorkspaceId: string;
  onDetectedWorkspace: (workspaceId: string) => void;
  onClose: () => void;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{6,128}$/;

export function parseRemoteQrPayload(
  rawText: string,
  fallbackWorkspaceId: string
): { workspaceId?: string; error?: string } {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { error: 'QR Code kosong atau tidak terbaca.' };
  }

  try {
    const parsedUrl = new URL(trimmed);
    const remoteParam = parsedUrl.searchParams.get('remote');
    const wsParam = (parsedUrl.searchParams.get('ws') || '').trim();

    if (remoteParam === 'teleprompter') {
      if (wsParam) {
        if (!VALID_ID_RE.test(wsParam)) {
          return { error: 'ID workspace pada QR Code tidak valid.' };
        }
        return { workspaceId: wsParam };
      }
      if (fallbackWorkspaceId && VALID_ID_RE.test(fallbackWorkspaceId)) {
        return { workspaceId: fallbackWorkspaceId };
      }
      return { error: 'QR Code Teleprompter valid, tetapi workspace target tidak ditemukan.' };
    }
  } catch {
    // Not a full URL; check plain ID fallback below
  }

  if (VALID_ID_RE.test(trimmed)) {
    return { workspaceId: trimmed };
  }

  return {
    error:
      'QR Code terbaca, tetapi bukan QR Remote Teleprompter dari aplikasi ini. Pindai QR yang tampil di tombol "Remote HP" pada layar Tablet.',
  };
}

function formatScannerError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const lower = `${name} ${msg}`.toLowerCase();

  if (
    lower.includes('notallowed') ||
    lower.includes('permission denied') ||
    lower.includes('permission dismissed')
  ) {
    return 'Izin kamera ditolak atau ditutup. Aktifkan izin kamera pada ikon gembok di address bar browser lalu tekan Coba Lagi.';
  }
  if (lower.includes('notfound') || lower.includes('devicesnotfound')) {
    return 'Kamera tidak terdeteksi di perangkat ini. Pastikan perangkat memiliki kamera atau gunakan QR via kamera bawaan HP.';
  }
  if (lower.includes('notreadable') || lower.includes('trackstart')) {
    return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi kamera lain lalu tekan Coba Lagi.';
  }
  return msg || 'Gagal menyalakan kamera untuk memindai QR Code.';
}

export function QrScannerOverlay({
  isOpen,
  fallbackWorkspaceId,
  onDetectedWorkspace,
  onClose,
}: QrScannerOverlayProps) {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastInvalidRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const detectedRef = useRef(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCameraReady(false);
      setCameraError(null);
      setScanError(null);
      detectedRef.current = false;
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan kamera bawaan HP / Google Lens untuk memindai QR Code di Tablet.'
      );
      return;
    }

    let cancelled = false;
    detectedRef.current = false;
    setCameraReady(false);
    setCameraError(null);
    setScanError(null);

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);
      } catch (err) {
        if (!cancelled) {
          setCameraError(formatScannerError(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, retryToken, stopStream]);

  // Decode QR frames on canvas every ~150ms
  useEffect(() => {
    if (!isOpen || !cameraReady || cameraError) return;

    const timer = window.setInterval(() => {
      if (detectedRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return;
      }

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (!code || !code.data) return;

      const parsed = parseRemoteQrPayload(code.data, fallbackWorkspaceId);
      if (parsed.workspaceId) {
        detectedRef.current = true;
        stopStream();
        onDetectedWorkspace(parsed.workspaceId);
      } else if (parsed.error) {
        const now = Date.now();
        if (
          lastInvalidRef.current.text !== code.data ||
          now - lastInvalidRef.current.at > 2000
        ) {
          lastInvalidRef.current = { text: code.data, at: now };
          setScanError(parsed.error);
        }
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [
    isOpen,
    cameraReady,
    cameraError,
    fallbackWorkspaceId,
    onDetectedWorkspace,
    stopStream,
  ]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/92 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Scan QR Remote Teleprompter"
    >
      <div className="w-full max-w-md bg-[#161412] border border-stone-700 p-4 sm:p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">
              Scan QR Remote Teleprompter
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup scanner QR"
            className="p-1.5 text-stone-400 hover:text-white border border-stone-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-stone-300 leading-relaxed">
          Arahkan kamera ke <strong>QR Code Remote HP</strong> yang terbuka di layar Tablet Anda. Koneksi akan tersambung otomatis tanpa aplikasi tambahan.
        </p>

        {cameraError ? (
          <div className="p-4 bg-amber-950/50 border border-amber-700/70 space-y-3">
            <p className="text-xs text-amber-200 leading-relaxed">{cameraError}</p>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#1E3A8A] text-white hover:bg-[#172D6B] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Coba Nyalakan Kamera Lagi</span>
            </button>
          </div>
        ) : (
          <div className="relative aspect-square w-full bg-black border border-stone-700 overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
            {/* Studio Viewfinder Guide */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-10 border border-white/25"
            >
              <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-2 border-l-2 border-sky-400" />
              <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-2 border-r-2 border-sky-400" />
              <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-2 border-l-2 border-sky-400" />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-2 border-r-2 border-sky-400" />
            </div>

            {!cameraReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-stone-300 font-mono">
                Menyiapkan kamera...
              </div>
            )}
          </div>
        )}

        {scanError && (
          <div className="p-2.5 bg-red-950/70 border border-red-700 text-xs text-red-200">
            {scanError}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-stone-900 text-stone-200 border border-stone-700 hover:bg-stone-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {facingMode === 'environment' ? 'Pakai Kamera Depan' : 'Pakai Kamera Belakang'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-stone-900 text-stone-300 border border-stone-700 hover:bg-stone-800 cursor-pointer"
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}
