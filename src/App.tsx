import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Camera,
  Columns3,
  Download,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnalyticsScorecardView } from './components/AnalyticsScorecardView';
import { BatchingBoardView } from './components/BatchingBoardView';
import { BlueprintDocsView } from './components/BlueprintDocsView';
import { CommandCenterView } from './components/CommandCenterView';
import { ContentStudioDrawer } from './components/ContentStudioDrawer';
import { DailyStoryModal } from './components/DailyStoryModal';
import { NewsToContentModal } from './components/NewsToContentModal';
import { YoutubeToContentModal } from './components/YoutubeToContentModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ResearchVaultView } from './components/ResearchVaultView';
import { ShowcaseVaultView } from './components/ShowcaseVaultView';
import { StudioTeleprompterModal } from './components/StudioTeleprompterModal';
import { TeamAccessView } from './components/TeamAccessView';
import { TeleprompterRemoteController } from './components/TeleprompterRemoteController';
import { auth, googleProvider } from './firebase';
import {
  createContentItem,
  createPortfolioAsset,
  createWeeklySnapshot,
  deleteContentItem,
  deleteWeeklySnapshot,
  ensureOwnWorkspaceAndProfile,
  findAssignedWorkspacesForAssistant,
  getMissingBlueprintBatch10,
  importBlueprintBatch10,
  inviteAssistantToWorkspace,
  markPortfolioAssetRecycled,
  normalizeActorLabel,
  removeAssistantFromWorkspace,
  subscribeContentItems,
  subscribePortfolioAssets,
  subscribeWeeklySnapshots,
  subscribeWorkspace,
  subscribeWorkspaceMembers,
  updateContentItem,
  updateContentStage,
  updateUserActivePhase,
} from './services/firestoreService';
import type {
  ContentItem,
  ContentStage,
  PortfolioAsset,
  StrategyPhase,
  WeeklySnapshot,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from './types/creator';
import { generateReportPdf } from './utils/generateReportPdf';

type WorkspaceView =
  | 'command'
  | 'research'
  | 'batching'
  | 'showcase'
  | 'analytics'
  | 'team'
  | 'blueprint';

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'command', label: 'Command Center', icon: LayoutDashboard },
  { id: 'research', label: 'Research & Ide', icon: Sparkles },
  { id: 'batching', label: 'Batching & Jadwal', icon: Columns3 },
  { id: 'showcase', label: 'Showcase Vault', icon: Camera },
  { id: 'analytics', label: 'Analytics & Scorecard', icon: BarChart3 },
  { id: 'team', label: 'Akses Asisten', icon: Users },
  { id: 'blueprint', label: 'Blueprint & PDF', icon: BookOpen },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeView, setActiveView] = useState<WorkspaceView>('command');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('obeecreatives_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [showPublicBlueprint, setShowPublicBlueprint] = useState(false);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('obeecreatives_sidebar_collapsed', String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const [ownWorkspace, setOwnWorkspace] = useState<Workspace | null>(null);
  const [assignedWorkspaces, setAssignedWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);

  const [activePhase, setActivePhase] = useState<StrategyPhase>('phase-1');
  const [items, setItems] = useState<ContentItem[]>([]);
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>([]);
  const [assets, setAssets] = useState<PortfolioAsset[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [drawerTab, setDrawerTab] = useState<'research' | 'script' | 'article' | 'metrics'>(
    'research'
  );
  const [teleprompterSession, setTeleprompterSession] = useState<{
    queue: ContentItem[];
    initialId: string;
  } | null>(null);
  const [newsModalOpen, setNewsModalOpen] = useState(false);
  const [youtubeModalOpen, setYoutubeModalOpen] = useState(false);
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [batchingSubTab, setBatchingSubTab] = useState<'board' | 'threads'>('board');
  const [threadsSeedItem, setThreadsSeedItem] = useState<ContentItem | null>(null);
  const [remoteControllerOpen, setRemoteControllerOpen] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('remote') === 'teleprompter';
    } catch {
      return false;
    }
  });
  const [remoteRequestedWorkspaceId, setRemoteRequestedWorkspaceId] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('ws') || '';
    } catch {
      return '';
    }
  });
  const batchSyncAttemptedRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Step 1: Bootstrap user profile, own workspace, and check any shared assistant invitations
  useEffect(() => {
    if (!user) {
      setOwnWorkspace(null);
      setAssignedWorkspaces([]);
      setSelectedWorkspaceId(null);
      setActiveWorkspace(null);
      setMembers([]);
      setItems([]);
      setSnapshots([]);
      setAssets([]);
      return;
    }

    let cancelled = false;
    setDataLoading(true);
    setBootstrapError(null);

    void (async () => {
      try {
        const assigned = await findAssignedWorkspacesForAssistant(user.email);
        const { workspace } = await ensureOwnWorkspaceAndProfile(user, assigned.length === 0);
        if (cancelled) return;
        setOwnWorkspace(workspace);
        setAssignedWorkspaces(assigned);

        if (assigned.length > 0) {
          setSelectedWorkspaceId(assigned[0].ownerId);
          setActiveWorkspace(assigned[0]);
          setActivePhase(assigned[0].activePhase);
        } else {
          setSelectedWorkspaceId(workspace.ownerId);
          setActiveWorkspace(workspace);
          setActivePhase(workspace.activePhase);
        }
      } catch (err) {
        if (!cancelled) {
          setBootstrapError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat konfigurasi workspace Firestore.'
          );
          setDataLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const userRole: WorkspaceRole =
    user && selectedWorkspaceId && selectedWorkspaceId !== user.uid ? 'assistant' : 'owner';

  // Step 2: Subscribe to the active workspace + collections cleanly based on role
  useEffect(() => {
    if (!user || !selectedWorkspaceId) return;

    setDataLoading(true);
    const unsubWs = subscribeWorkspace(selectedWorkspaceId, (ws) => {
      if (ws) {
        setActiveWorkspace(ws);
        setActivePhase(ws.activePhase);
        if (ws.ownerId === user.uid) {
          setOwnWorkspace(ws);
        }
      }
    });

    const unsubMembers =
      userRole === 'owner'
        ? subscribeWorkspaceMembers(selectedWorkspaceId, setMembers)
        : () => {
            setMembers([]);
          };

    const userEmail = user.email || '';
    const unsubItems = subscribeContentItems(selectedWorkspaceId, userRole, userEmail, (data) => {
      setItems(data);
      setDataLoading(false);
    });
    const unsubSnaps = subscribeWeeklySnapshots(selectedWorkspaceId, userRole, userEmail, setSnapshots);
    const unsubAssets = subscribePortfolioAssets(selectedWorkspaceId, userRole, userEmail, setAssets);

    return () => {
      unsubWs();
      unsubMembers();
      unsubItems();
      unsubSnaps();
      unsubAssets();
    };
  }, [user, selectedWorkspaceId, userRole]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up diizinkan di browser.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const openNewContentDrawer = () => {
    setEditingItem(null);
    setDrawerTab('research');
    setDrawerOpen(true);
  };

  const openEditDrawer = (
    item: ContentItem,
    tab: 'research' | 'script' | 'article' | 'metrics' = 'research'
  ) => {
    setEditingItem(item);
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const workspaceOwnerId = selectedWorkspaceId || user?.uid || '';
  const remoteTargetWorkspaceId = remoteRequestedWorkspaceId || workspaceOwnerId;
  const sharedEmails = activeWorkspace?.assistantEmails || [];
  const actorLabel = user ? normalizeActorLabel(user) : 'Creator';
  const missingBatchCount = getMissingBlueprintBatch10(items).length;

  useEffect(() => {
    if (
      dataLoading ||
      bootstrapError ||
      !user ||
      !workspaceOwnerId ||
      userRole !== 'owner' ||
      !activeWorkspace
    ) {
      return;
    }

    const syncKey = `lm_batch10_synced_v2_${workspaceOwnerId}`;
    if (localStorage.getItem(syncKey) === '1') return;
    if (batchSyncAttemptedRef.current === workspaceOwnerId) return;

    batchSyncAttemptedRef.current = workspaceOwnerId;

    if (missingBatchCount === 0) {
      localStorage.setItem(syncKey, '1');
      return;
    }

    void importBlueprintBatch10(workspaceOwnerId, sharedEmails, actorLabel, items)
      .then(() => {
        localStorage.setItem(syncKey, '1');
      })
      .catch(() => {
        batchSyncAttemptedRef.current = null;
      });
  }, [
    dataLoading,
    bootstrapError,
    user,
    workspaceOwnerId,
    userRole,
    activeWorkspace,
    missingBatchCount,
    sharedEmails,
    actorLabel,
    items,
  ]);

  const handleSaveContent = async (
    payload: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!user || !workspaceOwnerId) return;
    if (existingId) {
      await updateContentItem(
        workspaceOwnerId,
        sharedEmails,
        actorLabel,
        userRole === 'owner',
        existingId,
        payload
      );
    } else {
      await createContentItem(workspaceOwnerId, sharedEmails, actorLabel, payload);
    }
  };

  const handleSaveBulkDrafts = async (
    drafts: Array<Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => {
    if (!user || !workspaceOwnerId) return;
    for (const draft of drafts) {
      await createContentItem(workspaceOwnerId, sharedEmails, actorLabel, draft);
    }
  };

  const handleSaveThread = async (
    payload: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<string> => {
    if (!user || !workspaceOwnerId) {
      throw new Error('Workspace belum siap. Muat ulang halaman.');
    }
    if (existingId) {
      await updateContentItem(
        workspaceOwnerId,
        sharedEmails,
        actorLabel,
        userRole === 'owner',
        existingId,
        payload
      );
      return existingId;
    }
    return createContentItem(workspaceOwnerId, sharedEmails, actorLabel, payload);
  };

  const handleConvertToThreads = (targetItem: ContentItem) => {
    setDrawerOpen(false);
    setThreadsSeedItem(targetItem);
    setBatchingSubTab('threads');
    setActiveView('batching');
  };

  const handleQuickCreateAndOpen = async (
    seed: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user || !workspaceOwnerId) return;
    const newId = await createContentItem(workspaceOwnerId, sharedEmails, actorLabel, seed);
    setEditingItem({
      ...seed,
      id: newId,
      ownerId: workspaceOwnerId,
      sharedEmails,
      lastEditedBy: actorLabel,
    });
    setDrawerTab('script');
    setDrawerOpen(true);
  };

  const handleRecyclePortfolioAsset = async (
    asset: PortfolioAsset,
    seed: Omit<ContentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user || !workspaceOwnerId) return;
    const newId = await createContentItem(workspaceOwnerId, sharedEmails, actorLabel, seed);
    await markPortfolioAssetRecycled(asset.id, newId, actorLabel);
    setEditingItem({
      ...seed,
      id: newId,
      ownerId: workspaceOwnerId,
      sharedEmails,
      lastEditedBy: actorLabel,
    });
    setDrawerTab('script');
    setDrawerOpen(true);
  };

  const handlePhaseChange = async (nextPhase: StrategyPhase) => {
    if (!user || userRole !== 'owner') return;
    setActivePhase(nextPhase);
    await updateUserActivePhase(user.uid, nextPhase);
  };

  const openTeleprompterForItem = (targetItem: ContentItem) => {
    const batchVideos = items.filter(
      (i) =>
        i.id !== targetItem.id &&
        i.stage === 'batching' &&
        (i.format === 'Reels' || i.format === 'Collab Reels' || i.format === 'TikTok')
    );
    setTeleprompterSession({
      queue: [targetItem, ...batchVideos],
      initialId: targetItem.id,
    });
  };

  const openBatchTeleprompter = () => {
    const batchVideos = items.filter(
      (i) =>
        i.stage === 'batching' &&
        (i.format === 'Reels' || i.format === 'Collab Reels' || i.format === 'TikTok')
    );
    const fallbackVideos =
      batchVideos.length > 0
        ? batchVideos
        : items.filter(
            (i) =>
              i.stage === 'script' &&
              (i.format === 'Reels' || i.format === 'Collab Reels' || i.format === 'TikTok')
          );
    if (fallbackVideos.length === 0) return;
    setTeleprompterSession({
      queue: fallbackVideos,
      initialId: fallbackVideos[0].id,
    });
  };

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeView)?.label || 'Command Center';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-5 w-40 bg-stone-200 animate-pulse" />
          <div className="h-24 w-full bg-stone-100 border border-stone-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    if (showPublicBlueprint) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
          <OfflineIndicator />
          <header className="no-print sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-stone-200">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 sm:gap-8">
              <span className="font-serif text-base sm:text-lg font-bold text-stone-900 whitespace-nowrap truncate">
                Lalu Mahendra · Creator OS
              </span>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <PWAInstallButton variant="compact" />
                <button
                  type="button"
                  onClick={() => setShowPublicBlueprint(false)}
                  className="px-3 sm:px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  Masuk ke Workspace
                </button>
              </div>
            </div>
          </header>
          <main className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 sm:py-10">
            <BlueprintDocsView />
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex flex-col justify-between">
        <OfflineIndicator />
        <header className="border-b border-stone-200 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 sm:gap-8">
            <span className="font-serif text-base sm:text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap">
              Lalu Mahendra
            </span>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() => generateReportPdf()}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-medium text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Unduh Laporan PDF</span>
                <span className="sm:hidden">PDF</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 sm:gap-12 items-center">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#1E3A8A] font-semibold mb-3">
              Creator OS · @lalumahendra × @obeecreatives × @obeephotography
            </p>
            <h1
              className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-900 leading-[1.15] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Ruang Kerja Khusus Kreator Berbasis Riset &amp; Analisis Metrik
            </h1>
            <p className="text-base text-stone-600 leading-relaxed mb-8">
              Terpisah sepenuhnya dari administrasi klien agensi. Dirancang untuk siklus
              kreator penuh waktu: gerbang riset topik, <strong>Formula 3-30-15</strong>,
              antrean <em>batching</em> 2,5 jam/minggu, daur ulang aset{' '}
              <strong>@obeephotography</strong>, serta kolaborasi aman bersama asisten.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-stone-700 border-t border-stone-200 pt-6">
              <div>
                <p className="font-semibold text-stone-900 mb-1">
                  01. Research-First &amp; Reframer AI
                </p>
                <p>Ubah topik teknis biasa menjadi angle Creative Director berotoritas.</p>
              </div>
              <div>
                <p className="font-semibold text-stone-900 mb-1">
                  02. Post-Publish Analytics Lab
                </p>
                <p>Lacak 3s Hold Rate, DM Shares/1K, Follow Conversion &amp; Scorecard.</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-stone-200 p-8 space-y-6">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-stone-900 mb-2">
                Masuk ke Workspace Cloud
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                Owner maupun Asisten terotorisasi masuk menggunakan akun Google masing-masing.
                Seluruh data tersimpan di Firebase Firestore (Spark Free Tier).
              </p>
            </div>

            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {signingIn ? 'Menghubungkan Akun...' : 'Masuk dengan Akun Google'}
            </button>

            <div className="pt-4 border-t border-stone-200 flex items-center justify-between text-xs">
              <span className="text-stone-500">Ingin meninjau dokumen strategi?</span>
              <button
                type="button"
                onClick={() => setShowPublicBlueprint(true)}
                className="font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
              >
                Buka Blueprint →
              </button>
            </div>
          </div>
        </main>

        <footer className="border-t border-stone-200 py-6 px-6 text-center text-xs text-stone-500">
          Lalu Mahendra Creator OS · Terpisah dari Sistem Komersil Agensi
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex">
      <OfflineIndicator />
      {/* Left Sidebar (Desktop: 256px expanded / 72px icon-only collapsed) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-stone-200 transition-all duration-200 z-30 ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`border-b border-stone-200 flex items-center ${
            sidebarCollapsed ? 'justify-center px-2 py-4' : 'justify-between gap-2 px-5 py-4'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="font-serif text-lg font-bold tracking-tight text-stone-900 truncate">
                Lalu Mahendra
              </div>
              <p className="text-xs text-stone-500 mt-0.5 truncate">
                {userRole === 'assistant'
                  ? `Mode Asisten · ${activeWorkspace?.ownerName || 'Owner'}`
                  : 'Creator OS · @lalumahendra'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar (Icon Only)'}
            aria-label={sidebarCollapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className={`flex-1 py-5 space-y-1 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-3'}`}>
          {NAV_ITEMS.map((nav) => {
            const Icon = nav.icon;
            const active = activeView === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                title={nav.label}
                aria-label={nav.label}
                onClick={() => setActiveView(nav.id)}
                className={`w-full flex items-center transition-colors cursor-pointer whitespace-nowrap ${
                  sidebarCollapsed
                    ? 'justify-center px-2 py-2.5'
                    : 'gap-3 px-3 py-2.5 text-sm font-medium text-left'
                } ${
                  active
                    ? 'bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                    : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span className="truncate">{nav.label}</span>}
              </button>
            );
          })}
          <div className="pt-4 mt-4 border-t border-stone-200 space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 text-[10px] uppercase tracking-wider font-semibold text-stone-400 mb-1">
                Studio Eksternal (Google AI Pro)
              </p>
            )}
            <a
              href="https://gemini.google.com/app"
              target="_blank"
              rel="noopener noreferrer"
              title="Buka Gemini App"
              aria-label="Buka Gemini App"
              className={`w-full flex items-center text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-[#1E3A8A] transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2'
              }`}
            >
              {sidebarCollapsed ? (
                <Sparkles className="w-4 h-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
              ) : (
                <>
                  <span>Buka Gemini App</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                </>
              )}
            </a>
            <a
              href="https://flow.google"
              target="_blank"
              rel="noopener noreferrer"
              title="Buka Google Flow"
              aria-label="Buka Google Flow"
              className={`w-full flex items-center text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-[#1E3A8A] transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2'
              }`}
            >
              {sidebarCollapsed ? (
                <ExternalLink className="w-4 h-4 shrink-0 text-stone-600" aria-hidden="true" />
              ) : (
                <>
                  <span>Buka Google Flow</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                </>
              )}
            </a>
            <button
              type="button"
              onClick={() => setRemoteControllerOpen(true)}
              title="Remote Teleprompter (Kontrol dari HP)"
              aria-label="Remote Teleprompter"
              className={`w-full flex items-center text-xs font-medium text-stone-700 hover:bg-[#F4F0E8] hover:text-[#1E3A8A] transition-colors whitespace-nowrap cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2'
              }`}
            >
              {sidebarCollapsed ? (
                <Smartphone className="w-4 h-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
              ) : (
                <>
                  <span>Remote Teleprompter</span>
                  <Smartphone className="w-3.5 h-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </nav>

        <div className={`border-t border-stone-200 ${sidebarCollapsed ? 'p-2 space-y-2' : 'p-4 space-y-4'}`}>
          {!sidebarCollapsed ? (
            <>
              {assignedWorkspaces.length > 0 && ownWorkspace && (
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-stone-500 mb-1.5">
                    Workspace Aktif
                  </label>
                  <select
                    value={selectedWorkspaceId || ownWorkspace.ownerId}
                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-stone-200 text-xs font-medium text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {assignedWorkspaces.map((ws) => (
                      <option key={ws.ownerId} value={ws.ownerId}>
                        Asisten: {ws.ownerName}
                      </option>
                    ))}
                    <option value={ownWorkspace.ownerId}>Workspace Pribadi</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-stone-500 mb-1.5">
                  Fase Aktif 90 Hari
                </label>
                <select
                  value={activePhase}
                  disabled={userRole !== 'owner'}
                  onChange={(e) => void handlePhaseChange(e.target.value as StrategyPhase)}
                  className="w-full px-2.5 py-1.5 bg-[#FBF9F5] border border-stone-200 text-xs font-medium text-stone-800 disabled:opacity-65 focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="phase-1">Fase 1 · Kalibrasi (Mg 1–4)</option>
                  <option value="phase-2">Fase 2 · Serialisasi (Mg 5–8)</option>
                  <option value="phase-3">Fase 3 · Flywheel (Mg 9–12+)</option>
                </select>
                {userRole !== 'owner' && (
                  <p className="text-[11px] text-stone-400 mt-1">Fase dikunci oleh Owner</p>
                )}
              </div>

              <PWAInstallButton variant="sidebar" />

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 truncate">
                    {user.displayName || 'Lalu Mahendra'}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">
                    {userRole === 'owner' ? 'Owner · ' : 'Asisten · '}
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title="Keluar akun"
                  aria-label="Keluar akun"
                  className="p-2 text-stone-500 hover:text-red-700 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-1">
              <span
                title={`Fase Aktif: ${
                  activePhase === 'phase-1'
                    ? 'Fase 1 Kalibrasi'
                    : activePhase === 'phase-2'
                      ? 'Fase 2 Serialisasi'
                      : 'Fase 3 Flywheel'
                }`}
                className="w-9 h-8 flex items-center justify-center bg-[#F4F0E8] border border-stone-200 text-[11px] font-mono font-semibold text-[#1E3A8A]"
              >
                {activePhase === 'phase-1' ? 'F1' : activePhase === 'phase-2' ? 'F2' : 'F3'}
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                title={`Keluar (${user.displayName || user.email || 'Akun'})`}
                aria-label="Keluar akun"
                className="p-2 text-stone-500 hover:text-red-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-stone-200 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <div className="font-serif text-base font-bold text-stone-900">
                  Lalu Mahendra
                </div>
                <p className="text-xs text-stone-500">
                  {userRole === 'assistant' ? 'Mode Asisten' : 'Creator OS'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Tutup menu"
                className="p-2 text-stone-500 hover:text-stone-900"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((nav) => {
                const Icon = nav.icon;
                const active = activeView === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => {
                      setActiveView(nav.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium cursor-pointer text-left ${
                      active
                        ? 'bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                        : 'text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 mt-3 border-t border-stone-200 space-y-1">
                <p className="px-3 text-[10px] uppercase tracking-wider font-semibold text-stone-400 mb-1">
                  Studio Eksternal (Google AI Pro)
                </p>
                <a
                  href="https://gemini.google.com/app"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileNavOpen(false)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-[#1E3A8A]"
                >
                  <span>Buka Gemini App</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                </a>
                <a
                  href="https://flow.google"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileNavOpen(false)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-[#1E3A8A]"
                >
                  <span>Buka Google Flow</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setRemoteControllerOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-[#F4F0E8] hover:text-[#1E3A8A] cursor-pointer"
                >
                  <span>Remote Teleprompter (HP)</span>
                  <Smartphone className="w-3.5 h-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                </button>
              </div>
            </nav>

            <div className="p-4 border-t border-stone-200 space-y-3 pb-safe">
              {assignedWorkspaces.length > 0 && ownWorkspace && (
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-stone-500 mb-1">
                    Workspace Aktif
                  </label>
                  <select
                    value={selectedWorkspaceId || ownWorkspace.ownerId}
                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-200 text-xs font-medium text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    {assignedWorkspaces.map((ws) => (
                      <option key={ws.ownerId} value={ws.ownerId}>
                        Asisten: {ws.ownerName}
                      </option>
                    ))}
                    <option value={ownWorkspace.ownerId}>Workspace Pribadi</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-stone-500 mb-1">
                  Fase Aktif 90 Hari
                </label>
                <select
                  value={activePhase}
                  disabled={userRole !== 'owner'}
                  onChange={(e) => void handlePhaseChange(e.target.value as StrategyPhase)}
                  className="w-full px-2.5 py-2 bg-[#FBF9F5] border border-stone-200 text-xs font-medium text-stone-800 disabled:opacity-65 focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="phase-1">Fase 1 · Kalibrasi (Mg 1–4)</option>
                  <option value="phase-2">Fase 2 · Serialisasi (Mg 5–8)</option>
                  <option value="phase-3">Fase 3 · Flywheel (Mg 9–12+)</option>
                </select>
              </div>

              <PWAInstallButton variant="sidebar" />

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full py-2.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 cursor-pointer min-h-[40px]"
              >
                Keluar ({user.displayName || 'Akun'})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Bar Contract: Breadcrumb on Left, Actions on Right */}
        <header className="no-print sticky top-0 z-20 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-stone-200">
          <div className="px-4 sm:px-6 py-2.5 sm:py-3.5 min-h-[60px] sm:min-h-[68px] flex items-center justify-between gap-2 sm:gap-6">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden p-2 -ml-2 text-stone-700 hover:bg-stone-100 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              <div className="text-sm text-stone-500 truncate">
                <span className="hidden sm:inline">
                  {userRole === 'assistant'
                    ? `Workspace ${activeWorkspace?.ownerName || 'Lalu Mahendra'} (Asisten)`
                    : 'Creator OS'}
                </span>
                <span className="hidden sm:inline mx-2" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-stone-900">{activeNavLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="compact" />
              {activeView !== 'research' && activeView !== 'batching' && (
                <button
                  type="button"
                  onClick={openNewContentDrawer}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Tambah Konten Riset</span>
                  <span className="sm:hidden">Tambah</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-8 max-w-[1240px] w-full mx-auto print-full">
          {bootstrapError ? (
            <div className="p-6 bg-white border border-red-200 space-y-3 max-w-2xl">
              <p className="text-xs uppercase tracking-wider text-red-700 font-semibold">
                Kendala Koneksi Workspace
              </p>
              <p className="text-sm text-stone-700 break-words">{bootstrapError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer"
              >
                Muat Ulang Halaman
              </button>
            </div>
          ) : dataLoading ? (
            <div className="space-y-4">
              <div className="h-10 w-64 bg-stone-200 animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 bg-white border border-stone-200 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeView === 'command' && (
                <CommandCenterView
                  items={items}
                  assets={assets}
                  activePhase={activePhase}
                  onOpenItem={openEditDrawer}
                  onCreateNew={openNewContentDrawer}
                  onNavigate={(v) => setActiveView(v)}
                  onStartBatchTeleprompter={openBatchTeleprompter}
                />
              )}

              {activeView === 'research' && (
                <ResearchVaultView
                  items={items}
                  missingBatchCount={missingBatchCount}
                  onImportBlueprintBatch={async () => {
                    if (!user || !workspaceOwnerId) return;
                    await importBlueprintBatch10(workspaceOwnerId, sharedEmails, actorLabel, items);
                    localStorage.setItem(`lm_batch10_synced_v2_${workspaceOwnerId}`, '1');
                  }}
                  onOpenItem={openEditDrawer}
                  onQuickCreateFromAngle={handleQuickCreateAndOpen}
                  onCreateBlank={openNewContentDrawer}
                />
              )}

              {activeView === 'batching' && (
                <BatchingBoardView
                  items={items}
                  onOpenItem={openEditDrawer}
                  onChangeStage={async (id, nextStage: ContentStage) => {
                    await updateContentStage(id, nextStage, actorLabel);
                  }}
                  onCreateNew={openNewContentDrawer}
                  onOpenTeleprompter={openTeleprompterForItem}
                  onStartBatchTeleprompter={openBatchTeleprompter}
                  initialSubTab={batchingSubTab}
                  threadsSeedItem={threadsSeedItem}
                  onClearThreadsSeed={() => setThreadsSeedItem(null)}
                  onOpenNewsModal={() => setNewsModalOpen(true)}
                  onOpenYoutubeModal={() => setYoutubeModalOpen(true)}
                  onOpenStoryModal={() => setStoryModalOpen(true)}
                  onConvertToThreads={handleConvertToThreads}
                  onSaveThread={handleSaveThread}
                  onDeleteThread={async (id) => {
                    await deleteContentItem(id);
                  }}
                  canDelete={userRole === 'owner'}
                />
              )}

              {activeView === 'showcase' && (
                <ShowcaseVaultView
                  assets={assets}
                  onRecycleAsset={handleRecyclePortfolioAsset}
                  onCreatePromptCard={handleQuickCreateAndOpen}
                  onAddAsset={async (asset) => {
                    await createPortfolioAsset(
                      workspaceOwnerId,
                      sharedEmails,
                      actorLabel,
                      asset
                    );
                  }}
                />
              )}

              {activeView === 'analytics' && (
                <AnalyticsScorecardView
                  items={items}
                  snapshots={snapshots}
                  activePhase={activePhase}
                  canDeleteSnapshot={userRole === 'owner'}
                  onOpenItem={openEditDrawer}
                  onSaveSnapshot={async (snap) => {
                    await createWeeklySnapshot(
                      workspaceOwnerId,
                      sharedEmails,
                      actorLabel,
                      snap
                    );
                  }}
                  onDeleteSnapshot={async (id) => {
                    await deleteWeeklySnapshot(id);
                  }}
                />
              )}

              {activeView === 'team' && (
                <TeamAccessView
                  activeWorkspace={activeWorkspace}
                  userRole={userRole}
                  members={members}
                  currentUserEmail={user.email || ''}
                  onInviteAssistant={async (email, displayName) => {
                    await inviteAssistantToWorkspace(
                      user,
                      activeWorkspace?.assistantEmails || [],
                      email,
                      displayName
                    );
                  }}
                  onRemoveAssistant={async (memberId, email) => {
                    await removeAssistantFromWorkspace(
                      user,
                      activeWorkspace?.assistantEmails || [],
                      memberId,
                      email
                    );
                  }}
                />
              )}

              {activeView === 'blueprint' && <BlueprintDocsView />}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {(
            [
              { id: 'command', label: 'Beranda', icon: LayoutDashboard },
              { id: 'research', label: 'Riset', icon: Sparkles },
              { id: 'batching', label: 'Batching', icon: Columns3 },
              { id: 'analytics', label: 'Metrik', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                  active ? 'text-[#1E3A8A] font-semibold' : 'text-stone-500'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
              activeView === 'showcase' || activeView === 'team' || activeView === 'blueprint'
                ? 'text-[#1E3A8A] font-semibold'
                : 'text-stone-500'
            }`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span>Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Studio Slide-Over Drawer */}
      <ContentStudioDrawer
        item={editingItem}
        isOpen={drawerOpen}
        initialTab={drawerTab}
        canDelete={userRole === 'owner'}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveContent}
        onDelete={async (id) => {
          await deleteContentItem(id);
        }}
        onCreateFollowUp={handleQuickCreateAndOpen}
        onOpenTeleprompter={openTeleprompterForItem}
        onConvertToThreads={handleConvertToThreads}
      />

      {/* News-to-Content Modal (Buat dari Berita) */}
      <NewsToContentModal
        isOpen={newsModalOpen}
        onClose={() => setNewsModalOpen(false)}
        onSaveDrafts={handleSaveBulkDrafts}
        onOpenTeleprompter={openTeleprompterForItem}
      />

      {/* YouTube-to-Content Modal (Buat dari YouTube) */}
      <YoutubeToContentModal
        isOpen={youtubeModalOpen}
        onClose={() => setYoutubeModalOpen(false)}
        onSaveDrafts={handleSaveBulkDrafts}
        onOpenTeleprompter={openTeleprompterForItem}
      />

      {/* Daily Story AI Modal (4 Frame · 9:16) */}
      <DailyStoryModal
        isOpen={storyModalOpen}
        items={items}
        onClose={() => setStoryModalOpen(false)}
        onSaveDraft={async (draft) => {
          await handleSaveBulkDrafts([draft]);
        }}
      />

      {/* Fullscreen Studio Teleprompter */}
      <StudioTeleprompterModal
        isOpen={teleprompterSession !== null}
        queue={teleprompterSession?.queue || []}
        initialItemId={teleprompterSession?.initialId || ''}
        workspaceId={workspaceOwnerId}
        onOpenRemoteController={() => {
          setTeleprompterSession(null);
          setRemoteControllerOpen(true);
        }}
        onClose={() => setTeleprompterSession(null)}
        onChangeStage={async (id, nextStage) => {
          await updateContentStage(id, nextStage, actorLabel);
        }}
        onSaveScript={async (updatedItem, patch) => {
          const nextItem: ContentItem = {
            ...updatedItem,
            ...patch,
          };
          setTeleprompterSession((prev) =>
            prev
              ? {
                  ...prev,
                  queue: prev.queue.map((q) => (q.id === updatedItem.id ? nextItem : q)),
                }
              : null
          );
          if (editingItem && editingItem.id === updatedItem.id) {
            setEditingItem(nextItem);
          }
          if (!updatedItem.id.startsWith('draft-') && user && workspaceOwnerId) {
            const { id: _id, ownerId: _ownerId, createdAt: _c, updatedAt: _u, ...rest } = nextItem;
            await updateContentItem(
              workspaceOwnerId,
              sharedEmails,
              actorLabel,
              userRole === 'owner',
              updatedItem.id,
              rest
            );
          }
        }}
      />

      {/* Handheld Phone Remote Controller for Solo Shooting */}
      <TeleprompterRemoteController
        isOpen={remoteControllerOpen && Boolean(remoteTargetWorkspaceId)}
        workspaceId={remoteTargetWorkspaceId}
        onSwitchWorkspace={(scannedWorkspaceId) => {
          setRemoteRequestedWorkspaceId(scannedWorkspaceId);
        }}
        onClose={() => {
          setRemoteControllerOpen(false);
          setRemoteRequestedWorkspaceId('');
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('remote') || url.searchParams.has('ws')) {
              url.searchParams.delete('remote');
              url.searchParams.delete('ws');
              window.history.replaceState({}, '', `${url.pathname}${url.search}`);
            }
          } catch {
            // ignore history restrictions
          }
        }}
      />
    </div>
  );
}
