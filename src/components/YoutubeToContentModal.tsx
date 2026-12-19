import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import {
  requestYoutubeToContent,
  type NewsFormatId,
  type YoutubeGeneratedContent,
  type YoutubePerspectiveId,
  type YoutubeSplitMode,
  type YoutubeToContentResult,
} from '../services/aiService';
import type { ContentFormat, ContentItem, TargetAccount } from '../types/creator';

interface YoutubeToContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveDrafts: (
    drafts: Array<Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onOpenTeleprompter?: (draftItem: ContentItem) => void;
}

const FORMAT_OPTIONS: Array<{ id: NewsFormatId; label: string; desc: string }> = [
  { id: 'carousel', label: 'Carousel IG / LinkedIn', desc: '5–7 slide siap desain' },
  { id: 'reels_script', label: 'Script Reels / TikTok', desc: 'Siap baca di Teleprompter' },
  { id: 'feed_caption', label: 'Caption Edukasi Feed', desc: 'Narasi hangat siap posting' },
  { id: 'wa_broadcast', label: 'Ringkasan Grup WhatsApp', desc: 'Ringkas, sopan, informatif' },
  { id: 'web_article', label: 'Artikel Edukasi Web', desc: 'Siap tayang di blog/portal' },
];

const SPLIT_MODE_OPTIONS: Array<{ id: YoutubeSplitMode; label: string; desc: string }> = [
  {
    id: 'single-topic',
    label: '1 Topik Padat (Multi-Format)',
    desc: '1 intisari utama diolah ke seluruh format yang dicentang.',
  },
  {
    id: 'three-ideas',
    label: 'Pecah 1 Video → 3 Ide Konten',
    desc: 'Cocok untuk video panjang, dipecah jadi 3 sub-topik terpisah.',
  },
];

const PERSPECTIVE_OPTIONS: Array<{ id: YoutubePerspectiveId; label: string; desc: string }> = [
  {
    id: 'practitioner',
    label: 'Adaptasi & Reaksi Praktisi',
    desc: 'Rekomendasi — dikemas ulang dengan gaya akun sendiri',
  },
  {
    id: 'tutorial',
    label: 'Tutorial Step-by-Step',
    desc: 'Langkah praktis yang langsung bisa dipraktikkan',
  },
  {
    id: 'key-insights',
    label: 'Poin Kunci & Insight Utama',
    desc: '3–5 pelajaran tajam untuk konten high-save',
  },
];

function extractYoutubeIdClient(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else {
        const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/);
        candidate = match?.[1] || '';
      }
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function parseReelsSections(body: string): { hook3s: string; body30s: string; cta15s: string } {
  const hookMatch = body.match(/\[HOOK[^\]]*\]\s*([\s\S]*?)(?=\[ISI|\[BODY|\[CTA|$)/i);
  const bodyMatch = body.match(/\[(?:ISI|BODY)[^\]]*\]\s*([\s\S]*?)(?=\[CTA|$)/i);
  const ctaMatch = body.match(/\[CTA[^\]]*\]\s*([\s\S]*)$/i);
  if (hookMatch || bodyMatch || ctaMatch) {
    return {
      hook3s: (hookMatch?.[1] || '').trim().slice(0, 400),
      body30s: (bodyMatch?.[1] || body).trim().slice(0, 3000),
      cta15s: (ctaMatch?.[1] || '').trim().slice(0, 600),
    };
  }
  const paragraphs = body.split(/\n\s*\n/).filter(Boolean);
  return {
    hook3s: (paragraphs[0] || '').trim().slice(0, 400),
    body30s: (paragraphs.slice(1, -1).join('\n\n') || body).trim().slice(0, 3000),
    cta15s: (paragraphs.length > 2 ? paragraphs[paragraphs.length - 1] : '').trim().slice(0, 600),
  };
}

function mapFormatToContentFormat(fmt: NewsFormatId): ContentFormat {
  if (fmt === 'carousel') return 'Carousel';
  if (fmt === 'reels_script') return 'Reels';
  return 'Carousel';
}

export function YoutubeToContentModal({
  isOpen,
  onClose,
  onSaveDrafts,
  onOpenTeleprompter,
}: YoutubeToContentModalProps) {
  const [targetAccount, setTargetAccount] = useState<TargetAccount>('@lalumahendra');
  const [url, setUrl] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [showFallback, setShowFallback] = useState(false);
  const [fallbackTranscript, setFallbackTranscript] = useState('');
  const [splitMode, setSplitMode] = useState<YoutubeSplitMode>('single-topic');
  const [formats, setFormats] = useState<NewsFormatId[]>([
    'carousel',
    'reels_script',
    'feed_caption',
  ]);
  const [perspective, setPerspective] = useState<YoutubePerspectiveId>('practitioner');
  const [includeAttribution, setIncludeAttribution] = useState(true);
  const [customAngle, setCustomAngle] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archivedDone, setArchivedDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const [result, setResult] = useState<YoutubeToContentResult | null>(null);
  const [editedContents, setEditedContents] = useState<YoutubeGeneratedContent[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);

  const previewVideoId = useMemo(() => extractYoutubeIdClient(url), [url]);

  if (!isOpen) return null;

  const toggleFormat = (fmt: NewsFormatId) => {
    setFormats((prev) =>
      prev.includes(fmt) ? (prev.length > 1 ? prev.filter((f) => f !== fmt) : prev) : [...prev, fmt]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFallback = fallbackTranscript.trim();
    if (!previewVideoId && cleanFallback.length < 250) {
      setShowFallback(true);
      setError(
        'Masukkan link YouTube yang valid (watch?v=..., youtu.be/..., atau shorts/...) atau tempel minimal 250 karakter transkrip cadangan.'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setSavedNotice(null);
    setArchivedDone(false);

    try {
      const res = await requestYoutubeToContent({
        targetAccount,
        url: url.trim(),
        startTime: startTime.trim() || undefined,
        endTime: endTime.trim() || undefined,
        fallbackTranscript: cleanFallback || undefined,
        splitMode,
        formats,
        perspective,
        includeAttribution,
        customAngle: customAngle.trim() || undefined,
      });
      setResult(res);
      setEditedContents(res.generatedContents);
      setSelectedIndices(res.generatedContents.map((_, idx) => idx));
    } catch (err) {
      const typedErr = err as Error & { code?: string };
      if (typedErr.code === 'NEED_FALLBACK_TRANSCRIPT') {
        setShowFallback(true);
      }
      setError(typedErr.message || 'Gagal mengolah video YouTube menjadi konten.');
    } finally {
      setLoading(false);
    }
  };

  const updateCard = (idx: number, patch: Partial<YoutubeGeneratedContent>) => {
    setEditedContents((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const toggleSelect = (idx: number) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleCopyCard = (item: YoutubeGeneratedContent, idx: number) => {
    const text = [item.title, '', item.body, '', item.hashtags.join(' ')].filter(Boolean).join('\n');
    void navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    window.setTimeout(() => setCopiedIdx(null), 1800);
  };

  const buildDraftPayload = (
    item: YoutubeGeneratedContent
  ): Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => {
    const sourceLabel = [
      result?.sourceChannelName ? `YouTube: ${result.sourceChannelName}` : 'YouTube',
      result?.timeRangeLabel ? `(${result.timeRangeLabel})` : '',
      result?.sourceUrl || url.trim(),
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 240);

    const insightText = [
      item.ideaGroupLabel ? `[${item.ideaGroupLabel}] ` : '',
      result?.videoSummary || '',
      result?.keyTakeaways?.length
        ? `\nPoin kunci:\n${result.keyTakeaways.map((f) => `• ${f}`).join('\n')}`
        : '',
    ]
      .join('')
      .trim()
      .slice(0, 1000);

    const isReels = item.format === 'reels_script';
    const isCarousel = item.format === 'carousel';
    const isWebArticle = item.format === 'web_article';
    const reelsParts = isReels ? parseReelsSections(item.body) : { hook3s: '', body30s: '', cta15s: '' };

    return {
      title: item.title.slice(0, 160) || 'Draft dari YouTube',
      pillar: perspective === 'tutorial' ? 'pilar-3' : 'pilar-1',
      targetAccount,
      format: mapFormatToContentFormat(item.format),
      stage: isReels || isCarousel ? 'script' : 'research',
      researchSource: sourceLabel,
      audienceTier: 'lapis-2',
      viralTrigger: isReels ? 'Watch Time' : isCarousel ? 'Saves' : 'DM Shares',
      researchInsight: insightText,
      hook3s: isReels ? reelsParts.hook3s : '',
      body30s: isReels ? reelsParts.body30s : isWebArticle || isCarousel ? '' : item.body.slice(0, 3000),
      cta15s: isReels ? reelsParts.cta15s : item.visualCue.slice(0, 600),
      carouselOutline: isCarousel ? item.body.slice(0, 2500) : '',
      seoCaption: !isReels && !isCarousel && !isWebArticle ? item.body.slice(0, 2200) : '',
      hashtags: item.hashtags.slice(0, 5).join(' ').slice(0, 200),
      driveAssetUrl: '',
      scheduledDate: '',
      publishedUrl: '',
      igPublishStatus: 'draft',
      tiktokPublishStatus: 'manual',
      sourcePortfolioRef: '',
      seoArticle: isWebArticle ? item.body.slice(0, 20000) : '',
      facebookPost: item.format === 'feed_caption' ? item.body.slice(0, 6000) : '',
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
      creatorMinutes: 25,
    };
  };

  const handleSaveSelected = async () => {
    const picked = selectedIndices
      .map((idx) => editedContents[idx])
      .filter((c): c is YoutubeGeneratedContent => Boolean(c));
    if (picked.length === 0) return;

    setSaving(true);
    setError(null);
    try {
      await onSaveDrafts(picked.map(buildDraftPayload));
      setSavedNotice(
        `${picked.length} draft berhasil dimasukkan ke Papan Produksi (tanpa jadwal otomatis).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan draft YouTube.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveVideo = async () => {
    if (!result) return;
    setArchiving(true);
    setError(null);
    try {
      await onSaveDrafts([
        {
          title: `Arsip YouTube: ${result.sourceTitle}`.slice(0, 160),
          pillar: 'pilar-3',
          targetAccount,
          format: 'Carousel',
          stage: 'research',
          researchSource: [
            `YouTube: ${result.sourceChannelName}`,
            result.timeRangeLabel ? `(${result.timeRangeLabel})` : '',
            result.sourceUrl || url.trim(),
          ]
            .filter(Boolean)
            .join(' · ')
            .slice(0, 240),
          audienceTier: 'lapis-2',
          viralTrigger: 'Saves',
          researchInsight: [
            result.knowledgeDocDraft || result.videoSummary,
            result.keyTakeaways.length
              ? `\nPoin kunci:\n${result.keyTakeaways.map((f) => `• ${f}`).join('\n')}`
              : '',
          ]
            .join('')
            .trim()
            .slice(0, 1000),
          hook3s: '',
          body30s: '',
          cta15s: '',
          carouselOutline: '',
          seoCaption: '',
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
          creatorMinutes: 5,
        },
      ]);
      setArchivedDone(true);
      setSavedNotice('Ringkasan video & tautan sumber berhasil diarsipkan ke Research & Ide.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengarsipkan ringkasan video.');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/55 p-0 sm:p-4 backdrop-blur-[1px]">
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-4xl bg-[#FBF9F5] sm:border border-stone-300 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-white border-b border-stone-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
              <Youtube className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
              <span>Produksi Cepat AI · 4-Lapis Hemat Token</span>
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900 truncate">
              Buat dari YouTube
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Buat dari YouTube"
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

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  Link URL Video YouTube
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... atau youtu.be/..."
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {/* Live Video ID & Thumbnail Preview */}
            {previewVideoId && (
              <div className="p-3 bg-white border border-stone-200 flex items-center gap-3">
                <img
                  src={`https://i.ytimg.com/vi/${previewVideoId}/hqdefault.jpg`}
                  alt={`Thumbnail video ${previewVideoId}`}
                  className="w-24 h-14 object-cover bg-stone-100 shrink-0 border border-stone-200"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900">
                    Link YouTube terdeteksi
                  </p>
                  <p className="text-[11px] font-mono text-[#1E3A8A] truncate">
                    ID: {previewVideoId}
                  </p>
                </div>
              </div>
            )}

            {/* Optional Time Range */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-white border border-stone-200">
              <div className="sm:col-span-2 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
                <span>Rentang Waktu Video (Opsional — untuk membedah segmen spesifik)</span>
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 mb-1">
                  Waktu Mulai (MM:SS atau HH:MM:SS)
                </label>
                <input
                  type="text"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  placeholder="Contoh: 04:00"
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs font-mono text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 mb-1">
                  Waktu Selesai (MM:SS atau HH:MM:SS)
                </label>
                <input
                  type="text"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  placeholder="Contoh: 10:30"
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs font-mono text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {/* Fallback Transcript Toggle */}
            <div className="border border-stone-200 bg-white">
              <button
                type="button"
                onClick={() => setShowFallback((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <span>
                  Transkrip / Catatan Video Cadangan (Opsional — otomatis dipakai jika video private / tanpa subtitle)
                </span>
                {showFallback ? (
                  <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                )}
              </button>
              {showFallback && (
                <div className="p-3.5 pt-0 border-t border-stone-100">
                  <textarea
                    rows={5}
                    maxLength={16000}
                    value={fallbackTranscript}
                    onChange={(e) => setFallbackTranscript(e.target.value)}
                    placeholder="Tempel transkrip atau poin catatan video di sini (minimal 250 karakter agar langsung diprioritaskan)..."
                    className="w-full mt-3 px-3 py-2.5 bg-[#FBF9F5] border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              )}
            </div>

            {/* Split Mode */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                Strategi Pemecahan Materi
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SPLIT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSplitMode(opt.id)}
                    className={`p-3 text-left border transition-colors cursor-pointer ${
                      splitMode === opt.id
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-stone-800 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{opt.label}</span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        splitMode === opt.id ? 'text-white/85' : 'text-stone-500'
                      }`}
                    >
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-format checkboxes */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                Pilih Format Output (Bisa Lebih dari 1)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((opt) => {
                  const checked = formats.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-start gap-2.5 p-3 border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#1E3A8A]/5 border-[#1E3A8A]'
                          : 'bg-white border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFormat(opt.id)}
                        className="mt-0.5 h-4 w-4 accent-[#1E3A8A]"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-stone-900">
                          {opt.label}
                        </span>
                        <span className="block text-[11px] text-stone-500">{opt.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Perspective selector */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                Sudut Pandang Pengolahan
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PERSPECTIVE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPerspective(opt.id)}
                    className={`p-3 text-left border transition-colors cursor-pointer ${
                      perspective === opt.id
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-stone-800 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{opt.label}</span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        perspective === opt.id ? 'text-white/85' : 'text-stone-500'
                      }`}
                    >
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <label className="flex items-center gap-2.5 text-xs text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAttribution}
                  onChange={(e) => setIncludeAttribution(e.target.checked)}
                  className="h-4 w-4 accent-[#1E3A8A]"
                />
                <span>Cantumkan atribusi channel sumber di dalam konten</span>
              </label>

              <input
                type="text"
                maxLength={240}
                value={customAngle}
                onChange={(e) => setCustomAngle(e.target.value)}
                placeholder="Angle khusus (opsional)..."
                className="w-full px-3 py-2 bg-white border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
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
                <span>
                  {loading ? 'Membaca Video & Meracik Konten...' : 'Olah Video Jadi Konten'}
                </span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {error}
            </div>
          )}

          {savedNotice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Result Panel */}
          {result && (
            <div className="space-y-5 pt-4 border-t border-stone-200">
              {/* Video Verification Summary */}
              <div className="p-4 bg-[#F4F0E8] border border-stone-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {result.thumbnailUrl && (
                      <img
                        src={result.thumbnailUrl}
                        alt={result.sourceTitle}
                        className="hidden sm:block w-24 h-16 object-cover border border-stone-300 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono text-[#1E3A8A]">
                        {result.extractionLabel} · {result.sourceChannelName}
                        {result.timeRangeLabel ? ` · Segmen ${result.timeRangeLabel}` : ''}
                      </p>
                      <h3 className="font-serif text-lg font-semibold text-stone-900 leading-snug">
                        {result.sourceTitle}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={archiving || archivedDone}
                    onClick={() => void handleArchiveVideo()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:border-[#1E3A8A] disabled:opacity-60 cursor-pointer shrink-0 self-start"
                  >
                    {archivedDone ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {archivedDone
                        ? 'Tersimpan di Research & Ide'
                        : archiving
                          ? 'Mengarsipkan...'
                          : 'Arsipkan ke Research & Ide'}
                    </span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                  {result.videoSummary}
                </p>

                {result.keyTakeaways.length > 0 && (
                  <ul className="space-y-1 text-xs text-stone-700">
                    {result.keyTakeaways.map((point, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="font-mono text-[#1E3A8A] shrink-0">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {result.sources.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {result.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-white border border-stone-200 text-[#1E3A8A] hover:border-[#1E3A8A]"
                      >
                        <span className="truncate max-w-[240px]">{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Generated Cards */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                    Hasil Konten Siap Edit ({selectedIndices.length}/{editedContents.length} dipilih)
                  </p>
                  <button
                    type="button"
                    disabled={saving || selectedIndices.length === 0}
                    onClick={() => void handleSaveSelected()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {saving
                        ? 'Menyimpan Draft...'
                        : `Masukkan Terpilih ke Antrean (${selectedIndices.length})`}
                    </span>
                  </button>
                </div>

                {editedContents.map((card, idx) => {
                  const selected = selectedIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      className={`p-4 bg-white border space-y-3 transition-colors ${
                        selected ? 'border-[#1E3A8A]' : 'border-stone-200 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer flex-wrap">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleSelect(idx)}
                            className="h-4 w-4 accent-[#1E3A8A]"
                          />
                          {card.ideaGroupLabel && (
                            <span className="text-[11px] font-mono px-1.5 py-0.5 bg-[#F4F0E8] border border-stone-200 text-stone-700">
                              {card.ideaGroupLabel}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-[#1E3A8A]">
                            {card.channel}
                          </span>
                          <span className="text-[11px] font-mono text-stone-500">
                            · {card.contentType} · {card.mediaType}
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          {card.format === 'reels_script' && onOpenTeleprompter && (
                            <button
                              type="button"
                              onClick={() => {
                                const payload = buildDraftPayload(card);
                                onOpenTeleprompter({
                                  ...payload,
                                  id: `yt-draft-${Date.now()}-${idx}`,
                                  ownerId: 'draft',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                            >
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>Buka di Teleprompter</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyCard(card, idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#F4F0E8] border border-stone-300 text-stone-800 hover:bg-stone-200/70 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>{copiedIdx === idx ? 'Tersalin' : 'Salin Teks'}</span>
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        maxLength={160}
                        value={card.title}
                        onChange={(e) => updateCard(idx, { title: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-200 text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                      />

                      <textarea
                        rows={card.format === 'carousel' ? 3 : 5}
                        value={card.body}
                        onChange={(e) => updateCard(idx, { body: e.target.value })}
                        className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-200 text-xs sm:text-sm text-stone-800 leading-relaxed focus:outline-none focus:border-[#1E3A8A]"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                        <span>{card.visualCue}</span>
                        {card.hashtags.length > 0 && (
                          <span className="font-mono text-[#1E3A8A]">{card.hashtags.join(' ')}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
