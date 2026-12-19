import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  requestAngleReframe,
  requestCredibleBenchmarks,
  requestFacebookPost,
  requestPostDiagnosis,
  requestRehooks,
  requestScriptPack,
  requestSeoArticle,
  type AiDiagnosisResult,
  type BenchmarkPoint,
  type BenchmarkResult,
  type FacebookPostResult,
  type FacebookPostStyle,
  type ReframedAngle,
  type RehookResult,
  type SeoArticleResult,
} from '../services/aiService';
import { CarouselStudioPreview } from './CarouselStudioPreview';
import { PhotoPromptDirector } from './PhotoPromptDirector';
import {
  AUDIENCE_LABELS,
  PILLAR_META,
  STAGE_META,
  evaluatePostPerformance,
  type AudienceTier,
  type ContentFormat,
  type ContentItem,
  type ContentStage,
  type PillarId,
  type PublishStatus,
  type TargetAccount,
  type ViralTrigger,
} from '../types/creator';

interface ContentStudioDrawerProps {
  item: ContentItem | null;
  isOpen: boolean;
  initialTab?: 'research' | 'script' | 'article' | 'metrics';
  canDelete?: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
  onCreateFollowUp: (
    seed: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onOpenTeleprompter?: (draftItem: ContentItem) => void;
  onConvertToThreads?: (item: ContentItem) => void;
}

const EMPTY_FORM: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
  title: '',
  pillar: 'pilar-1',
  targetAccount: '@lalumahendra',
  format: 'Reels',
  stage: 'research',
  researchSource: '',
  audienceTier: 'lapis-2',
  viralTrigger: 'DM Shares',
  researchInsight: '',
  hook3s: '',
  body30s: '',
  cta15s: '',
  carouselOutline: '',
  seoCaption: '',
  hashtags: '',
  driveAssetUrl: '',
  scheduledDate: '',
  publishedUrl: '',
  igPublishStatus: 'manual',
  tiktokPublishStatus: 'manual',
  sourcePortfolioRef: '',
  visualPrompt: '',
  seoArticle: '',
  facebookPost: '',
  threadsPosts: [],
  threadsTopic: '',
  threadsNotes: '',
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
  creatorMinutes: 30,
};

export function ContentStudioDrawer({
  item,
  isOpen,
  initialTab = 'research',
  canDelete = true,
  onClose,
  onSave,
  onDelete,
  onCreateFollowUp,
  onOpenTeleprompter,
  onConvertToThreads,
}: ContentStudioDrawerProps) {
  const [activeTab, setActiveTab] = useState<'research' | 'script' | 'article' | 'metrics'>(
    initialTab
  );
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [reframeOptions, setReframeOptions] = useState<ReframedAngle[]>([]);
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkResult | null>(null);
  const [insertedBenchmarks, setInsertedBenchmarks] = useState<number[]>([]);
  const [aiDiagnosis, setAiDiagnosis] = useState<AiDiagnosisResult | null>(null);
  const [rehookResult, setRehookResult] = useState<RehookResult | null>(null);
  const [reframeAuthoritySeo, setReframeAuthoritySeo] = useState<boolean>(true);
  const [customSeoDirection, setCustomSeoDirection] = useState<string>('');
  const [seoArticleMeta, setSeoArticleMeta] = useState<SeoArticleResult | null>(null);
  const [fbPostStyle, setFbPostStyle] = useState<FacebookPostStyle>('dahlan-story');
  const [fbArticleUrl, setFbArticleUrl] = useState<string>('');
  const [fbResultMeta, setFbResultMeta] = useState<FacebookPostResult | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isFullWidth, setIsFullWidth] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<
    'idle' | 'pending' | 'saving' | 'saved' | 'error'
  >('idle');

  const hydratedSessionRef = useRef<string>('closed');
  const lastSavedSnapshotRef = useRef<string>('');
  const autoSaveTimerRef = useRef<number | null>(null);
  const formRef = useRef(form);
  formRef.current = form;
  const itemIdRef = useRef(item?.id);
  itemIdRef.current = item?.id;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    const nextSessionKey = isOpen ? item?.id || 'new' : 'closed';
    if (!isOpen) {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      hydratedSessionRef.current = 'closed';
      return;
    }

    if (hydratedSessionRef.current === nextSessionKey) {
      return;
    }
    hydratedSessionRef.current = nextSessionKey;

    setActiveTab(initialTab);
    setAiError(null);
    setReframeOptions([]);
    setBenchmarkResult(null);
    setInsertedBenchmarks([]);
    setAiDiagnosis(null);
    setRehookResult(null);
    setSeoArticleMeta(null);
    setFbResultMeta(null);
    setCustomSeoDirection('');
    setFbArticleUrl('');
    setConfirmDelete(false);
    setAutoSaveStatus('idle');

    if (item) {
      const { id: _id, ownerId: _ownerId, createdAt: _c, updatedAt: _u, ...rest } = item;
      const hydrated = {
        ...EMPTY_FORM,
        ...rest,
        visualPrompt: rest.visualPrompt || '',
        seoArticle: rest.seoArticle || '',
        facebookPost: rest.facebookPost || '',
        threadsPosts: Array.isArray(rest.threadsPosts) ? rest.threadsPosts : [],
        threadsTopic: rest.threadsTopic || '',
        threadsNotes: rest.threadsNotes || '',
      };
      setForm(hydrated);
      lastSavedSnapshotRef.current = JSON.stringify(hydrated);
    } else {
      setForm(EMPTY_FORM);
      lastSavedSnapshotRef.current = JSON.stringify(EMPTY_FORM);
    }
  }, [item, isOpen, initialTab]);

  // Debounced Firestore auto-save (>= 1.2s) for existing saved items
  useEffect(() => {
    if (!isOpen || !item?.id || !form.title.trim()) return;

    const serialized = JSON.stringify(form);
    if (serialized === lastSavedSnapshotRef.current) {
      return;
    }

    setAutoSaveStatus((prev) => (prev === 'saving' ? prev : 'pending'));

    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    const targetItemId = item.id;
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      const latestForm = formRef.current;
      const latestSnapshot = JSON.stringify(latestForm);
      if (
        !latestForm.title.trim() ||
        latestSnapshot === lastSavedSnapshotRef.current ||
        itemIdRef.current !== targetItemId
      ) {
        return;
      }

      setAutoSaveStatus('saving');
      void onSaveRef
        .current(latestForm, targetItemId)
        .then(() => {
          if (itemIdRef.current === targetItemId) {
            lastSavedSnapshotRef.current = latestSnapshot;
            setAutoSaveStatus('saved');
          }
        })
        .catch(() => {
          if (itemIdRef.current === targetItemId) {
            setAutoSaveStatus('error');
          }
        });
    }, 1200);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [form, isOpen, item?.id]);

  const handleCloseDrawer = useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const targetId = itemIdRef.current;
    const latestForm = formRef.current;
    const latestSnapshot = JSON.stringify(latestForm);
    if (
      targetId &&
      latestForm.title.trim() &&
      latestSnapshot !== lastSavedSnapshotRef.current
    ) {
      lastSavedSnapshotRef.current = latestSnapshot;
      void onSaveRef.current(latestForm, targetId).catch(() => {
        // non-blocking flush on close
      });
    }
    onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const hashtagCount = form.hashtags
    .trim()
    .split(/\s+/)
    .filter((t) => t.startsWith('#')).length;

  const evalMetrics = evaluatePostPerformance({
    ...form,
    id: item?.id || 'draft',
    ownerId: item?.ownerId || 'draft',
  });

  const handleCopy = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedLabel(label);
    window.setTimeout(() => setCopiedLabel(null), 2000);
  };

  const handleSaveClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    const serialized = JSON.stringify(form);
    if (item?.id && serialized === lastSavedSnapshotRef.current) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await onSave(form, item?.id);
      lastSavedSnapshotRef.current = serialized;
      setAutoSaveStatus('saved');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleAiReframe = async () => {
    if (!form.title.trim() && !form.researchInsight.trim()) {
      setAiError('Isi Judul/Topik Mentah atau Insight Riset terlebih dahulu.');
      return;
    }
    setAiError(null);
    setAiLoading('reframe');
    try {
      const res = await requestAngleReframe({
        rawTopic: form.title || form.researchInsight,
        pillar: PILLAR_META[form.pillar].label,
        researchSource: form.researchSource,
      });
      setReframeOptions(res.angles || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menjalankan AI Reframer.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleAiFindBenchmarks = async () => {
    if (!form.title.trim() && !form.researchInsight.trim() && !form.researchSource.trim()) {
      setAiError('Isi Judul Konten atau Insight Riset terlebih dahulu untuk mencari data pembanding.');
      return;
    }
    setAiError(null);
    setAiLoading('benchmarks');
    try {
      const sourceUrlMatch = form.researchSource.match(/https?:\/\/[^\s)]+/i)?.[0];
      const res = await requestCredibleBenchmarks({
        topic: form.title || form.researchInsight,
        pillar: PILLAR_META[form.pillar].label,
        summary: form.researchInsight || form.researchSource || form.title,
        sourceUrl: sourceUrlMatch,
      });
      setBenchmarkResult(res);
      setInsertedBenchmarks([]);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Gagal mencari data pembanding kredibel.'
      );
    } finally {
      setAiLoading(null);
    }
  };

  const handleInsertBenchmark = (point: BenchmarkPoint, index: number) => {
    const citationLabel = `${point.sourceName}${point.year ? ` ${point.year}` : ''}`;
    const snippet = `• [${citationLabel}] ${point.finding}`;

    setForm((prev) => {
      const trimmedInsight = prev.researchInsight.trim();
      const nextInsight = trimmedInsight
        ? trimmedInsight.includes(point.finding)
          ? trimmedInsight
          : `${trimmedInsight}\n${snippet}`
        : snippet;

      const trimmedSource = prev.researchSource.trim();
      let nextSource = trimmedSource;
      if (!trimmedSource) {
        nextSource = citationLabel;
      } else if (
        point.sourceName &&
        !trimmedSource.toLowerCase().includes(point.sourceName.toLowerCase()) &&
        trimmedSource.length + citationLabel.length + 3 <= 240
      ) {
        nextSource = `${trimmedSource} · ${citationLabel}`;
      }

      return {
        ...prev,
        researchInsight: nextInsight.slice(0, 1000),
        researchSource: nextSource.slice(0, 240),
      };
    });

    setInsertedBenchmarks((prev) => (prev.includes(index) ? prev : [...prev, index]));
  };

  const handleAiGenerateScript = async () => {
    if (!form.title.trim()) {
      setAiError('Isi Judul Konten di tab Riset terlebih dahulu.');
      return;
    }
    setAiError(null);
    setAiLoading('script');
    try {
      const pack = await requestScriptPack({
        title: form.title,
        pillar: PILLAR_META[form.pillar].label,
        targetAccount: form.targetAccount,
        format: form.format,
        researchSource: form.researchSource || 'Observasi lapangan & studio',
        researchInsight: form.researchInsight || form.title,
        audienceTier: AUDIENCE_LABELS[form.audienceTier],
        viralTrigger: form.viralTrigger,
      });
      setForm((prev) => ({
        ...prev,
        hook3s: pack.hook3s || prev.hook3s,
        body30s: pack.body30s || prev.body30s,
        cta15s: pack.cta15s || prev.cta15s,
        carouselOutline: pack.carouselOutline || prev.carouselOutline,
        seoCaption: pack.seoCaption || prev.seoCaption,
        hashtags: pack.hashtags || prev.hashtags,
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menyusun skrip AI.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleAiDiagnose = async () => {
    setAiError(null);
    setAiLoading('diagnose');
    try {
      const result = await requestPostDiagnosis({
        title: form.title,
        pillar: PILLAR_META[form.pillar].label,
        views: form.views,
        reach: form.reach,
        nonFollowerPct: form.nonFollowerPct,
        holdRate3s: form.holdRate3s,
        avgWatchPct: form.avgWatchPct,
        shares: form.shares,
        saves: form.saves,
        profileVisits: form.profileVisits,
        newFollows: form.newFollows,
      });
      setAiDiagnosis(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menganalisis performa.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleAiGenerateRehooks = async () => {
    if (!form.title.trim()) {
      setAiError('Isi Judul Konten terlebih dahulu untuk membuat variasi re-hook.');
      return;
    }
    setAiError(null);
    setAiLoading('rehook');
    try {
      const result = await requestRehooks({
        title: form.title,
        pillar: PILLAR_META[form.pillar].label,
        currentHook: form.hook3s,
        diagnosis: aiDiagnosis?.diagnosis || evalMetrics.recommendation,
        holdRate3s: form.holdRate3s,
        views: form.views,
        shares: form.shares,
      });
      setRehookResult(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal membuat variasi re-hook.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleAiGenerateSeoArticle = async () => {
    if (!form.title.trim() && !form.researchInsight.trim() && !form.body30s.trim()) {
      setAiError(
        'Isi minimal Judul Konten, Insight Riset, atau Skrip terlebih dahulu sebelum membuat Artikel SEO.'
      );
      return;
    }
    setAiError(null);
    setAiLoading('seo-article');
    try {
      const res = await requestSeoArticle({
        title: form.title,
        pillar: PILLAR_META[form.pillar].label,
        targetAccount: form.targetAccount,
        researchSource: form.researchSource,
        researchInsight: form.researchInsight,
        hook3s: form.hook3s,
        body30s: form.body30s,
        cta15s: form.cta15s,
        carouselOutline: form.carouselOutline,
        seoCaption: form.seoCaption,
        hashtags: form.hashtags,
        reframeAuthority: reframeAuthoritySeo,
        customDirection: customSeoDirection,
      });
      setSeoArticleMeta(res);
      setForm((prev) => ({
        ...prev,
        seoArticle: res.articleMarkdown.slice(0, 20000),
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal mengonversi konten ke Artikel SEO.');
    } finally {
      setAiLoading(null);
    }
  };

  const handleAiGenerateFacebookPost = async () => {
    const sourceArticle = (form.seoArticle || '').trim();
    if (sourceArticle.length < 60) {
      setAiError(
        'Generate atau isi Artikel SEO terlebih dahulu agar bisa dikonversi menjadi Postingan Facebook.'
      );
      return;
    }
    setAiError(null);
    setAiLoading('facebook-post');
    try {
      const res = await requestFacebookPost({
        title: form.title,
        seoArticle: sourceArticle,
        targetAccount: form.targetAccount,
        pillar: PILLAR_META[form.pillar].label,
        reframeAuthority: reframeAuthoritySeo,
        postStyle: fbPostStyle,
        articleUrl: fbArticleUrl.trim() || undefined,
      });
      setFbResultMeta(res);
      setForm((prev) => ({
        ...prev,
        facebookPost: res.postText.slice(0, 6000),
      }));
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Gagal mengonversi Artikel SEO ke Postingan Facebook.'
      );
    } finally {
      setAiLoading(null);
    }
  };

  const stripMarkdownToPlainText = (md: string): string =>
    md
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/^\s*[-*]\s+/gm, '• ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const markdownToSimpleHtml = (md: string): string => {
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inlineFormat = (s: string) =>
      escapeHtml(s)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    const lines = md.split(/\r?\n/);
    const out: string[] = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }
      if (line.startsWith('### ')) {
        closeList();
        out.push(`<h3>${inlineFormat(line.slice(4))}</h3>`);
      } else if (line.startsWith('## ')) {
        closeList();
        out.push(`<h2>${inlineFormat(line.slice(3))}</h2>`);
      } else if (line.startsWith('# ')) {
        closeList();
        out.push(`<h1>${inlineFormat(line.slice(2))}</h1>`);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push(`  <li>${inlineFormat(line.replace(/^[-*•]\s+/, ''))}</li>`);
      } else {
        closeList();
        out.push(`<p>${inlineFormat(line)}</p>`);
      }
    }
    closeList();
    return out.join('\n');
  };

  const applyAlternativeFbHook = (hookText: string) => {
    const current = (form.facebookPost || '').trim();
    if (!current) {
      setForm((prev) => ({ ...prev, facebookPost: hookText }));
      return;
    }
    const paragraphs = current.split(/\n\s*\n/);
    const rest = paragraphs.slice(1).join('\n\n');
    const nextPost = rest ? `${hookText.trim()}\n\n${rest}` : hookText.trim();
    setForm((prev) => ({ ...prev, facebookPost: nextPost.slice(0, 6000) }));
  };

  const countWords = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-900/45 backdrop-blur-[1px]">
      <div
        className={`w-full bg-[#FBF9F5] h-full flex flex-col transition-all duration-200 ${
          isFullWidth
            ? 'max-w-full'
            : 'sm:max-w-[94vw] xl:max-w-[1220px] sm:border-l border-stone-200'
        }`}
      >
        {/* Drawer Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-stone-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs uppercase tracking-wider text-stone-500 truncate">
              {item ? 'Studio Konten Kreator' : 'Buat Konten Riset Baru'}
              {item?.lastEditedBy ? ` · Terakhir diubah: ${item.lastEditedBy}` : ''}
            </p>
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-stone-900 truncate">
              {form.title || 'Topik Konten Baru'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {item?.id && autoSaveStatus !== 'idle' && (
              <span
                className={`hidden md:inline-flex items-center px-2.5 py-1 text-[11px] font-mono border ${
                  autoSaveStatus === 'saving'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : autoSaveStatus === 'error'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : autoSaveStatus === 'pending'
                        ? 'bg-stone-50 text-stone-600 border-stone-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {autoSaveStatus === 'saving'
                  ? 'Menyimpan otomatis...'
                  : autoSaveStatus === 'error'
                    ? 'Gagal auto-simpan'
                    : autoSaveStatus === 'pending'
                      ? 'Perubahan belum tersimpan...'
                      : 'Tersimpan ke semua menu ✓'}
              </span>
            )}
            {item && form.format !== 'Threads' && onConvertToThreads && (
              <button
                type="button"
                onClick={() => onConvertToThreads(item)}
                title="Jadikan utas storytelling di Threads Studio"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] transition-colors cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buat Utas Threads</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsFullWidth((prev) => !prev)}
              title={isFullWidth ? 'Kembalikan ukuran lebar standar' : 'Perluas ke Layar Penuh'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-[#F4F0E8] border border-stone-200 hover:border-stone-400 transition-colors cursor-pointer"
            >
              {isFullWidth ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Standar</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Layar Penuh</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="Tutup studio konten"
              className="p-2.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Drawer Tab Selector */}
        <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-stone-200 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'research', label: '1. Research Gate & Angle' },
              { id: 'script', label: '2. Skrip 3-30-15 & 1-to-Many' },
              { id: 'article', label: '3. Artikel SEO & Facebook' },
              { id: 'metrics', label: '4. Analisis Metrik & Iterasi' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 sm:py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#1E3A8A] text-white'
                  : 'bg-[#F4F0E8] text-stone-700 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSaveClick} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 pb-safe">
          {aiError && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-800">
              {aiError}
            </div>
          )}

          {activeTab === 'research' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  Judul / Topik Konten *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Contoh: Kenapa Foto Produk Skincare Ini Gagal Menarik Pembeli"
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Pilar Strategi (60-30-10)
                  </label>
                  <select
                    value={form.pillar}
                    onChange={(e) => setForm({ ...form, pillar: e.target.value as PillarId })}
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {Object.entries(PILLAR_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label} ({meta.targetPct}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Tahap Pipeline Kreator
                  </label>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm({ ...form, stage: e.target.value as ContentStage })}
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {STAGE_META.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Akun Target &amp; Collab
                  </label>
                  <select
                    value={form.targetAccount}
                    onChange={(e) =>
                      setForm({ ...form, targetAccount: e.target.value as TargetAccount })
                    }
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="@lalumahendra">@lalumahendra</option>
                    <option value="Collab @lalumahendra x @obeephotography">
                      Collab @lalumahendra × @obeephotography
                    </option>
                    <option value="Collab @lalumahendra x @obeecreatives">
                      Collab @lalumahendra × @obeecreatives
                    </option>
                    <option value="@obeephotography">@obeephotography</option>
                    <option value="@obeecreatives">@obeecreatives</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Format Utama
                  </label>
                  <select
                    value={form.format}
                    onChange={(e) =>
                      setForm({ ...form, format: e.target.value as ContentFormat })
                    }
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="Reels">Reels</option>
                    <option value="Collab Reels">Collab Reels</option>
                    <option value="Carousel">Carousel</option>
                    <option value="TikTok">TikTok</option>
                    <option value="IG Story">IG Story</option>
                    <option value="Threads">Threads</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Segmen Audiens
                  </label>
                  <select
                    value={form.audienceTier}
                    onChange={(e) =>
                      setForm({ ...form, audienceTier: e.target.value as AudienceTier })
                    }
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {Object.entries(AUDIENCE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Target Pemicu Algoritma
                  </label>
                  <select
                    value={form.viralTrigger}
                    onChange={(e) =>
                      setForm({ ...form, viralTrigger: e.target.value as ViralTrigger })
                    }
                    className="w-full px-3 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="DM Shares">DM Shares (Kirim ke Teman/Tim)</option>
                    <option value="Watch Time">Watch Time &amp; Loop</option>
                    <option value="Saves">Saves (Referensi Praktis)</option>
                    <option value="Discussion">Discussion (Comment Velocity)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  Sumber Riset / Bukti Lapangan
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.researchSource}
                  onChange={(e) => setForm({ ...form, researchSource: e.target.value })}
                  placeholder="Misal: Pertanyaan UMKM di MJC, Proyek Kemasan KTH, atau Showcase @obeephotography"
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                    Insight Riset &amp; Masalah Utama yang Dipecahkan
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-stone-400">
                    {form.researchInsight.length}/1000
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={form.researchInsight}
                  onChange={(e) => setForm({ ...form, researchInsight: e.target.value })}
                  placeholder="Kenapa topik ini penting, kesalahan umum apa yang terjadi di lapangan, dan apa sudut pandang Creative Director Anda?"
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              {/* Search-Grounded Comparative Analytics */}
              <div className="p-4 bg-white border border-stone-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      Komparasi Data Analitik Kredibel (Google Search)
                    </p>
                    <p className="text-xs text-stone-600">
                      Tarik 2–3 statistik pembanding terverifikasi agar opini konten ditopang data nyata, bukan sekadar asumsi.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiFindBenchmarks()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'benchmarks'
                        ? 'Mencari Data Kredibel...'
                        : 'Cari Data Pembanding'}
                    </span>
                  </button>
                </div>

                {benchmarkResult && (
                  <div className="space-y-3 pt-3 border-t border-stone-200">
                    {benchmarkResult.searchFocus && (
                      <p className="text-xs text-stone-600">
                        <span className="font-semibold text-stone-800">Fokus komparasi:</span>{' '}
                        {benchmarkResult.searchFocus}
                      </p>
                    )}

                    {benchmarkResult.benchmarks.length > 0 ? (
                      <div className="space-y-2.5">
                        {benchmarkResult.benchmarks.map((bm, idx) => {
                          const isInserted = insertedBenchmarks.includes(idx);
                          return (
                            <div
                              key={idx}
                              className="p-3 bg-[#FBF9F5] border border-stone-200 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <span className="text-xs font-semibold text-[#1E3A8A]">
                                    {bm.metricLabel}
                                  </span>
                                  <span className="text-[11px] font-mono text-stone-500 ml-2">
                                    {bm.sourceName}
                                    {bm.year ? ` · ${bm.year}` : ''}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleInsertBenchmark(bm, idx)}
                                  className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                    isInserted
                                      ? 'text-green-800'
                                      : 'text-stone-900 underline hover:text-[#1E3A8A]'
                                  }`}
                                >
                                  {isInserted && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                                  <span>
                                    {isInserted ? 'Masuk ke Insight' : 'Masukkan ke Insight Riset'}
                                  </span>
                                </button>
                              </div>
                              <p className="text-xs sm:text-sm text-stone-900 leading-relaxed">
                                {bm.finding}
                              </p>
                              {bm.comparisonAngle && (
                                <p className="text-xs text-stone-600">
                                  <strong>Komparasi opini:</strong> {bm.comparisonAngle}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-stone-600">
                        Belum ditemukan statistik kuantitatif yang relevan dari pencarian web untuk topik ini.
                      </p>
                    )}

                    {benchmarkResult.sources.length > 0 && (
                      <div className="pt-2 border-t border-stone-100 space-y-1.5">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                          Sumber Verifikasi Google Search
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {benchmarkResult.sources.map((src, sIdx) => (
                            <a
                              key={sIdx}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#1E3A8A] bg-white border border-stone-200 hover:border-[#1E3A8A] transition-colors"
                            >
                              <span className="truncate max-w-[210px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* AI Creative Director Reframer */}
              <div className="p-4 bg-[#F4F0E8] border border-stone-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      Creative Director Angle Reframer (AI)
                    </p>
                    <p className="text-xs text-stone-600">
                      Ubah topik mentah atau teknis biasa menjadi 3 angle otoritas tinggi siap viral.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiReframe()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'reframe' ? 'Meracik Angle...' : 'Reframe Angle AI'}
                    </span>
                  </button>
                </div>

                {reframeOptions.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-stone-200">
                    {reframeOptions.map((opt, idx) => (
                      <div key={idx} className="p-3 bg-white border border-stone-200">
                        <div className="flex items-start justify-between gap-3 mb-1">
                          <span className="text-xs font-semibold text-[#1E3A8A]">
                            {opt.angleType}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setForm((prev) => ({
                                ...prev,
                                title: opt.title,
                                hook3s: opt.hook3s,
                              }));
                            }}
                            className="text-xs font-semibold text-stone-900 underline hover:text-[#1E3A8A] cursor-pointer whitespace-nowrap"
                          >
                            Pakai Angle Ini
                          </button>
                        </div>
                        <p className="text-base sm:text-sm font-semibold text-stone-900 mb-1">
                          {opt.title}
                        </p>
                        <p className="text-xs text-stone-700 italic mb-1">
                          Hook: &ldquo;{opt.hook3s}&rdquo;
                        </p>
                        <p className="text-xs text-stone-500">{opt.whyItWorks}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'script' && (
            <div className="space-y-5">
              <div className="p-4 bg-[#F4F0E8] border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-stone-900">
                    Studio Skrip Formula 3-30-15 &amp; Turunan 1-to-Many
                  </p>
                  <p className="text-xs text-stone-600">
                    Susun naskah lengkap + kerangka Carousel + Caption SEO otomatis dari data riset Anda.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenTeleprompter && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTeleprompter({
                          ...form,
                          id: item?.id || `draft-${Date.now()}`,
                          ownerId: item?.ownerId || 'draft',
                          title: form.title || 'Skrip Tanpa Judul',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Buka Teleprompter</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `[HOOK 0-3 DTK]\n${form.hook3s}\n\n[ISI 3-35 DTK]\n${form.body30s}\n\n[CTA 15 DTK]\n${form.cta15s}`,
                        'script'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copiedLabel === 'script' ? 'Tersalin' : 'Salin Teks'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiGenerateScript()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'script' ? 'Menyusun Skrip...' : 'Generate Skrip AI'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  0–3 Detik: Visual &amp; Verbal Hook (Tanpa Basa-Basi)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={form.hook3s}
                  onChange={(e) => setForm({ ...form, hook3s: e.target.value })}
                  placeholder="Mulai langsung dari konflik, hasil final studio, atau klaim kontrarian..."
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  3–35 Detik: Daging Materi &amp; Arahan B-Roll Studio
                </label>
                <textarea
                  rows={5}
                  maxLength={3000}
                  value={form.body30s}
                  onChange={(e) => setForm({ ...form, body30s: e.target.value })}
                  placeholder="Jabarkan 2–3 poin bukti visual nyata, perbandingan Before–After, atau demonstrasi di set..."
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  15 Detik Akhir: Insight &amp; CTA Pemicu Share / Komentar
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={form.cta15s}
                  onChange={(e) => setForm({ ...form, cta15s: e.target.value })}
                  placeholder="Tutup dengan prinsip bisnis/kreatif dan ajak audiens berdiskusi atau menyimpan video..."
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="pt-4 border-t border-stone-200 space-y-4">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  Ekspansi 1-to-Many &amp; Staging Publikasi
                </h3>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Kerangka Carousel Turunan (Untuk Tim Desain)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2500}
                    value={form.carouselOutline}
                    onChange={(e) => setForm({ ...form, carouselOutline: e.target.value })}
                    placeholder="Slide 1 (Cover) | Slide 2 (Masalah) | Slide 3 (Bukti) | Slide 4 (Framework) | Slide 5 (CTA)..."
                    className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <CarouselStudioPreview
                  projectKey={item?.id || form.title || 'draft-studio'}
                  outline={form.carouselOutline}
                  title={form.title}
                  targetAccount={form.targetAccount}
                  seoCaption={form.seoCaption}
                  pillar={PILLAR_META[form.pillar].label}
                  researchSource={form.researchSource}
                  researchInsight={form.researchInsight}
                  hook3s={form.hook3s}
                  body30s={form.body30s}
                  cta15s={form.cta15s}
                  isSavedItem={Boolean(item?.id)}
                  autoSaveStatus={autoSaveStatus}
                  initialRatio={form.format === 'IG Story' ? '9:16' : '4:5'}
                  onChangeOutline={(nextOutline) =>
                    setForm((prev) => ({
                      ...prev,
                      carouselOutline: nextOutline,
                    }))
                  }
                />

                <PhotoPromptDirector
                  mode="embedded"
                  initialTitle={form.title}
                  initialTargetAccount={form.targetAccount}
                  initialPillarLabel={PILLAR_META[form.pillar].label}
                  initialContextNote={[
                    form.hook3s,
                    form.researchInsight,
                    form.carouselOutline.split('|')[0] || '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                    .slice(0, 380)}
                  initialHook3s={form.hook3s}
                  initialBody30s={form.body30s}
                  initialCta15s={form.cta15s}
                  initialReferenceWork={form.sourcePortfolioRef}
                  initialVisualFormat={
                    form.format === 'Carousel'
                      ? 'carousel-4x5'
                      : form.format === 'Reels' ||
                          form.format === 'Collab Reels' ||
                          form.format === 'TikTok'
                        ? 'reels-9x16'
                        : 'product-studio'
                  }
                  savedPrompt={form.visualPrompt || ''}
                  onApplyToCard={(formattedPrompt) =>
                    setForm((prev) => ({
                      ...prev,
                      visualPrompt: formattedPrompt.slice(0, 3000),
                    }))
                  }
                />

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                      Caption SEO IG / TikTok
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(`${form.seoCaption}\n\n${form.hashtags}`, 'caption')
                      }
                      className="text-xs text-[#1E3A8A] hover:underline cursor-pointer"
                    >
                      {copiedLabel === 'caption' ? 'Caption Tersalin' : 'Salin Caption + Tagar'}
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={2200}
                    value={form.seoCaption}
                    onChange={(e) => setForm({ ...form, seoCaption: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                        Tagar Niche (Maks. 5)
                      </label>
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          hashtagCount > 5 ? 'text-red-700 font-semibold' : 'text-stone-500'
                        }`}
                      >
                        {hashtagCount}/5
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={form.hashtags}
                      onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
                      placeholder="#brandingumkm #fotoproduk #obeecreatives"
                      className="w-full px-3.5 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Tanggal Jadwal Tayang
                    </label>
                    <input
                      type="date"
                      value={form.scheduledDate}
                      onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                      className="w-full px-3.5 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Link Aset Video / Drive (Hemat Kuota Gratis)
                    </label>
                    <input
                      type="url"
                      maxLength={500}
                      value={form.driveAssetUrl}
                      onChange={(e) => setForm({ ...form, driveAssetUrl: e.target.value })}
                      placeholder="https://drive.google.com/..."
                      className="w-full px-3.5 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      URL Post Terpublikasi
                    </label>
                    <input
                      type="url"
                      maxLength={500}
                      value={form.publishedUrl}
                      onChange={(e) => setForm({ ...form, publishedUrl: e.target.value })}
                      placeholder="https://www.instagram.com/reel/..."
                      className="w-full px-3.5 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Status Distribusi Instagram
                    </label>
                    <select
                      value={form.igPublishStatus}
                      onChange={(e) =>
                        setForm({ ...form, igPublishStatus: e.target.value as PublishStatus })
                      }
                      className="w-full px-3 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="manual">Manual / Native Collab</option>
                      <option value="queued">Antrean Siap Posting</option>
                      <option value="draft">Draft Business Suite</option>
                      <option value="published">Sudah Terpublikasi</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Status Distribusi TikTok
                    </label>
                    <select
                      value={form.tiktokPublishStatus}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tiktokPublishStatus: e.target.value as PublishStatus,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="manual">Manual Upload</option>
                      <option value="draft">Draft Inbox (Sound Trending)</option>
                      <option value="queued">Antrean Siap Posting</option>
                      <option value="published">Sudah Terpublikasi</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'article' && (
            <div className="space-y-6">
              {/* Step 0: Angle & Style Controls */}
              <div className="p-4 sm:p-5 bg-[#F4F0E8] border border-stone-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      Konversi 2 Tahap · Konten → Artikel SEO → Postingan Facebook
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Bahasa sederhana, kalimat pendek, dan paragraf ringan ala Dahlan Iskan · Diperkuat statistik &amp; komparasi Google Search.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-stone-600">
                    Auto-simpan aktif
                  </span>
                </div>

                <label className="flex items-start gap-3 p-3 bg-white border border-stone-200 cursor-pointer hover:border-stone-400 transition-colors">
                  <input
                    type="checkbox"
                    checked={reframeAuthoritySeo}
                    onChange={(e) => setReframeAuthoritySeo(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#1E3A8A] cursor-pointer"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-semibold text-stone-900">
                      Reframe ke Angle Otoritas / Creative Director (Opsional)
                    </span>
                    <span className="block text-xs text-stone-600">
                      Jika aktif, sudut pandang tulisan diolah dari kacamata praktisi &amp; Creative Director obeecreatives (dampak bisnis, psikologi pembeli, disiplin eksekusi). Matikan jika ingin mempertahankan angle asli konten.
                    </span>
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Fokus Keyword / Catatan Tambahan SEO (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={customSeoDirection}
                    onChange={(e) => setCustomSeoDirection(e.target.value)}
                    placeholder="Misal: target keyword 'jasa foto produk umkm malang' atau bandingkan dengan foto AI"
                    className="w-full px-3.5 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              {/* Step 1: Convert Content -> SEO Article */}
              <div className="p-4 sm:p-5 bg-white border border-stone-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                      Tahap 1 · Artikel Blog / Website SEO
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-stone-900">
                      Artikel SEO Berbasis Data &amp; Riset
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiGenerateSeoArticle()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'seo-article'
                        ? 'Meriset Data & Menulis...'
                        : (form.seoArticle || '').trim()
                          ? 'Generate Ulang Artikel SEO'
                          : 'Convert ke Artikel SEO'}
                    </span>
                  </button>
                </div>

                {seoArticleMeta && (
                  <div className="p-4 bg-[#FBF9F5] border border-stone-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="block text-[11px] uppercase tracking-wider text-stone-500">
                          Meta Title
                        </span>
                        <span className="font-semibold text-stone-900">
                          {seoArticleMeta.metaTitle}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] uppercase tracking-wider text-stone-500">
                          Slug URL · Keyword Utama
                        </span>
                        <span className="font-mono text-stone-800">
                          /{seoArticleMeta.slug} · {seoArticleMeta.primaryKeyword}
                        </span>
                      </div>
                    </div>

                    {seoArticleMeta.metaDescription && (
                      <p className="text-xs text-stone-700">
                        <strong className="text-stone-900">Meta Description:</strong>{' '}
                        {seoArticleMeta.metaDescription}
                      </p>
                    )}

                    {seoArticleMeta.secondaryKeywords.length > 0 && (
                      <p className="text-xs text-stone-600">
                        <strong className="text-stone-800">Keyword Pendukung:</strong>{' '}
                        {seoArticleMeta.secondaryKeywords.join(' · ')}
                      </p>
                    )}

                    {seoArticleMeta.authorityAngleSummary && (
                      <p className="text-xs text-stone-700">
                        <strong className="text-stone-900">Sudut Pandang Artikel:</strong>{' '}
                        {seoArticleMeta.authorityAngleSummary}
                      </p>
                    )}

                    {seoArticleMeta.statsHighlights.length > 0 && (
                      <div className="pt-2 border-t border-stone-200 space-y-2">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                          Data Statistik &amp; Komparasi Terpakai
                        </p>
                        <div className="space-y-2">
                          {seoArticleMeta.statsHighlights.map((st, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 bg-white border border-stone-200 text-xs space-y-1"
                            >
                              <p className="font-medium text-stone-900">
                                {st.claim}{' '}
                                <span className="font-mono text-[11px] text-[#1E3A8A]">
                                  ({st.sourceName})
                                </span>
                              </p>
                              {st.comparisonNote && (
                                <p className="text-stone-600">
                                  Komparasi: {st.comparisonNote}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {seoArticleMeta.sources.length > 0 && (
                      <div className="pt-2 border-t border-stone-200 space-y-1.5">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                          Sumber Rujukan Google Search
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {seoArticleMeta.sources.map((src, idx) => (
                            <a
                              key={idx}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#1E3A8A] bg-white border border-stone-200 hover:border-[#1E3A8A] transition-colors"
                            >
                              <span className="truncate max-w-[220px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                      Naskah Artikel SEO (Bisa Diedit Langsung)
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-stone-500">
                      {countWords(form.seoArticle || '')} kata · ~
                      {Math.max(1, Math.ceil(countWords(form.seoArticle || '') / 190))} mnt baca ·{' '}
                      {(form.seoArticle || '').length}/20000
                    </span>
                  </div>
                  <textarea
                    rows={13}
                    maxLength={20000}
                    value={form.seoArticle || ''}
                    onChange={(e) => setForm({ ...form, seoArticle: e.target.value })}
                    placeholder="Klik 'Convert ke Artikel SEO' untuk mengubah konten ini menjadi artikel lengkap bergaya kalimat pendek ala Dahlan Iskan yang dilengkapi data Google Search..."
                    className="w-full px-3.5 py-3 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-[#1E3A8A]"
                  />

                  {(form.seoArticle || '').trim().length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(form.seoArticle || '', 'seo-md')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F0E8] border border-stone-300 text-stone-800 hover:bg-stone-200/70 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {copiedLabel === 'seo-md' ? 'Markdown Tersalin' : 'Salin Markdown'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            stripMarkdownToPlainText(form.seoArticle || ''),
                            'seo-plain'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {copiedLabel === 'seo-plain'
                            ? 'Teks Polos Tersalin'
                            : 'Salin Teks Polos'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(markdownToSimpleHtml(form.seoArticle || ''), 'seo-html')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {copiedLabel === 'seo-html' ? 'HTML Tersalin' : 'Salin HTML Blog'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2: Convert SEO Article -> Facebook Post */}
              <div className="p-4 sm:p-5 bg-white border border-stone-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                      Tahap 2 · Distribusi Organik Facebook
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-stone-900">
                      Postingan Facebook (Dari Artikel SEO)
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={aiLoading !== null || (form.seoArticle || '').trim().length < 60}
                    onClick={() => void handleAiGenerateFacebookPost()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'facebook-post'
                        ? 'Menyusun Post Facebook...'
                        : (form.facebookPost || '').trim()
                          ? 'Convert Ulang ke Facebook'
                          : 'Convert Artikel SEO → Facebook'}
                    </span>
                  </button>
                </div>

                {(form.seoArticle || '').trim().length < 60 && (
                  <p className="p-3 bg-[#F4F0E8] border border-stone-200 text-xs text-stone-700">
                    Generate atau tulis Artikel SEO pada Tahap 1 di atas terlebih dahulu agar bisa dikonversi langsung menjadi Postingan Facebook.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Gaya Postingan Facebook
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'dahlan-story', label: 'Cerita Dahlan' },
                          { id: 'data-edukasi', label: 'Fakta & Data' },
                          { id: 'opini-diskusi', label: 'Opini Diskusi' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setFbPostStyle(st.id)}
                          className={`px-2 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                            fbPostStyle === st.id
                              ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                              : 'bg-[#FBF9F5] text-stone-700 border-stone-300 hover:border-stone-500'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                      Link Artikel Blog / Web (Opsional)
                    </label>
                    <input
                      type="url"
                      maxLength={300}
                      value={fbArticleUrl}
                      onChange={(e) => setFbArticleUrl(e.target.value)}
                      placeholder="https://websiteanda.com/artikel-..."
                      className="w-full px-3 py-2 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>

                {fbResultMeta && fbResultMeta.hookOptions.length > 0 && (
                  <div className="p-3.5 bg-[#FBF9F5] border border-stone-200 space-y-2">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                      Alternatif Hook 2 Baris Pertama (Klik untuk Ganti Pembuka)
                    </p>
                    <div className="space-y-1.5">
                      {fbResultMeta.hookOptions.map((hk, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white border border-stone-200 text-xs"
                        >
                          <p className="text-stone-800 flex-1 min-w-[200px] whitespace-pre-line">
                            {hk}
                          </p>
                          <button
                            type="button"
                            onClick={() => applyAlternativeFbHook(hk)}
                            className="text-xs font-semibold text-[#1E3A8A] underline hover:text-stone-900 cursor-pointer whitespace-nowrap"
                          >
                            Pakai Hook Ini
                          </button>
                        </div>
                      ))}
                    </div>
                    {fbResultMeta.engagementQuestion && (
                      <p className="text-xs text-stone-600 pt-1">
                        <strong className="text-stone-800">Pertanyaan Komentar:</strong>{' '}
                        {fbResultMeta.engagementQuestion}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                      Teks Postingan Facebook (Siap Tempel)
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-stone-500">
                      {countWords(form.facebookPost || '')} kata ·{' '}
                      {(form.facebookPost || '').length}/6000
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    maxLength={6000}
                    value={form.facebookPost || ''}
                    onChange={(e) => setForm({ ...form, facebookPost: e.target.value })}
                    placeholder="Hasil konversi Postingan Facebook (paragraf tipis, bebas Markdown, siap tempel ke feed/fanpage Facebook) akan muncul di sini..."
                    className="w-full px-3.5 py-3 bg-white border border-stone-300 text-base sm:text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-[#1E3A8A]"
                  />

                  {(form.facebookPost || '').trim().length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(form.facebookPost || '', 'fb-post')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {copiedLabel === 'fb-post'
                            ? 'Postingan Facebook Tersalin ✓'
                            : 'Salin Postingan Facebook'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'metrics' && (
            <div className="space-y-6">
              {/* Live Diagnostic Strip */}
              <div className="p-5 bg-white border border-stone-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-stone-500">
                      Diagnosa Performa Konten
                    </p>
                    <h3
                      className={`font-serif text-xl font-semibold ${
                        evalMetrics.tone === 'positive'
                          ? 'text-green-800'
                          : evalMetrics.tone === 'critical'
                            ? 'text-red-700'
                            : evalMetrics.tone === 'warning'
                              ? 'text-amber-700'
                              : 'text-stone-900'
                      }`}
                    >
                      {evalMetrics.statusLabel}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 text-right font-mono tabular-nums text-xs">
                    <div>
                      <span className="block text-stone-500">Share/1K</span>
                      <span className="font-semibold text-stone-900">
                        {evalMetrics.shareRate1k.toFixed(1)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-stone-500">Save/1K</span>
                      <span className="font-semibold text-stone-900">
                        {evalMetrics.saveRate1k.toFixed(1)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-stone-500">Follow Conv</span>
                      <span className="font-semibold text-stone-900">
                        {evalMetrics.followConvPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-base sm:text-sm text-stone-700 leading-relaxed">
                  {evalMetrics.recommendation}
                </p>

                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiDiagnose()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'diagnose'
                        ? 'Menganalisis Angka...'
                        : 'Analisis Mendalam AI Coach'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={aiLoading !== null}
                    onClick={() => void handleAiGenerateRehooks()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      form.holdRate3s > 0 && form.holdRate3s < 55
                        ? 'text-white bg-[#1E3A8A] hover:bg-[#172D6B]'
                        : 'text-stone-800 bg-white border border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {aiLoading === 'rehook'
                        ? 'Meracik Re-Hook...'
                        : 'Organic Re-Hook (3 Variasi)'}
                    </span>
                  </button>

                  {item && (
                    <button
                      type="button"
                      onClick={() => {
                        void onCreateFollowUp({
                          ...EMPTY_FORM,
                          title:
                            aiDiagnosis?.followUpEpisodeTitle ||
                            `${form.title} — Episode Lanjutan`,
                          pillar: form.pillar,
                          targetAccount: form.targetAccount,
                          format: form.format,
                          stage: 'script',
                          researchSource: `Iterasi performa dari: ${form.title}`,
                          audienceTier: form.audienceTier,
                          viralTrigger: form.viralTrigger,
                          researchInsight:
                            aiDiagnosis?.diagnosis ||
                            `Melanjutkan topik pemenang dengan hook yang lebih tajam (${form.views} views, ${form.shares} shares).`,
                          hook3s: aiDiagnosis?.followUpHook || '',
                        });
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Jadikan Episode Lanjutan (Serial)
                    </button>
                  )}
                </div>

                {aiDiagnosis && (
                  <div className="p-4 bg-[#F4F0E8] border border-stone-200 space-y-2 text-base sm:text-sm">
                    <p className="font-semibold text-stone-900">
                      Vonis AI Coach: {aiDiagnosis.verdict}
                    </p>
                    <p className="text-stone-700 leading-relaxed">{aiDiagnosis.diagnosis}</p>
                    <p className="text-stone-800">
                      <strong>Tindakan:</strong> {aiDiagnosis.nextAction}
                    </p>
                    <div className="pt-2 border-t border-stone-200 text-xs text-stone-700">
                      <p className="font-semibold text-stone-900">
                        Usulan Episode Berikutnya: {aiDiagnosis.followUpEpisodeTitle}
                      </p>
                      <p className="italic mt-0.5">Hook: &ldquo;{aiDiagnosis.followUpHook}&rdquo;</p>
                    </div>
                  </div>
                )}

                {rehookResult && (
                  <div className="p-4 bg-[#FBF9F5] border border-stone-200 space-y-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                        Organic Re-Hook Generator · 3 Variasi Pembuka 0–3 Detik
                      </p>
                      {rehookResult.diagnosisNote && (
                        <p className="text-xs text-stone-600 mt-0.5">
                          {rehookResult.diagnosisNote}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {rehookResult.rehooks.map((rh, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 bg-white border border-stone-200 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#1E3A8A]">
                              Opsi {idx + 1} · {rh.style}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({
                                    ...prev,
                                    hook3s: rh.hook3s.slice(0, 400),
                                  }));
                                  setActiveTab('script');
                                }}
                                className="text-xs font-medium text-stone-700 underline hover:text-stone-900 cursor-pointer"
                              >
                                Pakai di Kartu Ini
                              </button>
                              {item && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void onCreateFollowUp({
                                      ...EMPTY_FORM,
                                      title: `${form.title} (Re-Hook: ${rh.style})`.slice(0, 160),
                                      pillar: form.pillar,
                                      targetAccount: form.targetAccount,
                                      format: form.format,
                                      stage: 'script',
                                      researchSource: `Re-Hook dari: ${form.title} (Hold ${form.holdRate3s}%)`.slice(
                                        0,
                                        240
                                      ),
                                      audienceTier: form.audienceTier,
                                      viralTrigger: form.viralTrigger,
                                      researchInsight: `${rh.whyStronger}\nArahan Visual 0–3 dtk: ${rh.visualCue}`.slice(
                                        0,
                                        1000
                                      ),
                                      hook3s: rh.hook3s.slice(0, 400),
                                      body30s: form.body30s,
                                      cta15s: form.cta15s,
                                      carouselOutline: form.carouselOutline,
                                      seoCaption: form.seoCaption,
                                      hashtags: form.hashtags,
                                    });
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer"
                                >
                                  Buat Episode Re-Hook
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-xs sm:text-sm font-medium text-stone-900 italic">
                            &ldquo;{rh.hook3s}&rdquo;
                          </p>
                          <p className="text-xs text-stone-700">
                            <strong>Visual 0–3 dtk:</strong> {rh.visualCue}
                          </p>
                          <p className="text-xs text-stone-500">{rh.whyStronger}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Numeric Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {(
                  [
                    ['views', 'Views'],
                    ['reach', 'Reach'],
                    ['nonFollowerPct', 'Non-Follower (%)'],
                    ['holdRate3s', '3s Hold Rate (%)'],
                    ['avgWatchPct', 'Avg Watch (%)'],
                    ['shares', 'DM Shares'],
                    ['saves', 'Saves'],
                    ['comments', 'Comments'],
                    ['profileVisits', 'Profile Visits'],
                    ['newFollows', 'New Follows'],
                    ['inboundLeads', 'Inbound DM Leads'],
                    ['creatorMinutes', 'Waktu Anda (Menit)'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      {label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={form[field]}
                      onChange={(e) =>
                        setForm({ ...form, [field]: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 bg-white border border-stone-300 text-base sm:text-sm font-mono tabular-nums text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Drawer Footer */}
          <div className="pt-4 pb-6 sm:pb-0 border-t border-stone-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-4">
            <div>
              {item && onDelete && canDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void onDelete(item.id).then(onClose);
                      }}
                      className="px-3 py-2.5 sm:py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 cursor-pointer"
                    >
                      Konfirmasi Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2.5 sm:py-2 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 sm:py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus Konten</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer min-h-[44px] sm:min-h-0"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px] sm:min-h-0"
              >
                {saving ? 'Menyimpan...' : item ? 'Simpan Perubahan' : 'Simpan ke Pipeline'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
