export interface ReframedAngle {
  title: string;
  hook3s: string;
  angleType: string;
  whyItWorks: string;
}

export interface GeneratedScriptPack {
  hook3s: string;
  body30s: string;
  cta15s: string;
  carouselOutline: string;
  seoCaption: string;
  hashtags: string;
}

export interface AiDiagnosisResult {
  verdict: string;
  diagnosis: string;
  nextAction: string;
  followUpEpisodeTitle: string;
  followUpHook: string;
}

export interface UrlIngestResult {
  sourceTitle: string;
  summaryInsight: string;
  angles: ReframedAngle[];
}

export interface RehookVariation {
  style: string;
  hook3s: string;
  visualCue: string;
  whyStronger: string;
}

export interface RehookResult {
  diagnosisNote: string;
  rehooks: RehookVariation[];
}

export interface BenchmarkPoint {
  metricLabel: string;
  finding: string;
  sourceName: string;
  year: string;
  comparisonAngle: string;
}

export interface BenchmarkSource {
  title: string;
  url: string;
}

export interface BenchmarkResult {
  searchFocus: string;
  benchmarks: BenchmarkPoint[];
  sources: BenchmarkSource[];
}

function cleanClientAiError(raw: string | undefined, status: number): string {
  if (!raw) {
    if (status === 503) {
      return 'Server AI Gemini sedang padat sementara (503). Silakan coba klik ulang beberapa detik lagi.';
    }
    if (status === 504 || status === 502) {
      return 'Server membutuhkan waktu terlalu lama saat menghubungi AI. Silakan coba klik ulang.';
    }
    return 'Gagal memproses permintaan AI.';
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.toLowerCase().includes('high demand')) {
    return 'Server AI Gemini sedang padat sementara (503). Sistem sudah mencoba ulang otomatis—silakan coba lagi beberapa detik lagi.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Batas permintaan AI sementara tercapai (429). Tunggu 30–60 detik lalu coba lagi.';
  }
  return raw;
}

async function postAi<T>(body: Record<string, unknown>, timeoutMs = 16000): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Perangkat Anda sedang offline. Sambungkan internet untuk memakai fitur AI.');
  }

  const maxAttempts = 3;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const retryDelayMs = attempt === 0 ? 750 : 1650;

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      window.clearTimeout(timer);

      let data: (T & { error?: string }) | null = null;
      try {
        data = (await res.json()) as T & { error?: string };
      } catch {
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }
        throw new Error(cleanClientAiError(undefined, res.status));
      }

      if (!res.ok) {
        const canRetryTransient =
          (res.status === 502 || res.status === 503 || res.status === 504) &&
          attempt < maxAttempts - 1;
        const canRetryBurstRateLimit = res.status === 429 && attempt === 0;
        if (canRetryTransient || canRetryBurstRateLimit) {
          await new Promise((r) => setTimeout(r, res.status === 429 ? 1800 : retryDelayMs));
          continue;
        }
        throw new Error(cleanClientAiError(data?.error, res.status));
      }

      return data as T;
    } catch (err) {
      window.clearTimeout(timer);
      lastErr = err;
      const isNetworkOrAbort =
        err instanceof TypeError ||
        (err instanceof DOMException && err.name === 'AbortError');
      if (isNetworkOrAbort && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }
      if (isNetworkOrAbort) {
        throw new Error(
          'Koneksi ke server AI terputus atau melewati batas waktu (Failed to fetch). Pastikan koneksi internet stabil lalu klik tombol ulang.'
        );
      }
      throw err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Gagal menghubungi server AI. Silakan coba lagi.');
}

export async function requestAngleReframe(params: {
  rawTopic: string;
  pillar: string;
  researchSource: string;
}): Promise<{ angles: ReframedAngle[] }> {
  return postAi<{ angles: ReframedAngle[] }>({
    action: 'reframe',
    ...params,
  });
}

export async function requestUrlIngest(params: {
  url: string;
  pillar: string;
}): Promise<UrlIngestResult> {
  return postAi<UrlIngestResult>({
    action: 'ingest-url',
    ...params,
  });
}

export async function requestRehooks(params: {
  title: string;
  pillar: string;
  currentHook: string;
  diagnosis: string;
  holdRate3s: number;
  views: number;
  shares: number;
}): Promise<RehookResult> {
  return postAi<RehookResult>({
    action: 'rehook',
    ...params,
  });
}

export async function requestScriptPack(params: {
  title: string;
  pillar: string;
  targetAccount: string;
  format: string;
  researchSource: string;
  researchInsight: string;
  audienceTier: string;
  viralTrigger: string;
}): Promise<GeneratedScriptPack> {
  return postAi<GeneratedScriptPack>({
    action: 'script',
    ...params,
  });
}

export async function requestPostDiagnosis(params: {
  title: string;
  pillar: string;
  views: number;
  reach: number;
  nonFollowerPct: number;
  holdRate3s: number;
  avgWatchPct: number;
  shares: number;
  saves: number;
  profileVisits: number;
  newFollows: number;
}): Promise<AiDiagnosisResult> {
  return postAi<AiDiagnosisResult>({
    action: 'diagnose',
    ...params,
  });
}

export type PhotoPromptFormat = 'carousel-4x5' | 'reels-9x16' | 'product-studio';

export interface FlowAnimationPack {
  animatePosterLockTextEn: string;
  framesToVideoTransitionEn: string;
  cleanPlateRemoveTextEn: string;
}

export interface PhotoPromptResult {
  formatSpec: string;
  aspectRatioFlag: string;
  mainPromptEn: string;
  posterHeadlineId: string;
  posterSubtextId: string;
  posterBadgeId: string;
  negativePromptEn: string;
  combinedReadyPrompt: string;
  geminiFlowGuideId: string[];
  flowAnimationPack?: FlowAnimationPack;
}

export type BrollMotionStyle =
  | 'dynamic-reels-cut'
  | 'product-macro-motion'
  | 'studio-bts-documentary'
  | 'founder-authority-cut'
  | 'poster-animate-lock-text'
  | 'frames-to-video-transition';

export interface BrollClipPrompt {
  sceneOrder: number;
  segmentTiming: string;
  durationSec: string;
  flowMode: string;
  cameraMotion: string;
  shotGoalId: string;
  veoPromptEn: string;
  overlayTextId: string;
  sfxCueId: string;
}

export interface BrollPromptResult {
  aspectRatio: '9:16' | '16:9';
  motionStyleLabel: string;
  strategyNoteId: string;
  clips: BrollClipPrompt[];
  assemblyGuideId: string[];
}

export async function requestCredibleBenchmarks(params: {
  topic: string;
  pillar: string;
  summary: string;
  sourceUrl?: string;
}): Promise<BenchmarkResult> {
  return postAi<BenchmarkResult>({
    action: 'benchmarks',
    ...params,
  });
}

export async function requestPhotoPrompt(params: {
  title: string;
  visualFormat: PhotoPromptFormat;
  aestheticPreset: string;
  targetAccount: string;
  pillar?: string;
  contextNote?: string;
  referenceWork?: string;
}): Promise<PhotoPromptResult> {
  return postAi<PhotoPromptResult>({
    action: 'photo-prompt',
    ...params,
  });
}

export type BrollClipMotionEffect =
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-sweep'
  | 'punch-zoom'
  | 'clean-cut';

export interface FootageFrameInput {
  timestampSec: number;
  timeLabel: string;
  base64Jpeg: string;
}

export interface FootageRecommendation {
  clipOrder: number;
  startSec: number;
  endSec: number;
  timeRangeLabel: string;
  scriptPlacement: string;
  visualReasonId: string;
  recommendedMotion: BrollClipMotionEffect;
  recommendedSpeed: 1 | 1.25 | 1.5;
  overlayTextId: string;
  editorCueId: string;
}

export interface FootageAnalysisResult {
  footageSummaryId: string;
  editingPacingNoteId: string;
  recommendations: FootageRecommendation[];
}

export async function requestBrollPrompt(params: {
  title: string;
  targetAccount: string;
  pillar?: string;
  motionStyle?: BrollMotionStyle;
  aspectRatio?: '9:16' | '16:9';
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  contextNote?: string;
  referenceWork?: string;
}): Promise<BrollPromptResult> {
  return postAi<BrollPromptResult>({
    action: 'broll-prompt',
    ...params,
  });
}

export async function requestFootageAnalysis(params: {
  title: string;
  targetAccount: string;
  pillar?: string;
  durationSec: number;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  contextNote?: string;
  frames: FootageFrameInput[];
}): Promise<FootageAnalysisResult> {
  return postAi<FootageAnalysisResult>({
    action: 'analyze-footage',
    ...params,
  });
}

export interface SlideSubtitleItem {
  index: number;
  subtext: string;
  basisNote: string;
}

export interface SlideSubtitlesResult {
  researchSummaryId: string;
  slides: SlideSubtitleItem[];
  sources: BenchmarkSource[];
}

export async function requestSlideSubtitles(params: {
  title: string;
  pillar?: string;
  targetAccount?: string;
  researchSource?: string;
  researchInsight?: string;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  mode: 'single' | 'fill-empty' | 'all';
  targetSlideIndex?: number;
  slides: Array<{
    index: number;
    label: string;
    headline: string;
    body: string;
  }>;
}): Promise<SlideSubtitlesResult> {
  return postAi<SlideSubtitlesResult>({
    action: 'slide-subtitles',
    ...params,
  });
}

export interface SeoStatsHighlight {
  claim: string;
  sourceName: string;
  comparisonNote: string;
}

export interface SeoArticleResult {
  metaTitle: string;
  metaDescription: string;
  slug: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  authorityAngleSummary: string;
  statsHighlights: SeoStatsHighlight[];
  articleMarkdown: string;
  sources: BenchmarkSource[];
}

export type FacebookPostStyle = 'dahlan-story' | 'data-edukasi' | 'opini-diskusi';

export interface FacebookPostResult {
  postText: string;
  hookOptions: string[];
  engagementQuestion: string;
}

export async function requestSeoArticle(params: {
  title: string;
  pillar?: string;
  targetAccount?: string;
  researchSource?: string;
  researchInsight?: string;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  carouselOutline?: string;
  seoCaption?: string;
  hashtags?: string;
  reframeAuthority?: boolean;
  customDirection?: string;
}): Promise<SeoArticleResult> {
  return postAi<SeoArticleResult>(
    {
      action: 'seo-article',
      ...params,
    },
    36000
  );
}

export async function requestFacebookPost(params: {
  title: string;
  seoArticle: string;
  targetAccount?: string;
  pillar?: string;
  reframeAuthority?: boolean;
  postStyle?: FacebookPostStyle;
  articleUrl?: string;
}): Promise<FacebookPostResult> {
  return postAi<FacebookPostResult>(
    {
      action: 'facebook-post',
      ...params,
    },
    24000
  );
}



