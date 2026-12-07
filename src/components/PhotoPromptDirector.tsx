import { useEffect, useState } from 'react';
import { Camera, Check, Copy, ExternalLink, Film, Scissors, Sparkles, X } from 'lucide-react';
import {
  requestBrollPrompt,
  requestPhotoPrompt,
  type BrollMotionStyle,
  type BrollPromptResult,
  type FlowAnimationPack,
  type PhotoPromptFormat,
  type PhotoPromptResult,
} from '../services/aiService';
import type { TargetAccount } from '../types/creator';
import { FootageBrollDirector } from './FootageBrollDirector';

const GEMINI_APP_URL = 'https://gemini.google.com/app';
const GOOGLE_FLOW_URL = 'https://flow.google';

const FORMAT_OPTIONS: Array<{
  id: PhotoPromptFormat;
  label: string;
  spec: string;
}> = [
  {
    id: 'carousel-4x5',
    label: 'Poster Carousel',
    spec: '4:5 · Safe-Zone 3:4',
  },
  {
    id: 'reels-9x16',
    label: 'Cover Reels',
    spec: '9:16 · Safe-Zone 3:4',
  },
  {
    id: 'product-studio',
    label: 'Foto Produk Studio',
    spec: '1:1 / 4:5 · Komersial',
  },
];

const AESTHETIC_PRESETS = [
  'Editorial Minimalist (@lalumahendra)',
  'Dark Moody Rim-Light (@obeephotography)',
  'Paper-Craft Commercial Set (Zero-CGI)',
  'Warm Natural Studio & Packaging',
  'High-Contrast Color-Block',
];

const BROLL_MOTION_OPTIONS: Array<{
  id: BrollMotionStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'dynamic-reels-cut',
    label: 'Dynamic Reels Cut (Cepat & Kontras)',
    desc: 'Push-in, whip-pan & reveal ritme tinggi',
  },
  {
    id: 'product-macro-motion',
    label: 'Product Macro Motion (Image-to-Video)',
    desc: 'Orbital 45°, rack focus & tekstur kemasan',
  },
  {
    id: 'studio-bts-documentary',
    label: 'Studio BTS Documentary',
    desc: 'Handheld nyata, lighting set & proses kerja tim',
  },
  {
    id: 'founder-authority-cut',
    label: 'Founder & Leader Authority Cut',
    desc: 'Suasana kantor, whiteboard & briefing strategis',
  },
  {
    id: 'poster-animate-lock-text',
    label: 'Animasi Poster / Foto (Lock Teks)',
    desc: 'Image-to-Video halus sambil menjaga teks poster tetap tajam',
  },
  {
    id: 'frames-to-video-transition',
    label: 'Transisi Start-to-End Frame (2 Gambar)',
    desc: 'Menyambungkan 2 variasi gambar menjadi video klip mulus di Flow',
  },
];

function buildInstantFlowImageToVideoPack(
  aspectRatio: string,
  topicLabel?: string
): FlowAnimationPack {
  const ratio = aspectRatio === '16:9' || aspectRatio === '4:5' || aspectRatio === '1:1' ? aspectRatio : '9:16';
  const cleanTopic = (topicLabel || '').trim();
  const headlineClause = cleanTopic
    ? `Keep all existing typography ("${cleanTopic}") completely crisp, static, and locked in place without warping or distortion.`
    : 'Keep all existing typography completely crisp, static, and locked in place without warping or distortion.';

  return {
    animatePosterLockTextEn: `Subtle 5-second ${ratio} cinematic B-roll animation from this reference image: slow steady push-in camera movement, natural micro-motion in ambient rim-lighting reflections, floating subtle dust motes, and natural subject presence. ${headlineClause} Smooth realistic physics, no text flickering.`,
    framesToVideoTransitionEn: `Smooth 5-second ${ratio} cinematic transition connecting the Start Frame to the End Frame: fluid camera push-in and natural visual continuity across the studio scene, consistent moody lighting and color grading, realistic motion physics, clean seamless blend.`,
    cleanPlateRemoveTextEn: `Remove all text overlay and typography from this selected image while keeping the subject, studio lighting, background texture, and ${ratio} composition completely identical, clean plate ready for fast dynamic B-roll animation.`,
  };
}

export function formatPromptPackForStorage(pack: PhotoPromptResult): string {
  const lines = [
    `[FORMAT] ${pack.formatSpec} (${pack.aspectRatioFlag})`,
    '',
    '[PROMPT SIAP TEMPEL · GEMINI APP / GOOGLE FLOW]',
    pack.combinedReadyPrompt,
    '',
    '[TEKS POSTER INDONESIA]',
    `Badge: ${pack.posterBadgeId}`,
    `Headline: ${pack.posterHeadlineId}`,
    `Subtext: ${pack.posterSubtextId}`,
    '',
    '[NEGATIVE PROMPT]',
    pack.negativePromptEn,
  ];
  return lines.join('\n').trim().slice(0, 3000);
}

export function formatBrollPackForStorage(pack: BrollPromptResult): string {
  const header = [
    `[B-ROLL VIDEO · GOOGLE FLOW (${pack.aspectRatio})]`,
    pack.strategyNoteId ? `Pacing: ${pack.strategyNoteId}` : '',
    '',
  ].filter((l) => l !== '');

  const clipLines = pack.clips.map((c) =>
    [
      `${String(c.sceneOrder).padStart(2, '0')}. ${c.segmentTiming} (${c.durationSec} · ${c.flowMode})`,
      `Prompt Flow: ${c.veoPromptEn}`,
      `Overlay: "${c.overlayTextId}" · SFX: ${c.sfxCueId}`,
    ].join('\n')
  );

  return [...header, ...clipLines].join('\n\n').trim().slice(0, 3000);
}

function mergeVisualBriefText(
  existingSaved: string,
  section: 'photo' | 'broll' | 'footage',
  newBlock: string
): string {
  const cleanExisting = existingSaved.trim();
  const cleanNew = newBlock.trim();
  if (!cleanExisting) return cleanNew.slice(0, 3000);

  const brollMarker = '[B-ROLL VIDEO · GOOGLE FLOW';
  const footageMarker = '[TIMECODE B-ROLL FOOTAGE';
  const photoMarker = '[FORMAT]';

  if (section === 'footage') {
    const existingFootageIdx = cleanExisting.indexOf(footageMarker);
    const beforePart =
      existingFootageIdx !== -1 ? cleanExisting.slice(0, existingFootageIdx).trim() : cleanExisting;
    if (beforePart && beforePart.length + cleanNew.length + 2 <= 3000) {
      return `${beforePart}\n\n${cleanNew}`.slice(0, 3000);
    }
    return cleanNew.slice(0, 3000);
  }

  if (section === 'broll') {
    const existingBrollIdx = cleanExisting.indexOf(brollMarker);
    const photoPart =
      existingBrollIdx !== -1
        ? cleanExisting.slice(0, existingBrollIdx).trim()
        : cleanExisting.includes(photoMarker)
          ? cleanExisting
          : '';
    if (photoPart && photoPart.length + cleanNew.length + 2 <= 3000) {
      return `${photoPart}\n\n${cleanNew}`.slice(0, 3000);
    }
    return cleanNew.slice(0, 3000);
  }

  // section === 'photo'
  const existingBrollIdx = cleanExisting.indexOf(brollMarker);
  const brollPart =
    existingBrollIdx !== -1 ? cleanExisting.slice(existingBrollIdx).trim() : '';
  if (brollPart && cleanNew.length + brollPart.length + 2 <= 3000) {
    return `${cleanNew}\n\n${brollPart}`.slice(0, 3000);
  }
  return cleanNew.slice(0, 3000);
}

export interface PhotoPromptDirectorProps {
  mode?: 'embedded' | 'modal';
  initialDirectorTab?: 'photo' | 'broll' | 'footage';
  initialTitle?: string;
  initialTargetAccount?: TargetAccount;
  initialPillarLabel?: string;
  initialContextNote?: string;
  initialHook3s?: string;
  initialBody30s?: string;
  initialCta15s?: string;
  initialReferenceWork?: string;
  initialVisualFormat?: PhotoPromptFormat;
  savedPrompt?: string;
  onApplyToCard?: (formattedPrompt: string) => void;
  onSaveAsContentCard?: (payload: {
    title: string;
    visualFormat: PhotoPromptFormat | 'broll-9x16' | 'broll-16x9';
    formattedPrompt: string;
    posterHeadlineId: string;
    contextNote: string;
    referenceWork?: string;
  }) => Promise<void>;
  onClose?: () => void;
}

export function PhotoPromptDirector({
  mode = 'embedded',
  initialDirectorTab = 'photo',
  initialTitle = '',
  initialTargetAccount = '@lalumahendra',
  initialPillarLabel = 'Applied Technical Craft',
  initialContextNote = '',
  initialHook3s = '',
  initialBody30s = '',
  initialCta15s = '',
  initialReferenceWork = '',
  initialVisualFormat = 'carousel-4x5',
  savedPrompt = '',
  onApplyToCard,
  onSaveAsContentCard,
  onClose,
}: PhotoPromptDirectorProps) {
  const [directorTab, setDirectorTab] = useState<'photo' | 'broll' | 'footage'>(initialDirectorTab);
  const [titleInput, setTitleInput] = useState(initialTitle);
  const [visualFormat, setVisualFormat] = useState<PhotoPromptFormat>(initialVisualFormat);
  const [aestheticPreset, setAestheticPreset] = useState<string>(AESTHETIC_PRESETS[0]);
  const [extraVisualNote, setExtraVisualNote] = useState(initialContextNote);

  // B-Roll states
  const [brollAspectRatio, setBrollAspectRatio] = useState<'9:16' | '16:9'>('9:16');
  const [brollMotionStyle, setBrollMotionStyle] = useState<BrollMotionStyle>(
    initialReferenceWork ? 'product-macro-motion' : 'dynamic-reels-cut'
  );
  const [brollScriptNote, setBrollScriptNote] = useState('');
  const [brollResult, setBrollResult] = useState<BrollPromptResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoPromptResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appliedToast, setAppliedToast] = useState<'photo' | 'broll' | null>(null);
  const [showInstantFlowTemplates, setShowInstantFlowTemplates] = useState(true);

  useEffect(() => {
    setDirectorTab(initialDirectorTab);
    setTitleInput(initialTitle);
    setVisualFormat(initialVisualFormat);
    setExtraVisualNote(initialContextNote);
    const defaultBrollBrief = [initialHook3s, initialBody30s, initialCta15s, initialContextNote]
      .filter((part) => part && part.trim().length > 0)
      .join(' · ')
      .slice(0, 600);
    setBrollScriptNote(defaultBrollBrief);
    setBrollMotionStyle(initialReferenceWork ? 'product-macro-motion' : 'dynamic-reels-cut');
    setError(null);
    setResult(null);
    setBrollResult(null);
    setAppliedToast(null);
  }, [
    initialDirectorTab,
    initialTitle,
    initialVisualFormat,
    initialContextNote,
    initialHook3s,
    initialBody30s,
    initialCta15s,
    initialReferenceWork,
  ]);

  const effectiveTitle = mode === 'modal' ? titleInput.trim() : initialTitle.trim();
  const effectiveContext =
    mode === 'modal'
      ? extraVisualNote.trim()
      : [
          initialContextNote.trim(),
          extraVisualNote.trim() !== initialContextNote.trim() ? extraVisualNote.trim() : '',
        ]
          .filter(Boolean)
          .join('\n');

  const handleCopy = (text: string, key: string) => {
    if (!text.trim()) return;
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleGeneratePhoto = async () => {
    if (!effectiveTitle && !effectiveContext) {
      setError('Isi Judul Konten atau deskripsi objek visual terlebih dahulu.');
      return;
    }
    setError(null);
    setAppliedToast(null);
    setLoading(true);
    try {
      const res = await requestPhotoPrompt({
        title: effectiveTitle || effectiveContext.slice(0, 120),
        visualFormat,
        aestheticPreset,
        targetAccount: initialTargetAccount,
        pillar: initialPillarLabel,
        contextNote: effectiveContext,
        referenceWork: initialReferenceWork || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal meracik prompt visual. Silakan coba ulang.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateBroll = async () => {
    const hasScript =
      Boolean(effectiveTitle) ||
      Boolean(initialHook3s.trim()) ||
      Boolean(initialBody30s.trim()) ||
      Boolean(brollScriptNote.trim());
    if (!hasScript) {
      setError(
        'Isi Judul Konten, skrip 3-30-15, atau ringkasan adegan B-Roll terlebih dahulu.'
      );
      return;
    }
    setError(null);
    setAppliedToast(null);
    setLoading(true);
    try {
      const res = await requestBrollPrompt({
        title: effectiveTitle || brollScriptNote.slice(0, 120),
        targetAccount: initialTargetAccount,
        pillar: initialPillarLabel,
        motionStyle: brollMotionStyle,
        aspectRatio: brollAspectRatio,
        hook3s: initialHook3s || undefined,
        body30s: initialBody30s || undefined,
        cta15s: initialCta15s || undefined,
        contextNote: brollScriptNote.trim() || effectiveContext || undefined,
        referenceWork: initialReferenceWork || undefined,
      });
      setBrollResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun shotlist B-Roll Google Flow. Silakan coba ulang.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPhotoToCard = () => {
    if (!result || !onApplyToCard) return;
    const packed = formatPromptPackForStorage(result);
    onApplyToCard(mergeVisualBriefText(savedPrompt, 'photo', packed));
    setAppliedToast('photo');
    window.setTimeout(() => setAppliedToast(null), 2600);
  };

  const handleApplyBrollToCard = () => {
    if (!brollResult || !onApplyToCard) return;
    const packed = formatBrollPackForStorage(brollResult);
    onApplyToCard(mergeVisualBriefText(savedPrompt, 'broll', packed));
    setAppliedToast('broll');
    window.setTimeout(() => setAppliedToast(null), 2600);
  };

  const handleCreateCardFromPhoto = async () => {
    if (!result || !onSaveAsContentCard) return;
    setSavingCard(true);
    setError(null);
    try {
      await onSaveAsContentCard({
        title: effectiveTitle || result.posterHeadlineId || 'Konsep Visual Studio',
        visualFormat,
        formattedPrompt: formatPromptPackForStorage(result),
        posterHeadlineId: result.posterHeadlineId,
        contextNote: effectiveContext,
        referenceWork: initialReferenceWork || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan kartu konten ke Firestore.'
      );
    } finally {
      setSavingCard(false);
    }
  };

  const handleCreateCardFromBroll = async () => {
    if (!brollResult || !onSaveAsContentCard) return;
    setSavingCard(true);
    setError(null);
    try {
      await onSaveAsContentCard({
        title: effectiveTitle || 'Konsep B-Roll Video Reels',
        visualFormat: brollResult.aspectRatio === '16:9' ? 'broll-16x9' : 'broll-9x16',
        formattedPrompt: formatBrollPackForStorage(brollResult),
        posterHeadlineId: brollResult.clips[0]?.overlayTextId || effectiveTitle,
        contextNote: brollScriptNote || effectiveContext || brollResult.strategyNoteId,
        referenceWork: initialReferenceWork || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan kartu B-Roll ke Firestore.'
      );
    } finally {
      setSavingCard(false);
    }
  };

  const allBrollPromptsText = brollResult
    ? brollResult.clips
        .map(
          (c) =>
            `${String(c.sceneOrder).padStart(2, '0')}. ${c.segmentTiming} [${c.durationSec} · ${c.flowMode}]\n${c.veoPromptEn}\n(Overlay: ${c.overlayTextId} | SFX: ${c.sfxCueId})`
        )
        .join('\n\n')
    : '';

  const activePhotoFlowPack: FlowAnimationPack | null = result
    ? result.flowAnimationPack ||
      buildInstantFlowImageToVideoPack(
        result.aspectRatioFlag,
        result.posterHeadlineId || effectiveTitle
      )
    : null;

  const instantBrollFlowPack = buildInstantFlowImageToVideoPack(
    brollAspectRatio,
    effectiveTitle
  );

  const bodyContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#1E3A8A]">
            Google AI Pro Ready · Gemini App &amp; Google Flow
          </p>
          <h4 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
            AI Visual &amp; B-Roll Prompt Director
          </h4>
          <p className="text-xs text-stone-600 mt-0.5">
            Racik prompt foto poster Instagram atau pecah naskah menjadi 4 klip B-Roll video
            dinamis untuk dirender langsung di Google Flow.
          </p>
        </div>

        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup AI Visual & B-Roll Director"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Mode Switcher: Foto & Poster vs B-Roll Generator vs Olah Footage Asli */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
        <div className="inline-flex flex-wrap bg-[#F4F0E8] p-1 border border-stone-200 gap-1">
          <button
            type="button"
            onClick={() => {
              setDirectorTab('photo');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              directorTab === 'photo'
                ? 'bg-[#1E3A8A] text-white'
                : 'text-stone-700 hover:text-stone-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Foto &amp; Poster</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDirectorTab('broll');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              directorTab === 'broll'
                ? 'bg-[#1E3A8A] text-white'
                : 'text-stone-700 hover:text-stone-900'
            }`}
          >
            <Film className="w-3.5 h-3.5" aria-hidden="true" />
            <span>B-Roll Generator (Flow)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDirectorTab('footage');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              directorTab === 'footage'
                ? 'bg-[#1E3A8A] text-white'
                : 'text-stone-700 hover:text-stone-900'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Olah Footage Asli</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <a
            href={GEMINI_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              const textToCopy =
                directorTab === 'photo'
                  ? result?.combinedReadyPrompt || savedPrompt
                  : allBrollPromptsText || savedPrompt;
              if (textToCopy) handleCopy(textToCopy, 'launch-gemini');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[#1E3A8A] bg-white border border-stone-300 hover:border-[#1E3A8A] transition-colors whitespace-nowrap"
          >
            <span>{copiedKey === 'launch-gemini' ? 'Tersalin · Gemini' : 'Buka Gemini'}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
          <a
            href={GOOGLE_FLOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              const textToCopy =
                directorTab === 'broll'
                  ? brollResult?.clips[0]?.veoPromptEn || allBrollPromptsText || savedPrompt
                  : result?.combinedReadyPrompt || savedPrompt;
              if (textToCopy) handleCopy(textToCopy, 'launch-flow');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-stone-800 bg-white border border-stone-300 hover:border-stone-600 transition-colors whitespace-nowrap"
          >
            <span>{copiedKey === 'launch-flow' ? 'Tersalin · Flow' : 'Buka Google Flow'}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {initialReferenceWork && (
        <div className="px-3 py-2 bg-[#F4F0E8] border border-stone-200 text-xs text-stone-700">
          <span className="font-semibold text-stone-900">Referensi Karya Studio:</span>{' '}
          {initialReferenceWork}
        </div>
      )}

      {/* TAB 1: PHOTO & POSTER PROMPT */}
      {directorTab === 'photo' && (
        <>
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600">
              Format Visual Instagram Target
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FORMAT_OPTIONS.map((opt) => {
                const active = visualFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVisualFormat(opt.id)}
                    className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-stone-800 border-stone-300 hover:border-stone-500'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{opt.label}</span>
                    <span
                      className={`block text-[11px] font-mono tabular-nums mt-0.5 ${
                        active ? 'text-blue-100' : 'text-stone-500'
                      }`}
                    >
                      {opt.spec}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mode === 'modal' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Konsep / Judul Poster atau Foto *
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Contoh: Poster Bedah Kemasan Kopi UMKM atau Foto Serum Botol Kaca"
                  className="w-full px-3 py-2 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                Mood &amp; Art Direction Studio
              </label>
              <select
                value={aestheticPreset}
                onChange={(e) => setAestheticPreset(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
              >
                {AESTHETIC_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                Objek / Properti / Arahan Tambahan
              </label>
              <input
                type="text"
                maxLength={400}
                value={extraVisualNote}
                onChange={(e) => setExtraVisualNote(e.target.value)}
                placeholder="Misal: botol kaca amber di atas batu travertine, kertas sobek sage green"
                className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-stone-500">
              Akun: {initialTargetAccount} · Rasio{' '}
              {FORMAT_OPTIONS.find((f) => f.id === visualFormat)?.spec}
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGeneratePhoto()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loading ? 'Meracik Prompt Visual...' : 'Racik Prompt Foto / Poster'}</span>
            </button>
          </div>
        </>
      )}

      {/* TAB 2: B-ROLL VIDEO SHOTLIST (GOOGLE FLOW) */}
      {directorTab === 'broll' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mode === 'modal' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Judul Video / Topik Reels *
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Contoh: Leader Taktis vs Leader Strategis atau Bedah Kemasan Kopi"
                  className="w-full px-3 py-2 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                Rasio Video Target
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: '9:16', label: '9:16 Vertikal', sub: 'Reels / TikTok' },
                    { id: '16:9', label: '16:9 Landscape', sub: 'YouTube / Deck' },
                  ] as const
                ).map((r) => {
                  const active = brollAspectRatio === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setBrollAspectRatio(r.id)}
                      className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-white text-stone-800 border-stone-300 hover:border-stone-500'
                      }`}
                    >
                      <span className="block text-xs font-semibold font-mono tabular-nums">
                        {r.label}
                      </span>
                      <span
                        className={`block text-[11px] ${
                          active ? 'text-blue-100' : 'text-stone-500'
                        }`}
                      >
                        {r.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                Gaya Gerak &amp; Pacing B-Roll
              </label>
              <select
                value={brollMotionStyle}
                onChange={(e) => setBrollMotionStyle(e.target.value as BrollMotionStyle)}
                className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
              >
                {BROLL_MOTION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-stone-500 mt-1">
                {BROLL_MOTION_OPTIONS.find((o) => o.id === brollMotionStyle)?.desc}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                Ringkasan Skrip / Adegan yang Butuh B-Roll (Terisi Otomatis dari Naskah 3-30-15)
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={brollScriptNote}
                onChange={(e) => setBrollScriptNote(e.target.value)}
                placeholder="Isi poin naskah atau objek yang ingin dibuat klip B-Roll bergerak (misal: adegan pemilik bisnis mengecek laptop tengah malam, close-up kemasan kopi)..."
                className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-stone-500">
              Akun: {initialTargetAccount} · 4 Klip B-Roll (5–8 dtk) · Google Flow Ready
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGenerateBroll()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {loading
                  ? 'Meracik Shotlist B-Roll...'
                  : 'Racik Shotlist & Prompt B-Roll'}
              </span>
            </button>
          </div>

          <div className="p-3.5 bg-[#FBF9F5] border border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                  Sudah Punya Gambar Jadi di Google Flow?
                </p>
                <p className="text-xs font-semibold text-stone-900">
                  Template Cepat Gambar → Video Google Flow (Tanpa Generate Ulang)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInstantFlowTemplates((prev) => !prev)}
                className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer whitespace-nowrap"
              >
                {showInstantFlowTemplates ? 'Sembunyikan Template' : 'Tampilkan 3 Template'}
              </button>
            </div>

            {showInstantFlowTemplates && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                {(
                  [
                    {
                      key: 'instant-lock',
                      title: '1. Animasi Poster (Lock Teks)',
                      guide: 'Pilih 1 gambar poster → mode Adegan / Video → tempel prompt ini agar teks tetap tajam.',
                      prompt: instantBrollFlowPack.animatePosterLockTextEn,
                    },
                    {
                      key: 'instant-frames',
                      title: '2. Transisi Start-to-End (2 Gambar)',
                      guide: 'Masukkan gambar #1 (Start) & gambar #2 (End) di mode Adegan Google Flow.',
                      prompt: instantBrollFlowPack.framesToVideoTransitionEn,
                    },
                    {
                      key: 'instant-clean',
                      title: '3. Hapus Teks (Clean Plate)',
                      guide: 'Bersihkan teks poster sebelum dianimasikan cepat agar tidak ada huruf meleleh.',
                      prompt: instantBrollFlowPack.cleanPlateRemoveTextEn,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="p-3 bg-white border border-stone-200 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-stone-900">{item.title}</p>
                      <p className="text-[11px] text-stone-600 leading-snug">{item.guide}</p>
                      <p className="text-[11px] font-mono text-stone-700 bg-[#F4F0E8] border border-stone-200 p-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.prompt, item.key)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-[#F4F0E8] hover:bg-stone-200/70 cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedKey === item.key ? 'Tersalin' : 'Salin'}</span>
                      </button>
                      <a
                        href={GOOGLE_FLOW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleCopy(item.prompt, `${item.key}-flow`)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-stone-900 hover:bg-stone-800 whitespace-nowrap"
                      >
                        <span>
                          {copiedKey === `${item.key}-flow`
                            ? 'Tersalin · Flow'
                            : 'Salin & Buka Flow'}
                        </span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="p-4 bg-white border border-stone-200 space-y-2.5 animate-pulse">
          <div className="h-3 w-44 bg-stone-200" />
          <div className="h-16 w-full bg-stone-100" />
          <div className="h-3 w-64 bg-stone-200" />
        </div>
      )}

      {!loading &&
        directorTab !== 'footage' &&
        ((directorTab === 'photo' && !result) || (directorTab === 'broll' && !brollResult)) &&
        !savedPrompt && (
          <div className="p-3.5 bg-[#FBF9F5] border border-stone-200 text-xs text-stone-600 leading-relaxed">
            {directorTab === 'photo' ? (
              <>
                Klik <strong>Racik Prompt Foto / Poster</strong> untuk mendapatkan prompt siap
                tempel ke Aplikasi Gemini / Google Flow, teks poster Indonesia, dan{' '}
                <em>negative prompt</em>.
              </>
            ) : (
              <>
                Klik <strong>Racik Shotlist &amp; Prompt B-Roll</strong> untuk memecah naskah
                3-30-15 Anda menjadi 4 adegan video pendek dinamis (5–8 detik) lengkap dengan prompt
                sinematografi untuk <strong>Google Flow</strong>, teks overlay editor, dan SFX.
              </>
            )}
          </div>
        )}

      {/* TAB 3: OLAH FOOTAGE ASLI (AI ANALYZER + BROWSER AUTO-CLIPPER) */}
      {directorTab === 'footage' && (
        <FootageBrollDirector
          title={effectiveTitle}
          targetAccount={initialTargetAccount}
          pillarLabel={initialPillarLabel}
          hook3s={initialHook3s}
          body30s={initialBody30s}
          cta15s={initialCta15s}
          contextNote={effectiveContext}
          onApplyTimecodesToCard={
            onApplyToCard
              ? (formattedBrief) =>
                  onApplyToCard(mergeVisualBriefText(savedPrompt, 'footage', formattedBrief))
              : undefined
          }
          onSaveAsNewCard={
            onSaveAsContentCard
              ? async ({ title: cTitle, aspectRatio: ar, formattedBrief, firstOverlayText, summary }) => {
                  await onSaveAsContentCard({
                    title: cTitle,
                    visualFormat: ar === '16:9' ? 'broll-16x9' : 'broll-9x16',
                    formattedPrompt: formattedBrief,
                    posterHeadlineId: firstOverlayText,
                    contextNote: summary,
                    referenceWork: initialReferenceWork || undefined,
                  });
                }
              : undefined
          }
        />
      )}

      {/* PHOTO RESULT */}
      {directorTab === 'photo' && result && (
        <div className="space-y-4 pt-3 border-t border-stone-200">
          <div className="p-4 bg-[#F4F0E8] border border-stone-300 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-stone-900">
                  Prompt Lengkap Siap Tempel (Gemini App / Google Flow)
                </p>
                <p className="text-[11px] font-mono tabular-nums text-stone-600">
                  {result.formatSpec} · Rasio {result.aspectRatioFlag}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(result.combinedReadyPrompt, 'combined')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'combined' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copiedKey === 'combined' ? 'Prompt Tersalin' : 'Salin Prompt Lengkap'}
                  </span>
                </button>

                <a
                  href={GEMINI_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleCopy(result.combinedReadyPrompt, 'gemini')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-[#1E3A8A] hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {copiedKey === 'gemini' ? 'Tersalin & Buka Gemini' : 'Salin & Buka Gemini'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <a
                  href={GOOGLE_FLOW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleCopy(result.combinedReadyPrompt, 'flow')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {copiedKey === 'flow' ? 'Tersalin & Buka Flow' : 'Salin & Buka Google Flow'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                {onApplyToCard && (
                  <button
                    type="button"
                    onClick={handleApplyPhotoToCard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    {appliedToast === 'photo' && (
                      <Check className="w-3.5 h-3.5 text-green-800" aria-hidden="true" />
                    )}
                    <span>
                      {appliedToast === 'photo' ? 'Masuk ke Kartu Konten' : 'Simpan ke Kartu Konten'}
                    </span>
                  </button>
                )}

                {onSaveAsContentCard && (
                  <button
                    type="button"
                    disabled={savingCard}
                    onClick={() => void handleCreateCardFromPhoto()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {savingCard ? 'Menyimpan...' : 'Simpan Jadi Kartu Konten Baru'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <pre className="p-3 bg-white border border-stone-200 text-xs font-mono text-stone-800 whitespace-pre-wrap break-words leading-relaxed">
              {result.combinedReadyPrompt}
            </pre>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 bg-white border border-stone-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                  Prompt Visual Inggris (Art Direction)
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(result.mainPromptEn, 'en')}
                  className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  {copiedKey === 'en' ? 'Tersalin' : 'Salin Inggris'}
                </button>
              </div>
              <p className="text-xs font-mono text-stone-800 leading-relaxed whitespace-pre-wrap">
                {result.mainPromptEn}
              </p>
            </div>

            <div className="p-3.5 bg-white border border-stone-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                  Copy Teks Poster Indonesia
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `${result.posterBadgeId}\n${result.posterHeadlineId}\n${result.posterSubtextId}`,
                      'id-copy'
                    )
                  }
                  className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  {copiedKey === 'id-copy' ? 'Tersalin' : 'Salin Teks Poster'}
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-stone-800">
                <p>
                  <span className="text-stone-500">Badge/Kicker:</span>{' '}
                  <strong className="text-stone-900">{result.posterBadgeId}</strong>
                </p>
                <p>
                  <span className="text-stone-500">Headline:</span>{' '}
                  <strong className="font-serif text-sm text-stone-900">
                    {result.posterHeadlineId}
                  </strong>
                </p>
                <p>
                  <span className="text-stone-500">Subtext:</span> {result.posterSubtextId}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 bg-white border border-stone-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                  Negative Prompt (Pengecualian)
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(result.negativePromptEn, 'neg')}
                  className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  {copiedKey === 'neg' ? 'Tersalin' : 'Salin'}
                </button>
              </div>
              <p className="text-xs font-mono text-stone-600 leading-relaxed">
                {result.negativePromptEn}
              </p>
            </div>

            <div className="p-3.5 bg-white border border-stone-200 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                Panduan Eksekusi Gemini App &amp; Google Flow
              </p>
              <ol className="list-decimal list-inside space-y-1 text-xs text-stone-700 leading-relaxed">
                {result.geminiFlowGuideId.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ol>
            </div>
          </div>

          {activePhotoFlowPack && (
            <div className="p-4 bg-[#FBF9F5] border border-stone-300 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                    Workflow Gambar → Video
                  </p>
                  <h5 className="text-xs sm:text-sm font-semibold text-stone-900">
                    Lanjutan Google Flow: Animasi Gambar Jadi Video B-Roll
                  </h5>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-stone-500">
                  Rasio {result.aspectRatioFlag} · 3 Prompt Siap Tempel
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {(
                  [
                    {
                      key: 'flow-anim-lock',
                      label: 'Animasi Poster Lock Teks',
                      hint: 'Gunakan pada 1 gambar poster terpilih di Google Flow agar gerak halus dan tipografi tetap terkunci.',
                      prompt: activePhotoFlowPack.animatePosterLockTextEn,
                    },
                    {
                      key: 'flow-anim-frames',
                      label: 'Transisi Start-to-End Frame (2 Gambar)',
                      hint: 'Sambungkan 2 variasi gambar di mode Adegan / Frames to Video menjadi transisi 5 detik.',
                      prompt: activePhotoFlowPack.framesToVideoTransitionEn,
                    },
                    {
                      key: 'flow-anim-clean',
                      label: 'Hapus Teks untuk B-Roll Polos',
                      hint: 'Buat versi gambar bersih tanpa teks terlebih dahulu sebelum dianimasikan lebih dinamis.',
                      prompt: activePhotoFlowPack.cleanPlateRemoveTextEn,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="p-3 bg-white border border-stone-200 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-stone-900">{item.label}</p>
                      <p className="text-[11px] text-stone-600 leading-snug">{item.hint}</p>
                      <p className="text-[11px] font-mono text-stone-800 bg-[#F4F0E8] border border-stone-200 p-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.prompt, item.key)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1E3A8A] bg-[#F4F0E8] hover:bg-stone-200/70 cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedKey === item.key ? 'Tersalin' : 'Salin'}</span>
                      </button>
                      <a
                        href={GOOGLE_FLOW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleCopy(item.prompt, `${item.key}-open`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 whitespace-nowrap"
                      >
                        <span>
                          {copiedKey === `${item.key}-open`
                            ? 'Tersalin & Buka Flow'
                            : 'Salin & Buka Flow'}
                        </span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* B-ROLL VIDEO RESULT */}
      {directorTab === 'broll' && brollResult && (
        <div className="space-y-4 pt-3 border-t border-stone-200">
          <div className="p-4 bg-[#F4F0E8] border border-stone-300 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-stone-900">
                  Shotlist B-Roll Dinamis ({brollResult.clips.length} Klip · Google Flow Ready)
                </p>
                <p className="text-[11px] font-mono tabular-nums text-stone-600">
                  {brollResult.motionStyleLabel}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(allBrollPromptsText, 'broll-all')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'broll-all' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copiedKey === 'broll-all' ? 'Shotlist Tersalin' : 'Salin Semua Shotlist'}
                  </span>
                </button>

                {onApplyToCard && (
                  <button
                    type="button"
                    onClick={handleApplyBrollToCard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    {appliedToast === 'broll' && (
                      <Check className="w-3.5 h-3.5 text-green-800" aria-hidden="true" />
                    )}
                    <span>
                      {appliedToast === 'broll'
                        ? 'Masuk ke Brief Kartu'
                        : 'Simpan ke Kartu Konten'}
                    </span>
                  </button>
                )}

                {onSaveAsContentCard && (
                  <button
                    type="button"
                    disabled={savingCard}
                    onClick={() => void handleCreateCardFromBroll()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {savingCard ? 'Menyimpan...' : 'Simpan Jadi Kartu Konten Baru'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {brollResult.strategyNoteId && (
              <p className="text-xs text-stone-700 leading-relaxed">
                <strong className="text-stone-900">Strategi Pacing &amp; Cut:</strong>{' '}
                {brollResult.strategyNoteId}
              </p>
            )}
          </div>

          <div className="space-y-3">
            {brollResult.clips.map((clip, idx) => {
              const clipKey = `broll-clip-${idx}`;
              const clipFlowKey = `broll-flow-${idx}`;
              return (
                <div
                  key={`${clip.sceneOrder}-${idx}`}
                  className="p-3.5 bg-white border border-stone-200 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-stone-600 font-mono tabular-nums">
                      <span className="font-semibold text-stone-900 font-sans">
                        {String(clip.sceneOrder).padStart(2, '0')}. {clip.segmentTiming}
                      </span>{' '}
                      · {clip.durationSec} · {clip.cameraMotion} · {clip.flowMode}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(clip.veoPromptEn, clipKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E3A8A] bg-[#F4F0E8] hover:bg-stone-200/70 cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === clipKey ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedKey === clipKey ? 'Tersalin' : 'Salin Prompt'}</span>
                      </button>

                      <a
                        href={GOOGLE_FLOW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleCopy(clip.veoPromptEn, clipFlowKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 whitespace-nowrap"
                      >
                        <span>
                          {copiedKey === clipFlowKey
                            ? 'Tersalin & Buka Flow'
                            : 'Salin & Buka Flow'}
                        </span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  {clip.shotGoalId && (
                    <p className="text-xs text-stone-700 leading-relaxed">{clip.shotGoalId}</p>
                  )}

                  <pre className="p-2.5 bg-[#FBF9F5] border border-stone-200 text-xs font-mono text-stone-800 whitespace-pre-wrap break-words leading-relaxed">
                    {clip.veoPromptEn}
                  </pre>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                    <span>
                      <strong className="text-stone-800">Teks Layar Editor:</strong> &ldquo;
                      {clip.overlayTextId}&rdquo;
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="text-stone-800">SFX / Transisi:</strong> {clip.sfxCueId}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {brollResult.assemblyGuideId.length > 0 && (
            <div className="p-3.5 bg-white border border-stone-200 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                Panduan Render di Google Flow &amp; Susun di Editor (CapCut / Premiere)
              </p>
              <ol className="list-decimal list-inside space-y-1 text-xs text-stone-700 leading-relaxed">
                {brollResult.assemblyGuideId.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Saved Prompt Field (Embedded mode persistence preview/editor) */}
      {mode === 'embedded' && onApplyToCard && (
        <div className="pt-3 border-t border-stone-200 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
              Brief Prompt Visual &amp; B-Roll Tersimpan di Kartu (Untuk Tim Desain &amp; Editor)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {savedPrompt && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCopy(savedPrompt, 'saved')}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'saved' ? 'Tersalin' : 'Salin Brief Tersimpan'}
                  </button>
                  <a
                    href={GEMINI_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleCopy(savedPrompt, 'saved-gemini')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-stone-700 hover:text-[#1E3A8A] hover:underline"
                  >
                    <span>
                      {copiedKey === 'saved-gemini' ? 'Tersalin · Gemini' : 'Salin & Buka Gemini'}
                    </span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <a
                    href={GOOGLE_FLOW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleCopy(savedPrompt, 'saved-flow')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-stone-700 hover:text-[#1E3A8A] hover:underline"
                  >
                    <span>
                      {copiedKey === 'saved-flow' ? 'Tersalin · Flow' : 'Salin & Buka Flow'}
                    </span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </>
              )}
              <span className="text-[11px] font-mono tabular-nums text-stone-400">
                {savedPrompt.length}/3000
              </span>
            </div>
          </div>
          <textarea
            rows={4}
            maxLength={3000}
            value={savedPrompt}
            onChange={(e) => onApplyToCard(e.target.value)}
            placeholder="Racik Prompt Foto/Poster atau Shotlist B-Roll Video lalu klik 'Simpan ke Kartu Konten', atau tempel brief secara manual di sini..."
            className="w-full px-3 py-2 bg-white border border-stone-300 text-xs font-mono text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
          />
        </div>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6">
        <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#FBF9F5] border border-stone-300 p-4 sm:p-6">
          {bodyContent}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 bg-white border border-stone-200 space-y-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-stone-700 pb-2 border-b border-stone-100">
        {directorTab === 'broll' ? (
          <Film className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
        ) : (
          <Camera className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
        )}
        <span>
          Produksi Visual &amp; B-Roll Eksternal via Google AI Pro (Tanpa Biaya API Tambahan)
        </span>
      </div>
      {bodyContent}
    </div>
  );
}
