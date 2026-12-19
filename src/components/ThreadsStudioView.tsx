import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  Newspaper,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  requestThreadsStory,
  type ThreadsPerspectiveId,
  type ThreadsStoryStyleId,
} from '../services/aiService';
import {
  PILLAR_META,
  STAGE_META,
  type ContentItem,
  type ContentStage,
  type PillarId,
  type TargetAccount,
} from '../types/creator';

const ACCOUNT_OPTIONS: Array<{ id: TargetAccount; label: string }> = [
  { id: '@lalumahendra', label: '@lalumahendra' },
  { id: '@obeecreatives', label: '@obeecreatives' },
  { id: '@obeephotography', label: '@obeephotography' },
  {
    id: 'Collab @lalumahendra x @obeephotography',
    label: 'Collab × @obeephotography',
  },
  {
    id: 'Collab @lalumahendra x @obeecreatives',
    label: 'Collab × @obeecreatives',
  },
];

const PERSPECTIVE_OPTIONS: Array<{ id: ThreadsPerspectiveId; label: string }> = [
  { id: 'auto', label: 'Otomatis (sesuai akun)' },
  { id: 'personal', label: 'Personal ("Aku / Saya")' },
  { id: 'practitioner', label: 'Praktisi / Studi Kasus' },
];

const STYLE_OPTIONS: Array<{ id: ThreadsStoryStyleId; label: string; desc: string }> = [
  {
    id: 'micro-story',
    label: 'Micro-Story Bersambung',
    desc: 'Alur adegan pendek yang mengalir alami',
  },
  {
    id: 'case-study',
    label: 'Bedah Kasus Lapangan',
    desc: 'Situasi nyata → keputusan → pelajaran',
  },
  {
    id: 'contrarian',
    label: 'Opini Jujur / Kontrarian',
    desc: 'Sudut pandang tajam tanpa menghakimi',
  },
  {
    id: 'discussion',
    label: 'Pemantik Diskusi & Reply',
    desc: 'Menutup dengan pertanyaan spesifik',
  },
];

const THREADS_STAGE_OPTIONS: ContentStage[] = [
  'research',
  'script',
  'ready',
  'published',
];

const MAX_POST_CHARS = 500;
const MAX_POSTS = 10;

type ArchiveFilter = 'all' | 'draft' | 'scheduled' | 'published';

interface ThreadsStudioViewProps {
  items: ContentItem[];
  initialSourceItem?: ContentItem | null;
  onClearInitialSource?: () => void;
  onSaveThread: (
    payload: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onDeleteThread?: (itemId: string) => Promise<void>;
  canDelete?: boolean;
  onOpenNewsModal?: () => void;
}

function stripLeadingHash(raw: string): string {
  return raw.replace(/#+/g, '').trim().slice(0, 60);
}

function buildSourceContentSnippet(item: ContentItem): string {
  const parts: string[] = [];
  if (item.researchInsight) parts.push(`Insight Riset:\n${item.researchInsight}`);
  if (item.hook3s) parts.push(`Hook:\n${item.hook3s}`);
  if (item.body30s) parts.push(`Isi:\n${item.body30s}`);
  if (item.cta15s) parts.push(`CTA:\n${item.cta15s}`);
  if (item.carouselOutline) parts.push(`Outline Carousel:\n${item.carouselOutline}`);
  if (item.seoCaption) parts.push(`Caption:\n${item.seoCaption}`);
  if (item.seoArticle) parts.push(`Artikel SEO:\n${item.seoArticle.slice(0, 1800)}`);
  return parts.join('\n\n').trim().slice(0, 4000);
}

function getThreadsPostsFromItem(item: ContentItem): string[] {
  if (Array.isArray(item.threadsPosts) && item.threadsPosts.length > 0) {
    return item.threadsPosts.slice(0, MAX_POSTS);
  }
  const fallback = [item.hook3s, item.body30s, item.cta15s]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  return fallback.length > 0 ? fallback.slice(0, MAX_POSTS) : [''];
}

function classifyArchiveStatus(item: ContentItem): Exclude<ArchiveFilter, 'all'> {
  if (item.stage === 'published') return 'published';
  if (item.stage === 'ready' || Boolean(item.scheduledDate)) return 'scheduled';
  return 'draft';
}

export function ThreadsStudioView({
  items,
  initialSourceItem,
  onClearInitialSource,
  onSaveThread,
  onDeleteThread,
  canDelete = true,
  onOpenNewsModal,
}: ThreadsStudioViewProps) {
  const [activeAccount, setActiveAccount] = useState<TargetAccount>('@lalumahendra');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Generator state
  const [sourceMode, setSourceMode] = useState<'premise' | 'item'>('premise');
  const [premiseText, setPremiseText] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [perspective, setPerspective] = useState<ThreadsPerspectiveId>('auto');
  const [storyStyle, setStoryStyle] = useState<ThreadsStoryStyleId>('micro-story');
  const [postCount, setPostCount] = useState<number>(5);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genNotice, setGenNotice] = useState<string | null>(null);

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [topicTag, setTopicTag] = useState('');
  const [threadsNotes, setThreadsNotes] = useState('');
  const [stage, setStage] = useState<ContentStage>('script');
  const [pillar, setPillar] = useState<PillarId>('pilar-2');
  const [scheduledDate, setScheduledDate] = useState('');
  const [posts, setPosts] = useState<string[]>(['']);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Non-threads draft items for "Dari Draft Konten yang Ada"
  const sourceCandidates = useMemo(() => {
    const nonThreads = items.filter((i) => i.format !== 'Threads');
    const sameAccount = nonThreads.filter((i) => i.targetAccount === activeAccount);
    const otherAccount = nonThreads.filter((i) => i.targetAccount !== activeAccount);
    return [...sameAccount, ...otherAccount];
  }, [items, activeAccount]);

  // Thread archive items for active account
  const allThreadItems = useMemo(
    () => items.filter((i) => i.format === 'Threads'),
    [items]
  );

  const accountThreadCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const acc of ACCOUNT_OPTIONS) {
      counts[acc.id] = allThreadItems.filter((i) => i.targetAccount === acc.id).length;
    }
    return counts;
  }, [allThreadItems]);

  const filteredArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    return allThreadItems
      .filter((i) => i.targetAccount === activeAccount)
      .filter((i) => {
        if (archiveFilter === 'all') return true;
        return classifyArchiveStatus(i) === archiveFilter;
      })
      .filter((i) => {
        if (!q) return true;
        const haystack = [
          i.title,
          i.threadsTopic || '',
          i.threadsNotes || '',
          ...(i.threadsPosts || []),
          i.hook3s || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [allThreadItems, activeAccount, archiveFilter, archiveSearch]);

  // Consume initialSourceItem passed from BatchingBoardView or ContentStudioDrawer
  useEffect(() => {
    if (!initialSourceItem) return;
    setActiveAccount(initialSourceItem.targetAccount);
    setSourceMode('item');
    setSelectedSourceId(initialSourceItem.id);
    setPillar(initialSourceItem.pillar);
    setGenNotice(
      `Draft "${initialSourceItem.title}" siap dijadikan utas Threads. Pilih gaya cerita lalu klik Generate.`
    );
    setGenError(null);
    setSaveNotice(null);
    onClearInitialSource?.();
  }, [initialSourceItem, onClearInitialSource]);

  // Keep selectedSourceId valid when items change
  useEffect(() => {
    if (sourceMode === 'item' && !selectedSourceId && sourceCandidates.length > 0) {
      setSelectedSourceId(sourceCandidates[0].id);
    }
  }, [sourceMode, selectedSourceId, sourceCandidates]);

  const handleResetEditor = () => {
    setEditingId(null);
    setTitle('');
    setTopicTag('');
    setThreadsNotes('');
    setStage('script');
    setPillar('pilar-2');
    setScheduledDate('');
    setPosts(['']);
    setSaveError(null);
    setSaveNotice(null);
    setGenNotice(null);
  };

  const handleSelectArchiveItem = (item: ContentItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setTopicTag(item.threadsTopic || '');
    setThreadsNotes(item.threadsNotes || '');
    setStage(item.stage);
    setPillar(item.pillar);
    setScheduledDate(item.scheduledDate || '');
    setPosts(getThreadsPostsFromItem(item));
    setSaveError(null);
    setSaveNotice(null);
    setGenNotice(null);
  };

  const handleAccountSwitch = (nextAcc: TargetAccount) => {
    setActiveAccount(nextAcc);
    setConfirmDeleteId(null);
    if (editingId) {
      const currentItem = allThreadItems.find((i) => i.id === editingId);
      if (currentItem && currentItem.targetAccount !== nextAcc) {
        handleResetEditor();
      }
    }
  };

  const handleGenerate = async () => {
    setGenError(null);
    setGenNotice(null);
    setSaveNotice(null);

    if (sourceMode === 'premise') {
      if (premiseText.trim().length < 8) {
        setGenError('Tuliskan premis cerita minimal 8 karakter terlebih dahulu.');
        return;
      }
    } else {
      const src = items.find((i) => i.id === selectedSourceId);
      if (!src) {
        setGenError('Pilih salah satu draft konten sebagai sumber cerita.');
        return;
      }
    }

    setGenerating(true);
    try {
      const srcItem =
        sourceMode === 'item' ? items.find((i) => i.id === selectedSourceId) : undefined;

      const result = await requestThreadsStory({
        targetAccount: activeAccount,
        sourceMode,
        premiseText: sourceMode === 'premise' ? premiseText.trim() : undefined,
        sourceItemTitle: srcItem?.title,
        sourceItemContent: srcItem ? buildSourceContentSnippet(srcItem) : undefined,
        perspective,
        storyStyle,
        postCount,
      });

      const nextPosts =
        Array.isArray(result.posts) && result.posts.length > 0
          ? result.posts.slice(0, MAX_POSTS)
          : [''];

      setTitle(result.title || (srcItem ? `Utas: ${srcItem.title}` : 'Utas Threads Baru'));
      setTopicTag(stripLeadingHash(result.topicTag || ''));
      setThreadsNotes(result.storyNotes || '');
      setPosts(nextPosts);
      if (srcItem) {
        setPillar(srcItem.pillar);
      }
      setEditingId(null);
      setScheduledDate('');
      setGenNotice(
        `Draft utas (${nextPosts.length} post) siap di editor bawah. Periksa setiap post lalu klik Simpan ke Arsip.`
      );
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun utas Threads. Coba lagi.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdatePost = (idx: number, val: string) => {
    setPosts((prev) => prev.map((p, i) => (i === idx ? val : p)));
  };

  const handleAddPost = () => {
    setPosts((prev) => (prev.length >= MAX_POSTS ? prev : [...prev, '']));
  };

  const handleRemovePost = (idx: number) => {
    setPosts((prev) => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleMovePost = (idx: number, dir: -1 | 1) => {
    setPosts((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyAll = async () => {
    const cleanPosts = posts.map((p) => p.trim()).filter(Boolean);
    if (cleanPosts.length === 0) return;
    await handleCopy(cleanPosts.join('\n\n---\n\n'), 'all');
  };

  const hasOverLimitPost = posts.some((p) => p.length > MAX_POST_CHARS);

  const handleSave = async () => {
    setSaveError(null);
    setSaveNotice(null);

    const trimmedTitle = title.trim();
    const cleanPosts = posts.map((p) => p.trim()).filter(Boolean).slice(0, MAX_POSTS);

    if (!trimmedTitle) {
      setSaveError('Judul utas wajib diisi sebelum menyimpan.');
      return;
    }
    if (cleanPosts.length === 0) {
      setSaveError('Minimal harus ada 1 post berisi teks.');
      return;
    }
    if (cleanPosts.some((p) => p.length > MAX_POST_CHARS)) {
      setSaveError(`Setiap post maksimal ${MAX_POST_CHARS} karakter agar sesuai batas Threads.`);
      return;
    }

    const existing = editingId
      ? allThreadItems.find((i) => i.id === editingId)
      : undefined;

    const payload: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      title: trimmedTitle.slice(0, 160),
      pillar,
      targetAccount: activeAccount,
      format: 'Threads',
      stage,
      researchSource: existing?.researchSource || 'Threads Studio',
      audienceTier: existing?.audienceTier || 'lapis-2',
      viralTrigger: existing?.viralTrigger || 'Discussion',
      researchInsight: existing?.researchInsight || '',
      hook3s: cleanPosts[0].slice(0, 400),
      body30s: cleanPosts.join('\n\n---\n\n').slice(0, 3000),
      cta15s: cleanPosts.length > 1 ? cleanPosts[cleanPosts.length - 1].slice(0, 600) : '',
      carouselOutline: existing?.carouselOutline || '',
      seoCaption: existing?.seoCaption || '',
      hashtags: '',
      driveAssetUrl: existing?.driveAssetUrl || '',
      scheduledDate: scheduledDate.trim(),
      publishedUrl: existing?.publishedUrl || '',
      igPublishStatus: existing?.igPublishStatus || 'manual',
      tiktokPublishStatus: existing?.tiktokPublishStatus || 'manual',
      sourcePortfolioRef: existing?.sourcePortfolioRef || '',
      visualPrompt: existing?.visualPrompt || '',
      seoArticle: existing?.seoArticle || '',
      facebookPost: existing?.facebookPost || '',
      threadsPosts: cleanPosts,
      threadsTopic: stripLeadingHash(topicTag),
      threadsNotes: threadsNotes.trim().slice(0, 600),
      views: existing?.views || 0,
      reach: existing?.reach || 0,
      nonFollowerPct: existing?.nonFollowerPct || 0,
      holdRate3s: existing?.holdRate3s || 0,
      avgWatchPct: existing?.avgWatchPct || 0,
      shares: existing?.shares || 0,
      saves: existing?.saves || 0,
      comments: existing?.comments || 0,
      profileVisits: existing?.profileVisits || 0,
      newFollows: existing?.newFollows || 0,
      inboundLeads: existing?.inboundLeads || 0,
      creatorMinutes: existing?.creatorMinutes || 20,
    };

    setSaving(true);
    try {
      const savedId = await onSaveThread(payload, editingId || undefined);
      setEditingId(savedId);
      setPosts(cleanPosts);
      setSaveNotice(
        editingId
          ? 'Perubahan utas berhasil disimpan ke arsip.'
          : 'Utas baru tersimpan di Arsip Threads.'
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Gagal menyimpan utas Threads.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    if (!onDeleteThread) return;
    setDeletingId(id);
    try {
      await onDeleteThread(id);
      if (editingId === id) {
        handleResetEditor();
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menghapus utas.');
    } finally {
      setDeletingId(null);
    }
  };

  const selectedSourceObj = items.find((i) => i.id === selectedSourceId);

  return (
    <div className="space-y-6">
      {/* Top Account Switcher Bar */}
      <div className="bg-white border border-stone-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-stone-500">
              Arsip Terpisah per Akun · Native Storytelling Tanpa Hashtag
            </p>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Threads Studio
            </h2>
          </div>
          {onOpenNewsModal && (
            <button
              type="button"
              onClick={onOpenNewsModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-800 bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat dari Berita</span>
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Pilih akun Threads"
        >
          {ACCOUNT_OPTIONS.map((acc) => {
            const active = activeAccount === acc.id;
            const count = accountThreadCounts[acc.id] || 0;
            return (
              <button
                key={acc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleAccountSwitch(acc.id)}
                className={`px-3 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                  active
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                    : 'bg-[#FBF9F5] text-stone-700 border-stone-200 hover:border-stone-400'
                }`}
              >
                <span>{acc.label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-white/85' : 'text-[#1E3A8A]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Searchable Archive */}
        <section className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-900">
                Arsip Utas Threads
              </h3>
              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                {activeAccount} · {filteredArchive.length} utas
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-stone-900 hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>Utas Baru</span>
            </button>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
              placeholder="Cari judul, topik, atau isi post..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#FBF9F5] border border-stone-200 text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'draft', label: 'Draft' },
                { id: 'scheduled', label: 'Terjadwal' },
                { id: 'published', label: 'Tayang' },
              ] as const
            ).map((f) => {
              const active = archiveFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setArchiveFilter(f.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium border whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#F4F0E8] border-[#1E3A8A] text-[#1E3A8A]'
                      : 'bg-white border-stone-200 text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {filteredArchive.length === 0 ? (
            <div className="py-10 px-4 text-center bg-[#FBF9F5] border border-dashed border-stone-300 space-y-1.5">
              <MessageSquareText
                className="w-5 h-5 text-stone-400 mx-auto"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-stone-700">
                Belum ada arsip utas untuk filter ini
              </p>
              <p className="text-[11px] text-stone-500">
                Susun utas baru di panel kanan atau ubah kata kunci pencarian.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-0.5">
              {filteredArchive.map((item) => {
                const isSelected = editingId === item.id;
                const postList = getThreadsPostsFromItem(item);
                const preview = postList[0] || '';
                const stageLabel =
                  STAGE_META.find((s) => s.id === item.stage)?.label.replace(/^\d+\.\s*/, '') ||
                  item.stage;
                const isConfirming = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`border p-3 space-y-2 transition-colors ${
                      isSelected
                        ? 'bg-[#F4F0E8] border-[#1E3A8A]'
                        : 'bg-[#FBF9F5] border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectArchiveItem(item)}
                      className="text-left w-full space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-stone-500">
                        <span className="truncate font-medium">
                          {stageLabel} · <span className="font-mono tabular-nums">{postList.length} post</span>
                        </span>
                        {isSelected ? (
                          <span className="font-semibold text-[#1E3A8A] shrink-0">Dibuka</span>
                        ) : (
                          item.scheduledDate && (
                            <span className="font-mono tabular-nums text-[#1E3A8A] shrink-0">
                              {item.scheduledDate}
                            </span>
                          )
                        )}
                      </div>
                      <p className="text-xs font-semibold text-stone-900 leading-snug line-clamp-2">
                        {item.title}
                      </p>
                      {preview && (
                        <p className="text-[11px] text-stone-600 leading-relaxed line-clamp-2">
                          {preview}
                        </p>
                      )}
                    </button>

                    {canDelete && onDeleteThread && (
                      <div className="pt-1.5 border-t border-stone-200/80 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-stone-500 truncate">
                          {item.threadsTopic ? item.threadsTopic : 'Tanpa topik'}
                        </span>
                        {isConfirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleConfirmDelete(item.id)}
                              className="px-2 py-0.5 text-[10px] font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                            >
                              {deletingId === item.id ? 'Hapus...' : 'Ya, Hapus'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 text-[10px] text-stone-600 bg-white border border-stone-300 hover:text-stone-900 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Hapus utas"
                            className="inline-flex items-center gap-1 text-[10px] text-stone-500 hover:text-red-700 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Generator + Editor */}
        <div className="lg:col-span-8 space-y-6">
          {/* AI Micro-Storytelling Generator */}
          <section className="bg-white border border-stone-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-stone-500">
                  Asisten Penulisan Utas · Gaya Mengalir &amp; Ringkas
                </p>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Generator Micro-Storytelling AI
                </h3>
              </div>
              <div className="inline-flex border border-stone-200 bg-[#FBF9F5] p-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setSourceMode('premise')}
                  className={`px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    sourceMode === 'premise'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  Premis Baru
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('item')}
                  className={`px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    sourceMode === 'item'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  Dari Draft Konten
                </button>
              </div>
            </div>

            {sourceMode === 'premise' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="threads-premise-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-600"
                >
                  Premis Cerita / Kejadian Nyata
                </label>
                <textarea
                  id="threads-premise-input"
                  rows={3}
                  value={premiseText}
                  onChange={(e) => setPremiseText(e.target.value)}
                  placeholder="Contoh: Kemarin klien UMKM minta revisi foto produk 5 kali karena terasa kaku, padahal masalah utamanya bukan lighting tapi arah visual yang tidak nyambung dengan pembeli di IG..."
                  className="w-full px-3.5 py-2.5 bg-[#FBF9F5] border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="threads-source-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-600"
                >
                  Pilih Draft Konten Sumber ({sourceCandidates.length} tersedia)
                </label>
                {sourceCandidates.length === 0 ? (
                  <p className="text-xs text-stone-500 italic bg-[#FBF9F5] border border-stone-200 p-3">
                    Belum ada draft non-Threads di workspace. Gunakan mode Premis Baru terlebih dahulu.
                  </p>
                ) : (
                  <>
                    <select
                      id="threads-source-select"
                      value={selectedSourceId}
                      onChange={(e) => setSelectedSourceId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[#FBF9F5] border border-stone-300 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                    >
                      {sourceCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.format}] {c.title} ({c.targetAccount})
                        </option>
                      ))}
                    </select>
                    {selectedSourceObj && (
                      <p className="text-[11px] text-stone-500">
                        Sumber: {PILLAR_META[selectedSourceObj.pillar].shortLabel} ·{' '}
                        {selectedSourceObj.format} ·{' '}
                        {selectedSourceObj.hook3s || selectedSourceObj.researchInsight
                          ? 'Skrip/riset siap diadaptasi'
                          : 'Akan disusun berdasarkan judul & konteks'}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Sudut Pandang
                </label>
                <select
                  value={perspective}
                  onChange={(e) => setPerspective(e.target.value as ThreadsPerspectiveId)}
                  className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  {PERSPECTIVE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Gaya Cerita
                </label>
                <select
                  value={storyStyle}
                  onChange={(e) => setStoryStyle(e.target.value as ThreadsStoryStyleId)}
                  className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  {STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Jumlah Post
                </label>
                <select
                  value={postCount}
                  onChange={(e) => setPostCount(Number(e.target.value))}
                  className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A] font-mono tabular-nums"
                >
                  {[3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} post bersambung
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {genError && (
              <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
                {genError}
              </div>
            )}
            {genNotice && (
              <div className="p-3 bg-[#F4F0E8] border border-stone-300 text-xs text-stone-800">
                {genNotice}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-stone-500">
                {STYLE_OPTIONS.find((s) => s.id === storyStyle)?.desc} · maks {MAX_POST_CHARS}{' '}
                karakter/post
              </p>
              <button
                type="button"
                disabled={generating || (sourceMode === 'item' && sourceCandidates.length === 0)}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Menyusun Utas...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Generate Utas Threads</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Editor Rangkaian Post Native Threads */}
          <section className="bg-white border border-stone-200 p-4 sm:p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-stone-500">
                  {editingId ? 'Mengedit Arsip Tersimpan' : 'Draft Utas Baru'} · {activeAccount}
                </p>
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Editor Rangkaian Post Native Threads
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyAll()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer"
                >
                  {copiedKey === 'all' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Salin Semua Utas</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Judul Utas *
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Kenapa foto produk rapi belum tentu bikin orang berhenti scroll"
                  className="w-full px-3.5 py-2 bg-[#FBF9F5] border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Topik Threads (tanpa #)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={topicTag}
                  onChange={(e) => setTopicTag(e.target.value.replace(/#+/g, ''))}
                  placeholder="Contoh: Fotografi Produk"
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Pilar Strategi
                </label>
                <select
                  value={pillar}
                  onChange={(e) => setPillar(e.target.value as PillarId)}
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  {Object.entries(PILLAR_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Status Produksi
                </label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as ContentStage)}
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  {THREADS_STAGE_OPTIONS.map((stId) => {
                    const meta = STAGE_META.find((s) => s.id === stId);
                    return (
                      <option key={stId} value={stId}>
                        {meta?.label || stId}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Jadwal Manual (Opsional)
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs font-mono text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1">
                  Catatan Alur / Konteks (Opsional)
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={threadsNotes}
                  onChange={(e) => setThreadsNotes(e.target.value)}
                  placeholder="Catatan sudut pandang, pesan utama, atau konteks reply yang ingin dipancing..."
                  className="w-full px-3 py-2 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {/* Ordered Post Cards */}
            <div className="space-y-3 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                  Rangkaian Post ({posts.length}/{MAX_POSTS})
                </h4>
                <button
                  type="button"
                  disabled={posts.length >= MAX_POSTS}
                  onClick={handleAddPost}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Tambah Post</span>
                </button>
              </div>

              {posts.map((postText, idx) => {
                const len = postText.length;
                const overLimit = len > MAX_POST_CHARS;
                const nearLimit = !overLimit && len > 450;

                return (
                  <div
                    key={idx}
                    className={`border p-3 space-y-2 ${
                      overLimit
                        ? 'bg-red-50/40 border-red-300'
                        : 'bg-[#FBF9F5] border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-stone-700">
                        Post {idx + 1}
                        {idx === 0 ? ' · Pembuka' : idx === posts.length - 1 ? ' · Penutup' : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono tabular-nums text-[11px] mr-1 ${
                            overLimit
                              ? 'text-red-700 font-semibold'
                              : nearLimit
                                ? 'text-amber-700 font-medium'
                                : 'text-stone-500'
                          }`}
                        >
                          {len}/{MAX_POST_CHARS}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePost(idx, -1)}
                          title="Geser ke atas"
                          className="p-1 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === posts.length - 1}
                          onClick={() => handleMovePost(idx, 1)}
                          title="Geser ke bawah"
                          className="p-1 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(postText, `post-${idx}`)}
                          title="Salin post ini"
                          className="p-1 text-stone-500 hover:text-[#1E3A8A] cursor-pointer"
                        >
                          {copiedKey === `post-${idx}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePost(idx)}
                          title="Hapus post"
                          className="p-1 text-stone-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={4}
                      value={postText}
                      onChange={(e) => handleUpdatePost(idx, e.target.value)}
                      placeholder={
                        idx === 0
                          ? 'Tulis kalimat pembuka yang langsung memancing rasa penasaran...'
                          : 'Lanjutkan alur cerita secara alami tanpa penomoran...'
                      }
                      className="w-full px-3 py-2 bg-white border border-stone-300 text-sm text-stone-900 leading-relaxed focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                );
              })}
            </div>

            {saveError && (
              <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
                {saveError}
              </div>
            )}
            {saveNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {saveNotice}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-stone-200">
              <div className="text-[11px] text-stone-500">
                {hasOverLimitPost ? (
                  <span className="text-red-700 font-medium">
                    Ada post melebihi {MAX_POST_CHARS} karakter. Ringkas sebelum menyimpan.
                  </span>
                ) : (
                  <span>
                    Total {posts.filter((p) => p.trim()).length} post berisi teks · Disimpan terpisah dari antrean IG/Reels
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={handleResetEditor}
                    className="px-3.5 py-2.5 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer"
                  >
                    Tulis Baru
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || hasOverLimitPost}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{editingId ? 'Simpan Perubahan' : 'Simpan Utas Baru'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
