import { useEffect, useState } from 'react';
import { Camera, Check, Copy, ExternalLink, Sparkles, X } from 'lucide-react';
import {
  requestPhotoPrompt,
  type PhotoPromptFormat,
  type PhotoPromptResult,
} from '../services/aiService';
import type { TargetAccount } from '../types/creator';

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

export interface PhotoPromptDirectorProps {
  mode?: 'embedded' | 'modal';
  initialTitle?: string;
  initialTargetAccount?: TargetAccount;
  initialPillarLabel?: string;
  initialContextNote?: string;
  initialReferenceWork?: string;
  initialVisualFormat?: PhotoPromptFormat;
  savedPrompt?: string;
  onApplyToCard?: (formattedPrompt: string) => void;
  onSaveAsContentCard?: (payload: {
    title: string;
    visualFormat: PhotoPromptFormat;
    formattedPrompt: string;
    posterHeadlineId: string;
    contextNote: string;
    referenceWork?: string;
  }) => Promise<void>;
  onClose?: () => void;
}

export function PhotoPromptDirector({
  mode = 'embedded',
  initialTitle = '',
  initialTargetAccount = '@lalumahendra',
  initialPillarLabel = 'Applied Technical Craft',
  initialContextNote = '',
  initialReferenceWork = '',
  initialVisualFormat = 'carousel-4x5',
  savedPrompt = '',
  onApplyToCard,
  onSaveAsContentCard,
  onClose,
}: PhotoPromptDirectorProps) {
  const [titleInput, setTitleInput] = useState(initialTitle);
  const [visualFormat, setVisualFormat] = useState<PhotoPromptFormat>(initialVisualFormat);
  const [aestheticPreset, setAestheticPreset] = useState<string>(AESTHETIC_PRESETS[0]);
  const [extraVisualNote, setExtraVisualNote] = useState(initialContextNote);
  const [loading, setLoading] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoPromptResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appliedToast, setAppliedToast] = useState(false);

  useEffect(() => {
    setTitleInput(initialTitle);
    setVisualFormat(initialVisualFormat);
    setExtraVisualNote(initialContextNote);
    setError(null);
    setResult(null);
    setAppliedToast(false);
  }, [initialTitle, initialVisualFormat, initialContextNote]);

  const effectiveTitle = mode === 'modal' ? titleInput.trim() : initialTitle.trim();
  const effectiveContext =
    mode === 'modal'
      ? extraVisualNote.trim()
      : [initialContextNote.trim(), extraVisualNote.trim() !== initialContextNote.trim() ? extraVisualNote.trim() : '']
          .filter(Boolean)
          .join('\n');

  const handleCopy = (text: string, key: string) => {
    if (!text.trim()) return;
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleGenerate = async () => {
    if (!effectiveTitle && !effectiveContext) {
      setError('Isi Judul Konten atau deskripsi objek visual terlebih dahulu.');
      return;
    }
    setError(null);
    setAppliedToast(false);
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

  const handleApplyToCurrentCard = () => {
    if (!result || !onApplyToCard) return;
    const packed = formatPromptPackForStorage(result);
    onApplyToCard(packed);
    setAppliedToast(true);
    window.setTimeout(() => setAppliedToast(false), 2600);
  };

  const handleCreateCardFromShowcase = async () => {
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

  const bodyContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#1E3A8A]">
            Google AI Pro Ready · Zero Extra Image API Cost
          </p>
          <h4 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
            AI Photo Prompt Director (Gemini App &amp; Google Flow)
          </h4>
          <p className="text-xs text-stone-600 mt-0.5">
            Meracik prompt art-direction Inggris presisi plus teks poster Indonesia siap tempel ke
            Aplikasi Gemini atau Google Flow.
          </p>
        </div>

        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup AI Photo Prompt Director"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {initialReferenceWork && (
        <div className="px-3 py-2 bg-[#F4F0E8] border border-stone-200 text-xs text-stone-700">
          <span className="font-semibold text-stone-900">Referensi Karya Studio:</span>{' '}
          {initialReferenceWork}
        </div>
      )}

      {/* Format Selector */}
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

      {/* Title input in modal mode + Aesthetic & Prompt Context */}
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
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-mono tabular-nums text-stone-500">
            Akun: {initialTargetAccount} · Rasio{' '}
            {FORMAT_OPTIONS.find((f) => f.id === visualFormat)?.spec}
          </span>
          <div className="flex items-center gap-2 text-xs">
            <a
              href={GEMINI_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const textToCopy = result?.combinedReadyPrompt || savedPrompt;
                if (textToCopy) handleCopy(textToCopy, 'launch-gemini');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 font-medium text-[#1E3A8A] bg-white border border-stone-300 hover:border-[#1E3A8A] transition-colors whitespace-nowrap"
            >
              <span>{copiedKey === 'launch-gemini' ? 'Tersalin · Gemini' : 'Buka Gemini'}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
            <a
              href={GOOGLE_FLOW_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const textToCopy = result?.combinedReadyPrompt || savedPrompt;
                if (textToCopy) handleCopy(textToCopy, 'launch-flow');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 font-medium text-stone-800 bg-white border border-stone-300 hover:border-stone-600 transition-colors whitespace-nowrap"
            >
              <span>{copiedKey === 'launch-flow' ? 'Tersalin · Flow' : 'Buka Google Flow'}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {loading ? 'Meracik Prompt Visual...' : 'Racik Prompt Google AI Pro'}
          </span>
        </button>
      </div>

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

      {!loading && !result && !savedPrompt && (
        <div className="p-3.5 bg-[#FBF9F5] border border-stone-200 text-xs text-stone-600 leading-relaxed">
          Klik <strong>Racik Prompt Google AI Pro</strong> untuk mendapatkan: (1) blok siap tempel
          1-klik untuk Aplikasi Gemini / Google Flow, (2) teks headline poster Indonesia, (3){' '}
          <em>negative prompt</em>, serta (4) opsi simpan permanen ke kartu konten tim desain.
        </div>
      )}

      {result && (
        <div className="space-y-4 pt-3 border-t border-stone-200">
          {/* 1-Click Combined Prompt Box */}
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
                    onClick={handleApplyToCurrentCard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    {appliedToast && <Check className="w-3.5 h-3.5 text-green-800" aria-hidden="true" />}
                    <span>
                      {appliedToast ? 'Masuk ke Kartu Konten' : 'Simpan ke Kartu Konten'}
                    </span>
                  </button>
                )}

                {onSaveAsContentCard && (
                  <button
                    type="button"
                    disabled={savingCard}
                    onClick={() => void handleCreateCardFromShowcase()}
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

          {/* Breakdown: English Art Direction + Indonesian Poster Copy */}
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

          {/* Negative Prompt & Gemini/Google Flow Guide */}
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
        </div>
      )}

      {/* Saved Prompt Field (Embedded mode persistence preview/editor) */}
      {mode === 'embedded' && onApplyToCard && (
        <div className="pt-3 border-t border-stone-200 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
              Brief Prompt Visual Tersimpan di Kartu (Untuk Tim Desain &amp; Asisten)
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
                    <span>{copiedKey === 'saved-gemini' ? 'Tersalin · Gemini' : 'Salin & Buka Gemini'}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <a
                    href={GOOGLE_FLOW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleCopy(savedPrompt, 'saved-flow')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-stone-700 hover:text-[#1E3A8A] hover:underline"
                  >
                    <span>{copiedKey === 'saved-flow' ? 'Tersalin · Flow' : 'Salin & Buka Flow'}</span>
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
            placeholder="Klik 'Racik Prompt Google AI Pro' lalu 'Simpan ke Kartu Konten', atau tempel brief prompt visual secara manual di sini..."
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
        <Camera className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
        <span>Produksi Visual Eksternal via Google AI Pro (Tanpa Biaya API Gambar)</span>
      </div>
      {bodyContent}
    </div>
  );
}
