import {
  Calendar,
  ExternalLink,
  MessageSquareText,
  Newspaper,
  Play,
  Plus,
  Smartphone,
  Youtube,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { WEEKLY_SCHEDULE } from '../data/reportData';
import {
  PILLAR_META,
  STAGE_META,
  type ContentItem,
  type ContentStage,
} from '../types/creator';
import { ThreadsStudioView } from './ThreadsStudioView';

interface BatchingBoardViewProps {
  items: ContentItem[];
  onOpenItem: (item: ContentItem, tab?: 'research' | 'script' | 'article' | 'metrics') => void;
  onChangeStage: (itemId: string, nextStage: ContentStage) => Promise<void>;
  onCreateNew: () => void;
  onOpenTeleprompter?: (item: ContentItem) => void;
  onStartBatchTeleprompter?: () => void;
  initialSubTab?: 'board' | 'threads';
  threadsSeedItem?: ContentItem | null;
  onClearThreadsSeed?: () => void;
  onOpenNewsModal?: () => void;
  onOpenYoutubeModal?: () => void;
  onOpenStoryModal?: () => void;
  onConvertToThreads?: (item: ContentItem) => void;
  onSaveThread?: (
    payload: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  onDeleteThread?: (itemId: string) => Promise<void>;
  canDelete?: boolean;
}

export function BatchingBoardView({
  items,
  onOpenItem,
  onChangeStage,
  onCreateNew,
  onOpenTeleprompter,
  onStartBatchTeleprompter,
  initialSubTab = 'board',
  threadsSeedItem = null,
  onClearThreadsSeed,
  onOpenNewsModal,
  onOpenYoutubeModal,
  onOpenStoryModal,
  onConvertToThreads,
  onSaveThread,
  onDeleteThread,
  canDelete = true,
}: BatchingBoardViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'board' | 'threads'>(initialSubTab);
  const [activeMobileStage, setActiveMobileStage] = useState<ContentStage>('research');

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (threadsSeedItem) {
      setActiveSubTab('threads');
    }
  }, [threadsSeedItem]);

  const boardItems = items.filter((i) => i.format !== 'Threads');
  const threadsCount = items.filter((i) => i.format === 'Threads').length;
  const batchVideoCount = boardItems.filter(
    (i) =>
      i.stage === 'batching' &&
      (i.format === 'Reels' || i.format === 'Collab Reels' || i.format === 'TikTok')
  ).length;

  const renderKanbanCard = (item: ContentItem) => (
    <div key={item.id} className="bg-white border border-stone-200 p-3.5 space-y-2.5">
      <div className="text-[11px] text-stone-500 flex items-center justify-between gap-1">
        <span className="truncate">
          {PILLAR_META[item.pillar].shortLabel} · {item.format}
        </span>
        {item.scheduledDate && (
          <span className="font-mono tabular-nums text-[#1E3A8A] shrink-0">
            {item.scheduledDate}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() =>
          onOpenItem(item, item.stage === 'published' ? 'metrics' : 'script')
        }
        className="text-left w-full text-sm sm:text-xs font-semibold text-stone-900 hover:text-[#1E3A8A] leading-snug cursor-pointer"
      >
        {item.title}
      </button>

      <p className="text-[11px] text-stone-500 truncate">{item.targetAccount}</p>

      {onOpenTeleprompter &&
        (item.format === 'Reels' || item.format === 'Collab Reels' || item.format === 'TikTok') &&
        (item.stage === 'script' || item.stage === 'batching') && (
          <button
            type="button"
            onClick={() => onOpenTeleprompter(item)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-stone-900 text-white hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Teleprompter</span>
          </button>
        )}

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => onOpenItem(item, 'article')}
          className="w-full px-2.5 py-1.5 text-[11px] font-medium bg-[#F4F0E8] border border-stone-200 text-stone-800 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer text-left flex items-center justify-between"
        >
          <span>Artikel SEO &amp; FB</span>
          <span className="font-mono text-[10px] text-[#1E3A8A]">
            {item.facebookPost ? 'SEO+FB ✓' : item.seoArticle ? 'SEO ✓' : 'Convert →'}
          </span>
        </button>

        {onConvertToThreads && (
          <button
            type="button"
            onClick={() => {
              onConvertToThreads(item);
              setActiveSubTab('threads');
            }}
            className="w-full px-2.5 py-1.5 text-[11px] font-medium bg-[#FBF9F5] border border-stone-200 text-stone-700 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="w-3 h-3" aria-hidden="true" />
              <span>Buat Utas Threads</span>
            </span>
            <span className="font-mono text-[10px] text-stone-500">Utas →</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
        <select
          aria-label={`Ubah tahap ${item.title}`}
          value={item.stage}
          onChange={(e) =>
            void onChangeStage(item.id, e.target.value as ContentStage)
          }
          className="w-full text-xs sm:text-[11px] px-2.5 py-2 sm:py-1 bg-[#FBF9F5] border border-stone-200 text-stone-700 focus:outline-none focus:border-[#1E3A8A] cursor-pointer min-h-[40px] sm:min-h-0"
        >
          {STAGE_META.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        {item.driveAssetUrl && (
          <a
            href={item.driveAssetUrl}
            target="_blank"
            rel="noreferrer"
            title="Buka Aset Drive"
            className="p-2 sm:p-1 text-stone-500 hover:text-[#1E3A8A] shrink-0"
          >
            <ExternalLink className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );

  const mobileStageMeta =
    STAGE_META.find((s) => s.id === activeMobileStage) || STAGE_META[0];
  const mobileStageItems = boardItems.filter((i) => i.stage === activeMobileStage);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500 mb-1">
            Sistem Batching 2,5 Jam / Minggu · 1-to-Many
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900">
            Papan Produksi &amp; Antrean Publikasi
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onOpenNewsModal && (
            <button
              type="button"
              onClick={onOpenNewsModal}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-900 bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat dari Berita</span>
            </button>
          )}
          {onOpenYoutubeModal && (
            <button
              type="button"
              onClick={onOpenYoutubeModal}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-900 bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Youtube className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat dari YouTube</span>
            </button>
          )}
          {onOpenStoryModal && (
            <button
              type="button"
              onClick={onOpenStoryModal}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-900 bg-[#F4F0E8] border border-stone-300 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Story Harian AI (9:16)</span>
            </button>
          )}
          {batchVideoCount > 0 && onStartBatchTeleprompter && (
            <button
              type="button"
              onClick={onStartBatchTeleprompter}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Teleprompter Batch ({batchVideoCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Konten Baru</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs: Papan Produksi | Threads Studio */}
      <div
        className="flex items-center gap-2 border-b border-stone-200 overflow-x-auto"
        role="tablist"
        aria-label="Sub-halaman antrean produksi"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'board'}
          onClick={() => setActiveSubTab('board')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'board'
              ? 'border-[#1E3A8A] text-[#1E3A8A]'
              : 'border-transparent text-stone-500 hover:text-stone-900'
          }`}
        >
          <span>Papan Produksi</span>
          <span className="font-mono tabular-nums text-[11px] opacity-80">
            {boardItems.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'threads'}
          onClick={() => setActiveSubTab('threads')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'threads'
              ? 'border-[#1E3A8A] text-[#1E3A8A]'
              : 'border-transparent text-stone-500 hover:text-stone-900'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Threads Studio</span>
          <span className="font-mono tabular-nums text-[11px] opacity-80">
            {threadsCount}
          </span>
        </button>
      </div>

      {activeSubTab === 'threads' && onSaveThread ? (
        <ThreadsStudioView
          items={items}
          initialSourceItem={threadsSeedItem}
          onClearInitialSource={onClearThreadsSeed}
          onSaveThread={onSaveThread}
          onDeleteThread={onDeleteThread}
          canDelete={canDelete}
          onOpenNewsModal={onOpenNewsModal}
        />
      ) : (
        <div className="space-y-8">
          {/* Mobile Stage Switcher + Single-Column View (< md) */}
          <div className="md:hidden space-y-4">
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Tahap produksi konten"
            >
              {STAGE_META.map((stage) => {
                const count = boardItems.filter((i) => i.stage === stage.id).length;
                const active = stage.id === activeMobileStage;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveMobileStage(stage.id)}
                    className={`px-3 py-2 text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <span>{stage.label}</span>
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

            <div className="bg-[#F4F0E8]/60 border border-stone-200 p-4 space-y-3">
              <div className="pb-2.5 border-b border-stone-200">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-900">
                    {mobileStageMeta.label}
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#1E3A8A]">
                    {mobileStageItems.length} item
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-0.5">{mobileStageMeta.description}</p>
              </div>

              {mobileStageItems.length === 0 ? (
                <p className="text-xs text-stone-400 italic py-8 text-center">
                  Belum ada kartu di tahap ini
                </p>
              ) : (
                <div className="space-y-3">{mobileStageItems.map(renderKanbanCard)}</div>
              )}
            </div>
          </div>

          {/* Tablet & Desktop Responsive Kanban Grid (md+) */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-start">
            {STAGE_META.map((stage) => {
              const columnItems = boardItems.filter((i) => i.stage === stage.id);
              return (
                <div
                  key={stage.id}
                  className="bg-[#F4F0E8]/60 border border-stone-200 p-3 flex flex-col gap-3 min-h-[320px] xl:min-h-[380px]"
                >
                  <div className="pb-2.5 border-b border-stone-200">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-900">
                        {stage.label}
                      </h2>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#1E3A8A]">
                        {columnItems.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5">{stage.description}</p>
                  </div>

                  {columnItems.length === 0 ? (
                    <p className="text-xs text-stone-400 italic py-6 text-center">
                      Belum ada kartu
                    </p>
                  ) : (
                    <div className="space-y-2.5">{columnItems.map(renderKanbanCard)}</div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Weekly 3-Account Rhythm Reference */}
          <div className="p-4 sm:p-6 bg-white border border-stone-200">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
          <h2 className="font-serif text-lg font-semibold text-stone-900">
            Ritme Jadwal Mingguan Sinergi 3 Akun
          </h2>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-stone-200 border-t border-stone-200">
          {WEEKLY_SCHEDULE.map((row) => (
            <div key={row.day} className="py-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-stone-900">{row.day}</span>
                <span className="font-mono text-xs text-[#1E3A8A]">{row.account}</span>
              </div>
              <p className="text-xs text-stone-800">
                <span className="font-medium">{row.format}</span> ·{' '}
                <span className="text-stone-500">{row.pillar}</span>
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">{row.goal}</p>
            </div>
          ))}
        </div>

        {/* Tablet & Desktop Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-[#F4F0E8] text-stone-700 text-xs uppercase tracking-wider">
                <th className="py-2.5 px-3 font-semibold">Hari</th>
                <th className="py-2.5 px-3 font-semibold">Akun &amp; Collab</th>
                <th className="py-2.5 px-3 font-semibold">Format &amp; Pilar</th>
                <th className="py-2.5 px-3 font-semibold">Tujuan Algoritmik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {WEEKLY_SCHEDULE.map((row) => (
                <tr key={row.day} className="align-top">
                  <td className="py-3 px-3 font-semibold text-stone-900 whitespace-nowrap">
                    {row.day}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-[#1E3A8A] whitespace-nowrap">
                    {row.account}
                  </td>
                  <td className="py-3 px-3 text-stone-800">
                    <span className="font-medium">{row.format}</span> —{' '}
                    <span className="text-stone-500">{row.pillar}</span>
                  </td>
                  <td className="py-3 px-3 text-stone-600">{row.goal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          </div>
        </div>
      )}
    </div>
  );
}
