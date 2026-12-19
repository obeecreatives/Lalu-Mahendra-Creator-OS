import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  requestDailyStory,
  type DailyStoryFrame,
  type DailyStoryResult,
  type DailyStoryStickerType,
  type DailyStoryThemeId,
} from '../services/aiService';
import {
  renderSlideToPngBlob,
  THEME_STYLES,
  type SlideTheme,
} from '../utils/carouselSlideRenderer';
import type { ContentItem, TargetAccount } from '../types/creator';

interface DailyStoryModalProps {
  isOpen: boolean;
  items: ContentItem[];
  onClose: () => void;
  onSaveDraft: (
    draft: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
}

const THEME_OPTIONS: Array<{ id: DailyStoryThemeId; label: string; desc: string }> = [
  { id: 'behind-the-scenes', label: 'Behind the Scenes', desc: 'Aktivitas nyata di studio / lapangan' },
  { id: 'edu-tip', label: 'Tips Cepat / Edukasi', desc: '1 insight praktis langsung guna' },
  { id: 'opinion-poll', label: 'Opini & Poll', desc: 'Dilema ringan pemantik voting' },
  { id: 'social-proof', label: 'Bukti Karya', desc: 'Pelajaran dari proyek & klien' },
  { id: 'promo-soft', label: 'Soft Selling / DM', desc: 'Ajakan ngobrol santai tanpa memaksa' },
];

const STICKER_LABELS: Record<DailyStoryStickerType, string> = {
  poll: 'Poll',
  question: 'Question Box',
  quiz: 'Quiz',
  slider: 'Emoji Slider',
  link: 'Link Sticker',
  none: 'Tanpa Stiker',
};

function sanitizeOutlineField(value: string): string {
  return (value || '').replace(/\|/g, '/').replace(/\r?\n+/g, ' ').trim();
}

export function DailyStoryModal({
  isOpen,
  items,
  onClose,
  onSaveDraft,
}: DailyStoryModalProps) {
  const [targetAccount, setTargetAccount] = useState<TargetAccount>('@lalumahendra');
  const [storyTheme, setStoryTheme] = useState<DailyStoryThemeId>('behind-the-scenes');
  const [sourceMode, setSourceMode] = useState<'topic' | 'item'>('topic');
  const [customTopic, setCustomTopic] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [includeStickerCta, setIncludeStickerCta] = useState(true);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [result, setResult] = useState<DailyStoryResult | null>(null);
  const [frames, setFrames] = useState<DailyStoryFrame[]>([]);
  const [seriesTitle, setSeriesTitle] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [previewTheme, setPreviewTheme] = useState<SlideTheme>('cream');
  const [showStickerZone, setShowStickerZone] = useState(true);

  const sourceCandidates = useMemo(
    () => items.filter((i) => i.format !== 'Threads' && i.format !== 'IG Story'),
    [items]
  );

  if (!isOpen) return null;

  const activeFrame = frames[activeIdx] || null;
  const themeStyle = THEME_STYLES[previewTheme];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const srcItem =
        sourceMode === 'item'
          ? sourceCandidates.find((i) => i.id === selectedSourceId)
          : undefined;
      const srcContent = srcItem
        ? [srcItem.researchInsight, srcItem.hook3s, srcItem.body30s, srcItem.carouselOutline]
            .filter(Boolean)
            .join('\n\n')
            .slice(0, 3000)
        : undefined;

      const res = await requestDailyStory({
        targetAccount,
        storyTheme,
        customTopic: sourceMode === 'topic' ? customTopic.trim() || undefined : undefined,
        sourceItemTitle: srcItem?.title,
        sourceItemContent: srcContent,
        includeStickerCta,
      });

      setResult(res);
      setSeriesTitle(res.seriesTitle);
      setFrames(res.frames);
      setActiveIdx(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyusun rangkaian Story harian.'
      );
    } finally {
      setLoading(false);
    }
  };

  const updateFrame = (idx: number, patch: Partial<DailyStoryFrame>) => {
    setFrames((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const formatFrameText = (f: DailyStoryFrame): string => {
    const lines = [
      `FRAME ${f.frameNumber} · ${f.roleLabel.toUpperCase()}`,
      `Headline: ${f.headline}`,
    ];
    if (f.body) lines.push(`Isi: ${f.body}`);
    if (f.visualBrief) lines.push(`Visual 9:16: ${f.visualBrief}`);
    if (f.stickerType !== 'none' && f.stickerLabel) {
      const optStr = f.stickerOptions.length ? ` (${f.stickerOptions.join(' / ')})` : '';
      lines.push(`Stiker ${STICKER_LABELS[f.stickerType]}: ${f.stickerLabel}${optStr}`);
    }
    return lines.join('\n');
  };

  const handleCopy = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const handleDownloadFramePng = async (frame: DailyStoryFrame) => {
    setDownloading(true);
    try {
      const blob = await renderSlideToPngBlob(
        {
          index: frame.frameNumber,
          label: `Frame ${frame.frameNumber}`,
          headline: frame.headline,
          body: frame.body,
        },
        frames.length,
        previewTheme,
        targetAccount,
        seriesTitle,
        {
          layout: 'full-scrim',
          focus: 'center',
          scrimOpacity: 0.56,
          overlayTone: 'dark',
          textTone: 'auto',
          showCleanFooter: true,
          textPosition: 'top',
          textOffsetPct: 0,
          textAlign: 'left',
          fontFamily: 'playfair',
          fontSizePct: 100,
        },
        '9:16'
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (seriesTitle || 'story-harian')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 28);
      a.href = url;
      a.download = `${slug}-frame-${frame.frameNumber}-9x16.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadAllPng = async () => {
    setDownloading(true);
    try {
      for (const frame of frames) {
        await handleDownloadFramePng(frame);
        await new Promise((r) => setTimeout(r, 180));
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveToQueue = async () => {
    if (frames.length === 0) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const outline = frames
        .map(
          (f) =>
            `Slide ${f.frameNumber}: ${sanitizeOutlineField(f.headline)} — ${sanitizeOutlineField(f.body)}`
        )
        .join(' | ')
        .slice(0, 2500);

      const stickerNotes = frames
        .filter((f) => f.stickerType !== 'none' && f.stickerLabel)
        .map(
          (f) =>
            `Frame ${f.frameNumber} (${STICKER_LABELS[f.stickerType]}): ${f.stickerLabel}${
              f.stickerOptions.length ? ` [${f.stickerOptions.join(' / ')}]` : ''
            }`
        )
        .join('\n');

      const visualNotes = frames
        .map((f) => `Frame ${f.frameNumber} (${f.roleLabel}): ${f.visualBrief}`)
        .join('\n');

      await onSaveDraft({
        title: (seriesTitle || 'Story Harian 4 Frame').slice(0, 160),
        pillar: storyTheme === 'edu-tip' ? 'pilar-3' : 'pilar-4',
        targetAccount,
        format: 'IG Story',
        stage: 'script',
        researchSource: `Story Harian AI · ${THEME_OPTIONS.find((t) => t.id === storyTheme)?.label || storyTheme}`,
        audienceTier: 'lapis-2',
        viralTrigger: storyTheme === 'opinion-poll' ? 'Discussion' : 'DM Shares',
        researchInsight: [result?.storyArcNote || '', stickerNotes]
          .filter(Boolean)
          .join('\n')
          .slice(0, 1000),
        hook3s: frames[0]?.headline.slice(0, 400) || '',
        body30s: frames.map(formatFrameText).join('\n\n').slice(0, 3000),
        cta15s: (frames[3]?.headline || visualNotes).slice(0, 600),
        carouselOutline: outline,
        seoCaption: stickerNotes.slice(0, 2200),
        hashtags: '',
        driveAssetUrl: '',
        scheduledDate: '',
        publishedUrl: '',
        igPublishStatus: 'draft',
        tiktokPublishStatus: 'manual',
        sourcePortfolioRef: '',
        views: 0,
        reach: 0,
        nonFollowerPct: 0,
        holdRate3s: 0,
        avgWatchPct: 0,
        shares: 0,
        saves: 0,
        comments: 0,
        profileVisits: 0,
        newFollows: 0,
        inboundLeads: 0,
        creatorMinutes: 15,
      });
      setNotice(
        'Story 4 Frame tersimpan sebagai draft IG Story di Papan Produksi (bisa diedit lanjut di Studio 9:16).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan draft Story.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/55 p-0 sm:p-4 backdrop-blur-[1px]">
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-5xl bg-[#FBF9F5] sm:border border-stone-300 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-white border-b border-stone-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
              <span>Produksi Cepat AI · 4 Frame Vertikal 9:16 · Safe-Zone Stiker 58%–79%</span>
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 truncate">
              Story Harian AI (9:16)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Story Harian AI"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  Profil / Akun Aktif
                </label>
                <select
                  value={targetAccount}
                  onChange={(e) => setTargetAccount(e.target.value as TargetAccount)}
                  className="w-full px-3 py-2.5 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="@lalumahendra">@lalumahendra</option>
                  <option value="@obeecreatives">@obeecreatives</option>
                  <option value="@obeephotography">@obeephotography</option>
                  <option value="Collab @lalumahendra x @obeephotography">
                    Collab × @obeephotography
                  </option>
                  <option value="Collab @lalumahendra x @obeecreatives">
                    Collab × @obeecreatives
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2 flex flex-col justify-end">
                <div className="inline-flex border border-stone-200 bg-white p-0.5 self-start mb-1.5">
                  <button
                    type="button"
                    onClick={() => setSourceMode('topic')}
                    className={`px-3 py-1 text-[11px] font-medium cursor-pointer ${
                      sourceMode === 'topic' ? 'bg-[#1E3A8A] text-white' : 'text-stone-700'
                    }`}
                  >
                    Catatan / Topik Bebas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceMode('item');
                      if (!selectedSourceId && sourceCandidates.length > 0) {
                        setSelectedSourceId(sourceCandidates[0].id);
                      }
                    }}
                    className={`px-3 py-1 text-[11px] font-medium cursor-pointer ${
                      sourceMode === 'item' ? 'bg-[#1E3A8A] text-white' : 'text-stone-700'
                    }`}
                  >
                    Ambil dari Draft Konten
                  </button>
                </div>

                {sourceMode === 'topic' ? (
                  <input
                    type="text"
                    maxLength={240}
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="Kosongkan untuk ide otomatis, atau tulis momen hari ini (misal: proses foto kopi pagi)..."
                    className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                ) : (
                  <select
                    value={selectedSourceId}
                    onChange={(e) => setSelectedSourceId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {sourceCandidates.length === 0 ? (
                      <option value="">Belum ada draft konten</option>
                    ) : (
                      sourceCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.format}] {c.title}
                        </option>
                      ))
                    )}
                  </select>
                )}
              </div>
            </div>

            {/* Theme Selector */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                Tema Story Harian
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStoryTheme(opt.id)}
                    className={`p-2.5 text-left border transition-colors cursor-pointer ${
                      storyTheme === opt.id
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-stone-800 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-snug">{opt.label}</span>
                    <span
                      className={`block text-[10px] mt-0.5 leading-snug ${
                        storyTheme === opt.id ? 'text-white/85' : 'text-stone-500'
                      }`}
                    >
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeStickerCta}
                  onChange={(e) => setIncludeStickerCta(e.target.checked)}
                  className="h-4 w-4 accent-[#1E3A8A]"
                />
                <span>Sertakan saran stiker interaktif IG (Poll / Question / Quiz / Link)</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-55 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{loading ? 'Merancang 4 Frame Story...' : 'Generate 4 Frame Story'}</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {/* Result Area: Preview 9:16 + 4 Frame Editor */}
          {frames.length > 0 && activeFrame && (
            <div className="space-y-5 pt-4 border-t border-stone-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    maxLength={140}
                    value={seriesTitle}
                    onChange={(e) => setSeriesTitle(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-stone-300 font-serif text-lg font-semibold text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                  {result?.storyArcNote && (
                    <p className="text-xs text-stone-600 mt-1">{result.storyArcNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(frames.map(formatFrameText).join('\n\n---\n\n'), 'all')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F4F0E8] border border-stone-300 text-stone-800 hover:border-[#1E3A8A] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copiedKey === 'all' ? 'Tersalin' : 'Salin 4 Frame'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveToQueue()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Draft IG Story'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
                {/* 9:16 Live Preview with IG Sticker Safe Zone (58%-79%) */}
                <div className="mx-auto w-full max-w-[270px] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1">
                      {(Object.keys(THEME_STYLES) as SlideTheme[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setPreviewTheme(k)}
                          className={`px-2 py-0.5 border cursor-pointer ${
                            previewTheme === k
                              ? 'border-[#1E3A8A] bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                              : 'border-stone-200 bg-white text-stone-600'
                          }`}
                        >
                          {THEME_STYLES[k].name}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1 text-stone-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showStickerZone}
                        onChange={(e) => setShowStickerZone(e.target.checked)}
                        className="accent-[#1E3A8A]"
                      />
                      <span>Zona</span>
                    </label>
                  </div>

                  <div
                    className="relative w-full aspect-[9/16] border shadow-xs flex flex-col justify-between p-5 overflow-hidden select-none"
                    style={{
                      backgroundColor: themeStyle.bg,
                      color: themeStyle.text,
                      borderColor: themeStyle.border,
                    }}
                  >
                    {/* Top IG Story Header Safe Margin */}
                    <div className="space-y-1.5 z-10">
                      <div className="grid grid-cols-4 gap-1">
                        {frames.map((_, i) => (
                          <div
                            key={i}
                            className="h-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                i <= activeIdx ? themeStyle.accent : `${themeStyle.text}28`,
                            }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[9px] font-mono opacity-75">
                        <span>{targetAccount}</span>
                        <span>
                          {activeFrame.frameNumber}/4 · {activeFrame.roleLabel}
                        </span>
                      </div>
                    </div>

                    {/* Upper Content Zone (clear of 58%-79% sticker area) */}
                    <div className="my-auto pb-28 z-10 space-y-2">
                      <p className="font-serif text-lg font-bold leading-tight">
                        {activeFrame.headline}
                      </p>
                      {activeFrame.body && (
                        <p className="text-xs leading-relaxed opacity-90">{activeFrame.body}</p>
                      )}
                    </div>

                    {/* IG Sticker Safe Zone Overlay (58%-79%) */}
                    {showStickerZone && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-3 top-[58%] bottom-[21%] z-20 border border-dashed border-amber-500/90 bg-amber-500/10 flex flex-col items-center justify-center p-2 text-center"
                      >
                        <span className="text-[8px] font-mono uppercase tracking-wider text-amber-700 bg-white/90 px-1.5 py-0.5 mb-1">
                          Zona Stiker IG (58%–79%)
                        </span>
                        {activeFrame.stickerType !== 'none' && activeFrame.stickerLabel && (
                          <div className="w-full max-w-[190px] bg-white text-stone-900 border border-stone-200 px-2.5 py-2 shadow-xs">
                            <p className="text-[9px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                              {STICKER_LABELS[activeFrame.stickerType]}
                            </p>
                            <p className="text-[10px] font-medium leading-snug mt-0.5">
                              {activeFrame.stickerLabel}
                            </p>
                            {activeFrame.stickerOptions.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1 justify-center">
                                {activeFrame.stickerOptions.slice(0, 3).map((opt, idx) => (
                                  <span
                                    key={idx}
                                    className="px-1.5 py-0.5 text-[9px] bg-[#F4F0E8] border border-stone-300"
                                  >
                                    {opt}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bottom IG Reply Bar Margin */}
                    <div className="z-10 pt-2 border-t border-current/15 text-[9px] font-mono opacity-60 flex justify-between">
                      <span>9:16 STORY</span>
                      <span>Balas pesan...</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void handleDownloadFramePng(activeFrame)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {downloading
                          ? 'Merender PNG...'
                          : `Unduh Frame ${activeFrame.frameNumber} (1080×1920)`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void handleDownloadAllPng()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-stone-700 bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      <span>Unduh Semua 4 Frame PNG</span>
                    </button>
                  </div>
                </div>

                {/* Right: 4-Frame Switcher + Inline Editor */}
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {frames.map((f, idx) => (
                      <button
                        key={f.frameNumber}
                        type="button"
                        onClick={() => setActiveIdx(idx)}
                        className={`p-2.5 text-left border transition-colors cursor-pointer ${
                          activeIdx === idx
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                            : 'bg-white text-stone-800 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        <p className="text-[10px] font-mono opacity-80">Frame {f.frameNumber}</p>
                        <p className="text-xs font-semibold truncate">{f.roleLabel}</p>
                      </button>
                    ))}
                  </div>

                  <div className="p-4 bg-white border border-stone-200 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                        Edit Frame {activeFrame.frameNumber} · {activeFrame.roleLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(formatFrameText(activeFrame), `frame-${activeIdx}`)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#F4F0E8] border border-stone-300 text-stone-800 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {copiedKey === `frame-${activeIdx}` ? 'Tersalin' : 'Salin Frame'}
                        </span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                        Headline (Tampil Besar)
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={activeFrame.headline}
                        onChange={(e) => updateFrame(activeIdx, { headline: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                        Isi Singkat
                      </label>
                      <textarea
                        rows={3}
                        maxLength={220}
                        value={activeFrame.body}
                        onChange={(e) => updateFrame(activeIdx, { body: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-sm text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                        Arahan Foto / Video Vertikal 9:16
                      </label>
                      <input
                        type="text"
                        maxLength={220}
                        value={activeFrame.visualBrief}
                        onChange={(e) => updateFrame(activeIdx, { visualBrief: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-700 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                          Stiker Interaktif IG
                        </label>
                        <select
                          value={activeFrame.stickerType}
                          onChange={(e) =>
                            updateFrame(activeIdx, {
                              stickerType: e.target.value as DailyStoryStickerType,
                            })
                          }
                          className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                        >
                          {Object.entries(STICKER_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                          Teks Stiker
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          disabled={activeFrame.stickerType === 'none'}
                          value={activeFrame.stickerLabel}
                          onChange={(e) => updateFrame(activeIdx, { stickerLabel: e.target.value })}
                          placeholder="Contoh: Kalian lebih sering yang mana?"
                          className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 disabled:opacity-50 focus:outline-none focus:border-[#1E3A8A]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
