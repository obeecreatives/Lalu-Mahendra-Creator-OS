import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import dns from 'dns/promises';
import net from 'net';

export interface AiReframeInput {
  action: 'reframe';
  rawTopic: string;
  pillar: string;
  researchSource: string;
}

export interface AiScriptInput {
  action: 'script';
  title: string;
  pillar: string;
  targetAccount: string;
  format: string;
  researchSource: string;
  researchInsight: string;
  audienceTier: string;
  viralTrigger: string;
}

export interface AiDiagnoseInput {
  action: 'diagnose';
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
}

export interface AiIngestUrlInput {
  action: 'ingest-url';
  url: string;
  pillar: string;
}

export interface AiRehookInput {
  action: 'rehook';
  title: string;
  pillar: string;
  currentHook: string;
  diagnosis: string;
  holdRate3s: number;
  views: number;
  shares: number;
}

export interface AiBenchmarkInput {
  action: 'benchmarks';
  topic: string;
  pillar: string;
  summary: string;
  sourceUrl?: string;
}

export type PhotoPromptFormat = 'carousel-4x5' | 'reels-9x16' | 'product-studio';

export type BrollMotionStyle =
  | 'dynamic-reels-cut'
  | 'product-macro-motion'
  | 'studio-bts-documentary'
  | 'founder-authority-cut'
  | 'poster-animate-lock-text'
  | 'frames-to-video-transition';

export interface AiPhotoPromptInput {
  action: 'photo-prompt';
  title: string;
  visualFormat: PhotoPromptFormat;
  aestheticPreset: string;
  targetAccount: string;
  pillar?: string;
  contextNote?: string;
  referenceWork?: string;
}

export interface AiBrollPromptInput {
  action: 'broll-prompt';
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

export interface AiAnalyzeFootageInput {
  action: 'analyze-footage';
  title: string;
  targetAccount: string;
  pillar?: string;
  durationSec: number;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  contextNote?: string;
  frames: FootageFrameInput[];
}

export interface SlideSubtitleTargetInput {
  index: number;
  label: string;
  headline: string;
  body: string;
}

export interface AiSlideSubtitlesInput {
  action: 'slide-subtitles';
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
  slides: SlideSubtitleTargetInput[];
}

export interface AiSeoArticleInput {
  action: 'seo-article';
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
}

export type FacebookPostStyle = 'dahlan-story' | 'data-edukasi' | 'opini-diskusi';

export interface AiFacebookPostInput {
  action: 'facebook-post';
  title: string;
  seoArticle: string;
  targetAccount?: string;
  pillar?: string;
  reframeAuthority?: boolean;
  postStyle?: FacebookPostStyle;
  articleUrl?: string;
}

export type AiRequestPayload =
  | AiReframeInput
  | AiScriptInput
  | AiDiagnoseInput
  | AiIngestUrlInput
  | AiRehookInput
  | AiBenchmarkInput
  | AiPhotoPromptInput
  | AiBrollPromptInput
  | AiAnalyzeFootageInput
  | AiSlideSubtitlesInput
  | AiSeoArticleInput
  | AiFacebookPostInput;

export class AiHttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AiHttpError';
    this.statusCode = statusCode;
  }
}

function getConfiguredGeminiKeys(): string[] {
  const keys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_BACKUP]
    .map((k) => (k || '').trim())
    .filter((k) => k && k !== 'MY_GEMINI_API_KEY');
  if (keys.length === 0) {
    throw new AiHttpError(
      500,
      'GEMINI_API_KEY belum dikonfigurasi. Silakan periksa panel Secrets di AI Studio atau Environment Variables di Vercel.'
    );
  }
  return Array.from(new Set(keys));
}

function createAiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface BackupProviderConfig {
  name: string;
  endpoint: string;
  modelsEndpoint: string;
  apiKey: string;
  models: string[];
}

const cachedBackupModel = new Map<string, string>();

function getBackupProvider(): BackupProviderConfig | null {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const customKey = (process.env.BACKUP_AI_API_KEY || '').trim();
  const configuredModel = (process.env.BACKUP_AI_MODEL || '').trim();

  if (customKey) {
    const rawBase = (
      process.env.BACKUP_AI_BASE_URL ||
      (groqKey ? 'https://api.groq.com/openai/v1' : 'https://openrouter.ai/api/v1')
    ).replace(/\/+$/, '');
    const baseWithoutChat = rawBase.replace(/\/chat\/completions$/, '');
    const endpoint = rawBase.endsWith('/chat/completions')
      ? rawBase
      : `${baseWithoutChat}/chat/completions`;
    const defaults = baseWithoutChat.includes('groq.com')
      ? ['openai/gpt-oss-120b', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b']
      : ['openai/gpt-oss-120b', 'google/gemini-2.5-flash'];
    const models = Array.from(
      new Set([configuredModel, ...defaults].filter(Boolean))
    );
    return {
      name: 'Backup AI Server',
      endpoint,
      modelsEndpoint: `${baseWithoutChat}/models`,
      apiKey: customKey,
      models,
    };
  }

  if (groqKey) {
    const defaults = [
      'openai/gpt-oss-120b',
      'llama-3.1-8b-instant',
      'openai/gpt-oss-20b',
    ];
    const models = Array.from(
      new Set([configuredModel, ...defaults].filter(Boolean))
    );
    return {
      name: 'Groq Backup Server',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      modelsEndpoint: 'https://api.groq.com/openai/v1/models',
      apiKey: groqKey,
      models,
    };
  }

  return null;
}

const CREATOR_PERSONA = `Anda adalah Expert Content Strategist pribadi untuk Lalu Mahendra Ali Akbar (@lalumahendra), Founder obeecreatives Group (@obeecreatives) & @obeephotography, Manajer Operasional Korporasi, serta Mentor di Millenial Job Center (MJC) Bakorwil III Malang & narasumber Kemenkop UKM.
Gaya komunikasi Lalu Mahendra:
- Berbasis bukti lapangan dan proyek nyata (studio foto/video produk, desain kemasan siap cetak, web, mentoring UMKM/mahasiswa, serta kepemimpinan tim & manajemen operasional nyata).
- Anti-tutorial dasar pemula dan anti-motivasi generik kosong. Selalu mengangkat sudut pandang Creative Director, Practitioner Leader (leader taktis vs. strategis, karakter vs. skill tim, sistem kerja), psikologi visual, dan realitas bisnis.
- Bahasa Indonesia lugas, tajam, berwibawa namun tetap membumi dan praktis.
- Selalu tulis nama agensi persis sebagai "obeecreatives" (huruf kecil semua dan menyatu tanpa spasi, kapitalisasi, atau singkatan).
- Selalu patuhi aturan algoritma modern: 3 detik pertama bebas basa-basi ("Halo teman-teman" dilarang keras), struktur padat 20-45 detik, memicu DM Shares dan Saves, serta maksimal 5 tagar niche.`;

interface ModelAttemptConfig {
  model: string;
  thinkingLevel: ThinkingLevel;
  maxAttemptMs: number;
}

// Keep total serverless execution safely inside Vercel Hobby's 10s timeout
const TOTAL_SERVER_BUDGET_MS = 9200;
const MODEL_COOLDOWN_MS = 45_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const modelCooldownUntil = new Map<string, number>();

function getCooldownKey(model: string, toolTag?: string): string {
  return toolTag ? `${model}:${toolTag}` : model;
}

function isModelInCooldown(model: string, toolTag?: string): boolean {
  const untilTool = modelCooldownUntil.get(getCooldownKey(model, toolTag));
  if (typeof untilTool === 'number' && Date.now() < untilTool) return true;
  if (toolTag) {
    const untilBase = modelCooldownUntil.get(model);
    if (typeof untilBase === 'number' && Date.now() < untilBase) return true;
  }
  return false;
}

function markModelCooldown(model: string, durationMs = MODEL_COOLDOWN_MS, toolTag?: string) {
  modelCooldownUntil.set(getCooldownKey(model, toolTag), Date.now() + durationMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`AI_TIMEOUT_${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function parseUpstreamError(err: unknown): { code: number; status: string; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const numericStatus =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 0;

  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; status?: string; message?: string };
    };
    if (parsed?.error) {
      return {
        code: parsed.error.code || numericStatus || 500,
        status: parsed.error.status || '',
        message: parsed.error.message || rawMessage,
      };
    }
  } catch {
    // Raw message is plain text
  }

  let inferredCode = numericStatus || 500;
  if (rawMessage.includes('AI_TIMEOUT')) inferredCode = 504;
  else if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')) inferredCode = 503;
  else if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) inferredCode = 429;
  else if (rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')) inferredCode = 403;
  else if (rawMessage.includes('400') || rawMessage.includes('API_KEY_INVALID')) inferredCode = 400;
  else if (rawMessage.includes('404') || rawMessage.includes('NOT_FOUND')) inferredCode = 404;

  return {
    code: inferredCode,
    status: '',
    message: rawMessage,
  };
}

function isTransientError(code: number, message: string): boolean {
  if (code === 503 || code === 429 || code === 500 || code === 502 || code === 504) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('temporarily') ||
    lower.includes('timeout') ||
    lower.includes('ai_timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset')
  );
}

export function formatReadableAiError(err: unknown): { statusCode: number; message: string } {
  if (err instanceof AiHttpError) {
    return { statusCode: err.statusCode, message: err.message };
  }

  const parsed = parseUpstreamError(err);

  if (parsed.code === 504 || parsed.message.includes('AI_TIMEOUT')) {
    return {
      statusCode: 504,
      message:
        'Respons server AI melebihi batas waktu karena trafik padat. Silakan klik tombol lagi untuk mencoba ulang.',
    };
  }

  if (parsed.code === 503 || parsed.status === 'UNAVAILABLE') {
    return {
      statusCode: 503,
      message:
        'Server AI Gemini sedang padat sementara (503). Sistem sudah mencoba ulang otomatis—silakan klik ulang beberapa detik lagi.',
    };
  }

  if (parsed.code === 429 || parsed.status === 'RESOURCE_EXHAUSTED') {
    return {
      statusCode: 429,
      message:
        'Batas permintaan AI sementara tercapai (429). Tunggu sekitar 30–60 detik sebelum mencoba lagi.',
    };
  }

  if (
    parsed.code === 403 ||
    parsed.code === 400 ||
    parsed.message.includes('API_KEY_INVALID') ||
    parsed.message.includes('API key not valid')
  ) {
    return {
      statusCode: parsed.code,
      message:
        'API key Gemini tidak valid atau belum memiliki akses. Periksa GEMINI_API_KEY di panel Secrets AI Studio / Environment Variables Vercel.',
    };
  }

  if (parsed.code === 404 || parsed.status === 'NOT_FOUND') {
    return {
      statusCode: 404,
      message: 'Model AI yang diminta tidak tersedia saat ini (404).',
    };
  }

  return {
    statusCode: parsed.code >= 400 && parsed.code < 600 ? parsed.code : 500,
    message: parsed.message || 'Terjadi kesalahan saat memproses permintaan AI.',
  };
}

function buildAttemptPlan(hasBackupProvider: boolean, toolTag?: string): ModelAttemptConfig[] {
  const plan: ModelAttemptConfig[] = [];

  if (!isModelInCooldown('gemini-4-hydrogen', toolTag)) {
    plan.push({
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.LOW,
      maxAttemptMs: hasBackupProvider ? 3000 : 3500,
    });
  }

  if (!isModelInCooldown('gemini-3.1-flash-lite', toolTag)) {
    plan.push({
      model: 'gemini-3.1-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      maxAttemptMs: hasBackupProvider ? 3200 : 4800,
    });
  }

  if (plan.length === 0 && !hasBackupProvider) {
    plan.push({
      model: 'gemini-3.1-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      maxAttemptMs: 5200,
    });
  }

  return plan;
}

async function discoverActiveBackupModel(
  provider: BackupProviderConfig,
  excludeModels: Set<string>,
  timeoutMs: number
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 1200));
  try {
    const res = await fetch(provider.modelsEndpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
      },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const candidates = (body.data || [])
      .filter((m) => m.id && m.active !== false && !excludeModels.has(m.id))
      .map((m) => m.id as string)
      .filter((id) => {
        const lower = id.toLowerCase();
        return (
          !lower.includes('whisper') &&
          !lower.includes('guard') &&
          !lower.includes('tts') &&
          !lower.includes('playai') &&
          !lower.includes('orpheus') &&
          !lower.includes('embed')
        );
      });

    if (candidates.length === 0) return null;

    const preferenceOrder = [
      'gpt-oss-120b',
      'llama-4',
      'llama-3.3',
      'qwen',
      'llama-3.1-8b-instant',
      'gpt-oss-20b',
    ];
    for (const pattern of preferenceOrder) {
      const hit = candidates.find((id) => id.toLowerCase().includes(pattern));
      if (hit) return hit;
    }
    return candidates[0];
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function sendBackupCompletion(
  provider: BackupProviderConfig,
  modelId: string,
  userPrompt: string,
  jsonContract: string,
  useJsonResponseFormat: boolean,
  timeoutMs: number
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; errText: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const bodyPayload: Record<string, unknown> = {
      model: modelId,
      temperature: 0.5,
      messages: [
        {
          role: 'system',
          content: `${CREATOR_PERSONA}\n\nPENTING: Kembalikan HANYA JSON murni yang valid tanpa teks pembuka/penutup atau markdown.\nStruktur JSON yang wajib dipenuhi:\n${jsonContract}`,
        },
        {
          role: 'user',
          content: userPrompt,
        },
      ],
    };
    if (useJsonResponseFormat) {
      bodyPayload.response_format = { type: 'json_object' };
    }

    const res = await fetch(provider.endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, status: res.status, errText };
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, status: 502, errText: `${provider.name} mengembalikan respons kosong.` };
    }
    return { ok: true, data: extractJsonObject(content) };
  } finally {
    clearTimeout(timer);
  }
}

async function callBackupJsonProvider(
  provider: BackupProviderConfig,
  userPrompt: string,
  jsonContract: string,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const deadline = Date.now() + timeoutMs;
  const cached = cachedBackupModel.get(provider.endpoint);
  const initialQueue = Array.from(new Set([cached, ...provider.models].filter(Boolean))) as string[];
  const triedModels = new Set<string>();
  let lastStatus = 502;
  let lastErrText = '';
  let discoveredOnce = false;

  const tryModel = async (modelId: string): Promise<Record<string, unknown> | null> => {
    triedModels.add(modelId);
    const rem = deadline - Date.now();
    if (rem < 600) return null;

    let attempt = await sendBackupCompletion(
      provider,
      modelId,
      userPrompt,
      jsonContract,
      true,
      rem
    );

    if (!attempt.ok && attempt.status === 400) {
      const lowerErr = attempt.errText.toLowerCase();
      if (lowerErr.includes('response_format') || lowerErr.includes('json')) {
        const rem2 = deadline - Date.now();
        if (rem2 >= 600) {
          attempt = await sendBackupCompletion(
            provider,
            modelId,
            userPrompt,
            jsonContract,
            false,
            rem2
          );
        }
      }
    }

    if (attempt.ok) {
      cachedBackupModel.set(provider.endpoint, modelId);
      return attempt.data;
    }

    lastStatus = attempt.status;
    lastErrText = attempt.errText;
    return null;
  };

  for (const modelId of initialQueue) {
    const result = await tryModel(modelId);
    if (result) return result;

    const lower = lastErrText.toLowerCase();
    const isMissingModel =
      lastStatus === 404 ||
      lower.includes('model_not_found') ||
      lower.includes('model_decommissioned') ||
      lower.includes('does not exist');

    if (isMissingModel && !discoveredOnce) {
      discoveredOnce = true;
      const rem = deadline - Date.now();
      if (rem >= 900) {
        const discovered = await discoverActiveBackupModel(provider, triedModels, rem);
        if (discovered) {
          const discoveredResult = await tryModel(discovered);
          if (discoveredResult) return discoveredResult;
        }
      }
    } else if (!isMissingModel) {
      break;
    }
  }

  throw new AiHttpError(
    lastStatus,
    `${provider.name} gagal (${lastStatus}): ${lastErrText.slice(0, 180)}`
  );
}

async function executeJsonAiTask<T extends Record<string, unknown>>(params: {
  buildGeminiParams: (model: string, thinkingLevel: ThinkingLevel) => GenerateContentParameters;
  backupTask?: {
    userPrompt: string;
    jsonContract: string;
  };
  parseGeminiText?: (rawText: string | undefined) => T;
  parseGeminiResponse?: (response: GenerateContentResponse) => T;
  budgetMs?: number;
  toolTag?: string;
  skipHydrogen?: boolean;
}): Promise<T> {
  const geminiKeys = getConfiguredGeminiKeys();
  const backupProvider = params.backupTask ? getBackupProvider() : null;
  let plan = buildAttemptPlan(!!backupProvider, params.toolTag);
  if (params.skipHydrogen) {
    plan = plan.filter((s) => s.model !== 'gemini-4-hydrogen');
  }
  const budgetMs = params.budgetMs ?? TOTAL_SERVER_BUDGET_MS;
  const deadline = Date.now() + budgetMs;
  const reserveBackupMs = backupProvider ? 2500 : 0;

  let lastError: unknown = new AiHttpError(
    429,
    'Batas permintaan AI sementara tercapai (429). Tunggu sekitar 30–60 detik sebelum mencoba lagi.'
  );
  let sawTransientError = plan.length === 0;

  for (const key of geminiKeys) {
    const ai = createAiClient(key);
    for (let i = 0; i < plan.length; i++) {
      const remainingForGemini = deadline - Date.now() - reserveBackupMs;
      if (remainingForGemini < 1200) break;

      const step = plan[i];
      const timeoutMs = Math.min(step.maxAttemptMs, remainingForGemini);

      try {
        const response = await withTimeout(
          ai.models.generateContent(params.buildGeminiParams(step.model, step.thinkingLevel)),
          timeoutMs
        );
        if (params.parseGeminiResponse) {
          return params.parseGeminiResponse(response);
        }
        if (params.parseGeminiText) {
          return params.parseGeminiText(response.text);
        }
        return extractJsonObject(response.text) as T;
      } catch (err) {
        lastError = err;
        const parsed = parseUpstreamError(err);
        if (!isTransientError(parsed.code, parsed.message)) {
          throw err;
        }
        sawTransientError = true;
        markModelCooldown(
          step.model,
          parsed.code === 429 ? RATE_LIMIT_COOLDOWN_MS : MODEL_COOLDOWN_MS,
          params.toolTag
        );
        if (i < plan.length - 1 && deadline - Date.now() - reserveBackupMs > 1400) {
          await sleep(180);
        }
      }
    }
  }

  // Automatic cross-provider backup server failover (e.g., Groq / OpenRouter) on 503/429/timeout
  if (sawTransientError && backupProvider && params.backupTask) {
    const remaining = deadline - Date.now();
    if (remaining >= 1400) {
      try {
        return (await callBackupJsonProvider(
          backupProvider,
          params.backupTask.userPrompt,
          params.backupTask.jsonContract,
          Math.max(1400, remaining)
        )) as T;
      } catch (backupErr) {
        lastError = backupErr;
      }
    }
  }

  const formatted = formatReadableAiError(lastError);
  throw new AiHttpError(formatted.statusCode, formatted.message);
}

function isDisallowedIpAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
    if (lower.startsWith('fe80:')) return true; // Link-local
    if (lower.startsWith('::ffff:')) {
      return isDisallowedIpAddress(lower.slice(7));
    }
    return false;
  }

  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 1000) {
    throw new AiHttpError(400, 'Masukkan URL artikel atau referensi yang valid (maks. 1000 karakter).');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AiHttpError(400, 'Format URL tidak valid. Gunakan awalan https:// atau http://.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AiHttpError(400, 'Hanya URL publik berawalan https:// atau http:// yang didukung.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new AiHttpError(400, 'Alamat URL internal atau lokal tidak diizinkan.');
  }

  if (net.isIP(hostname)) {
    if (isDisallowedIpAddress(hostname)) {
      throw new AiHttpError(400, 'Alamat IP privat atau lokal tidak diizinkan.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new AiHttpError(400, 'Domain pada URL tersebut tidak ditemukan.');
    }
    for (const rec of records) {
      if (isDisallowedIpAddress(rec.address)) {
        throw new AiHttpError(400, 'Alamat tujuan URL mengarah ke jaringan privat dan ditolak.');
      }
    }
  } catch (err) {
    if (err instanceof AiHttpError) throw err;
    throw new AiHttpError(400, 'Domain URL tidak dapat diverifikasi. Periksa kembali tautan Anda.');
  }

  return parsed;
}

function htmlToReadableText(html: string): { pageTitle: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = (titleMatch?.[1] || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  const metaDescMatch = html.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i
  );
  const metaDesc = (metaDescMatch?.[1] || '').replace(/\s+/g, ' ').trim();

  const cleanBodyHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');

  const withoutChrome = cleanBodyHtml
    .replace(/<(nav|footer|aside)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawText =
    withoutChrome.length >= 220
      ? withoutChrome
      : cleanBodyHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const stripped = decodeHtmlEntities(rawText);
  const combined = [metaDesc, stripped].filter(Boolean).join('\n\n').slice(0, 3600);
  return { pageTitle, text: combined };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPublicPageText(url: URL): Promise<{ pageTitle: string; text: string } | null> {
  const deadline = Date.now() + 3000;
  let currentUrl = url;

  try {
    for (let hop = 0; hop <= 2; hop++) {
      const remaining = deadline - Date.now();
      if (remaining < 400) return null;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), remaining);
      try {
        const res = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
            'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
          },
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location || hop === 2) return null;
          const nextRaw = new URL(location, currentUrl.toString()).toString();
          currentUrl = await validatePublicHttpUrl(nextRaw);
          continue;
        }

        if (!res.ok) return null;

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/') && !contentType.includes('xhtml')) {
          return null;
        }

        const raw = await res.text();
        const truncatedHtml = raw.slice(0, 140_000);
        const extracted = htmlToReadableText(truncatedHtml);
        if (extracted.text.length < 180) return null;
        return extracted;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  } catch {
    return null;
  }
}

interface WebSearchSnippet {
  title: string;
  url: string;
  snippet: string;
}

function buildConciseSearchQuery(rawText: string, suffix = ''): string {
  const cleaned = rawText
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = cleaned
    .split(' ')
    .filter((w) => w.length > 1)
    .filter((w, idx) => !(idx === 0 && /^\d+$/.test(w)));
  const core = tokens.slice(0, 5).join(' ');
  return [core, suffix].filter(Boolean).join(' ').trim().slice(0, 120);
}

function parseDuckDuckGoResults(
  html: string,
  mode: 'lite' | 'html'
): WebSearchSnippet[] {
  const linkRegex =
    mode === 'lite'
      ? /<a[^>]*class=["']result-link["'][^>]*>([\s\S]*?)<\/a>/gi
      : /<a[^>]*class=["'][^"']*result__a[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex =
    mode === 'lite'
      ? /<td[^>]*class=["']result-snippet["'][^>]*>([\s\S]*?)<\/td>/gi
      : /<a[^>]*class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;

  const rawLinks = [...html.matchAll(linkRegex)].map((m) => {
    const fullTag = m[0];
    const hrefMatch = fullTag.match(/href=["']([^"']+)["']/i);
    return {
      rawHref: hrefMatch?.[1] || '',
      title: decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ')),
    };
  });

  const rawSnippets = [...html.matchAll(snippetRegex)].map((m) =>
    decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' '))
  );

  const seen = new Set<string>();
  const results: WebSearchSnippet[] = [];

  for (let i = 0; i < rawLinks.length && results.length < 6; i++) {
    let cleanUrl = rawLinks[i].rawHref;
    const uddg = cleanUrl.match(/[?&]uddg=([^&]+)/);
    if (uddg) {
      try {
        cleanUrl = decodeURIComponent(uddg[1]);
      } catch {
        // Keep original
      }
    }
    if (cleanUrl.startsWith('//')) cleanUrl = `https:${cleanUrl}`;
    if (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://')) continue;
    const normalized = cleanUrl.replace(/\/+$/, '');
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    results.push({
      title: (rawLinks[i].title || new URL(cleanUrl).hostname).slice(0, 120),
      url: cleanUrl,
      snippet: (rawSnippets[i] || '').slice(0, 380),
    });
  }

  return results;
}

async function fetchWebSearchSnippets(
  query: string,
  timeoutMs = 2600
): Promise<WebSearchSnippet[]> {
  const cleanQuery = query.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleanQuery) return [];

  const deadline = Date.now() + timeoutMs;
  const browserUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  const tryFetchText = async (url: string, accept: string): Promise<string | null> => {
    const rem = deadline - Date.now();
    if (rem < 400) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(rem, 1500));
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': browserUa,
          Accept: accept,
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        },
      });
      if (res.status !== 200) return null;
      return await res.text();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // 1. Try DuckDuckGo Lite
  const liteHtml = await tryFetchText(
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(cleanQuery)}`,
    'text/html,application/xhtml+xml'
  );
  if (liteHtml) {
    const liteResults = parseDuckDuckGoResults(liteHtml, 'lite');
    if (liteResults.length > 0) return liteResults;
  }

  // 2. Try DuckDuckGo HTML if Lite returned 202 or empty
  const ddgHtml = await tryFetchText(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`,
    'text/html,application/xhtml+xml'
  );
  if (ddgHtml) {
    const htmlResults = parseDuckDuckGoResults(ddgHtml, 'html');
    if (htmlResults.length > 0) return htmlResults;
  }

  // 3. Try Google News RSS (always 200, no bot challenge)
  const rssXml = await tryFetchText(
    `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=id&gl=ID&ceid=ID:id`,
    'application/rss+xml,application/xml,text/xml'
  );
  if (rssXml) {
    const itemMatches = [...rssXml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
    const results: WebSearchSnippet[] = [];
    for (const m of itemMatches) {
      if (results.length >= 6) break;
      const itemXml = m[1];
      const title = decodeHtmlEntities(
        (itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '')
      );
      const link = (itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').trim();
      const sourceName = decodeHtmlEntities(
        itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || ''
      );
      const pubDate = (itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '').trim();
      if (!link.startsWith('http')) continue;
      results.push({
        title: title.slice(0, 120),
        url: link,
        snippet: [title, sourceName ? `Sumber: ${sourceName}` : '', pubDate].filter(Boolean).join(' · '),
      });
    }
    if (results.length > 0) return results;
  }

  return [];
}

function extractJsonObject(rawText: string | undefined): Record<string, unknown> {
  const trimmed = (rawText ?? '{}').trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new AiHttpError(502, 'Format respons AI tidak terbaca sebagai JSON.');
  }
}

function extractGroundedSources(
  response: GenerateContentResponse
): Array<{ title: string; url: string }> {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri?.trim();
    if (!uri || (!uri.startsWith('https://') && !uri.startsWith('http://'))) continue;
    const normalized = uri.replace(/\/+$/, '');
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    let title = (chunk?.web?.title || '').trim();
    if (!title) {
      try {
        title = new URL(uri).hostname;
      } catch {
        title = uri;
      }
    }

    sources.push({ title: title.slice(0, 120), url: uri });
    if (sources.length >= 6) break;
  }

  return sources;
}

function extractInteractionCitationSources(
  steps: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }> | undefined
): Array<{ title: string; url: string }> {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];

  for (const step of steps) {
    if (step?.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block?.type !== 'text') continue;
      for (const ann of block.annotations ?? []) {
        if (ann?.type !== 'url_citation' || !ann.url) continue;
        const uri = ann.url.trim();
        if (!uri.startsWith('https://') && !uri.startsWith('http://')) continue;
        const normalized = uri.replace(/\/+$/, '');
        if (seen.has(normalized)) continue;
        seen.add(normalized);

        let title = (ann.title || '').trim();
        if (!title) {
          try {
            title = new URL(uri).hostname;
          } catch {
            title = uri;
          }
        }
        sources.push({ title: title.slice(0, 120), url: uri });
        if (sources.length >= 8) return sources;
      }
    }
  }

  return sources;
}

function extractInteractionOutputText(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type !== 'model_output') continue;
    const text = (step.content ?? [])
      .filter((b) => b?.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n')
      .trim();
    if (text) return text;
  }
  return '';
}

const DAHLAN_ISKAN_STYLE_GUIDE = `GAYA PENULISAN INSPIRASI CATATAN HARIAN DAHLAN ISKAN (WAJIB DITERAPKAN):
1. KALIMAT SANGAT PENDEK & LUGAS:
   - Pecah kalimat panjang menjadi kalimat-kalimat pendek yang jernih. Satu gagasan satu kalimat.
   - Boleh sesekali menyelipkan kalimat penekanan 1–3 kata untuk menjaga ritme, misalnya: "Begitulah." "Nyata." "Itu faktanya." "Sederhana saja." "Masalahnya di situ."
2. PARAGRAF SUPER PENDEK (NYAMAN DI LAYAR HP):
   - Tiap paragraf maksimal 1–2 kalimat saja, lalu ganti baris kosong. Jangan membuat blok tembok teks yang padat.
3. BAHASA SEDERHANA & MEMBUMI (SEPERTI NGOBROL CERDAS DI WARUNG KOPI):
   - Hindari bahasa makalah akademik, istilah birokrasi kaku, atau kata klise motivasi ("di era digital yang serba cepat", "sebagaimana kita ketahui", "sinergi kolaboratif").
   - Jika menyebut istilah teknis, desain, atau statistik riset, langsung jelaskan maknanya dengan analogi usaha atau praktik lapangan yang mudah dicerna siapa saja.
4. ALUR STORYTELLING BERBASIS OBSERVASI NYATA:
   - Mulai dengan kejadian kecil, kegelisahan nyata di studio/bisnis, atau fakta kontras yang bikin orang berhenti membaca.
   - Sisipkan data statistik dan komparasi secara mengalir di dalam cerita—seolah Anda sedang bercerita sambil menunjuk angka nyata, bukan membacakan tabel laporan.`;

function sanitizeAgencySpelling(input: string): string {
  return input.replace(/\bobee\s*creatives\b/gi, 'obeecreatives');
}

export async function handleAiRequest(payload: AiRequestPayload) {
  if (payload.action === 'reframe') {
    const userPrompt = `Ubah ide mentah berikut menjadi 3 opsi sudut pandang (angle) berotoritas tinggi level Creative Director & Educator:
Topik Mentah: "${payload.rawTopic}"
Pilar Target: ${payload.pillar}
Sumber Riset / Konteks: ${payload.researchSource || 'Observasi lapangan studio & mentoring'}`;

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              angles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Judul ringkas konten.' },
                    hook3s: {
                      type: Type.STRING,
                      description: 'Kalimat pembuka 3 detik pertama yang tajam tanpa basa-basi.',
                    },
                    angleType: {
                      type: Type.STRING,
                      description:
                        'Jenis sudut pandang, misal Kontrarian, Dampak Komersial, atau Bedah Kasus Studio.',
                    },
                    whyItWorks: {
                      type: Type.STRING,
                      description: 'Alasan psikologis dan algoritmik mengapa angle ini berpotensi viral.',
                    },
                  },
                  required: ['title', 'hook3s', 'angleType', 'whyItWorks'],
                },
              },
            },
            required: ['angles'],
          },
        },
      }),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "angles": [
    {
      "title": "judul ringkas konten",
      "hook3s": "kalimat pembuka 3 detik pertama tanpa basa-basi",
      "angleType": "Kontrarian / Dampak Komersial / Bedah Kasus Studio",
      "whyItWorks": "alasan psikologis dan algoritmik"
    }
  ]
}`,
      },
    });
  }

  if (payload.action === 'ingest-url') {
    const ingestStartedAt = Date.now();
    const validatedUrl = await validatePublicHttpUrl(payload.url);
    const fetched = await fetchPublicPageText(validatedUrl);

    if (fetched) {
      const userPrompt = `Serap intisari dari halaman web berikut dan ubah menjadi bahan riset konten berotoritas tinggi untuk Lalu Mahendra:
URL Sumber: ${validatedUrl.toString()}
Judul Halaman: ${fetched.pageTitle || validatedUrl.hostname}
Pilar Target: ${payload.pillar}

Cuplikan Konten Halaman:
"""
${fetched.text}
"""

Tugas:
1. Rangkum "sourceTitle" singkat (maks 100 karakter) dan "summaryInsight" tajam (2-3 kalimat berisi fakta/temuan inti dari halaman tersebut yang relevan bagi kreator, fotografer komersial, atau UMKM).
2. Ciptakan 3 angle konten ("angles") khas Creative Director & Mentor yang membingkai ulang temuan artikel/halaman tersebut tanpa menjiplak mentah.`;

      return executeJsonAiTask({
        budgetMs: Math.max(5500, 9200 - (Date.now() - ingestStartedAt)),
        buildGeminiParams: (model, thinkingLevel) => ({
          model,
          contents: userPrompt,
          config: {
            systemInstruction: CREATOR_PERSONA,
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                sourceTitle: { type: Type.STRING, description: 'Judul singkat sumber artikel/halaman.' },
                summaryInsight: {
                  type: Type.STRING,
                  description: 'Ringkasan insight utama 2-3 kalimat dari URL.',
                },
                angles: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING, description: 'Judul ringkas konten.' },
                      hook3s: {
                        type: Type.STRING,
                        description: 'Kalimat pembuka 3 detik pertama tanpa basa-basi.',
                      },
                      angleType: {
                        type: Type.STRING,
                        description: 'Tipe angle: Kontrarian, Bedah Kasus, atau Dampak Komersial.',
                      },
                      whyItWorks: {
                        type: Type.STRING,
                        description: 'Alasan psikologis & algoritmik mengapa angle ini kuat.',
                      },
                    },
                    required: ['title', 'hook3s', 'angleType', 'whyItWorks'],
                  },
                },
              },
              required: ['sourceTitle', 'summaryInsight', 'angles'],
            },
          },
        }),
        backupTask: {
          userPrompt,
          jsonContract: `{
  "sourceTitle": "judul singkat artikel maks 100 karakter",
  "summaryInsight": "ringkasan 2-3 kalimat temuan inti",
  "angles": [
    {
      "title": "judul ringkas konten",
      "hook3s": "kalimat pembuka 3 detik pertama tanpa basa-basi",
      "angleType": "Kontrarian / Bedah Kasus / Dampak Komersial",
      "whyItWorks": "alasan psikologis & algoritmik"
    }
  ]
}`,
        },
      });
    }

    // Fallback: use Gemini built-in urlContext tool or search snippets + backup LLM
    try {
      return await executeJsonAiTask({
        budgetMs: 4800,
        toolTag: 'urlContext',
        buildGeminiParams: (model, thinkingLevel) => ({
          model,
          contents: `Baca isi URL berikut: ${validatedUrl.toString()}
Pilar Target: ${payload.pillar}

Kembalikan HANYA JSON murni (tanpa markdown code block) dengan struktur persis:
{
  "sourceTitle": "judul singkat halaman",
  "summaryInsight": "ringkasan 2-3 kalimat temuan inti dari URL",
  "angles": [
    {
      "title": "judul konten",
      "hook3s": "kalimat pembuka 3 detik pertama tanpa basa-basi",
      "angleType": "Kontrarian / Bedah Kasus / Dampak Komersial",
      "whyItWorks": "alasan psikologis & algoritmik"
    }
  ]
}
Berikan tepat 3 objek dalam array angles.`,
          config: {
            systemInstruction: CREATOR_PERSONA,
            thinkingConfig: { thinkingLevel },
            tools: [{ urlContext: {} }],
          },
        }),
      });
    } catch (urlCtxErr) {
      const backupProvider = getBackupProvider();
      if (!backupProvider) throw urlCtxErr;

      const slugWords = validatedUrl.pathname.replace(/[-_/]+/g, ' ').trim();
      const snippets = await fetchWebSearchSnippets(
        `${validatedUrl.hostname} ${slugWords}`.slice(0, 120),
        2200
      );
      const snippetContext = snippets
        .map((s, idx) => `${idx + 1}. ${s.title} (${s.url}): ${s.snippet}`)
        .join('\n');

      const fallbackPrompt = `Serap konteks referensi web berikut dan ubah menjadi bahan riset konten berotoritas tinggi untuk Lalu Mahendra:
URL Sumber: ${validatedUrl.toString()}
Pilar Target: ${payload.pillar}
Cuplikan Pencarian Terkait:
${snippetContext || `Topik dari slug URL: ${slugWords || validatedUrl.hostname}`}

Tugas:
1. Rangkum "sourceTitle" singkat (maks 100 karakter) dan "summaryInsight" tajam (2-3 kalimat inti yang relevan bagi kreator, fotografer komersial, atau UMKM).
2. Ciptakan 3 angle konten ("angles") khas Creative Director & Mentor.`;

      return callBackupJsonProvider(
        backupProvider,
        fallbackPrompt,
        `{
  "sourceTitle": "judul singkat artikel maks 100 karakter",
  "summaryInsight": "ringkasan 2-3 kalimat temuan inti",
  "angles": [
    {
      "title": "judul ringkas konten",
      "hook3s": "kalimat pembuka 3 detik pertama tanpa basa-basi",
      "angleType": "Kontrarian / Bedah Kasus / Dampak Komersial",
      "whyItWorks": "alasan psikologis & algoritmik"
    }
  ]
}`,
        3200
      );
    }
  }

  if (payload.action === 'rehook') {
    const userPrompt = `Buat 3 variasi Hook 0–3 Detik (Organic Re-Hook) untuk memperbaiki atau memaksimalkan ulang konten berikut:
Judul Topik: ${payload.title}
Pilar: ${payload.pillar}
Hook Lama: "${payload.currentHook || 'Belum ada hook tertulis'}"
Performa Saat Ini: Views ${payload.views}, 3s Hold Rate ${payload.holdRate3s}%, DM Shares ${payload.shares}
Diagnosa: ${payload.diagnosis || 'Perlu pembukaan visual & kalimat 3 detik pertama yang lebih menghentikan scroll'}

Setiap variasi harus berbeda pendekatan (misal: Kontras Visual Langsung, Klaim Kontrarian, dan Studi Angka/Kerugian Nyata) serta menyertakan arahan visual frame pertama (visualCue).`;

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosisNote: {
                type: Type.STRING,
                description: 'Catatan singkat 1 kalimat kenapa hook lama perlu diganti/diuji ulang.',
              },
              rehooks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    style: {
                      type: Type.STRING,
                      description: 'Gaya re-hook, misal Kontras Visual, Kontrarian, atau Angka Nyata.',
                    },
                    hook3s: {
                      type: Type.STRING,
                      description: 'Kalimat verbal 0-3 detik pertama tanpa basa-basi.',
                    },
                    visualCue: {
                      type: Type.STRING,
                      description: 'Arahan visual frame detik 0-3 yang wajib tampil di layar.',
                    },
                    whyStronger: {
                      type: Type.STRING,
                      description: 'Alasan kenapa variasi ini meningkatkan 3s Hold Rate.',
                    },
                  },
                  required: ['style', 'hook3s', 'visualCue', 'whyStronger'],
                },
              },
            },
            required: ['diagnosisNote', 'rehooks'],
          },
        },
      }),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "diagnosisNote": "catatan singkat 1 kalimat kenapa hook lama perlu diperbaiki",
  "rehooks": [
    {
      "style": "Kontras Visual / Kontrarian / Angka Nyata",
      "hook3s": "kalimat verbal 0-3 detik pertama tanpa basa-basi",
      "visualCue": "arahan visual frame detik 0-3",
      "whyStronger": "alasan variasi ini meningkatkan 3s Hold Rate"
    }
  ]
}`,
      },
    });
  }

  if (payload.action === 'script') {
    const userPrompt = `Susun skrip lengkap Formula 3-30-15 dan ekspansi 1-to-Many untuk konten berikut:
Judul: ${payload.title}
Pilar: ${payload.pillar}
Akun Target: ${payload.targetAccount}
Format: ${payload.format}
Sumber Riset: ${payload.researchSource}
Insight Riset: ${payload.researchInsight}
Segmen Audiens: ${payload.audienceTier}
Pemicu Utama: ${payload.viralTrigger}`;

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hook3s: {
                type: Type.STRING,
                description:
                  '0-3 detik: Hook verbal + arahan visual pembuka yang langsung menghentikan scroll.',
              },
              body30s: {
                type: Type.STRING,
                description:
                  '3-35 detik: Isi utama padat dengan bukti studio/lapangan dan transisi visual.',
              },
              cta15s: {
                type: Type.STRING,
                description:
                  '15 detik akhir: Kesimpulan prinsip strategis + CTA pemicu DM Share atau komentar diskusi.',
              },
              carouselOutline: {
                type: Type.STRING,
                description:
                  'Turunan 1-to-Many: Kerangka 5 slide Carousel Instagram dipisahkan tanda | (Slide 1: ... | Slide 2: ...).',
              },
              seoCaption: {
                type: Type.STRING,
                description:
                  'Caption kaya kata kunci SEO Instagram/TikTok yang ringkas dan memancing interaksi.',
              },
              hashtags: {
                type: Type.STRING,
                description: 'Maksimal 5 tagar niche spesifik dipisahkan spasi.',
              },
            },
            required: ['hook3s', 'body30s', 'cta15s', 'carouselOutline', 'seoCaption', 'hashtags'],
          },
        },
      }),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "hook3s": "0-3 detik hook verbal + arahan visual pembuka tanpa basa-basi",
  "body30s": "3-35 detik isi utama padat dengan bukti studio/lapangan dan transisi visual",
  "cta15s": "15 detik akhir kesimpulan prinsip strategis + CTA pemicu DM Share atau komentar",
  "carouselOutline": "Slide 1: ... | Slide 2: ... | Slide 3: ... | Slide 4: ... | Slide 5: ...",
  "seoCaption": "caption SEO Instagram/TikTok ringkas dan memancing interaksi",
  "hashtags": "#tagar1 #tagar2 #tagar3 #tagar4 #tagar5"
}`,
      },
    });
  }

  if (payload.action === 'diagnose') {
    const shareRate = payload.reach > 0 ? ((payload.shares / payload.reach) * 1000).toFixed(1) : '0';
    const saveRate = payload.reach > 0 ? ((payload.saves / payload.reach) * 1000).toFixed(1) : '0';
    const followConv =
      payload.profileVisits > 0
        ? ((payload.newFollows / payload.profileVisits) * 100).toFixed(1)
        : '0';

    const userPrompt = `Analisis performa konten Lalu Mahendra yang sudah tayang dan berikan diagnosa konkret serta ide Episode Lanjutan (Serial):
Judul Konten: ${payload.title}
Pilar: ${payload.pillar}
Views: ${payload.views}
Reach: ${payload.reach}
Non-Follower %: ${payload.nonFollowerPct}%
3-Second Hold Rate: ${payload.holdRate3s}%
Average Watch %: ${payload.avgWatchPct}%
Shares: ${payload.shares} (${shareRate} per 1K reach)
Saves: ${payload.saves} (${saveRate} per 1K reach)
Profile Visits: ${payload.profileVisits} -> New Follows: ${payload.newFollows} (${followConv}%)`;

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: {
                type: Type.STRING,
                description:
                  'Status singkat: Replikasi Serial, Perbaiki Hook 3 Detik, Perkuat Nilai Share, atau Optimasi CTA/Bio.',
              },
              diagnosis: {
                type: Type.STRING,
                description: 'Analisis tajam 2-3 kalimat mengenai penyebab angka metrik tersebut.',
              },
              nextAction: {
                type: Type.STRING,
                description: 'Langkah perbaikan teknis/strategis untuk produksi berikutnya.',
              },
              followUpEpisodeTitle: {
                type: Type.STRING,
                description:
                  'Usulan judul episode lanjutan atau Reply-with-Reels berdasarkan performa ini.',
              },
              followUpHook: {
                type: Type.STRING,
                description: 'Hook 3 detik pertama untuk episode lanjutan.',
              },
            },
            required: ['verdict', 'diagnosis', 'nextAction', 'followUpEpisodeTitle', 'followUpHook'],
          },
        },
      }),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "verdict": "Replikasi Serial / Perbaiki Hook 3 Detik / Perkuat Nilai Share / Optimasi CTA/Bio",
  "diagnosis": "analisis tajam 2-3 kalimat penyebab angka metrik",
  "nextAction": "langkah perbaikan teknis/strategis produksi berikutnya",
  "followUpEpisodeTitle": "usulan judul episode lanjutan",
  "followUpHook": "hook 3 detik pertama episode lanjutan"
}`,
      },
    });
  }

  if (payload.action === 'benchmarks') {
    const topic = (payload.topic || '').trim();
    const summary = (payload.summary || '').trim();
    if (!topic && !summary) {
      throw new AiHttpError(
        400,
        'Isi topik, judul konten, atau intisari riset terlebih dahulu untuk mencari data pembanding.'
      );
    }

    const normalizeBenchmarkRows = (rawList: unknown) => {
      if (!Array.isArray(rawList)) return [];
      return rawList
        .slice(0, 3)
        .map((item) => {
          const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            metricLabel: String(row.metricLabel || 'Temuan Data').trim().slice(0, 80),
            finding: String(row.finding || '').trim(),
            sourceName: String(row.sourceName || 'Sumber Riset').trim().slice(0, 100),
            year: String(row.year || '').trim().slice(0, 20),
            comparisonAngle: String(row.comparisonAngle || '').trim(),
          };
        })
        .filter((b) => b.finding.length > 0);
    };

    const startedAt = Date.now();
    const hasGeminiSearchQuota =
      !isModelInCooldown('gemini-4-hydrogen', 'googleSearch') ||
      !isModelInCooldown('gemini-3.1-flash-lite', 'googleSearch');

    if (hasGeminiSearchQuota) {
      const userPrompt = `Cari 2 sampai 3 data statistik, survei, atau temuan riset analitik KREDIBEL dari web menggunakan Google Search untuk memperkuat sekaligus menguji objektivitas opini konten berikut:
Topik / Judul: "${topic || summary.slice(0, 140)}"
Pilar Konten: ${payload.pillar}
Intisari / Opini Awal: ${summary || topic}
${payload.sourceUrl ? `URL Referensi Awal: ${payload.sourceUrl}` : ''}

Aturan ketat:
1. WAJIB gunakan hasil pencarian Google Search aktual. DILARANG mengarang angka statistik, persentase, tahun, atau nama lembaga jika tidak ditemukan di hasil pencarian.
2. Prioritaskan sumber data kredibel (Indonesia maupun global) seperti BPS, Kemenkop UKM, Kementerian Perdagangan, Bank Indonesia, APJII, We Are Social / DataReportal, Nielsen, McKinsey, Harvard Business Review, HubSpot, Meta/TikTok Insights, atau laporan industri resmi.
3. Kembalikan HANYA JSON murni (tanpa markdown code block \`\`\`json atau teks pembuka/penutup) dengan struktur persis:
{
  "searchFocus": "1 kalimat ringkas fokus komparasi analitik yang dicari",
  "benchmarks": [
    {
      "metricLabel": "label metrik/temuan singkat maks 60 karakter",
      "finding": "fakta angka/statistik spesifik yang ditemukan (1-2 kalimat lugas bahasa Indonesia)",
      "sourceName": "nama lembaga atau publikasi resmi",
      "year": "tahun publikasi data (mis. 2024 atau 2025)",
      "comparisonAngle": "cara mengkontraskan atau menguatkan argumen kreator berdasarkan data ini (1 kalimat)"
    }
  ]
}`;

      try {
        return await executeJsonAiTask({
          budgetMs: 4200,
          toolTag: 'googleSearch',
          buildGeminiParams: (model, thinkingLevel) => ({
            model,
            contents: userPrompt,
            config: {
              systemInstruction: CREATOR_PERSONA,
              thinkingConfig: { thinkingLevel },
              tools: [{ googleSearch: {} }],
            },
          }),
          parseGeminiResponse: (response) => {
            const parsed = extractJsonObject(response.text);
            return {
              searchFocus: String(parsed.searchFocus || '').trim(),
              benchmarks: normalizeBenchmarkRows(parsed.benchmarks),
              sources: extractGroundedSources(response),
            };
          },
        });
      } catch (err) {
        const parsedErr = parseUpstreamError(err);
        if (!isTransientError(parsedErr.code, parsedErr.message) && parsedErr.code !== 403) {
          throw err;
        }
      }
    }

    // Fallback: Live DuckDuckGo / Google News search + Backup Server (or plain Gemini without search tool)
    const elapsed = Date.now() - startedAt;
    const remainingBudget = Math.max(2500, 9000 - elapsed);
    const searchQuery = buildConciseSearchQuery(topic || summary, 'statistik');
    const snippets = await fetchWebSearchSnippets(searchQuery, Math.min(2600, remainingBudget - 1200));

    if (snippets.length === 0) {
      throw new AiHttpError(
        429,
        'Pencarian data Google Search Gemini sedang mencapai batas sementara (429) dan pencarian web cadangan belum menemukan hasil. Coba lagi 30 detik lagi.'
      );
    }

    const snippetBlock = snippets
      .map(
        (s, idx) =>
          `[${idx + 1}] Judul: ${s.title}\nURL: ${s.url}\nCuplikan: ${s.snippet}`
      )
      .join('\n\n');

    const synthesisPrompt = `Ekstrak 2 sampai 3 data statistik, survei, atau temuan riset analitik KREDIBEL untuk memperkuat/menguji opini konten berikut:
Topik / Judul: "${topic || summary.slice(0, 140)}"
Pilar Konten: ${payload.pillar}
Intisari / Opini Awal: ${summary || topic}

Cuplikan Hasil Pencarian Web Aktual:
${snippetBlock}

ATURAN KETAT:
- HANYA gunakan fakta, angka, lembaga, dan tahun yang tertulis langsung pada Cuplikan Hasil Pencarian Web Aktual di atas.
- DILARANG mengarang angka atau lembaga yang tidak ada di cuplikan.`;

    const jsonContract = `{
  "searchFocus": "1 kalimat ringkas fokus komparasi analitik",
  "benchmarks": [
    {
      "metricLabel": "label metrik/temuan singkat maks 60 karakter",
      "finding": "fakta angka/statistik spesifik dari cuplikan web (1-2 kalimat bahasa Indonesia)",
      "sourceName": "nama lembaga/publikasi sesuai cuplikan",
      "year": "tahun data sesuai cuplikan",
      "comparisonAngle": "cara mengkontraskan atau menguatkan opini kreator dengan data ini (1 kalimat)"
    }
  ]
}`;

    const backupProvider = getBackupProvider();
    const afterSearchRemaining = Math.max(1500, 9200 - (Date.now() - startedAt));
    let synthesized: Record<string, unknown>;

    if (backupProvider) {
      synthesized = await callBackupJsonProvider(
        backupProvider,
        synthesisPrompt,
        jsonContract,
        afterSearchRemaining
      );
    } else {
      synthesized = await executeJsonAiTask({
        budgetMs: afterSearchRemaining,
        skipHydrogen: true,
        buildGeminiParams: (model, thinkingLevel) => ({
          model,
          contents: `${synthesisPrompt}\n\nKembalikan HANYA JSON murni sesuai struktur:\n${jsonContract}`,
          config: {
            systemInstruction: CREATOR_PERSONA,
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
          },
        }),
      });
    }

    return {
      searchFocus: String(synthesized.searchFocus || '').trim(),
      benchmarks: normalizeBenchmarkRows(synthesized.benchmarks),
      sources: snippets.map((s) => ({ title: s.title, url: s.url })),
    };
  }

  if (payload.action === 'photo-prompt') {
    const title = (payload.title || '').trim();
    if (!title && !(payload.contextNote || '').trim()) {
      throw new AiHttpError(
        400,
        'Isi Judul/Konsep Konten atau catatan objek visual terlebih dahulu sebelum meracik prompt foto.'
      );
    }

    const formatGuideMap: Record<
      PhotoPromptFormat,
      { label: string; ratio: string; compositionRule: string }
    > = {
      'carousel-4x5': {
        label: 'Poster Carousel 4:5 (Safe-Zone Grid 3:4)',
        ratio: '4:5',
        compositionRule:
          'Vertical 4:5 portrait poster (1080x1350). Keep all hero typography and focal subject centered inside the inner 3:4 Instagram profile-grid safe zone, leaving clean negative space in the upper third or upper-left for Indonesian headline placement.',
      },
      'reels-9x16': {
        label: 'Cover Reels 9:16 (Safe-Zone Feed 3:4)',
        ratio: '9:16',
        compositionRule:
          'Tall 9:16 vertical Reels cover (1080x1920). Place the hero subject and main headline strictly inside the central 3:4 feed-crop safe zone, avoiding the bottom 25% UI caption area and top 15% status bar.',
      },
      'product-studio': {
        label: 'Foto Produk Studio Komersial (1:1 / 4:5)',
        ratio: '4:5',
        compositionRule:
          'High-end commercial product studio photograph (4:5 vertical). Zero CGI plastic look—authentic physical textures, tactile studio props, crisp 85mm telephoto compression, and clean uncluttered studio surface with optional subtle headline space.',
      },
    };

    const selectedFormat =
      formatGuideMap[payload.visualFormat] || formatGuideMap['carousel-4x5'];

    const userPrompt = `Anda adalah Art Director & Commercial Photography Prompt Engineer untuk Lalu Mahendra (@lalumahendra), obeecreatives (@obeecreatives), dan @obeephotography.
Buat paket prompt foto/poster berkualitas tinggi yang OPTIMAL untuk langsung ditempel ke Aplikasi Gemini atau Google Flow (paket Google AI Pro):

Konsep / Judul: ${title || payload.contextNote}
Format Target Instagram: ${selectedFormat.label} (Rasio ${selectedFormat.ratio})
Aturan Komposisi Safe-Zone: ${selectedFormat.compositionRule}
Preset Gaya & Pencahayaan: ${payload.aestheticPreset || 'Editorial Studio Commercial'}
Akun Target: ${payload.targetAccount || '@lalumahendra'}
Pilar Konten: ${payload.pillar || 'Applied Technical Craft / Brand Authority'}
Konteks / Isi Materi: ${payload.contextNote || 'Visual poster editorial dan fotografi produk berstandar agensi.'}
${payload.referenceWork ? `Referensi Karya Studio Eksisting: ${payload.referenceWork}` : ''}

ATURAN OUTPUT WAJIB:
1. "mainPromptEn": WAJIB berbahasa Inggris fotografi/art-direction yang presisi (jenis kamera/lensa seperti 85mm f/2.8 atau 50mm, arah cahaya studio key/rim/fill, tekstur material nyata, palet warna editorial, komposisi ruang negatif safe-zone, serta instruksi eksplisit menaruh teks poster bahasa Indonesia di area negatif jika cocok).
2. "posterHeadlineId", "posterSubtextId", "posterBadgeId": WAJIB berbahasa Indonesia yang tajam, singkat, dan menjual untuk teks poster.
3. "negativePromptEn": Daftar kata kunci pengecualian dalam bahasa Inggris agar hasil Gemini/Google Flow bersih dari artefak AI.
4. "combinedReadyPrompt": Satu blok siap tempel (1-klik) ke Aplikasi Gemini / Google Flow yang menggabungkan mainPromptEn + rasio aspek (${selectedFormat.ratio}) + teks poster Indonesia persis dalam tanda kutip + instruksi "Avoid: ..." dari negativePromptEn.
5. "geminiFlowGuideId": 3 poin panduan singkat berbahasa Indonesia cara mengeksekusi prompt ini di Aplikasi Gemini / Google Flow (termasuk tips unggah foto referensi jika ada referensi karya studio).
6. "flowAnimationPack": 3 prompt lanjutan Google Flow siap tempel untuk mengubah gambar hasil ini menjadi video B-Roll:
   - "animatePosterLockTextEn": prompt Image-to-Video / Frames-to-Video 5 detik dengan gerakan kamera sangat halus (slow push-in + subtle human/light micro-motion) yang WAJIB mengunci semua tipografi teks Indonesia ("Keep all existing white/dark Indonesian typography completely crisp, static, and locked in place without distortion").
   - "framesToVideoTransitionEn": prompt mode Adegan / Frames to Video untuk menyambungkan 2 variasi gambar (Start Frame -> End Frame) secara mulus dalam 5 detik.
   - "cleanPlateRemoveTextEn": prompt singkat menghapus teks overlay dari gambar terpilih agar siap dianimasikan sebagai B-Roll polos berkecepatan tinggi.`;

    const buildNormalizedPhotoPrompt = (raw: Record<string, unknown>) => {
      const mainPromptEn = String(raw.mainPromptEn || '').trim();
      const posterHeadlineId = String(raw.posterHeadlineId || '').trim().slice(0, 120);
      const posterSubtextId = String(raw.posterSubtextId || '').trim().slice(0, 200);
      const posterBadgeId = String(raw.posterBadgeId || '').trim().slice(0, 60);
      const negativePromptEn = String(raw.negativePromptEn || '').trim();
      const rawCombined = String(raw.combinedReadyPrompt || '').trim();
      const combinedReadyPrompt =
        rawCombined ||
        `Create a ${selectedFormat.ratio} image: ${mainPromptEn}\n\nIndonesian Poster Text Overlay:\n- Badge: "${posterBadgeId}"\n- Headline: "${posterHeadlineId}"\n- Subtext: "${posterSubtextId}"\n\nAvoid: ${negativePromptEn}`;

      const tipsRaw = Array.isArray(raw.geminiFlowGuideId) ? raw.geminiFlowGuideId : [];
      const geminiFlowGuideId = tipsRaw
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .slice(0, 4);

      const rawFlowPack =
        raw.flowAnimationPack && typeof raw.flowAnimationPack === 'object'
          ? (raw.flowAnimationPack as Record<string, unknown>)
          : {};

      const flowAnimationPack = {
        animatePosterLockTextEn:
          String(rawFlowPack.animatePosterLockTextEn || '').trim() ||
          `Subtle 5-second ${selectedFormat.ratio} cinematic B-roll animation from this reference frame: slow steady push-in camera movement, natural micro-motion in lighting reflections, floating ambient dust motes, and subtle realistic subject/material presence. Keep all existing typography ("${posterHeadlineId || title}") completely crisp, static, and locked in place without warping or distortion. Smooth natural physics.`,
        framesToVideoTransitionEn:
          String(rawFlowPack.framesToVideoTransitionEn || '').trim() ||
          `Smooth 5-second ${selectedFormat.ratio} cinematic transition connecting the Start Frame to the End Frame: fluid camera push-in and natural continuity across the studio scene, consistent moody lighting and color grading, realistic motion physics, no flickering text.`,
        cleanPlateRemoveTextEn:
          String(rawFlowPack.cleanPlateRemoveTextEn || '').trim() ||
          `Remove all text overlay and typography from this selected image while keeping the subject, studio lighting, background texture, and ${selectedFormat.ratio} composition completely identical, clean plate ready for dynamic B-roll animation.`,
      };

      return {
        formatSpec: String(raw.formatSpec || selectedFormat.label).trim(),
        aspectRatioFlag: selectedFormat.ratio,
        mainPromptEn,
        posterHeadlineId,
        posterSubtextId,
        posterBadgeId,
        negativePromptEn,
        combinedReadyPrompt,
        geminiFlowGuideId,
        flowAnimationPack,
      };
    };

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              formatSpec: {
                type: Type.STRING,
                description: 'Spesifikasi singkat format dan safe-zone IG.',
              },
              mainPromptEn: {
                type: Type.STRING,
                description:
                  'Prompt art direction fotografi/poster lengkap dalam bahasa Inggris akurat.',
              },
              posterHeadlineId: {
                type: Type.STRING,
                description: 'Headline poster singkat berbahasa Indonesia (maks 7 kata).',
              },
              posterSubtextId: {
                type: Type.STRING,
                description: 'Subheadline pendek berbahasa Indonesia (maks 14 kata).',
              },
              posterBadgeId: {
                type: Type.STRING,
                description: 'Label kicker/CTA pendek berbahasa Indonesia.',
              },
              negativePromptEn: {
                type: Type.STRING,
                description: 'Daftar pengecualian visual dalam bahasa Inggris.',
              },
              combinedReadyPrompt: {
                type: Type.STRING,
                description:
                  'Blok prompt lengkap siap tempel 1-klik ke Aplikasi Gemini / Google Flow.',
              },
              geminiFlowGuideId: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 poin panduan praktis di Aplikasi Gemini / Google Flow.',
              },
              flowAnimationPack: {
                type: Type.OBJECT,
                properties: {
                  animatePosterLockTextEn: { type: Type.STRING },
                  framesToVideoTransitionEn: { type: Type.STRING },
                  cleanPlateRemoveTextEn: { type: Type.STRING },
                },
                required: [
                  'animatePosterLockTextEn',
                  'framesToVideoTransitionEn',
                  'cleanPlateRemoveTextEn',
                ],
              },
            },
            required: [
              'formatSpec',
              'mainPromptEn',
              'posterHeadlineId',
              'posterSubtextId',
              'posterBadgeId',
              'negativePromptEn',
              'combinedReadyPrompt',
              'geminiFlowGuideId',
              'flowAnimationPack',
            ],
          },
        },
      }),
      parseGeminiText: (rawText) => buildNormalizedPhotoPrompt(extractJsonObject(rawText)),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "formatSpec": "${selectedFormat.label}",
  "mainPromptEn": "detailed English commercial photography and poster art-direction prompt with lens, lighting, tactile props, and safe-zone negative space",
  "posterHeadlineId": "headline poster bahasa Indonesia maks 7 kata",
  "posterSubtextId": "subheadline bahasa Indonesia maks 14 kata",
  "posterBadgeId": "label badge singkat Indonesia",
  "negativePromptEn": "plastic AI skin, distorted typography, messy background, harsh flash glare, watermarks",
  "combinedReadyPrompt": "full 1-click copyable prompt for Gemini App / Google Flow combining English visual prompt, aspect ratio ${selectedFormat.ratio}, Indonesian text quotes, and Avoid list",
  "geminiFlowGuideId": [
    "tips 1 cara pilih rasio atau mode gambar di Gemini / Google Flow",
    "tips 2 cara memakai referensi foto studio jika ada",
    "tips 3 cara verifikasi keterbacaan teks Indonesia"
  ],
  "flowAnimationPack": {
    "animatePosterLockTextEn": "5-second subtle Image-to-Video prompt locking poster typography crisp and static",
    "framesToVideoTransitionEn": "5-second Start-to-End Frame transition prompt for Google Flow Adegan",
    "cleanPlateRemoveTextEn": "Remove text overlay prompt keeping subject and lighting identical"
  }
}`,
      },
    }).then((res) => buildNormalizedPhotoPrompt(res as Record<string, unknown>));
  }

  if (payload.action === 'broll-prompt') {
    const title = (payload.title || '').trim();
    const combinedScript = [
      payload.hook3s ? `Hook (0-3 dtk): ${payload.hook3s.trim()}` : '',
      payload.body30s ? `Isi (3-35 dtk): ${payload.body30s.trim()}` : '',
      payload.cta15s ? `CTA (15 dtk akhir): ${payload.cta15s.trim()}` : '',
      payload.contextNote ? `Catatan Visual: ${payload.contextNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (!title && !combinedScript) {
      throw new AiHttpError(
        400,
        'Isi Judul Konten atau naskah 3-30-15 terlebih dahulu sebelum meracik shotlist B-Roll.'
      );
    }

    const ratio: '9:16' | '16:9' = payload.aspectRatio === '16:9' ? '16:9' : '9:16';
    const motionGuideMap: Record<BrollMotionStyle, string> = {
      'dynamic-reels-cut':
        'High-retention Reels/TikTok pacing: fast whip-pans, crisp push-in dolly shots, tactile before-after reveals, and punchy contrast lighting.',
      'product-macro-motion':
        'Commercial product macro cinematography ideal for Google Flow Image-to-Video or Text-to-Video: slow 45-degree orbital glides, rack focus across textures, rim-lit silhouettes, and subtle condensation/dust-mote realism.',
      'studio-bts-documentary':
        'Authentic creative agency behind-the-scenes documentary style: handheld shoulder movement, creative director inspecting prints/lighting gear, and candid studio team collaboration.',
      'founder-authority-cut':
        'Executive & practitioner leadership atmosphere: clean architectural framing, boardroom/workspace storytelling, strategic whiteboard/briefing shots, and poised shallow-depth-of-field motion.',
      'poster-animate-lock-text':
        'Google Flow Image-to-Video for existing poster/cover images with baked-in text: prioritize gentle slow push-in, subtle human blinking/breathing, soft ambient rim-light shimmer, and explicit "keep all existing typography crisp, static, and locked in place without distortion".',
      'frames-to-video-transition':
        'Google Flow Adegan Start-to-End Frame morphing: design sequential visual bridges connecting 2 reference images (e.g., portrait to workspace/product setup) with smooth camera pull-back/push-in and continuous lighting.',
    };
    const selectedMotionStyle: BrollMotionStyle =
      payload.motionStyle && payload.motionStyle in motionGuideMap
        ? payload.motionStyle
        : 'dynamic-reels-cut';

    const userPrompt = `Anda adalah Video Director & Google Flow (Veo) B-Roll Prompt Engineer untuk Lalu Mahendra (@lalumahendra), obeecreatives (@obeecreatives), dan @obeephotography.
Pecah konsep/skrip berikut menjadi 4 klip B-Roll video pendek dinamis (masing-masing 5–8 detik) yang OPTIMAL untuk langsung ditempel dan di-render di Google Flow (paket Google AI Pro), lalu ditumpuk di atas audio A-roll di CapCut/Premiere:

Judul Konten: ${title || 'Konten Studio & Otoritas Kreatif'}
Akun Target: ${payload.targetAccount || '@lalumahendra'}
Pilar Konten: ${payload.pillar || 'Applied Technical Craft / Brand Authority'}
Rasio Video Target: ${ratio} (${ratio === '9:16' ? 'Vertikal Reels/TikTok' : 'Landscape YouTube/Presentasi'})
Gaya Gerak & Pacing: ${motionGuideMap[selectedMotionStyle]}
${payload.referenceWork ? `Referensi Karya / Foto Studio (bisa dipakai untuk Image-to-Video di Google Flow): ${payload.referenceWork}` : ''}

Materi / Naskah 3-30-15:
${combinedScript || title}

ATURAN OUTPUT WAJIB:
1. Buat tepat 4 objek dalam array "clips" sesuai alur detik video (Hook 0-3 dtk, Masalah/Kontras 4-14 dtk, Bukti Eksekusi 15-28 dtk, Prinsip/CTA 29-45 dtk).
2. "veoPromptEn" WAJIB berbahasa Inggris sinematografi yang sangat presisi untuk Google Flow / Veo: sebutkan subjek nyata, aksi gerakan spesifik (tidak statis), pergerakan kamera (push-in dolly, orbital macro pan, handheld tracking, whip-tilt), lensa/focal length (35mm, 50mm, 85mm macro), pencahayaan studio/natural, tekstur fisik realistis (zero CGI plastic), serta akhiri dengan "${ratio} vertical/landscape framing, smooth natural physics, no baked-in text, no watermark".
3. "flowMode": pilih salah satu yang paling cocok untuk tiap klip ("Text-to-Video", "Image-to-Video (Unggah Foto Produk/BTS)", atau "Frames-to-Video").
4. "shotGoalId", "overlayTextId" (teks layar singkat 2-5 kata untuk CapCut/Premiere), dan "sfxCueId" WAJIB berbahasa Indonesia yang praktis bagi editor.
5. "assemblyGuideId": 3 poin panduan singkat berbahasa Indonesia cara mengeksekusi prompt di Google Flow (flow.google) lalu menyatukannya dengan A-roll di CapCut/Premiere.`;

    const buildNormalizedBroll = (raw: Record<string, unknown>) => {
      const rawClips = Array.isArray(raw.clips) ? raw.clips : [];
      const clips = rawClips
        .slice(0, 5)
        .map((c, idx) => {
          const item = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
          return {
            sceneOrder: Number(item.sceneOrder) || idx + 1,
            segmentTiming: String(item.segmentTiming || `Adegan ${idx + 1}`).trim().slice(0, 60),
            durationSec: String(item.durationSec || '5s').trim().slice(0, 16),
            flowMode: String(item.flowMode || 'Text-to-Video').trim().slice(0, 60),
            cameraMotion: String(item.cameraMotion || 'Smooth Push-In').trim().slice(0, 60),
            shotGoalId: String(item.shotGoalId || '').trim().slice(0, 240),
            veoPromptEn: String(item.veoPromptEn || '').trim(),
            overlayTextId: String(item.overlayTextId || '').trim().slice(0, 90),
            sfxCueId: String(item.sfxCueId || '').trim().slice(0, 90),
          };
        })
        .filter((c) => c.veoPromptEn.length > 0);

      const guideRaw = Array.isArray(raw.assemblyGuideId) ? raw.assemblyGuideId : [];
      const assemblyGuideId = guideRaw
        .map((g) => String(g || '').trim())
        .filter(Boolean)
        .slice(0, 4);

      return {
        aspectRatio: ratio,
        motionStyleLabel: String(
          raw.motionStyleLabel || `${ratio} · Dynamic B-Roll Shotlist`
        ).trim(),
        strategyNoteId: String(raw.strategyNoteId || '').trim(),
        clips,
        assemblyGuideId,
      };
    };

    return executeJsonAiTask({
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              motionStyleLabel: {
                type: Type.STRING,
                description: 'Ringkasan rasio dan gaya visual shotlist.',
              },
              strategyNoteId: {
                type: Type.STRING,
                description: '1-2 kalimat strategi pacing & cut B-Roll berbahasa Indonesia.',
              },
              clips: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneOrder: { type: Type.INTEGER },
                    segmentTiming: {
                      type: Type.STRING,
                      description: 'Rentang detik & peran adegan, mis. 0-3 dtk · Hook Pembuka.',
                    },
                    durationSec: {
                      type: Type.STRING,
                      description: 'Durasi target klip di Google Flow, mis. 5s atau 8s.',
                    },
                    flowMode: {
                      type: Type.STRING,
                      description: 'Mode Google Flow: Text-to-Video atau Image-to-Video.',
                    },
                    cameraMotion: {
                      type: Type.STRING,
                      description: 'Pergerakan kamera singkat, mis. Macro Orbit 45°.',
                    },
                    shotGoalId: {
                      type: Type.STRING,
                      description: 'Tujuan visual dan instruksi kapan menumpuk B-Roll di atas A-Roll.',
                    },
                    veoPromptEn: {
                      type: Type.STRING,
                      description: 'Prompt video lengkap bahasa Inggris siap tempel ke Google Flow.',
                    },
                    overlayTextId: {
                      type: Type.STRING,
                      description: 'Teks layar 2-5 kata bahasa Indonesia untuk editor CapCut/Premiere.',
                    },
                    sfxCueId: {
                      type: Type.STRING,
                      description: 'Arahan sound effect atau transisi singkat bahasa Indonesia.',
                    },
                  },
                  required: [
                    'sceneOrder',
                    'segmentTiming',
                    'durationSec',
                    'flowMode',
                    'cameraMotion',
                    'shotGoalId',
                    'veoPromptEn',
                    'overlayTextId',
                    'sfxCueId',
                  ],
                },
              },
              assemblyGuideId: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 poin panduan eksekusi di Google Flow + penyusunan di editor video.',
              },
            },
            required: ['motionStyleLabel', 'strategyNoteId', 'clips', 'assemblyGuideId'],
          },
        },
      }),
      parseGeminiText: (rawText) => buildNormalizedBroll(extractJsonObject(rawText)),
      backupTask: {
        userPrompt,
        jsonContract: `{
  "motionStyleLabel": "${ratio} · Dynamic B-Roll Shotlist",
  "strategyNoteId": "1-2 kalimat strategi pacing visual B-Roll untuk naskah ini",
  "clips": [
    {
      "sceneOrder": 1,
      "segmentTiming": "0-3 dtk · Hook Pembuka",
      "durationSec": "5s",
      "flowMode": "Text-to-Video / Image-to-Video",
      "cameraMotion": "Smooth Push-In Dolly",
      "shotGoalId": "tujuan visual dan kapan B-Roll ditumpuk di atas suara A-Roll",
      "veoPromptEn": "detailed English Veo/Google Flow cinematography prompt with subject motion, camera move, lens, studio lighting, ${ratio} framing, no baked-in text, no watermark",
      "overlayTextId": "teks layar singkat 2-5 kata Indonesia",
      "sfxCueId": "arahan SFX singkat Indonesia"
    }
  ],
  "assemblyGuideId": [
    "tips 1 cara pilih rasio & mode Ingredients/Frames di Google Flow",
    "tips 2 cara render 3-4 klip B-roll memakai kuota Google AI Pro",
    "tips 3 cara menumpuk klip di atas A-Roll dan menambahkan overlay teks di CapCut/Premiere"
  ]
}`,
      },
    }).then((res) => buildNormalizedBroll(res as Record<string, unknown>));
  }

  if (payload.action === 'analyze-footage') {
    const rawFrames = Array.isArray(payload.frames) ? payload.frames.slice(0, 12) : [];
    const validFrames = rawFrames.filter(
      (f) =>
        f &&
        typeof f.base64Jpeg === 'string' &&
        f.base64Jpeg.length > 100 &&
        f.base64Jpeg.length <= 280_000
    );

    if (validFrames.length === 0) {
      throw new AiHttpError(
        400,
        'Frame cuplikan video tidak terbaca. Pastikan format video didukung browser lalu coba lagi.'
      );
    }

    const durationSec = Math.max(2, Math.min(3600, Number(payload.durationSec) || 15));
    const title = (payload.title || '').trim();
    const scriptContext = [
      payload.hook3s ? `Hook (0-3 dtk): ${payload.hook3s.trim()}` : '',
      payload.body30s ? `Isi (3-35 dtk): ${payload.body30s.trim()}` : '',
      payload.cta15s ? `CTA (15 dtk akhir): ${payload.cta15s.trim()}` : '',
      payload.contextNote ? `Catatan Tambahan: ${payload.contextNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const formatTime = (sec: number) => {
      const clamped = Math.max(0, Math.round(sec));
      const m = Math.floor(clamped / 60);
      const s = clamped % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    validFrames.forEach((f) => {
      parts.push({ text: `Cuplikan Frame @ ${f.timeLabel} (detik ke-${f.timestampSec.toFixed(1)}):` });
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: f.base64Jpeg,
        },
      });
    });

    const userPrompt = `Anda adalah Video Editor & Creative Director untuk Lalu Mahendra (@lalumahendra), obeecreatives (@obeecreatives), dan @obeephotography.
Perhatikan cuplikan frame berurutan di atas dari footage rekaman asli berdurasi total ${durationSec.toFixed(1)} detik.

Konteks Konten Target:
Judul: ${title || 'Konten Reels Studio / Otoritas'}
Akun Target: ${payload.targetAccount || '@lalumahendra'}
Pilar: ${payload.pillar || 'Applied Technical Craft'}
${scriptContext ? `Naskah / Brief 3-30-15:\n${scriptContext}` : ''}

TUGAS ANDA:
Pilih 3 sampai 5 segmen detik paling kuat dari footage tersebut untuk dipotong menjadi B-Roll dinamis yang menaikkan retensi penonton (3s Hold Rate & Watch Time).
Aturan ketat:
1. "startSec" dan "endSec" WAJIB berada di dalam rentang 0 sampai ${durationSec.toFixed(1)} detik, dengan durasi tiap segmen antara 2 sampai 8 detik (startSec < endSec).
2. "visualReasonId": jelaskan secara spesifik objek/gerakan apa yang terlihat pada frame tersebut dan kenapa layak dipakai untuk bagian naskah tersebut.
3. "scriptPlacement": sebutkan cocok dipasang di bagian mana (mis. "Hook 0-3 dtk", "Isi · Bukti Visual", atau "Penutup / CTA").
4. "recommendedMotion": pilih tepat satu dari: "zoom-in", "zoom-out", "pan-sweep", "punch-zoom", atau "clean-cut".
5. "recommendedSpeed": pilih angka kecepatan: 1, 1.25, atau 1.5.
6. "overlayTextId": teks layar super singkat (2-5 kata bahasa Indonesia) yang membantu retensi saat klip ini tampil.
7. "editorCueId": instruksi singkat untuk transisi atau SFX saat klip masuk.`;

    parts.push({ text: userPrompt });

    const allowedMotions = new Set<BrollClipMotionEffect>([
      'zoom-in',
      'zoom-out',
      'pan-sweep',
      'punch-zoom',
      'clean-cut',
    ]);

    const normalizeFootageAnalysis = (raw: Record<string, unknown>) => {
      const rawRecs = Array.isArray(raw.recommendations) ? raw.recommendations : [];
      const recommendations = rawRecs
        .slice(0, 5)
        .map((r, idx) => {
          const item = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
          let startSec = Number(item.startSec);
          let endSec = Number(item.endSec);
          if (!Number.isFinite(startSec) || startSec < 0) startSec = 0;
          if (startSec >= durationSec - 1) startSec = Math.max(0, durationSec - 3);
          if (!Number.isFinite(endSec) || endSec <= startSec) {
            endSec = Math.min(durationSec, startSec + Math.min(4, Math.max(1.5, durationSec * 0.35)));
          }
          endSec = Math.min(durationSec, Math.max(startSec + 1, endSec));

          const rawMotion = String(item.recommendedMotion || 'zoom-in') as BrollClipMotionEffect;
          const recommendedMotion: BrollClipMotionEffect = allowedMotions.has(rawMotion)
            ? rawMotion
            : 'zoom-in';

          const rawSpeed = Number(item.recommendedSpeed);
          const recommendedSpeed: 1 | 1.25 | 1.5 =
            rawSpeed >= 1.4 ? 1.5 : rawSpeed >= 1.15 ? 1.25 : 1;

          const startRounded = Math.round(startSec * 10) / 10;
          const endRounded = Math.round(endSec * 10) / 10;

          return {
            clipOrder: Number(item.clipOrder) || idx + 1,
            startSec: startRounded,
            endSec: endRounded,
            timeRangeLabel: `${formatTime(startRounded)} - ${formatTime(endRounded)}`,
            scriptPlacement: String(item.scriptPlacement || 'Isi · B-Roll Dinamis').trim().slice(0, 70),
            visualReasonId: String(item.visualReasonId || '').trim().slice(0, 260),
            recommendedMotion,
            recommendedSpeed,
            overlayTextId: String(item.overlayTextId || '').trim().slice(0, 80),
            editorCueId: String(item.editorCueId || '').trim().slice(0, 140),
          };
        })
        .filter((r) => r.endSec > r.startSec);

      return {
        footageSummaryId: String(raw.footageSummaryId || '').trim(),
        editingPacingNoteId: String(raw.editingPacingNoteId || '').trim(),
        recommendations,
      };
    };

    return executeJsonAiTask({
      budgetMs: 9200,
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: { parts },
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              footageSummaryId: {
                type: Type.STRING,
                description: 'Ringkasan 1-2 kalimat isi visual footage dan kualitas pencahayaannya.',
              },
              editingPacingNoteId: {
                type: Type.STRING,
                description: 'Saran ritme cut dan cara menumpuk B-roll di atas A-roll.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    clipOrder: { type: Type.INTEGER },
                    startSec: { type: Type.NUMBER },
                    endSec: { type: Type.NUMBER },
                    scriptPlacement: { type: Type.STRING },
                    visualReasonId: { type: Type.STRING },
                    recommendedMotion: {
                      type: Type.STRING,
                      description: 'Salah satu: zoom-in, zoom-out, pan-sweep, punch-zoom, clean-cut.',
                    },
                    recommendedSpeed: {
                      type: Type.NUMBER,
                      description: 'Salah satu: 1, 1.25, atau 1.5.',
                    },
                    overlayTextId: { type: Type.STRING },
                    editorCueId: { type: Type.STRING },
                  },
                  required: [
                    'clipOrder',
                    'startSec',
                    'endSec',
                    'scriptPlacement',
                    'visualReasonId',
                    'recommendedMotion',
                    'recommendedSpeed',
                    'overlayTextId',
                    'editorCueId',
                  ],
                },
              },
            },
            required: ['footageSummaryId', 'editingPacingNoteId', 'recommendations'],
          },
        },
      }),
      parseGeminiText: (rawText) => normalizeFootageAnalysis(extractJsonObject(rawText)),
    }).then((res) => normalizeFootageAnalysis(res as Record<string, unknown>));
  }

  if (payload.action === 'slide-subtitles') {
    const startedAt = Date.now();
    const rawSlides = Array.isArray(payload.slides) ? payload.slides.slice(0, 12) : [];
    const slides = rawSlides
      .map((s, idx) => ({
        index: Number(s?.index) || idx + 1,
        label: String(s?.label || `Slide ${idx + 1}`).trim(),
        headline: String(s?.headline || '').trim(),
        body: String(s?.body || '').trim(),
      }))
      .filter((s) => s.headline.length > 0 || s.body.length > 0);

    if (slides.length === 0) {
      throw new AiHttpError(
        400,
        'Isi minimal headline pada slide terlebih dahulu sebelum membuat subteks berbasis riset.'
      );
    }

    const mode: 'single' | 'fill-empty' | 'all' =
      payload.mode === 'single' || payload.mode === 'all' ? payload.mode : 'fill-empty';

    let targetSlides = slides;
    if (mode === 'single') {
      const targetIdx = Number(payload.targetSlideIndex) || slides[0].index;
      const matched = slides.filter((s) => s.index === targetIdx);
      targetSlides = matched.length > 0 ? matched : [slides[0]];
    } else if (mode === 'fill-empty') {
      const emptySlides = slides.filter((s) => !s.body);
      targetSlides = emptySlides.length > 0 ? emptySlides : slides;
    }

    const title = (payload.title || '').trim();
    const researchSource = (payload.researchSource || '').trim();
    const researchInsight = (payload.researchInsight || '').trim();
    const hook3s = (payload.hook3s || '').trim();
    const body30s = (payload.body30s || '').trim();
    const cta15s = (payload.cta15s || '').trim();

    // Quick optional web snippet check when stored research insight is light or for factual verification
    const searchSeed =
      mode === 'single' && targetSlides[0]?.headline
        ? `${title} ${targetSlides[0].headline}`
        : `${title} ${researchSource}`;
    const searchQuery = buildConciseSearchQuery(searchSeed);
    const snippets = searchQuery
      ? await fetchWebSearchSnippets(searchQuery, 1500).catch(() => [])
      : [];

    const snippetBlock =
      snippets.length > 0
        ? snippets
            .map(
              (s, idx) =>
                `[${idx + 1}] ${s.title} (${s.url})\n${s.snippet}`
            )
            .join('\n\n')
        : '';

    const fullDeckContext = slides
      .map(
        (s) =>
          `${s.label} (index ${s.index}): Headline="${s.headline}"${
            s.body ? ` | Subteks saat ini="${s.body}"` : ' | Subteks saat ini=[KOSONG]'
          }`
      )
      .join('\n');

    const targetListContext = targetSlides
      .map((s) => `- Index ${s.index} (${s.label}): Headline="${s.headline}"`)
      .join('\n');

    const userPrompt = `Anda bertugas melengkapi SUBTEKS / CAPTION PENDEK per slide carousel 4:5 Instagram/TikTok untuk praktisi Creative Director & Founder obeecreatives (Lalu Mahendra).

Konteks Proyek:
Judul: ${title || slides[0].headline}
Pilar: ${payload.pillar || 'Agency Opinion & Authority'}
Akun: ${payload.targetAccount || '@lalumahendra'}
Sumber Riset / Referensi Internal: ${researchSource || '(Tidak diisi — gunakan mekanisme nyata studio/bisnis & hasil pencarian di bawah bila ada)'}
Intisari Riset Internal: ${researchInsight || '(Tidak diisi)'}
${hook3s ? `Hook Naskah: ${hook3s}` : ''}
${body30s ? `Isi Naskah: ${body30s}` : ''}
${cta15s ? `CTA Naskah: ${cta15s}` : ''}

${snippetBlock ? `Referensi Pencarian Web Aktual (untuk fakta tambahan jika relevan):\n${snippetBlock}\n` : ''}
Urutan Lengkap Semua Slide (agar alur saling menyambung dan TIDAK mengulang poin slide lain):
${fullDeckContext}

SLIDE YANG HARUS DIHASILKAN SUBTEKSNYA SEKARANG:
${targetListContext}

ATURAN KREDIBILITAS & ANTI-HALUSINASI (WAJIB DIPATUHI):
1. DILARANG KERAS mengarang angka statistik, persentase, nama survei, tahun riset, atau studi kasus palsu. Hanya sebut angka/lembaga jika tertulis langsung pada Intisari Riset Internal, Sumber Riset, Naskah, atau Referensi Pencarian Web Aktual di atas.
2. Jika tidak ada data angka eksternal pada poin tersebut, bangun TRUST lewat penjelasan mekanisme sebab-akibat nyata dari praktik lapangan (persepsi konsumen, alur kerja produksi, efisiensi tim, kualitas cetak/visual, dampak ke margin/kepercayaan klien), bukan jargon klise atau motivasi kosong.
3. Panjang tiap subteks: 10–22 kata (maks. 185 karakter), lugas, langsung melengkapi Headline slide tersebut agar pembaca paham konteks bisnis/praktisnya dalam 2 detik.
4. DILARANG memakai karakter pipa "|" atau garis em-dash "—" di dalam subteks. Tulis "obeecreatives" selalu huruf kecil menyatu.
5. Untuk setiap slide target, sertakan "basisNote" (1 kalimat singkat menjelaskan sumber riset atau logika praktisi yang mendasari subteks tersebut agar kreator bisa memverifikasinya).`;

    const remainingBudget = Math.max(2500, TOTAL_SERVER_BUDGET_MS - (Date.now() - startedAt));
    const targetIndices = new Set(targetSlides.map((s) => s.index));

    const normalizeSubtitlesResult = (raw: Record<string, unknown>) => {
      const rawItems = Array.isArray(raw.slides) ? raw.slides : [];
      const cleaned = rawItems
        .map((item) => {
          const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const index = Number(obj.index);
          const rawSubtext = String(obj.subtext || '')
            .replace(/\|/g, '/')
            .replace(/—/g, '-')
            .replace(/\r?\n+/g, ' ')
            .replace(/\s+/g, ' ')
            .replace(/\bobee\s*creatives\b/gi, 'obeecreatives')
            .trim()
            .slice(0, 210);
          const basisNote = String(obj.basisNote || '')
            .replace(/\r?\n+/g, ' ')
            .replace(/\bobee\s*creatives\b/gi, 'obeecreatives')
            .trim()
            .slice(0, 220);
          return { index, subtext: rawSubtext, basisNote };
        })
        .filter((item) => targetIndices.has(item.index) && item.subtext.length > 0);

      if (cleaned.length === 0) {
        throw new AiHttpError(
          502,
          'AI tidak mengembalikan subteks yang sesuai dengan indeks slide target. Silakan coba lagi.'
        );
      }

      return {
        researchSummaryId: String(raw.researchSummaryId || '')
          .replace(/\bobee\s*creatives\b/gi, 'obeecreatives')
          .trim()
          .slice(0, 240),
        slides: cleaned,
        sources: snippets.slice(0, 4).map((s) => ({ title: s.title, url: s.url })),
      };
    };

    const jsonContract = `{
  "researchSummaryId": "1 kalimat ringkas dasar riset/pengamatan praktisi yang dipakai",
  "slides": [
    {
      "index": ${targetSlides[0].index},
      "subtext": "10-22 kata subteks padat bahasa Indonesia yang melengkapi headline tanpa mengarang statistik",
      "basisNote": "1 kalimat dasar riset atau mekanisme lapangan yang membenarkan klaim subteks ini"
    }
  ]
}`;

    return executeJsonAiTask({
      budgetMs: remainingBudget,
      buildGeminiParams: (model, thinkingLevel) => ({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: CREATOR_PERSONA,
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              researchSummaryId: {
                type: Type.STRING,
                description:
                  'Ringkasan 1 kalimat fondasi riset atau prinsip praktisi yang dipakai pada carousel ini.',
              },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: {
                      type: Type.INTEGER,
                      description: 'Nomor indeks slide persis sesuai daftar target.',
                    },
                    subtext: {
                      type: Type.STRING,
                      description:
                        'Subteks pendek 10-22 kata (maks. 185 karakter) tanpa karakter | atau —.',
                    },
                    basisNote: {
                      type: Type.STRING,
                      description:
                        'Alasan riset / mekanisme nyata di balik klaim subteks agar kreator bisa memvalidasinya.',
                    },
                  },
                  required: ['index', 'subtext', 'basisNote'],
                },
              },
            },
            required: ['researchSummaryId', 'slides'],
          },
        },
      }),
      parseGeminiText: (rawText) => normalizeSubtitlesResult(extractJsonObject(rawText)),
      backupTask: {
        userPrompt,
        jsonContract,
      },
    }).then((res) => normalizeSubtitlesResult(res as Record<string, unknown>));
  }

  if (payload.action === 'seo-article') {
    const title = (payload.title || '').trim();
    const researchInsight = (payload.researchInsight || '').trim();
    const body30s = (payload.body30s || '').trim();
    if (!title && !researchInsight && !body30s) {
      throw new AiHttpError(
        400,
        'Isi minimal Judul Konten, Insight Riset, atau Naskah terlebih dahulu sebelum mengonversi menjadi Artikel SEO.'
      );
    }

    const reframeAuthority = Boolean(payload.reframeAuthority);
    const customDirection = (payload.customDirection || '').trim().slice(0, 300);

    const contentContext = [
      `Judul / Topik Konten: ${title || 'Topik Studio & Strategi Bisnis'}`,
      payload.pillar ? `Pilar Strategi: ${payload.pillar}` : '',
      payload.targetAccount ? `Akun Asal: ${payload.targetAccount}` : '',
      payload.researchSource ? `Sumber Riset Internal: ${payload.researchSource}` : '',
      researchInsight ? `Insight Riset Internal: ${researchInsight}` : '',
      payload.hook3s ? `Hook Awal (0-3 dtk): ${payload.hook3s}` : '',
      body30s ? `Materi Inti / Skrip: ${body30s}` : '',
      payload.cta15s ? `Kesimpulan / CTA: ${payload.cta15s}` : '',
      payload.carouselOutline ? `Kerangka Carousel: ${payload.carouselOutline}` : '',
      payload.seoCaption ? `Caption Ringkas: ${payload.seoCaption}` : '',
      payload.hashtags ? `Tagar Referensi: ${payload.hashtags}` : '',
      customDirection ? `Catatan Fokus SEO / Keyword dari Kreator: ${customDirection}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const angleInstruction = reframeAuthority
      ? `MODE ANGLE: REFRAME KE OTORITAS / CREATIVE DIRECTOR (AKTIF)
- Ubah sudut pandang artikel ini agar terdengar dari kacamata seorang Creative Director, Founder studio kreatif (obeecreatives), dan Praktisi Operasional (@lalumahendra).
- Jangan menulis seperti tutorial pemula. Fokus pada dampak komersial, psikologi pembeli, disiplin eksekusi tim, margin bisnis, dan realitas di lapangan.`
      : `MODE ANGLE: ALAMI SESUAI KONTEN ASLI
- Pertahankan sudut pandang asli dari materi/naskah di atas, namun pertajam alur ceritanya agar enak dibaca, membumi, dan meyakinkan.`;

    const buildSeoPrompt = (webContextBlock?: string) => `Ubah materi konten kreator berikut menjadi ARTIKEL SEO BERKUALITAS TINGGI berbahasa Indonesia yang siap terbit di blog/website.

${DAHLAN_ISKAN_STYLE_GUIDE}

${angleInstruction}

MATERI KONTEN SUMBER:
${contentContext}
${
  webContextBlock
    ? `\nCUPLIKAN DATA HASIL PENCARIAN WEB AKTUAL:\n${webContextBlock}\n`
    : ''
}
SYARAT DATA STATISTIK, KOMPARASI & ANTI-HALUSINASI:
1. ${
      webContextBlock
        ? 'WAJIB perkuat argumen artikel dengan angka statistik dan komparasi nyata HANYA dari cuplikan hasil pencarian web aktual di atas atau materi riset kreator.'
        : 'WAJIB gunakan alat Google Search untuk mencari data statistik, survei, atau fakta industri kredibel terbaru (Indonesia maupun global, misalnya BPS, Kemenkop UKM, APJII, We Are Social, McKinsey, HubSpot, Nielsen, atau riset industri relevan) guna memperkuat artikel dengan angka nyata dan komparasi.'
    }
2. DILARANG KERAS mengarang angka persentase, tahun, atau nama lembaga riset yang tidak ditemukan dari pencarian aktual. Jika data spesifik tidak ditemukan, jelaskan mekanisme komparasi praktis secara jujur tanpa memalsukan angka.
3. Buat struktur artikel SEO yang ramah mesin pencari sekaligus nyaman dibaca manusia:
   - Judul utama (# H1) yang menggugah rasa ingin tahu, bukan clickbait murahan.
   - Pembuka pendek 3–4 paragraf tipis yang langsung membawa pembaca ke situasi nyata.
   - Minimal 3–4 subjudul (## H2) yang mengandung kata kunci alami dan alur logis (termasuk 1 bagian khusus komparasi data/fakta vs kebiasaan keliru di lapangan).
   - Panjang artikel sekitar 550–850 kata, penuh paragraf pendek 1–2 kalimat, kalimat sederhana, dan penutup yang memicu perenungan praktis.
   - Selalu tulis nama agensi persis "obeecreatives" (huruf kecil semua dan menyatu) jika menyebut agensi.

Kembalikan HANYA JSON murni (tanpa pembuka, penutup, atau markdown fence \`\`\`json) dengan struktur persis:
{
  "metaTitle": "judul SEO 50-65 karakter",
  "metaDescription": "deskripsi meta 130-160 karakter yang menarik diklik",
  "slug": "slug-url-seo-huruf-kecil-tanpa-spasi",
  "primaryKeyword": "kata kunci utama SEO",
  "secondaryKeywords": ["keyword 2", "keyword 3", "keyword 4"],
  "authorityAngleSummary": "1 kalimat ringkasan sudut pandang utama yang dipakai artikel ini",
  "statsHighlights": [
    {
      "claim": "fakta angka/statistik spesifik yang berhasil diverifikasi (1 kalimat)",
      "sourceName": "nama lembaga/publikasi + tahun bila ada",
      "comparisonNote": "komparasi sederhana agar mudah dipahami pembaca awam"
    }
  ],
  "articleMarkdown": "isi lengkap artikel SEO dalam format Markdown (# Judul, ## Subjudul, paragraf super pendek 1-2 kalimat gaya Dahlan Iskan)"
}`;

    const normalizeSeoArticleResult = (
      raw: Record<string, unknown>,
      sources: Array<{ title: string; url: string }>
    ) => {
      const articleMarkdown = sanitizeAgencySpelling(
        String(raw.articleMarkdown || '').trim()
      ).slice(0, 19500);

      if (!articleMarkdown || articleMarkdown.length < 120) {
        throw new AiHttpError(
          502,
          'AI belum menghasilkan naskah Artikel SEO yang lengkap. Silakan klik generate ulang.'
        );
      }

      const rawKeywords = Array.isArray(raw.secondaryKeywords) ? raw.secondaryKeywords : [];
      const secondaryKeywords = rawKeywords
        .map((k) => String(k || '').trim())
        .filter(Boolean)
        .slice(0, 6);

      const rawStats = Array.isArray(raw.statsHighlights) ? raw.statsHighlights : [];
      const statsHighlights = rawStats
        .slice(0, 4)
        .map((s) => {
          const row = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
          return {
            claim: sanitizeAgencySpelling(String(row.claim || '').trim()).slice(0, 300),
            sourceName: String(row.sourceName || 'Sumber Riset').trim().slice(0, 120),
            comparisonNote: sanitizeAgencySpelling(String(row.comparisonNote || '').trim()).slice(
              0,
              260
            ),
          };
        })
        .filter((s) => s.claim.length > 0);

      const rawSlug = String(raw.slug || title || 'artikel-seo')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 90);

      return {
        metaTitle: sanitizeAgencySpelling(String(raw.metaTitle || title).trim()).slice(0, 80),
        metaDescription: sanitizeAgencySpelling(String(raw.metaDescription || '').trim()).slice(
          0,
          180
        ),
        slug: rawSlug || 'artikel-seo',
        primaryKeyword: String(raw.primaryKeyword || title).trim().slice(0, 80),
        secondaryKeywords,
        authorityAngleSummary: sanitizeAgencySpelling(
          String(raw.authorityAngleSummary || '').trim()
        ).slice(0, 260),
        statsHighlights,
        articleMarkdown,
        sources,
      };
    };

    const startedAt = Date.now();
    const totalBudgetMs = 24_000;
    const geminiKeys = getConfiguredGeminiKeys();
    const interactionModels: Array<{
      model: string;
      thinkingLevel: 'low' | 'minimal';
      attemptMs: number;
    }> = [];

    if (!isModelInCooldown('gemini-4-hydrogen', 'seoGoogleSearch')) {
      interactionModels.push({
        model: 'gemini-4-hydrogen',
        thinkingLevel: 'low',
        attemptMs: 14_000,
      });
    }
    if (!isModelInCooldown('gemini-3.5-flash-lite', 'seoGoogleSearch')) {
      interactionModels.push({
        model: 'gemini-3.5-flash-lite',
        thinkingLevel: 'minimal',
        attemptMs: 11_000,
      });
    }

    let lastSearchError: unknown = null;
    const promptWithSearch = buildSeoPrompt();

    for (const key of geminiKeys) {
      const ai = createAiClient(key);
      for (const cfg of interactionModels) {
        const remaining = totalBudgetMs - (Date.now() - startedAt);
        if (remaining < 2500) break;

        try {
          const interaction = await withTimeout(
            ai.interactions.create({
              model: cfg.model,
              input: promptWithSearch,
              system_instruction: CREATOR_PERSONA,
              tools: [{ type: 'google_search' }],
              generation_config: { thinking_level: cfg.thinkingLevel },
              store: false,
            }),
            Math.min(cfg.attemptMs, remaining)
          );

          const rawText = extractInteractionOutputText(interaction);
          const parsed = extractJsonObject(rawText);
          const sources = extractInteractionCitationSources(
            interaction.steps as Parameters<typeof extractInteractionCitationSources>[0]
          );
          return normalizeSeoArticleResult(parsed, sources);
        } catch (err) {
          lastSearchError = err;
          const parsedErr = parseUpstreamError(err);
          if (isTransientError(parsedErr.code, parsedErr.message) || parsedErr.code === 403 || parsedErr.code === 400) {
            markModelCooldown(
              cfg.model,
              parsedErr.code === 429 ? RATE_LIMIT_COOLDOWN_MS : MODEL_COOLDOWN_MS,
              'seoGoogleSearch'
            );
            continue;
          }
          // Non-transient parse or schema mismatch: allow fallback path below
          break;
        }
      }
    }

    // Fallback: Live web search snippets + backup provider or non-tool Gemini Interaction
    const remainingForFallback = Math.max(3000, totalBudgetMs - (Date.now() - startedAt));
    const searchQuery = buildConciseSearchQuery(
      `${title} ${payload.researchSource || ''}`,
      'data statistik'
    );
    const snippets = searchQuery
      ? await fetchWebSearchSnippets(searchQuery, Math.min(2800, remainingForFallback - 1800)).catch(
          () => []
        )
      : [];

    const snippetBlock =
      snippets.length > 0
        ? snippets
            .map(
              (s, idx) =>
                `[${idx + 1}] Judul: ${s.title}\nURL: ${s.url}\nCuplikan: ${s.snippet}`
            )
            .join('\n\n')
        : 'Tidak ada cuplikan web tambahan; fokus pada fakta internal materi kreator tanpa mengarang statistik baru.';

    const fallbackPrompt = buildSeoPrompt(snippetBlock);
    const fallbackSources = snippets.slice(0, 6).map((s) => ({ title: s.title, url: s.url }));
    const backupProvider = getBackupProvider();

    if (backupProvider) {
      try {
        const afterSearchRem = Math.max(2000, totalBudgetMs - (Date.now() - startedAt));
        const backupJson = await callBackupJsonProvider(
          backupProvider,
          fallbackPrompt,
          `{
  "metaTitle": "judul SEO 50-65 karakter",
  "metaDescription": "deskripsi meta 130-160 karakter",
  "slug": "slug-url-seo",
  "primaryKeyword": "kata kunci utama",
  "secondaryKeywords": ["keyword 2", "keyword 3"],
  "authorityAngleSummary": "1 kalimat sudut pandang utama",
  "statsHighlights": [
    {
      "claim": "fakta angka/statistik spesifik",
      "sourceName": "nama sumber",
      "comparisonNote": "komparasi sederhana"
    }
  ],
  "articleMarkdown": "isi lengkap artikel SEO Markdown gaya kalimat dan paragraf super pendek ala Dahlan Iskan"
}`,
          afterSearchRem
        );
        return normalizeSeoArticleResult(backupJson, fallbackSources);
      } catch (backupErr) {
        lastSearchError = backupErr;
      }
    }

    // Final attempt via Gemini Interactions API without search tool using fetched snippets
    for (const key of geminiKeys) {
      const ai = createAiClient(key);
      const rem = totalBudgetMs - (Date.now() - startedAt);
      if (rem < 2200) break;
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: fallbackPrompt,
            system_instruction: CREATOR_PERSONA,
            generation_config: { thinking_level: 'minimal' },
            response_format: { type: 'text', mime_type: 'application/json' },
            store: false,
          }),
          rem
        );
        const parsed = extractJsonObject(extractInteractionOutputText(interaction));
        return normalizeSeoArticleResult(parsed, fallbackSources);
      } catch (err) {
        lastSearchError = err;
      }
    }

    const formatted = formatReadableAiError(lastSearchError);
    throw new AiHttpError(formatted.statusCode, formatted.message);
  }

  if (payload.action === 'facebook-post') {
    const title = (payload.title || '').trim();
    const seoArticle = (payload.seoArticle || '').trim();
    if (!seoArticle || seoArticle.length < 60) {
      throw new AiHttpError(
        400,
        'Buat atau isi Artikel SEO terlebih dahulu sebelum mengonversinya menjadi Postingan Facebook.'
      );
    }

    const styleMap: Record<FacebookPostStyle, string> = {
      'dahlan-story':
        'Gaya Catatan Harian Dahlan Iskan: buka dengan pengamatan lapangan/kisah pendek yang langsung menyentuh rasa ingin tahu, alirkan dengan paragraf 1–2 kalimat super pendek, selipkan 1–2 data pembanding dari artikel tanpa menggurui, lalu akhiri dengan pertanyaan reflektif.',
      'data-edukasi':
        'Gaya Fakta & Komparasi Tajam: buka dengan angka atau kontras mengejutkan dari artikel SEO, bedah penyebabnya dengan bahasa warung kopi yang gampang dicerna, lalu ajak audiens membandingkan dengan kondisi bisnis mereka.',
      'opini-diskusi':
        'Gaya Opini Praktisi Pemicu Diskusi: buka dengan sikap tegas atau pandangan kontrarian terhadap kebiasaan umum di industri, topang dengan bukti data dari artikel, dan tutup dengan pertanyaan terbuka agar kolom komentar ramai berdiskusi.',
    };

    const selectedStyle: FacebookPostStyle =
      payload.postStyle && payload.postStyle in styleMap ? payload.postStyle : 'dahlan-story';

    const reframeInstruction = payload.reframeAuthority
      ? 'Pertahankan nada otoritas Creative Director / Praktisi Lapangan yang tenang, berpengalaman, dan berbicara dari bukti nyata proyek (bukan teori).'
      : 'Jaga nada hangat, membumi, dan mudah dipahami pembaca umum di Facebook.';

    const urlInstruction = (payload.articleUrl || '').trim()
      ? `Sertakan tautan artikel lengkap berikut di bagian bawah sebelum tagar dengan kalimat pengantar singkat yang natural: ${payload.articleUrl?.trim()}`
      : 'Tidak perlu menyertakan tautan URL jika tidak disediakan; buat postingan Facebook berdiri utuh (zero-click value) agar algoritma Facebook mendorong jangkauan organik.';

    const fbPrompt = `Konversi ARTIKEL SEO berikut menjadi POSTINGAN FACEBOOK yang natural, enak dibaca di HP, dan memancing interaksi diskusi.

${DAHLAN_ISKAN_STYLE_GUIDE}

GAYA POSTINGAN YANG DIPILIH:
${styleMap[selectedStyle]}
${reframeInstruction}
${urlInstruction}

ARTIKEL SEO SUMBER (PERTAHANKAN FAKTA & ANGKA HANYA DARI ARTIKEL INI):
Judul: ${title || 'Catatan Lapangan'}
Akun / Brand: ${payload.targetAccount || '@lalumahendra'}
---
${seoArticle.slice(0, 14000)}
---

ATURAN KETAT FORMAT FACEBOOK:
1. "postText":
   - WAJIB berupa teks polos siap tempel ke Facebook (DILARANG memakai sintaks Markdown seperti **, ##, ###, atau [link](url)).
   - 2 baris pertama adalah HOOK pembuka sebelum tombol "Lihat selengkapnya / See more"—harus tajam, bebas sapaan klise ("Halo teman-teman" dilarang).
   - Gunakan paragraf sangat pendek (1–2 kalimat per paragraf) dengan baris kosong antar paragraf.
   - Boleh pakai poin simbol sederhana (• atau —) jika merangkum komparasi, tapi tetap ringkas dan mengalir seperti cerita.
   - Panjang ideal 180–340 kata agar tuntas dibaca di feed Facebook tanpa membosankan.
   - Akhiri dengan pertanyaan diskusi yang memancing komentar praktisi/pemilik bisnis, plus maksimal 3–4 tagar relevan di baris paling bawah.
   - Tulis "obeecreatives" selalu huruf kecil menyatu.
2. "hookOptions": beri 2 variasi alternatif kalimat pembuka 2 baris yang bisa dipilih kreator.
3. "engagementQuestion": 1 pertanyaan penutup paling kuat untuk kolom komentar.`;

    const normalizeFbResult = (raw: Record<string, unknown>) => {
      const postText = sanitizeAgencySpelling(String(raw.postText || '').trim())
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .slice(0, 5800);

      if (!postText || postText.length < 40) {
        throw new AiHttpError(
          502,
          'AI belum menghasilkan teks Postingan Facebook yang lengkap. Silakan coba lagi.'
        );
      }

      const hookOptions = Array.isArray(raw.hookOptions)
        ? raw.hookOptions
            .map((h) => sanitizeAgencySpelling(String(h || '').trim()))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const engagementQuestion = sanitizeAgencySpelling(
        String(raw.engagementQuestion || '').trim()
      ).slice(0, 280);

      return {
        postText,
        hookOptions,
        engagementQuestion,
      };
    };

    const startedAt = Date.now();
    const totalBudgetMs = 16_000;
    const geminiKeys = getConfiguredGeminiKeys();
    const fbModels: Array<{ model: string; thinkingLevel: 'low' | 'minimal' }> = [
      { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
      { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    ];

    let lastFbErr: unknown = null;

    for (const key of geminiKeys) {
      const ai = createAiClient(key);
      for (const cfg of fbModels) {
        if (isModelInCooldown(cfg.model, 'facebookPost')) continue;
        const rem = totalBudgetMs - (Date.now() - startedAt);
        if (rem < 2200) break;

        try {
          const interaction = await withTimeout(
            ai.interactions.create({
              model: cfg.model,
              input: fbPrompt,
              system_instruction: CREATOR_PERSONA,
              generation_config: { thinking_level: cfg.thinkingLevel },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    postText: {
                      type: 'string',
                      description:
                        'Naskah lengkap postingan Facebook teks polos tanpa markdown ** atau ##.',
                    },
                    hookOptions: {
                      type: 'array',
                      items: { type: 'string' },
                      description: '2 variasi kalimat pembuka alternatif untuk Facebook.',
                    },
                    engagementQuestion: {
                      type: 'string',
                      description: '1 pertanyaan pemancing komentar diskusi di akhir postingan.',
                    },
                  },
                  required: ['postText', 'hookOptions', 'engagementQuestion'],
                },
              },
              store: false,
            }),
            Math.min(10_000, rem)
          );

          const parsed = extractJsonObject(extractInteractionOutputText(interaction));
          return normalizeFbResult(parsed);
        } catch (err) {
          lastFbErr = err;
          const parsedErr = parseUpstreamError(err);
          if (isTransientError(parsedErr.code, parsedErr.message)) {
            markModelCooldown(
              cfg.model,
              parsedErr.code === 429 ? RATE_LIMIT_COOLDOWN_MS : MODEL_COOLDOWN_MS,
              'facebookPost'
            );
            continue;
          }
          break;
        }
      }
    }

    const backupProvider = getBackupProvider();
    if (backupProvider) {
      const rem = Math.max(2000, totalBudgetMs - (Date.now() - startedAt));
      const backupJson = await callBackupJsonProvider(
        backupProvider,
        fbPrompt,
        `{
  "postText": "postingan facebook teks polos paragraf 1-2 kalimat tanpa markdown ** atau ##",
  "hookOptions": ["alternatif pembuka 1", "alternatif pembuka 2"],
  "engagementQuestion": "pertanyaan pemicu komentar"
}`,
        rem
      );
      return normalizeFbResult(backupJson);
    }

    const formatted = formatReadableAiError(lastFbErr);
    throw new AiHttpError(formatted.statusCode, formatted.message);
  }

  throw new AiHttpError(400, 'Aksi AI tidak dikenali.');
}
