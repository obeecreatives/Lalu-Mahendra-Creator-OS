import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FlipHorizontal2,
  Loader2,
  Minus,
  Monitor,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Square,
  Tablet,
  Wifi,
  X,
} from 'lucide-react';
import {
  saveTeleprompterRemoteState,
  subscribeTeleprompterRemote,
} from '../services/firestoreService';
import {
  PILLAR_META,
  type ContentItem,
  type ContentStage,
  type TeleprompterRemoteState,
} from '../types/creator';

type ColumnWidthPreset = 'tablet' | 'balanced' | 'monitor';
type ScriptTextAlign = 'left' | 'center' | 'right' | 'justify';

interface ScriptPatch {
  hook3s: string;
  body30s: string;
  cta15s: string;
}

interface StudioTeleprompterModalProps {
  isOpen: boolean;
  queue: ContentItem[];
  initialItemId: string;
  workspaceId?: string;
  onClose: () => void;
  onOpenRemoteController?: () => void;
  onChangeStage?: (itemId: string, nextStage: ContentStage) => Promise<void>;
  onSaveScript?: (item: ContentItem, patch: ScriptPatch) => Promise<void>;
}

const PREFS_STORAGE_KEY = 'lm_teleprompter_prefs_v1';

interface TeleprompterPrefs {
  speed: number;
  fontSize: number;
  widthPreset: ColumnWidthPreset;
  textAlign: ScriptTextAlign;
  mirrorX: boolean;
  useCountdown: boolean;
  hideVisualCues: boolean;
}

function loadPrefs(): TeleprompterPrefs {
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
  const defaults: TeleprompterPrefs = {
    speed: 1.8,
    fontSize: isMobileViewport ? 30 : 44,
    widthPreset: 'tablet',
    textAlign: 'left',
    mirrorX: false,
    useCountdown: true,
    hideVisualCues: true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TeleprompterPrefs>;
    return {
      speed:
        typeof parsed.speed === 'number' && parsed.speed >= 0.4 && parsed.speed <= 5
          ? parsed.speed
          : defaults.speed,
      fontSize:
        typeof parsed.fontSize === 'number' && parsed.fontSize >= 24 && parsed.fontSize <= 80
          ? parsed.fontSize
          : defaults.fontSize,
      widthPreset:
        parsed.widthPreset === 'tablet' ||
        parsed.widthPreset === 'balanced' ||
        parsed.widthPreset === 'monitor'
          ? parsed.widthPreset
          : defaults.widthPreset,
      textAlign:
        parsed.textAlign === 'left' ||
        parsed.textAlign === 'center' ||
        parsed.textAlign === 'right' ||
        parsed.textAlign === 'justify'
          ? parsed.textAlign
          : defaults.textAlign,
      mirrorX: typeof parsed.mirrorX === 'boolean' ? parsed.mirrorX : defaults.mirrorX,
      useCountdown:
        typeof parsed.useCountdown === 'boolean' ? parsed.useCountdown : defaults.useCountdown,
      hideVisualCues:
        typeof parsed.hideVisualCues === 'boolean'
          ? parsed.hideVisualCues
          : defaults.hideVisualCues,
    };
  } catch {
    return defaults;
  }
}

const VISUAL_CUE_KEYWORDS =
  '(?:visual(?:\\s+cue)?|b-?roll|arahan(?:\\s+visual)?|shot(?:\\s+list)?|angle|kamera|camera|cut\\s*to|transisi|transition|teks\\s*layar|text\\s*on\\s*screen|on[-\\s]?screen|overlay|sfx|audio|musik|music|aksi|gestur|gesture|ekspresi|catatan|cue|inset|footage|framing)';

export function stripVisualCuesForSpeech(rawText: string): string {
  if (!rawText) return '';
  const filtered = rawText
    .replace(
      new RegExp(`\\(\\s*${VISUAL_CUE_KEYWORDS}(?:\\s*[:\\-—]|\\s+)[^)]*\\)`, 'gi'),
      ' '
    )
    .replace(
      new RegExp(`\\[\\s*${VISUAL_CUE_KEYWORDS}(?:\\s*[:\\-—]|\\s+)[^\\]]*\\]`, 'gi'),
      ' '
    )
    .replace(/\[\s*\d+\s*[-–—:]\s*\d+\s*(?:dtk|detik|sec|s|mnt|menit)?\s*\]/gi, ' ')
    .replace(/\[\s*(?:hook|body|isi|cta|intro|outro)\s*\]/gi, ' ')
    .replace(new RegExp(`^\\s*${VISUAL_CUE_KEYWORDS}\\s*[:\\-—].*$`, 'gim'), '');

  return filtered
    .split('\n')
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+([.,!?;:])/g, '$1')
        .trim()
    )
    .filter(Boolean)
    .join('\n')
    .trim();
}

const WIDTH_CLASS_MAP: Record<ColumnWidthPreset, string> = {
  tablet: 'max-w-lg',
  balanced: 'max-w-2xl',
  monitor: 'max-w-4xl',
};

const PARAGRAPH_ALIGN_CLASS: Record<ScriptTextAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify',
};

const HEADER_ALIGN_CLASS: Record<ScriptTextAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-left',
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatSpeakingTime(words: number): string {
  const totalSec = Math.max(10, Math.round((words / 135) * 60));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `~${s}d`;
  return `~${m}m ${s}d`;
}

function formatCameraPermissionError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const name = err instanceof DOMException ? err.name : '';
  const lower = `${name} ${msg}`.toLowerCase();

  if (
    lower.includes('permission dismissed') ||
    lower.includes('permission denied') ||
    lower.includes('notallowederror')
  ) {
    return 'Izin kamera/mikrofon ditutup atau ditolak browser. Jika Anda syuting memakai DSLR/Mirrorless, fitur Kamera HP tidak perlu diaktifkan. Untuk rekam dari perangkat ini, buka izin kamera di ikon gembok/kamera address bar lalu coba lagi.';
  }
  if (lower.includes('notfounderror') || lower.includes('devicesnotfound')) {
    return 'Kamera atau mikrofon tidak terdeteksi pada perangkat ini.';
  }
  if (lower.includes('notreadableerror') || lower.includes('trackstart')) {
    return 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
  }
  return msg || 'Gagal mengakses kamera atau mikrofon perangkat.';
}

export function StudioTeleprompterModal({
  isOpen,
  queue,
  initialItemId,
  workspaceId,
  onClose,
  onOpenRemoteController,
  onChangeStage,
  onSaveScript,
}: StudioTeleprompterModalProps) {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [speed, setSpeed] = useState(initialPrefs.speed); // 0.4 to 5.0
  const [fontSize, setFontSize] = useState(initialPrefs.fontSize); // 24 to 80
  const [widthPreset, setWidthPreset] = useState<ColumnWidthPreset>(initialPrefs.widthPreset);
  const [textAlign, setTextAlign] = useState<ScriptTextAlign>(initialPrefs.textAlign);
  const [mirrorX, setMirrorX] = useState(initialPrefs.mirrorX);
  const [useCountdown, setUseCountdown] = useState(initialPrefs.useCountdown);
  const [hideVisualCues, setHideVisualCues] = useState(initialPrefs.hideVisualCues);
  const [markingStage, setMarkingStage] = useState(false);
  const [markedIds, setMarkedIds] = useState<Record<string, boolean>>({});

  // In-teleprompter script editor state
  const [isEditingScript, setIsEditingScript] = useState(false);
  const [editDraft, setEditDraft] = useState<ScriptPatch>({
    hook3s: '',
    body30s: '',
    cta15s: '',
  });
  const [savingScript, setSavingScript] = useState(false);
  const [saveScriptNotice, setSaveScriptNotice] = useState<string | null>(null);
  const [scriptOverrides, setScriptOverrides] = useState<Record<string, ScriptPatch>>({});

  // Optional 1-Phone Front Camera + Recording mode
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  // Clean reader mode, mobile options drawer & Remote HP Pairing state
  const [cleanMode, setCleanMode] = useState(false);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedRemoteLink, setCopiedRemoteLink] = useState(false);
  const [remoteSyncActive, setRemoteSyncActive] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hookSectionRef = useRef<HTMLElement | null>(null);
  const bodySectionRef = useRef<HTMLElement | null>(null);
  const ctaSectionRef = useRef<HTMLElement | null>(null);
  const scrollPosRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const tabletDeviceIdRef = useRef(
    `tablet-${Math.random().toString(36).slice(2, 8)}`
  );
  const remoteCommandSeqRef = useRef(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  // Persist user studio preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({
          speed,
          fontSize,
          widthPreset,
          textAlign,
          mirrorX,
          useCountdown,
          hideVisualCues,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [speed, fontSize, widthPreset, textAlign, mirrorX, useCountdown, hideVisualCues]);

  // Initialize active index only when opening or changing initial target
  useEffect(() => {
    if (!isOpen) {
      setCameraError(null);
      setIsEditingScript(false);
      setSaveScriptNotice(null);
      return;
    }
    const found = queueRef.current.findIndex((i) => i.id === initialItemId);
    setActiveIndex(found >= 0 ? found : 0);
    setIsPlaying(false);
    setCountdown(null);
    setMarkedIds({});
    setScriptOverrides({});
    setIsEditingScript(false);
    setMobileOptionsOpen(false);
    setCameraError(null);
    setSaveScriptNotice(null);
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [isOpen, initialItemId]);

  const rawActiveItem = queue[activeIndex] || null;
  const activeItem = useMemo(() => {
    if (!rawActiveItem) return null;
    const override = scriptOverrides[rawActiveItem.id];
    if (!override) return rawActiveItem;
    return {
      ...rawActiveItem,
      ...override,
    };
  }, [rawActiveItem, scriptOverrides]);

  const remoteShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = window.location.origin;
    return workspaceId
      ? `${base}/?remote=teleprompter&ws=${encodeURIComponent(workspaceId)}`
      : `${base}/?remote=teleprompter`;
  }, [workspaceId]);

  useEffect(() => {
    if (!remoteModalOpen || !remoteShareUrl) return;
    let active = true;
    void QRCode.toDataURL(remoteShareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1C1917', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [remoteModalOpen, remoteShareUrl]);

  const latestSyncStateRef = useRef({
    activeItemId: '',
    activeItemTitle: '',
    activeIndex: 0,
    queueLength: 0,
    isPlaying: false,
    speed: 1.8,
    fontSize: 44,
    textAlign: 'left' as ScriptTextAlign,
    mirrorX: false,
    useCountdown: true,
    cleanMode: false,
    hideVisualCues: true,
  });

  latestSyncStateRef.current = {
    activeItemId: activeItem?.id || '',
    activeItemTitle: activeItem?.title || '',
    activeIndex,
    queueLength: queue.length,
    isPlaying,
    speed,
    fontSize,
    textAlign,
    mirrorX,
    useCountdown,
    cleanMode,
    hideVisualCues,
  };

  const pushTabletStateToRemote = useCallback(
    (
      overrides?: Partial<
        Omit<
          TeleprompterRemoteState,
          'workspaceId' | 'ownerId' | 'updatedAt' | 'commandSeq' | 'commandType' | 'updatedByDevice'
        >
      >
    ) => {
      if (!workspaceId) return;
      const s = latestSyncStateRef.current;
      void saveTeleprompterRemoteState(workspaceId, {
        activeItemId: overrides?.activeItemId ?? s.activeItemId,
        activeItemTitle: overrides?.activeItemTitle ?? s.activeItemTitle,
        queueIndex: overrides?.queueIndex ?? s.activeIndex,
        queueTotal: overrides?.queueTotal ?? s.queueLength,
        isPlaying: overrides?.isPlaying ?? s.isPlaying,
        speed: overrides?.speed ?? s.speed,
        fontSize: overrides?.fontSize ?? s.fontSize,
        textAlign: overrides?.textAlign ?? s.textAlign,
        mirrorX: overrides?.mirrorX ?? s.mirrorX,
        useCountdown: overrides?.useCountdown ?? s.useCountdown,
        cleanMode: overrides?.cleanMode ?? s.cleanMode,
        hideVisualCues: overrides?.hideVisualCues ?? s.hideVisualCues,
        commandSeq: remoteCommandSeqRef.current,
        commandType: 'none',
        updatedByDevice: tabletDeviceIdRef.current,
      }).catch(() => {
        // Ignore transient offline sync issues during studio read
      });
    },
    [workspaceId]
  );

  // Reset scroll position & editor when switching scripts
  useEffect(() => {
    setIsPlaying(false);
    setCountdown(null);
    setIsEditingScript(false);
    setSaveScriptNotice(null);
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeIndex, rawActiveItem?.id]);

  // Screen Wake Lock so tablet / monitor never sleeps mid-take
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
        // Ignore silently if unsupported or blocked by battery saver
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
          setCameraError(formatCameraPermissionError(err));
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
      pushTabletStateToRemote({ isPlaying: true });
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 850);
    return () => window.clearTimeout(timer);
  }, [countdown, pushTabletStateToRemote]);

  // Smooth RAF auto-scroll loop
  useEffect(() => {
    if (!isOpen || !isPlaying || isEditingScript) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const step = (timestamp: number) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      if (lastFrameRef.current !== null) {
        const dtSec = Math.min(0.1, (timestamp - lastFrameRef.current) / 1000);
        const pxPerSecond = speed * 32 * Math.max(0.8, fontSize / 44);
        scrollPosRef.current += pxPerSecond * dtSec;

        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        if (scrollPosRef.current >= maxScroll) {
          container.scrollTop = maxScroll;
          scrollPosRef.current = maxScroll;
          setIsPlaying(false);
          pushTabletStateToRemote({ isPlaying: false });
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
  }, [isOpen, isPlaying, isEditingScript, speed, fontSize, pushTabletStateToRemote]);

  const adjustSpeed = useCallback(
    (delta: number) => {
      setSpeed((prev) => {
        const next = Math.min(5.0, Math.max(0.4, Number((prev + delta).toFixed(1))));
        pushTabletStateToRemote({ speed: next });
        return next;
      });
    },
    [pushTabletStateToRemote]
  );

  const adjustFontSize = useCallback(
    (delta: number) => {
      setFontSize((prev) => {
        const next = Math.min(80, Math.max(24, prev + delta));
        pushTabletStateToRemote({ fontSize: next });
        return next;
      });
    },
    [pushTabletStateToRemote]
  );

  const setExactFontSize = useCallback(
    (nextSize: number) => {
      const clamped = Math.min(80, Math.max(24, nextSize));
      setFontSize(clamped);
      pushTabletStateToRemote({ fontSize: clamped });
    },
    [pushTabletStateToRemote]
  );

  const handleTogglePlay = useCallback(() => {
    if (isEditingScript) return;
    setMobileOptionsOpen(false);
    if (countdown !== null) {
      setCountdown(null);
      pushTabletStateToRemote({ isPlaying: false });
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      pushTabletStateToRemote({ isPlaying: false });
      return;
    }
    if (useCountdown) {
      setCountdown(3);
      pushTabletStateToRemote({ isPlaying: true });
    } else {
      setIsPlaying(true);
      pushTabletStateToRemote({ isPlaying: true });
    }
  }, [isEditingScript, countdown, isPlaying, useCountdown, pushTabletStateToRemote]);

  const handleResetScroll = useCallback(() => {
    setIsPlaying(false);
    setCountdown(null);
    scrollPosRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    pushTabletStateToRemote({ isPlaying: false });
  }, [pushTabletStateToRemote]);

  const handleOpenScriptEditor = () => {
    if (!activeItem) return;
    setIsPlaying(false);
    setCountdown(null);
    setSaveScriptNotice(null);
    setEditDraft({
      hook3s: activeItem.hook3s,
      body30s: activeItem.body30s,
      cta15s: activeItem.cta15s,
    });
    setIsEditingScript(true);
  };

  const handleSaveEditedScript = async () => {
    if (!activeItem || savingScript) return;
    const cleanPatch: ScriptPatch = {
      hook3s: editDraft.hook3s.trim(),
      body30s: editDraft.body30s.trim(),
      cta15s: editDraft.cta15s.trim(),
    };

    setSavingScript(true);
    setSaveScriptNotice(null);
    try {
      setScriptOverrides((prev) => ({
        ...prev,
        [activeItem.id]: cleanPatch,
      }));
      if (onSaveScript) {
        await onSaveScript(activeItem, cleanPatch);
      }
      setIsEditingScript(false);
      setSaveScriptNotice('Naskah diperbarui');
      window.setTimeout(() => setSaveScriptNotice(null), 2600);
    } finally {
      setSavingScript(false);
    }
  };

  // Keyboard shortcuts for studio monitor / laptop control (suspended while typing)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditingScript) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsEditingScript(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        adjustSpeed(0.2);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        adjustSpeed(-0.2);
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
  }, [isOpen, isEditingScript, handleTogglePlay, adjustSpeed, handleResetScroll, onClose]);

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

  const handleMarkRecorded = useCallback(async () => {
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
  }, [activeItem, onChangeStage, activeIndex, queue.length]);

  const markRecordedRef = useRef(handleMarkRecorded);
  markRecordedRef.current = handleMarkRecorded;

  // Publish active script identity when Teleprompter opens or switches episode
  useEffect(() => {
    if (!isOpen || !workspaceId || !activeItem) return;
    pushTabletStateToRemote({
      activeItemId: activeItem.id,
      activeItemTitle: activeItem.title,
      queueIndex: activeIndex,
      queueTotal: queue.length,
      isPlaying: false,
    });
  }, [isOpen, workspaceId, activeItem, activeIndex, queue.length, pushTabletStateToRemote]);

  // Subscribe to incoming commands from handheld Remote Controller (zero echo / zero loop)
  useEffect(() => {
    if (!isOpen || !workspaceId) return;
    const unsubscribe = subscribeTeleprompterRemote(
      workspaceId,
      (remoteState) => {
        if (!remoteState) return;
        setRemoteSyncActive(true);
        if (remoteState.updatedByDevice === tabletDeviceIdRef.current) return;

        setSpeed(remoteState.speed);
        setFontSize(remoteState.fontSize);
        setTextAlign(remoteState.textAlign);
        setMirrorX(remoteState.mirrorX);
        setUseCountdown(remoteState.useCountdown);
        setCleanMode(remoteState.cleanMode);
        if (typeof remoteState.hideVisualCues === 'boolean') {
          setHideVisualCues(remoteState.hideVisualCues);
        }

        if (remoteState.commandSeq > remoteCommandSeqRef.current) {
          remoteCommandSeqRef.current = remoteState.commandSeq;

          const scrollSectionIntoEyeBand = (sectionEl: HTMLElement | null) => {
            const container = scrollContainerRef.current;
            if (!container || !sectionEl) return;
            const targetTop = Math.max(
              0,
              sectionEl.offsetTop - Math.round(container.clientHeight * 0.22)
            );
            scrollPosRef.current = targetTop;
            container.scrollTo({ top: targetTop, behavior: 'smooth' });
          };

          switch (remoteState.commandType) {
            case 'play':
              if (remoteState.useCountdown) {
                setCountdown(3);
              } else {
                setCountdown(null);
                setIsPlaying(true);
              }
              break;
            case 'pause':
              setCountdown(null);
              setIsPlaying(false);
              break;
            case 'toggle-play':
              if (latestSyncStateRef.current.isPlaying) {
                setCountdown(null);
                setIsPlaying(false);
              } else if (remoteState.useCountdown) {
                setCountdown(3);
              } else {
                setIsPlaying(true);
              }
              break;
            case 'reset':
              setIsPlaying(false);
              setCountdown(null);
              scrollPosRef.current = 0;
              scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              break;
            case 'nudge-back': {
              const container = scrollContainerRef.current;
              if (container) {
                const delta = Math.round(remoteState.speed * 32 * 4);
                const nextTop = Math.max(0, container.scrollTop - delta);
                scrollPosRef.current = nextTop;
                container.scrollTo({ top: nextTop, behavior: 'smooth' });
              }
              break;
            }
            case 'nudge-forward': {
              const container = scrollContainerRef.current;
              if (container) {
                const delta = Math.round(remoteState.speed * 32 * 4);
                const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
                const nextTop = Math.min(maxScroll, container.scrollTop + delta);
                scrollPosRef.current = nextTop;
                container.scrollTo({ top: nextTop, behavior: 'smooth' });
              }
              break;
            }
            case 'jump-hook':
              scrollSectionIntoEyeBand(hookSectionRef.current);
              break;
            case 'jump-body':
              scrollSectionIntoEyeBand(bodySectionRef.current);
              break;
            case 'jump-cta':
              scrollSectionIntoEyeBand(ctaSectionRef.current);
              break;
            case 'prev-script':
              setIsPlaying(false);
              setCountdown(null);
              setActiveIndex((i) => Math.max(0, i - 1));
              break;
            case 'next-script':
              setIsPlaying(false);
              setCountdown(null);
              setActiveIndex((i) => Math.min(queueRef.current.length - 1, i + 1));
              break;
            case 'mark-recorded':
              void markRecordedRef.current();
              break;
            default:
              break;
          }
        }
      },
      () => {
        setRemoteSyncActive(false);
      }
    );
    return unsubscribe;
  }, [isOpen, workspaceId]);

  const spokenTexts = useMemo(() => {
    if (!activeItem) return { hook: '', body: '', cta: '' };
    const rawHook = activeItem.hook3s.trim();
    const rawBody = activeItem.body30s.trim();
    const rawCta = activeItem.cta15s.trim();
    if (!hideVisualCues) {
      return { hook: rawHook, body: rawBody, cta: rawCta };
    }
    return {
      hook: stripVisualCuesForSpeech(rawHook),
      body: stripVisualCuesForSpeech(rawBody),
      cta: stripVisualCuesForSpeech(rawCta),
    };
  }, [activeItem, hideVisualCues]);

  const wordStats = useMemo(() => {
    if (!activeItem) return { words: 0, timeLabel: '~0d' };
    const words = `${spokenTexts.hook} ${spokenTexts.body} ${spokenTexts.cta}`
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return {
      words,
      timeLabel: formatSpeakingTime(words),
    };
  }, [activeItem, spokenTexts]);

  const draftWordStats = useMemo(() => {
    const words = `${editDraft.hook3s} ${editDraft.body30s} ${editDraft.cta15s}`
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return {
      words,
      timeLabel: formatSpeakingTime(words),
    };
  }, [editDraft]);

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

      {/* Floating Un-hide Controls Button when Clean Reader Mode is active */}
      {cleanMode && (
        <div className="fixed top-3 right-3 z-40 flex items-center gap-2">
          <span className="px-2.5 py-1 bg-stone-900/80 border border-stone-700 text-[11px] font-mono text-emerald-300 flex items-center gap-1.5">
            <Wifi className="w-3 h-3" aria-hidden="true" />
            <span>{isPlaying ? 'Gulir Aktif' : 'Jeda'}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setCleanMode(false);
              pushTabletStateToRemote({ cleanMode: false });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-900/90 text-stone-100 border border-stone-600 hover:bg-stone-800 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tampilkan Kontrol</span>
          </button>
        </div>
      )}

      {/* Top Studio Control Bar */}
      {!cleanMode && (
      <header className="relative z-20 px-2.5 sm:px-5 py-2 sm:py-2.5 bg-[#161412]/95 border-b border-stone-800">
        <div className="flex items-center justify-between gap-2 md:flex-wrap md:gap-2.5">
          {/* Left: Edit Naskah + Compact Title */}
          <div className="flex items-center gap-2 min-w-0 flex-1 md:flex-initial md:max-w-[38%]">
            <button
              type="button"
              onClick={() => {
                setMobileOptionsOpen(false);
                handleOpenScriptEditor();
              }}
              aria-label="Edit Naskah"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-stone-900 text-stone-100 border border-stone-700 hover:bg-stone-800 hover:border-stone-500 cursor-pointer shrink-0 min-h-[38px]"
            >
              <Pencil className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span className="hidden sm:inline">Edit Naskah</span>
              <span className="sm:hidden">Edit</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {activeItem.title}
                </p>
                {saveScriptNotice && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium shrink-0">
                    <Check className="w-3 h-3" aria-hidden="true" />
                    {saveScriptNotice}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-400 truncate font-mono tabular-nums">
                {PILLAR_META[activeItem.pillar].shortLabel} · {wordStats.timeLabel} ({wordStats.words} kata)
              </p>
            </div>
          </div>

          {/* Mobile Compact Action Cluster (< md) */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileOptionsOpen(false);
                setCleanMode(true);
                pushTabletStateToRemote({ cleanMode: true });
              }}
              aria-label="Layar Bersih"
              title="Sembunyikan semua kontrol agar area baca maksimal"
              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] px-2 text-xs border bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800 cursor-pointer"
            >
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOptionsOpen((v) => !v)}
              aria-expanded={mobileOptionsOpen}
              aria-label="Buka pengaturan teleprompter"
              className={`inline-flex items-center gap-1 px-2.5 min-h-[38px] text-xs font-semibold border cursor-pointer ${
                mobileOptionsOpen
                  ? 'bg-stone-100 text-stone-900 border-stone-200'
                  : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Opsi</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup teleprompter"
              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] text-stone-300 hover:text-white hover:bg-stone-800 border border-stone-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Desktop & Tablet Full Studio Toolbar (md+) */}
          <div className="hidden md:flex flex-wrap items-center gap-2">
            {/* Alignment Controls (Left / Center / Right / Justify) */}
            <div
              className="inline-flex items-center border border-stone-700 bg-stone-900"
              role="group"
              aria-label="Perataan teks naskah"
            >
              {(
                [
                  { id: 'left', label: 'Rata Kiri', icon: AlignLeft },
                  { id: 'center', label: 'Rata Tengah', icon: AlignCenter },
                  { id: 'right', label: 'Rata Kanan', icon: AlignRight },
                  { id: 'justify', label: 'Rata Kiri-Kanan', icon: AlignJustify },
                ] as const
              ).map((opt, idx) => {
                const Icon = opt.icon;
                const active = textAlign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTextAlign(opt.id);
                      pushTabletStateToRemote({ textAlign: opt.id });
                    }}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={active}
                    className={`p-2 min-h-[36px] min-w-[34px] flex items-center justify-center cursor-pointer ${
                      idx > 0 ? 'border-l border-stone-700' : ''
                    } ${
                      active
                        ? 'bg-stone-100 text-stone-900'
                        : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {/* Width / Display Target Presets (Tablet vs Monitor) */}
            <div
              className="inline-flex items-center border border-stone-700 bg-stone-900"
              title="Lebar kolom baca"
            >
              <button
                type="button"
                onClick={() => setWidthPreset('tablet')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] cursor-pointer min-h-[36px] ${
                  widthPreset === 'tablet' ? 'bg-stone-100 text-stone-900 font-semibold' : 'text-stone-300'
                }`}
              >
                <Tablet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tablet</span>
              </button>
              <button
                type="button"
                onClick={() => setWidthPreset('balanced')}
                className={`px-2.5 py-1.5 text-[11px] border-l border-stone-700 cursor-pointer min-h-[36px] ${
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
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] border-l border-stone-700 cursor-pointer min-h-[36px] ${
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
              onClick={() => {
                setMirrorX((v) => {
                  const next = !v;
                  pushTabletStateToRemote({ mirrorX: next });
                  return next;
                });
              }}
              title="Balik horizontal untuk kaca teleprompter studio (Tombol M)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer min-h-[36px] ${
                mirrorX
                  ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                  : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mirror</span>
            </button>

            {/* Dialog Saja Toggle (Hide Visual/B-Roll Cues Non-Destructively) */}
            <button
              type="button"
              onClick={() => {
                setHideVisualCues((v) => {
                  const next = !v;
                  pushTabletStateToRemote({ hideVisualCues: next });
                  return next;
                });
              }}
              title="Sembunyikan catatan (Visual: / B-Roll:) saat baca tanpa menghapus dari naskah asli"
              aria-pressed={hideVisualCues}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer min-h-[36px] ${
                hideVisualCues
                  ? 'bg-emerald-700 text-white border-emerald-500 font-semibold'
                  : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hideVisualCues ? 'Dialog Saja' : 'Tampil Visual'}</span>
            </button>

            {/* Clean Reader Mode (Hide Toolbars on Tablet) */}
            <button
              type="button"
              onClick={() => {
                setCleanMode(true);
                pushTabletStateToRemote({ cleanMode: true });
              }}
              title="Sembunyikan semua tombol agar area baca di bawah kamera maksimal"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800 cursor-pointer min-h-[36px]"
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Layar Bersih</span>
            </button>

            {/* Remote HP Pairing Button */}
            {workspaceId && (
              <button
                type="button"
                onClick={() => setRemoteModalOpen(true)}
                title="Kendalikan Teleprompter ini dari HP lain saat syuting sendiri"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border cursor-pointer min-h-[36px] ${
                  remoteSyncActive
                    ? 'bg-[#1E3A8A] text-white border-blue-500'
                    : 'bg-stone-900 text-sky-300 border-stone-700 hover:bg-stone-800'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remote HP</span>
              </button>
            )}

            {/* Optional 1-Phone Front Camera */}
            <button
              type="button"
              onClick={() => {
                setCameraError(null);
                setCameraEnabled((v) => !v);
              }}
              title="Mode opsional rekam langsung pakai kamera depan HP"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer min-h-[36px] ${
                cameraEnabled
                  ? 'bg-red-700 text-white border-red-500 font-semibold'
                  : 'bg-stone-900 text-stone-200 border-stone-700 hover:bg-stone-800'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{cameraEnabled ? 'Kamera Aktif' : 'Kamera HP'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup teleprompter"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-stone-300 hover:text-white hover:bg-stone-800 border border-stone-700 cursor-pointer min-h-[36px]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Options Panel (< md) */}
        {mobileOptionsOpen && (
          <div className="md:hidden mt-2.5 pt-2.5 border-t border-stone-800 space-y-2.5">
            {/* Primary Mode Toggles with Clear Indonesian Labels */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHideVisualCues((v) => {
                    const next = !v;
                    pushTabletStateToRemote({ hideVisualCues: next });
                    return next;
                  });
                }}
                aria-pressed={hideVisualCues}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border min-h-[42px] cursor-pointer ${
                  hideVisualCues
                    ? 'bg-emerald-700 text-white border-emerald-500 font-semibold'
                    : 'bg-stone-900 text-stone-200 border-stone-700'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{hideVisualCues ? 'Dialog Saja: Aktif' : 'Tampil Visual'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUseCountdown((v) => {
                    const next = !v;
                    pushTabletStateToRemote({ useCountdown: next });
                    return next;
                  });
                }}
                aria-pressed={useCountdown}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border min-h-[42px] cursor-pointer ${
                  useCountdown
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 font-semibold'
                    : 'bg-stone-900 text-stone-300 border-stone-700'
                }`}
              >
                <span>Hitung Mundur 3-2-1</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMirrorX((v) => {
                    const next = !v;
                    pushTabletStateToRemote({ mirrorX: next });
                    return next;
                  });
                }}
                aria-pressed={mirrorX}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border min-h-[42px] cursor-pointer ${
                  mirrorX
                    ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                    : 'bg-stone-900 text-stone-200 border-stone-700'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Mirror Kaca</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCameraError(null);
                  setCameraEnabled((v) => !v);
                  setMobileOptionsOpen(false);
                }}
                aria-pressed={cameraEnabled}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border min-h-[42px] cursor-pointer ${
                  cameraEnabled
                    ? 'bg-red-700 text-white border-red-500 font-semibold'
                    : 'bg-stone-900 text-stone-200 border-stone-700'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{cameraEnabled ? 'Kamera Aktif' : 'Kamera HP'}</span>
              </button>
            </div>

            {/* Text Alignment Row */}
            <div className="grid grid-cols-4 border border-stone-700 bg-stone-900">
              {(
                [
                  { id: 'left', label: 'Kiri', icon: AlignLeft },
                  { id: 'center', label: 'Tengah', icon: AlignCenter },
                  { id: 'right', label: 'Kanan', icon: AlignRight },
                  { id: 'justify', label: 'Rata', icon: AlignJustify },
                ] as const
              ).map((opt, idx) => {
                const Icon = opt.icon;
                const active = textAlign === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTextAlign(opt.id);
                      pushTabletStateToRemote({ textAlign: opt.id });
                    }}
                    aria-pressed={active}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs min-h-[40px] cursor-pointer ${
                      idx > 0 ? 'border-l border-stone-700' : ''
                    } ${
                      active
                        ? 'bg-stone-100 text-stone-900 font-semibold'
                        : 'text-stone-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Mobile Font Presets + Remote HP */}
            <div className="flex items-center gap-2">
              <div className="flex-1 grid grid-cols-2 border border-stone-700 bg-stone-900">
                <button
                  type="button"
                  onClick={() => setExactFontSize(30)}
                  className={`py-2 text-xs min-h-[40px] cursor-pointer ${
                    fontSize <= 32
                      ? 'bg-stone-100 text-stone-900 font-semibold'
                      : 'text-stone-300'
                  }`}
                >
                  Teks Pas HP (30px)
                </button>
                <button
                  type="button"
                  onClick={() => setExactFontSize(44)}
                  className={`py-2 text-xs border-l border-stone-700 min-h-[40px] cursor-pointer ${
                    fontSize >= 42
                      ? 'bg-stone-100 text-stone-900 font-semibold'
                      : 'text-stone-300'
                  }`}
                >
                  Besar (44px)
                </button>
              </div>

              {workspaceId && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOptionsOpen(false);
                    setRemoteModalOpen(true);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border min-h-[40px] shrink-0 cursor-pointer ${
                    remoteSyncActive
                      ? 'bg-[#1E3A8A] text-white border-blue-500'
                      : 'bg-stone-900 text-sky-300 border-stone-700'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remote HP</span>
                </button>
              )}
            </div>
          </div>
        )}
      </header>
      )}

      {/* Remote Pairing QR Modal */}
      {remoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#161412] border border-stone-700 p-5 space-y-4 select-text">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                  Syuting Solo · Sinkronisasi Real-Time
                </p>
                <h3 className="text-base font-semibold text-white">
                  Kendalikan Teleprompter dari HP
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRemoteModalOpen(false)}
                aria-label="Tutup panduan remote"
                className="p-1.5 text-stone-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-stone-300 leading-relaxed">
              Ada 2 cara menyambungkan HP Anda: (1) Buka menu <strong>Remote Teleprompter → Scan QR</strong> langsung dari dalam aplikasi di HP, atau (2) pindai QR di bawah memakai <strong>kamera bawaan HP / Google Lens</strong>. Jika HP &amp; Tablet memakai akun Google yang sama, menu Remote juga otomatis terhubung tanpa scan.
            </p>

            {qrDataUrl && (
              <div className="flex flex-col items-center gap-2 p-4 bg-white">
                <img
                  src={qrDataUrl}
                  alt="QR Code Remote Teleprompter"
                  className="w-44 h-44"
                />
                <span className="text-[11px] font-mono text-stone-600 text-center">
                  Pindai lewat kamera aplikasi (Scan QR) atau Google Lens
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(remoteShareUrl);
                  setCopiedRemoteLink(true);
                  window.setTimeout(() => setCopiedRemoteLink(false), 2000);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold bg-[#1E3A8A] text-white hover:bg-[#172D6B] cursor-pointer"
              >
                {copiedRemoteLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Link Remote Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Salin Link Remote</span>
                  </>
                )}
              </button>

              {onOpenRemoteController && (
                <button
                  type="button"
                  onClick={() => {
                    setRemoteModalOpen(false);
                    onOpenRemoteController();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium bg-stone-900 text-stone-200 border border-stone-700 hover:bg-stone-800 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ubah Layar Ini Jadi Remote</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Camera Recording / Permission Notice Strip */}
      {(cameraEnabled || cameraError || recordedUrl) && (
        <div className="relative z-20 px-4 py-2 bg-stone-950/95 border-b border-stone-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          {cameraError ? (
            <div className="flex items-start justify-between gap-3 w-full">
              <p className="text-amber-200 leading-relaxed">{cameraError}</p>
              <button
                type="button"
                onClick={() => setCameraError(null)}
                aria-label="Tutup pemberitahuan kamera"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-stone-300 border border-stone-700 hover:bg-stone-800 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>Tutup</span>
              </button>
            </div>
          ) : (
            <>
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
              <span className="text-[11px] text-stone-400 hidden sm:inline">
                Mode DSLR/Mirrorless? Matikan &ldquo;Kamera HP&rdquo; untuk fokus layar hitam kontras penuh.
              </span>
            </>
          )}
        </div>
      )}

      {/* Main Teleprompter Reading Viewport */}
      <div className="relative flex-1 overflow-hidden">
        {/* Eye-Line Guide Band (positioned near lens level without cramping small phones) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[16%] sm:top-[22%] h-14 sm:h-20 border-y border-amber-400/20 bg-amber-400/[0.03] z-10 flex items-center justify-between px-2.5 sm:px-6"
        >
          <span className="text-amber-400/70 text-[11px] sm:text-xs font-mono">▶</span>
          <span className="text-amber-400/70 text-[11px] sm:text-xs font-mono">◀</span>
        </div>

        {/* Inline Dark-Studio Script Editor Overlay */}
        {isEditingScript && (
          <div className="absolute inset-0 z-40 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
            <div className="w-full max-w-2xl max-h-full flex flex-col bg-[#161412] border border-stone-700 shadow-2xl select-text">
              <div className="px-4 sm:px-5 py-3.5 border-b border-stone-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                    Editor Naskah Langsung
                  </p>
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    Sesuaikan Gaya Bicara Anda · {draftWordStats.timeLabel} ({draftWordStats.words}{' '}
                    kata)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingScript(false)}
                  aria-label="Tutup editor naskah"
                  className="p-2 text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-amber-300 mb-1.5">
                    0–3 Detik · Hook Pembuka
                  </label>
                  <textarea
                    rows={3}
                    value={editDraft.hook3s}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, hook3s: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 bg-[#0B0A09] border border-stone-700 text-sm sm:text-base text-amber-100 leading-relaxed focus:outline-none focus:border-amber-400"
                    placeholder="Tulis kalimat pembuka yang tegas dan natural..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-stone-300 mb-1.5">
                    3–35 Detik · Isi Materi
                  </label>
                  <textarea
                    rows={7}
                    value={editDraft.body30s}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, body30s: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 bg-[#0B0A09] border border-stone-700 text-sm sm:text-base text-[#FAF8F5] leading-relaxed focus:outline-none focus:border-stone-400"
                    placeholder="Sesuaikan diksi, jeda napas, atau contoh agar enak diucapkan..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-sky-300 mb-1.5">
                    15 Detik Akhir · Insight &amp; CTA
                  </label>
                  <textarea
                    rows={3}
                    value={editDraft.cta15s}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, cta15s: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 bg-[#0B0A09] border border-stone-700 text-sm sm:text-base text-sky-100 leading-relaxed focus:outline-none focus:border-sky-400"
                    placeholder="Kalimat penutup & ajakan interaksi..."
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-stone-800 flex items-center justify-between gap-3 bg-[#12100E]">
                <span className="text-[11px] text-stone-400 hidden sm:inline">
                  Perubahan langsung diterapkan ke layar dan disimpan ke workspace.
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsEditingScript(false)}
                    className="px-4 py-2 text-xs font-medium text-stone-300 border border-stone-700 hover:bg-stone-800 cursor-pointer min-h-[38px]"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveEditedScript()}
                    disabled={savingScript}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-60 cursor-pointer min-h-[38px]"
                  >
                    {savingScript ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Simpan &amp; Terapkan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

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
          onClick={() => {
            if (mobileOptionsOpen) {
              setMobileOptionsOpen(false);
              return;
            }
            handleTogglePlay();
          }}
          onScroll={(e) => {
            scrollPosRef.current = e.currentTarget.scrollTop;
          }}
          className="relative z-10 h-full overflow-y-auto px-4 sm:px-10 cursor-pointer"
          style={{
            transform: mirrorX ? 'scaleX(-1)' : undefined,
          }}
        >
          <div
            className={`mx-auto ${WIDTH_CLASS_MAP[widthPreset]} pt-[16vh] sm:pt-[22vh] pb-[60vh] ${
              hideVisualCues ? 'space-y-4' : 'space-y-10'
            }`}
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: 1.4,
            }}
          >
            {/* Segment 1: 0-3s Hook */}
            <section ref={hookSectionRef} className="space-y-2">
              {!hideVisualCues && (
                <div
                  className={`text-xs font-mono uppercase tracking-widest text-amber-400 ${HEADER_ALIGN_CLASS[textAlign]}`}
                >
                  [0–3 DETIK · HOOK PEMBUKA — NADA TEGAS TANPA BASA-BASI]
                </div>
              )}
              {(spokenTexts.hook || !activeItem.hook3s.trim()) && (
                <p
                  className={`font-serif font-semibold text-amber-200 whitespace-pre-line ${PARAGRAPH_ALIGN_CLASS[textAlign]}`}
                >
                  {spokenTexts.hook ||
                    'Hook 0–3 detik belum diisi. Klik "Edit Naskah" di atas untuk menambahkan.'}
                </p>
              )}
            </section>

            {/* Segment 2: 3-35s Body */}
            <section
              ref={bodySectionRef}
              className={
                hideVisualCues ? 'space-y-2 pt-1' : 'space-y-2 pt-4 border-t border-stone-800/80'
              }
            >
              {!hideVisualCues && (
                <div
                  className={`text-xs font-mono uppercase tracking-widest text-stone-400 ${HEADER_ALIGN_CLASS[textAlign]}`}
                >
                  [3–35 DETIK · ISI MATERI &amp; ARAHAN B-ROLL]
                </div>
              )}
              {(spokenTexts.body || !activeItem.body30s.trim()) && (
                <p
                  className={`font-sans font-medium text-[#FAF8F5] whitespace-pre-line ${PARAGRAPH_ALIGN_CLASS[textAlign]}`}
                >
                  {spokenTexts.body ||
                    'Isi materi utama belum diisi. Klik "Edit Naskah" untuk menulis atau menyesuaikan kalimat.'}
                </p>
              )}
            </section>

            {/* Segment 3: 15s CTA */}
            <section
              ref={ctaSectionRef}
              className={
                hideVisualCues ? 'space-y-2 pt-1' : 'space-y-2 pt-4 border-t border-stone-800/80'
              }
            >
              {!hideVisualCues && (
                <div
                  className={`text-xs font-mono uppercase tracking-widest text-sky-400 ${HEADER_ALIGN_CLASS[textAlign]}`}
                >
                  [15 DETIK AKHIR · INSIGHT &amp; CTA]
                </div>
              )}
              {(spokenTexts.cta || !activeItem.cta15s.trim()) && (
                <p
                  className={`font-sans font-medium text-sky-100 whitespace-pre-line ${PARAGRAPH_ALIGN_CLASS[textAlign]}`}
                >
                  {spokenTexts.cta ||
                    'Simpan dan bagikan video ini ke tim atau rekan kreator Anda.'}
                </p>
              )}
            </section>

            <div className="pt-8 text-center text-xs font-mono uppercase tracking-widest text-stone-500">
              — AKHIR NASKAH · TAP LAYAR ATAU TEKAN SPASI —
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Studio Control Deck */}
      {!cleanMode && (
      <footer className="relative z-20 px-2.5 sm:px-5 py-2 sm:py-3 bg-[#161412]/95 border-t border-stone-800 pb-safe">
        {/* Mobile Compact 2-Row Deck (< md) */}
        <div className="md:hidden space-y-2">
          {/* Row 1: Primary Play + Reset + Queue + Done */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer min-h-[42px] whitespace-nowrap ${
                isPlaying
                  ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                  : 'bg-[#1E3A8A] text-white hover:bg-[#172D6B]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{countdown !== null ? `Mulai (${countdown})` : 'Mulai'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetScroll}
              aria-label="Ulang ke awal naskah"
              title="Ulang ke awal"
              className="inline-flex items-center justify-center px-2.5 bg-stone-900 text-stone-200 border border-stone-700 hover:bg-stone-800 cursor-pointer min-w-[42px] min-h-[42px] shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>

            {queue.length > 1 && (
              <div className="inline-flex items-center border border-stone-700 bg-stone-900 shrink-0">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  aria-label="Skrip sebelumnya"
                  className="px-2 min-w-[34px] min-h-[40px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="px-1.5 text-[11px] font-mono tabular-nums text-stone-300">
                  {activeIndex + 1}/{queue.length}
                </span>
                <button
                  type="button"
                  disabled={activeIndex >= queue.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(queue.length - 1, i + 1))}
                  aria-label="Skrip berikutnya"
                  className="px-2 min-w-[34px] min-h-[40px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer"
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
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[42px] shrink-0 whitespace-nowrap ${
                  isAlreadyEditing
                    ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-700/70'
                    : 'bg-emerald-700 text-white hover:bg-emerald-600'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {markingStage
                    ? 'Simpan...'
                    : isAlreadyEditing
                      ? 'Editing ✓'
                      : 'Selesai'}
                </span>
              </button>
            )}
          </div>

          {/* Row 2: Side-by-Side Speed & Font Steppers */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <div className="flex items-center justify-between bg-stone-900 border border-stone-700">
              <button
                type="button"
                onClick={() => adjustSpeed(-0.2)}
                disabled={speed <= 0.4}
                aria-label="Kurangi kecepatan gulir"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-r border-stone-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-1 font-mono tabular-nums text-sky-300 font-semibold text-center truncate">
                <span className="text-[10px] text-stone-400 font-sans font-normal mr-1">Spd</span>
                {speed.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={() => adjustSpeed(0.2)}
                disabled={speed >= 5.0}
                aria-label="Tambah kecepatan gulir"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-between bg-stone-900 border border-stone-700">
              <button
                type="button"
                onClick={() => adjustFontSize(-2)}
                disabled={fontSize <= 24}
                aria-label="Perkecil ukuran teks"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-r border-stone-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-1 font-mono tabular-nums text-white font-semibold text-center truncate">
                <span className="text-[10px] text-stone-400 font-sans font-normal mr-1">Teks</span>
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => adjustFontSize(2)}
                disabled={fontSize >= 80}
                aria-label="Perbesar ukuran teks"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop & Tablet Full Studio Footer (md+) */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
          {/* Play / Pause / Reset + Countdown */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold cursor-pointer min-h-[40px] ${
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-stone-900 text-stone-200 border border-stone-700 hover:bg-stone-800 cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ulang Awal</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUseCountdown((v) => {
                  const next = !v;
                  pushTabletStateToRemote({ useCountdown: next });
                  return next;
                });
              }}
              title="Hitung mundur 3-2-1 sebelum mulai gulir"
              aria-pressed={useCountdown}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs border cursor-pointer min-h-[40px] ${
                useCountdown
                  ? 'bg-stone-800 text-amber-300 border-stone-600 font-semibold'
                  : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-200'
              }`}
            >
              <span>3-2-1</span>
            </button>
          </div>

          {/* Stepper Controls for Speed & Font Size */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="inline-flex items-center bg-stone-900 border border-stone-700">
              <span className="px-2.5 text-stone-400 font-medium">Speed</span>
              <button
                type="button"
                onClick={() => adjustSpeed(-0.2)}
                disabled={speed <= 0.4}
                aria-label="Kurangi kecepatan gulir"
                className="p-2.5 min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-2.5 font-mono tabular-nums text-sky-300 font-semibold min-w-[3.4rem] text-center">
                {speed.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={() => adjustSpeed(0.2)}
                disabled={speed >= 5.0}
                aria-label="Tambah kecepatan gulir"
                className="p-2.5 min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="inline-flex items-center bg-stone-900 border border-stone-700">
              <span className="px-2.5 text-stone-400 font-medium">Font</span>
              <button
                type="button"
                onClick={() => adjustFontSize(-4)}
                disabled={fontSize <= 24}
                aria-label="Perkecil ukuran teks"
                className="p-2.5 min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-2.5 font-mono tabular-nums text-white font-semibold min-w-[3.4rem] text-center">
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => adjustFontSize(4)}
                disabled={fontSize >= 80}
                aria-label="Perbesar ukuran teks"
                className="p-2.5 min-w-[38px] min-h-[38px] flex items-center justify-center text-stone-200 hover:bg-stone-800 disabled:opacity-35 border-l border-stone-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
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
                  className="p-2 text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer min-h-[38px]"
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
                  className="p-2 text-stone-200 hover:bg-stone-800 disabled:opacity-35 cursor-pointer min-h-[38px]"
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
      )}
    </div>
  );
}
