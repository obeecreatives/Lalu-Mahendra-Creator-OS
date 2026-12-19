import type {
  SlideFontFamily,
  SlideOverlayTone,
  SlidePhotoFocus,
  SlidePhotoLayout,
  SlideTextAlign,
  SlideTextPosition,
  SlideTextTone,
  SlideVisualConfig,
} from './slideImageStore';

export interface CarouselParsedSlide {
  index: number;
  label: string;
  headline: string;
  body: string;
}

export type SlideTheme = 'cream' | 'navy' | 'charcoal';

export const DEFAULT_SLIDE_CONFIG: SlideVisualConfig = {
  layout: 'full-scrim',
  focus: 'center',
  scrimOpacity: 0.56,
  overlayTone: 'dark',
  textTone: 'auto',
  showCleanFooter: true,
  textPosition: 'bottom',
  textOffsetPct: 0,
  textAlign: 'left',
  fontFamily: 'playfair',
  fontSizePct: 100,
};

export const FONT_OPTIONS: Record<
  SlideFontFamily,
  {
    label: string;
    headlineCss: string;
    bodyCss: string;
    headlineWeight: string;
    leadingFactor: number;
  }
> = {
  playfair: {
    label: 'Editorial Serif',
    headlineCss: '"Playfair Display", Georgia, serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.22,
  },
  jakarta: {
    label: 'Modern Sans',
    headlineCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.2,
  },
  oswald: {
    label: 'Bold Poster',
    headlineCss: '"Oswald", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.15,
  },
  space: {
    label: 'Creative Tech',
    headlineCss: '"Space Grotesk", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.18,
  },
  mono: {
    label: 'Studio Mono',
    headlineCss: '"JetBrains Mono", ui-monospace, monospace',
    bodyCss: '"JetBrains Mono", ui-monospace, monospace',
    headlineWeight: '700',
    leadingFactor: 1.24,
  },
};

export const LAYOUT_OPTIONS: Array<{
  id: SlidePhotoLayout;
  label: string;
  hint: string;
}> = [
  {
    id: 'split-top',
    label: 'Split Atas',
    hint: 'Foto jernih di bagian atas, blok teks editorial bersih di bawah.',
  },
  {
    id: 'split-bottom',
    label: 'Teks Atas · Foto Bawah',
    hint: 'Headline media dengan garis aksen vertikal di atas, foto membulat di bawah.',
  },
  {
    id: 'bright-vignette',
    label: 'Vignette Cerah',
    hint: 'Foto cerah alami di atas–tengah; gradasi warna hanya menjaga zona teks.',
  },
  {
    id: 'news-card',
    label: 'Kartu Berita',
    hint: 'Foto vivid penuh dengan kartu informasi mengambang & garis aksen vertikal.',
  },
  {
    id: 'gallery-frame',
    label: 'Bingkai Galeri',
    hint: 'Bingkai Polaroid putih hangat ber-stamp editorial & watermark brand.',
  },
  {
    id: 'split-side',
    label: 'Split Samping',
    hint: 'Dua kolom vertikal: foto portrait kiri & nomor editorial + teks di kanan.',
  },
  {
    id: 'full-scrim',
    label: 'Latar Penuh',
    hint: 'Foto penuh dengan gradasi warna sinematik yang bisa diatur transparansinya.',
  },
  {
    id: 'clean-poster',
    label: 'Poster Jadi (Foto Saja)',
    hint: 'Khusus gambar dari Google Flow/Gemini yang sudah berisi teks poster.',
  },
];

export const OVERLAY_TONE_OPTIONS: Record<
  SlideOverlayTone,
  { label: string; rgb: string; swatch: string }
> = {
  dark: { label: 'Gelap', rgb: '12, 10, 9', swatch: '#0C0A09' },
  navy: { label: 'Navy Brand', rgb: '22, 42, 71', swatch: '#162A47' },
  cream: { label: 'Cream', rgb: '251, 249, 245', swatch: '#FBF9F5' },
  emerald: { label: 'Zamrud', rgb: '6, 44, 34', swatch: '#062C22' },
};

export const TEXT_TONE_OPTIONS: Array<{ id: SlideTextTone; label: string }> = [
  { id: 'auto', label: 'Otomatis' },
  { id: 'light', label: 'Putih / Terang' },
  { id: 'dark', label: 'Gelap' },
];

export const THEME_STYLES: Record<
  SlideTheme,
  {
    name: string;
    bg: string;
    bgRgba: string;
    text: string;
    muted: string;
    accent: string;
    accentText: string;
    border: string;
  }
> = {
  cream: {
    name: 'Editorial Cream',
    bg: '#FBF9F5',
    bgRgba: 'rgba(251, 249, 245, 0.94)',
    text: '#1C1917',
    muted: '#57534E',
    accent: '#1E3A8A',
    accentText: '#FBF9F5',
    border: '#E7E5E4',
  },
  navy: {
    name: 'Studio Navy',
    bg: '#162A47',
    bgRgba: 'rgba(22, 42, 71, 0.94)',
    text: '#FBF9F5',
    muted: '#CBD5E1',
    accent: '#F59E0B',
    accentText: '#1C1917',
    border: '#2B446B',
  },
  charcoal: {
    name: 'Dark Moody',
    bg: '#1C1917',
    bgRgba: 'rgba(28, 25, 23, 0.94)',
    text: '#FBF9F5',
    muted: '#A8A29E',
    accent: '#F59E0B',
    accentText: '#1C1917',
    border: '#33302E',
  },
};

export function normalizeSlideLayout(layout: unknown): SlidePhotoLayout {
  if (layout === 'full-bg') return 'full-scrim';
  const valid = LAYOUT_OPTIONS.some((o) => o.id === layout);
  return valid ? (layout as SlidePhotoLayout) : 'full-scrim';
}

export function resolveOverlayTextPalette(
  overlayTone: SlideOverlayTone = 'dark',
  textTone: SlideTextTone = 'auto'
): {
  isLightText: boolean;
  headline: string;
  body: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  hairline: string;
} {
  const isLightText =
    textTone === 'light' ? true : textTone === 'dark' ? false : overlayTone !== 'cream';

  if (isLightText) {
    return {
      isLightText: true,
      headline: '#FBF9F5',
      body: 'rgba(245, 245, 244, 0.92)',
      accent: '#F59E0B',
      badgeBg: '#F59E0B',
      badgeText: '#1C1917',
      hairline: 'rgba(255, 255, 255, 0.28)',
    };
  }
  return {
    isLightText: false,
    headline: '#1C1917',
    body: '#44403C',
    accent: '#1E3A8A',
    badgeBg: '#1E3A8A',
    badgeText: '#FBF9F5',
    hairline: 'rgba(28, 25, 23, 0.22)',
  };
}

export function getDirectionalScrimStops(
  textPosition: SlideTextPosition,
  scrimOpacity: number
): Array<{ offset: number; alpha: number }> {
  const clamped = Math.max(0, Math.min(1, scrimOpacity));
  const strong = clamped === 0 ? 0 : Math.min(0.96, clamped + 0.18);
  const mid = clamped * 0.65;
  const soft = clamped * 0.16;

  if (textPosition === 'top') {
    return [
      { offset: 0, alpha: strong },
      { offset: 0.48, alpha: mid },
      { offset: 0.8, alpha: soft * 1.35 },
      { offset: 1, alpha: soft },
    ];
  }

  if (textPosition === 'center') {
    return [
      { offset: 0, alpha: soft * 1.6 },
      { offset: 0.34, alpha: mid },
      { offset: 0.52, alpha: strong * 0.94 },
      { offset: 0.72, alpha: mid },
      { offset: 1, alpha: soft * 1.8 },
    ];
  }

  return [
    { offset: 0, alpha: soft },
    { offset: 0.38, alpha: soft * 1.45 },
    { offset: 0.65, alpha: mid },
    { offset: 1, alpha: strong },
  ];
}

export function getBrightVignetteStops(
  textPosition: SlideTextPosition,
  scrimOpacity: number
): Array<{ offset: number; alpha: number }> {
  const clamped = Math.max(0, Math.min(1, scrimOpacity));
  const peak = clamped === 0 ? 0 : Math.min(0.96, clamped + 0.12);

  if (textPosition === 'top') {
    return [
      { offset: 0, alpha: peak },
      { offset: 0.32, alpha: peak * 0.68 },
      { offset: 0.48, alpha: 0 },
      { offset: 1, alpha: 0 },
    ];
  }

  if (textPosition === 'center') {
    return [
      { offset: 0, alpha: 0 },
      { offset: 0.26, alpha: 0 },
      { offset: 0.5, alpha: peak * 0.88 },
      { offset: 0.74, alpha: 0 },
      { offset: 1, alpha: 0 },
    ];
  }

  return [
    { offset: 0, alpha: 0 },
    { offset: 0.52, alpha: 0 },
    { offset: 0.72, alpha: peak * 0.62 },
    { offset: 1, alpha: peak },
  ];
}

export function buildCssOverlayGradient(
  mode: 'full-scrim' | 'bright-vignette',
  textPosition: SlideTextPosition,
  scrimOpacity: number,
  overlayTone: SlideOverlayTone = 'dark'
): string {
  const rgb = (OVERLAY_TONE_OPTIONS[overlayTone] || OVERLAY_TONE_OPTIONS.dark).rgb;
  const stops =
    mode === 'bright-vignette'
      ? getBrightVignetteStops(textPosition, scrimOpacity)
      : getDirectionalScrimStops(textPosition, scrimOpacity);
  const parts = stops.map((s) => `rgba(${rgb},${s.alpha.toFixed(2)}) ${Math.round(s.offset * 100)}%`);
  return `linear-gradient(180deg, ${parts.join(', ')})`;
}

export function computeAutoVariedLayoutForSlide(
  slideIdxZeroBased: number,
  totalSlides: number
): { layout: SlidePhotoLayout; textPosition: SlideTextPosition } {
  if (slideIdxZeroBased === 0) {
    return { layout: 'bright-vignette', textPosition: 'bottom' };
  }
  if (totalSlides > 1 && slideIdxZeroBased === totalSlides - 1) {
    return { layout: 'full-scrim', textPosition: 'center' };
  }
  const cycle: Array<{ layout: SlidePhotoLayout; textPosition: SlideTextPosition }> = [
    { layout: 'split-top', textPosition: 'bottom' },
    { layout: 'news-card', textPosition: 'bottom' },
    { layout: 'split-bottom', textPosition: 'top' },
    { layout: 'gallery-frame', textPosition: 'bottom' },
    { layout: 'split-side', textPosition: 'center' },
  ];
  return cycle[(slideIdxZeroBased - 1) % cycle.length];
}

export function computeScaledFontPx(
  headline: string,
  slideIndex: number,
  isCompactLayout: boolean,
  fontSizePct: number
): { headlinePx: number; bodyPx: number } {
  const baseHeadline = isCompactLayout
    ? headline.length > 76
      ? 38
      : 44
    : headline.length > 82
      ? 46
      : slideIndex === 1
        ? 58
        : 52;
  const baseBody = isCompactLayout ? 25 : 29;
  const scale = Math.max(0.75, Math.min(1.45, fontSizePct / 100));
  return {
    headlinePx: Math.round(baseHeadline * scale),
    bodyPx: Math.round(baseBody * (0.88 + (scale - 1) * 0.65)),
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        // Long single word: keep intact without cutting mid-word
        lines.push(word);
        current = '';
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface FittedTextLayout {
  headlinePx: number;
  bodyPx: number;
  headlineLeading: number;
  bodyLeading: number;
  headlineLines: string[];
  bodyLines: string[];
  gapPx: number;
  totalHeight: number;
}

let sharedMeasureCanvas: HTMLCanvasElement | null = null;
function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!sharedMeasureCanvas) {
    sharedMeasureCanvas = document.createElement('canvas');
  }
  return sharedMeasureCanvas.getContext('2d');
}

export function fitSlideTextToBox(params: {
  ctx?: CanvasRenderingContext2D | null;
  headline: string;
  body: string;
  maxWidth: number;
  maxHeight: number;
  fontMeta: (typeof FONT_OPTIONS)[SlideFontFamily];
  baseHeadlinePx: number;
  baseBodyPx: number;
  baseGapPx?: number;
}): FittedTextLayout {
  const ctx = params.ctx || getMeasureContext();
  const baseGap = params.baseGapPx ?? 18;

  if (!ctx) {
    const hLines = params.headline ? [params.headline] : [];
    const bLines = params.body ? [params.body] : [];
    const headlineLeading = Math.round(params.baseHeadlinePx * params.fontMeta.leadingFactor);
    const bodyLeading = Math.round(params.baseBodyPx * 1.4);
    return {
      headlinePx: params.baseHeadlinePx,
      bodyPx: params.baseBodyPx,
      headlineLeading,
      bodyLeading,
      headlineLines: hLines,
      bodyLines: bLines,
      gapPx: bLines.length > 0 ? baseGap : 0,
      totalHeight:
        hLines.length * headlineLeading +
        (bLines.length > 0 ? baseGap + bLines.length * bodyLeading : 0),
    };
  }

  for (let factor = 1; factor >= 0.5; factor -= 0.06) {
    const hPx = Math.max(20, Math.round(params.baseHeadlinePx * factor));
    const bPx = Math.max(16, Math.round(params.baseBodyPx * factor));
    const hLeading = Math.round(hPx * params.fontMeta.leadingFactor);
    const bLeading = Math.round(bPx * 1.4);
    const gapPx = Math.round(baseGap * Math.max(0.7, factor));

    ctx.font = `${params.fontMeta.headlineWeight} ${hPx}px ${params.fontMeta.headlineCss}`;
    const hLines = wrapCanvasText(ctx, params.headline, params.maxWidth);

    ctx.font = `400 ${bPx}px ${params.fontMeta.bodyCss}`;
    const bLines = params.body ? wrapCanvasText(ctx, params.body, params.maxWidth) : [];

    const totalH =
      hLines.length * hLeading + (bLines.length > 0 ? gapPx + bLines.length * bLeading : 0);

    if (totalH <= params.maxHeight || factor <= 0.54) {
      return {
        headlinePx: hPx,
        bodyPx: bPx,
        headlineLeading: hLeading,
        bodyLeading: bLeading,
        headlineLines: hLines,
        bodyLines: bLines,
        gapPx: bLines.length > 0 ? gapPx : 0,
        totalHeight: totalH,
      };
    }
  }

  // Fallback return (unreachable due to factor <= 0.54 branch)
  return fitSlideTextToBox({
    ctx,
    headline: params.headline,
    body: params.body,
    maxWidth: params.maxWidth,
    maxHeight: 99999,
    fontMeta: params.fontMeta,
    baseHeadlinePx: Math.round(params.baseHeadlinePx * 0.54),
    baseBodyPx: Math.round(params.baseBodyPx * 0.54),
    baseGapPx: baseGap,
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focus: SlidePhotoFocus,
  borderRadius = 0
) {
  const sw = img.naturalWidth || img.width || dw;
  const sh = img.naturalHeight || img.height || dh;
  const sourceRatio = sw / sh;
  const targetRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (sourceRatio > targetRatio) {
    sWidth = sh * targetRatio;
    sx = (sw - sWidth) / 2;
  } else {
    sHeight = sw / targetRatio;
    const factor = focus === 'top' ? 0 : focus === 'bottom' ? 1 : 0.5;
    sy = (sh - sHeight) * factor;
  }

  ctx.save();
  if (borderRadius > 0) {
    traceRoundedRect(ctx, dx, dy, dw, dh, borderRadius);
  } else {
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
  }
  ctx.clip();
  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
  ctx.restore();
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk render PNG.'));
    img.src = src;
  });
}

function drawFittedLines(params: {
  ctx: CanvasRenderingContext2D;
  fitted: FittedTextLayout;
  fontMeta: (typeof FONT_OPTIONS)[SlideFontFamily];
  textAlign: SlideTextAlign;
  alignX: number;
  startTopY: number;
  headlineColor: string;
  bodyColor: string;
}) {
  const { ctx, fitted, fontMeta, textAlign, alignX, headlineColor, bodyColor } = params;
  ctx.textAlign = textAlign;
  let cursorY = params.startTopY + fitted.headlinePx * 0.85;

  ctx.font = `${fontMeta.headlineWeight} ${fitted.headlinePx}px ${fontMeta.headlineCss}`;
  ctx.fillStyle = headlineColor;
  for (const line of fitted.headlineLines) {
    ctx.fillText(line, alignX, cursorY);
    cursorY += fitted.headlineLeading;
  }

  if (fitted.bodyLines.length > 0) {
    cursorY += fitted.gapPx;
    ctx.fillStyle = bodyColor;
    ctx.font = `400 ${fitted.bodyPx}px ${fontMeta.bodyCss}`;
    for (const line of fitted.bodyLines) {
      ctx.fillText(line, alignX, cursorY);
      cursorY += fitted.bodyLeading;
    }
  }
}

export async function renderSlideToPngBlob(
  slide: CarouselParsedSlide,
  totalSlides: number,
  themeKey: SlideTheme,
  accountLabel: string,
  seriesTitle: string,
  visualConfig?: SlideVisualConfig,
  aspectRatio: '4:5' | '9:16' = '4:5'
): Promise<Blob | null> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue even if font readiness rejects
    }
  }

  const width = 1080;
  const height = aspectRatio === '9:16' ? 1920 : 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const theme = THEME_STYLES[themeKey];
  const cfg: SlideVisualConfig = { ...DEFAULT_SLIDE_CONFIG, ...visualConfig };
  const hasPhoto = Boolean(cfg.imageDataUrl);
  const layout: SlidePhotoLayout = normalizeSlideLayout(cfg.layout);
  const focus: SlidePhotoFocus = cfg.focus || 'center';
  const scrimOpacity = cfg.scrimOpacity ?? 0.56;
  const overlayTone: SlideOverlayTone = cfg.overlayTone || 'dark';
  const textTone: SlideTextTone = cfg.textTone || 'auto';
  const showCleanFooter = cfg.showCleanFooter ?? true;
  const textPosition: SlideTextPosition = cfg.textPosition || 'bottom';
  const textOffsetPct = cfg.textOffsetPct ?? 0;
  const textAlign: SlideTextAlign = cfg.textAlign || 'left';
  const fontMeta = FONT_OPTIONS[cfg.fontFamily || 'playfair'];
  const fontSizePct = cfg.fontSizePct ?? 100;

  let loadedImg: HTMLImageElement | null = null;
  if (hasPhoto && cfg.imageDataUrl) {
    try {
      loadedImg = await loadImageElement(cfg.imageDataUrl);
    } catch {
      loadedImg = null;
    }
  }

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  const padX = 88;
  const topSafeY = 120;
  const footerY = height - 116;
  const rightTag =
    totalSlides <= 1 ? '4:5 STUDIO' : slide.index === totalSlides ? 'SIMPAN & BAGIKAN' : 'SWIPE →';
  const slideCounterText =
    totalSlides > 1
      ? `${String(slide.index).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`
      : '4:5 FEATURE';
  const shortSeries = seriesTitle.length > 42 ? `${seriesTitle.slice(0, 42)}…` : seriesTitle;
  const alignX =
    textAlign === 'center' ? width / 2 : textAlign === 'right' ? width - padX : padX;

  const drawEditorialHeader = (accentColor: string, mutedColor: string, borderColor: string) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = accentColor;
    ctx.font = '600 25px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(slideCounterText, padX, topSafeY);

    ctx.fillStyle = mutedColor;
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const rightBadge = totalSlides > 1 ? slide.label.toUpperCase() : 'FOTO TUNGGAL';
    const badgeW = ctx.measureText(rightBadge).width;
    ctx.fillText(rightBadge, width - padX - badgeW, topSafeY);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, topSafeY + 34);
    ctx.lineTo(width - padX, topSafeY + 34);
    ctx.stroke();
  };

  const drawEditorialFooter = (textColor: string, accentColor: string, borderColor: string) => {
    ctx.textAlign = 'left';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 42);
    ctx.lineTo(width - padX, footerY - 42);
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(accountLabel || '@lalumahendra', padX, footerY);

    ctx.fillStyle = accentColor;
    ctx.font = '600 23px "JetBrains Mono", ui-monospace, monospace';
    const tagW = ctx.measureText(rightTag).width;
    ctx.fillText(rightTag, width - padX - tagW, footerY);
  };

  // 1. Clean Poster (Baked-in poster)
  if (loadedImg && layout === 'clean-poster') {
    drawCoverImage(ctx, loadedImg, 0, 0, width, height, focus);
    if (showCleanFooter) {
      const bottomGrad = ctx.createLinearGradient(0, height - 260, 0, height);
      bottomGrad.addColorStop(0, 'rgba(12, 10, 9, 0)');
      bottomGrad.addColorStop(1, 'rgba(12, 10, 9, 0.72)');
      ctx.fillStyle = bottomGrad;
      ctx.fillRect(0, height - 260, width, 260);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FBF9F5';
      ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(accountLabel || '@lalumahendra', padX, height - 96);

      if (totalSlides > 1) {
        ctx.fillStyle = '#F59E0B';
        ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
        const tagW = ctx.measureText(rightTag).width;
        ctx.fillText(rightTag, width - padX - tagW, height - 96);
      }
    }
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 2. Vignette Cerah (bright-vignette — ala @pesona.indonesia)
  if (loadedImg && layout === 'bright-vignette') {
    drawCoverImage(ctx, loadedImg, 0, 0, width, height, focus);

    // Thin top protection strip (~16%) so header stays legible without darkening center photo
    const topStrip = ctx.createLinearGradient(0, 0, 0, height * 0.17);
    topStrip.addColorStop(0, 'rgba(12, 10, 9, 0.56)');
    topStrip.addColorStop(1, 'rgba(12, 10, 9, 0)');
    ctx.fillStyle = topStrip;
    ctx.fillRect(0, 0, width, height * 0.17);

    // Localized overlay gradient on text zone
    const rgb = (OVERLAY_TONE_OPTIONS[overlayTone] || OVERLAY_TONE_OPTIONS.dark).rgb;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    for (const s of getBrightVignetteStops(textPosition, scrimOpacity)) {
      grad.addColorStop(s.offset, `rgba(${rgb}, ${s.alpha})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (textPosition === 'top') {
      const btmStrip = ctx.createLinearGradient(0, height * 0.85, 0, height);
      btmStrip.addColorStop(0, 'rgba(12, 10, 9, 0)');
      btmStrip.addColorStop(1, 'rgba(12, 10, 9, 0.55)');
      ctx.fillStyle = btmStrip;
      ctx.fillRect(0, height * 0.85, width, height * 0.15);
    }

    const pal = resolveOverlayTextPalette(overlayTone, textTone);
    drawEditorialHeader(
      textPosition === 'top' ? pal.accent : '#F59E0B',
      textPosition === 'top' ? pal.body : 'rgba(251, 249, 245, 0.86)',
      textPosition === 'top' ? pal.hairline : 'rgba(255, 255, 255, 0.24)'
    );

    const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, false, fontSizePct);
    const safeTop = topSafeY + 72;
    const safeBottom = footerY - 76;
    const availableH = Math.max(220, safeBottom - safeTop);
    const maxZoneH = Math.min(availableH, 490);

    const kickerLabel = (slide.index === 1 && shortSeries ? shortSeries : slide.label).toUpperCase();
    const fitted = fitSlideTextToBox({
      ctx,
      headline: slide.headline,
      body: slide.body,
      maxWidth: width - padX * 2,
      maxHeight: maxZoneH - 64,
      fontMeta,
      baseHeadlinePx: headlinePx,
      baseBodyPx: bodyPx,
      baseGapPx: 18,
    });

    const totalBlockH = 56 + fitted.totalHeight;
    let baseStartY: number;
    if (textPosition === 'top') {
      baseStartY = safeTop;
    } else if (textPosition === 'center') {
      baseStartY = safeTop + Math.max(0, (availableH - totalBlockH) / 2);
    } else {
      baseStartY = safeBottom - totalBlockH;
    }
    const shiftPx = Math.round((availableH * textOffsetPct) / 100);
    const blockStartY = Math.max(safeTop, Math.min(safeBottom - totalBlockH, baseStartY + shiftPx));

    // Contrasting editorial pill kicker
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    const pillTextW = ctx.measureText(kickerLabel).width;
    const pillW = Math.min(width - padX * 2, pillTextW + 34);
    const pillH = 38;
    const pillX =
      textAlign === 'center'
        ? width / 2 - pillW / 2
        : textAlign === 'right'
          ? width - padX - pillW
          : padX;
    ctx.fillStyle = pal.badgeBg;
    traceRoundedRect(ctx, pillX, blockStartY, pillW, pillH, 19);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = pal.badgeText;
    ctx.fillText(kickerLabel, pillX + 17, blockStartY + 26, pillW - 34);

    drawFittedLines({
      ctx,
      fitted,
      fontMeta,
      textAlign,
      alignX,
      startTopY: blockStartY + 56,
      headlineColor: pal.headline,
      bodyColor: pal.body,
    });

    drawEditorialFooter(
      textPosition === 'top' ? '#FBF9F5' : pal.headline,
      textPosition === 'top' ? '#F59E0B' : pal.accent,
      textPosition === 'top' ? 'rgba(255,255,255,0.28)' : pal.hairline
    );

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 3. Kartu Berita (news-card — ala @gnfi)
  if (loadedImg && layout === 'news-card') {
    drawCoverImage(ctx, loadedImg, 0, 0, width, height, focus);

    // Subtle edge protection strips only for crisp white header & footer
    const topEdge = ctx.createLinearGradient(0, 0, 0, height * 0.16);
    topEdge.addColorStop(0, 'rgba(12, 10, 9, 0.58)');
    topEdge.addColorStop(1, 'rgba(12, 10, 9, 0)');
    ctx.fillStyle = topEdge;
    ctx.fillRect(0, 0, width, height * 0.16);

    const btmEdge = ctx.createLinearGradient(0, height * 0.85, 0, height);
    btmEdge.addColorStop(0, 'rgba(12, 10, 9, 0)');
    btmEdge.addColorStop(1, 'rgba(12, 10, 9, 0.62)');
    ctx.fillStyle = btmEdge;
    ctx.fillRect(0, height * 0.85, width, height * 0.15);

    drawEditorialHeader('#F59E0B', 'rgba(251, 249, 245, 0.88)', 'rgba(255, 255, 255, 0.24)');

    const cardMarginX = 68;
    const cardW = width - cardMarginX * 2;
    const cardPadX = 48;
    const cardPadY = 40;
    const innerTextW = cardW - cardPadX * 2 - 14;

    const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, true, fontSizePct);
    const safeTop = topSafeY + 70;
    const safeBottom = footerY - 76;
    const availableH = Math.max(240, safeBottom - safeTop);

    const fitted = fitSlideTextToBox({
      ctx,
      headline: slide.headline,
      body: slide.body,
      maxWidth: innerTextW,
      maxHeight: Math.min(460, availableH - cardPadY * 2 - 44),
      fontMeta,
      baseHeadlinePx: headlinePx,
      baseBodyPx: bodyPx,
      baseGapPx: 16,
    });

    const cardH = cardPadY * 2 + 40 + fitted.totalHeight;
    let baseCardY: number;
    if (textPosition === 'top') {
      baseCardY = safeTop;
    } else if (textPosition === 'center') {
      baseCardY = safeTop + Math.max(0, (availableH - cardH) / 2);
    } else {
      baseCardY = safeBottom - cardH;
    }
    const shiftPx = Math.round((availableH * textOffsetPct) / 100);
    const cardY = Math.max(safeTop, Math.min(safeBottom - cardH, baseCardY + shiftPx));

    // Elevated floating card
    ctx.save();
    ctx.shadowColor = 'rgba(12, 10, 9, 0.28)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = theme.bgRgba;
    traceRoundedRect(ctx, cardMarginX, cardY, cardW, cardH, 24);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, cardMarginX, cardY, cardW, cardH, 24);
    ctx.stroke();

    // Vertical left editorial accent stripe inside card
    ctx.fillStyle = theme.accent;
    traceRoundedRect(ctx, cardMarginX + 26, cardY + cardPadY, 8, cardH - cardPadY * 2, 4);
    ctx.fill();

    const cardAlignX =
      textAlign === 'center'
        ? cardMarginX + cardW / 2 + 6
        : textAlign === 'right'
          ? cardMarginX + cardW - cardPadX
          : cardMarginX + cardPadX + 14;

    ctx.textAlign = textAlign;
    ctx.fillStyle = theme.accent;
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      (shortSeries && slide.index > 1 ? shortSeries : slide.label).toUpperCase(),
      cardAlignX,
      cardY + cardPadY + 20,
      innerTextW
    );

    drawFittedLines({
      ctx,
      fitted,
      fontMeta,
      textAlign,
      alignX: cardAlignX,
      startTopY: cardY + cardPadY + 42,
      headlineColor: theme.text,
      bodyColor: theme.muted,
    });

    drawEditorialFooter('#FBF9F5', '#F59E0B', 'rgba(255, 255, 255, 0.28)');
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 4. Split Atas (split-top) & Teks Atas · Foto Bawah (split-bottom)
  if (loadedImg && (layout === 'split-top' || layout === 'split-bottom')) {
    drawEditorialHeader(theme.accent, theme.muted, theme.border);

    const imgPadX = 72;
    const imgW = width - imgPadX * 2;
    const contentTop = topSafeY + 62;
    const contentBottom = footerY - 68;
    const contentH = contentBottom - contentTop;

    const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, true, fontSizePct);

    if (layout === 'split-top') {
      const photoH = Math.round(contentH * 0.5);
      drawCoverImage(ctx, loadedImg, imgPadX, contentTop, imgW, photoH, focus, 18);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      traceRoundedRect(ctx, imgPadX, contentTop, imgW, photoH, 18);
      ctx.stroke();

      const textBoxTop = contentTop + photoH + 34;
      const textBoxH = contentBottom - textBoxTop;
      const fitted = fitSlideTextToBox({
        ctx,
        headline: slide.headline,
        body: slide.body,
        maxWidth: width - padX * 2,
        maxHeight: textBoxH,
        fontMeta,
        baseHeadlinePx: headlinePx,
        baseBodyPx: bodyPx,
        baseGapPx: 16,
      });

      const startY = textBoxTop + Math.max(0, (textBoxH - fitted.totalHeight) / 2);
      drawFittedLines({
        ctx,
        fitted,
        fontMeta,
        textAlign,
        alignX,
        startTopY: startY,
        headlineColor: theme.text,
        bodyColor: theme.muted,
      });
    } else {
      // split-bottom — ala @gnfi: text block with vertical left accent bar on top, rounded photo with soft shadow below
      const photoH = Math.round(contentH * 0.47);
      const photoY = contentBottom - photoH;
      const textBoxTop = contentTop + 12;
      const textBoxH = photoY - 34 - textBoxTop;

      const textLeftIndent = padX + 24;
      const textMaxW = width - padX * 2 - 24;

      const fitted = fitSlideTextToBox({
        ctx,
        headline: slide.headline,
        body: slide.body,
        maxWidth: textMaxW,
        maxHeight: textBoxH - 36,
        fontMeta,
        baseHeadlinePx: headlinePx,
        baseBodyPx: bodyPx,
        baseGapPx: 14,
      });

      const blockTotalH = 34 + fitted.totalHeight;
      const blockStartY = textBoxTop + Math.max(0, (textBoxH - blockTotalH) / 2);

      // Vertical editorial accent bar on left edge of text block
      ctx.fillStyle = theme.accent;
      traceRoundedRect(ctx, padX, blockStartY + 4, 8, Math.max(80, blockTotalH - 8), 4);
      ctx.fill();

      const blockAlignX =
        textAlign === 'center'
          ? textLeftIndent + textMaxW / 2
          : textAlign === 'right'
            ? width - padX
            : textLeftIndent;
      ctx.textAlign = textAlign;
      ctx.fillStyle = theme.accent;
      ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(
        (shortSeries && slide.index > 1 ? shortSeries : slide.label).toUpperCase(),
        blockAlignX,
        blockStartY + 20,
        textMaxW
      );

      drawFittedLines({
        ctx,
        fitted,
        fontMeta,
        textAlign,
        alignX: blockAlignX,
        startTopY: blockStartY + 38,
        headlineColor: theme.text,
        bodyColor: theme.muted,
      });

      // Bottom photo in rounded frame with soft drop shadow
      ctx.save();
      ctx.shadowColor = 'rgba(12, 10, 9, 0.18)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = theme.bg;
      traceRoundedRect(ctx, imgPadX, photoY, imgW, photoH, 22);
      ctx.fill();
      ctx.restore();

      drawCoverImage(ctx, loadedImg, imgPadX, photoY, imgW, photoH, focus, 22);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      traceRoundedRect(ctx, imgPadX, photoY, imgW, photoH, 22);
      ctx.stroke();
    }

    drawEditorialFooter(theme.text, theme.accent, theme.border);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 5. Bingkai Galeri (gallery-frame — ala @pesona.indonesia / Personal Brand)
  if (loadedImg && layout === 'gallery-frame') {
    drawEditorialHeader(theme.accent, theme.muted, theme.border);

    const frameMarginX = 94;
    const frameW = width - frameMarginX * 2;
    const matPad = 26;
    const chinH = 66;
    const contentTop = topSafeY + 62;
    const contentBottom = footerY - 68;
    const contentH = contentBottom - contentTop;

    const photoH = Math.round(contentH * 0.48);
    const frameH = matPad + photoH + chinH;

    const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, true, fontSizePct);
    const textAvailH = contentH - frameH - 34;

    const fitted = fitSlideTextToBox({
      ctx,
      headline: slide.headline,
      body: slide.body,
      maxWidth: width - padX * 2,
      maxHeight: textAvailH,
      fontMeta,
      baseHeadlinePx: headlinePx,
      baseBodyPx: bodyPx,
      baseGapPx: 14,
    });

    const textIsTop = textPosition === 'top';
    const frameY = textIsTop ? contentBottom - frameH : contentTop;
    const textBoxTop = textIsTop ? contentTop : contentTop + frameH + 30;
    const textBoxH = contentH - frameH - 30;

    // Warm Polaroid mat frame
    ctx.save();
    ctx.shadowColor = 'rgba(12, 10, 9, 0.2)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#FDFBF7';
    traceRoundedRect(ctx, frameMarginX, frameY, frameW, frameH, 12);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(28, 25, 23, 0.12)';
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, frameMarginX, frameY, frameW, frameH, 12);
    ctx.stroke();

    drawCoverImage(
      ctx,
      loadedImg,
      frameMarginX + matPad,
      frameY + matPad,
      frameW - matPad * 2,
      photoH,
      focus,
      6
    );

    // Monospace stamp inside Polaroid chin
    const chinBaselineY = frameY + matPad + photoH + 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#57534E';
    ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText((slide.label || 'GALLERY').toUpperCase(), frameMarginX + matPad, chinBaselineY);

    ctx.fillStyle = '#78716C';
    ctx.font = '500 18px "JetBrains Mono", ui-monospace, monospace';
    const watermarkW = ctx.measureText(accountLabel || '@lalumahendra').width;
    ctx.fillText(
      accountLabel || '@lalumahendra',
      frameMarginX + frameW - matPad - watermarkW,
      chinBaselineY
    );

    const textStartY = textBoxTop + Math.max(0, (textBoxH - fitted.totalHeight) / 2);
    drawFittedLines({
      ctx,
      fitted,
      fontMeta,
      textAlign,
      alignX,
      startTopY: textStartY,
      headlineColor: theme.text,
      bodyColor: theme.muted,
    });

    drawEditorialFooter(theme.text, theme.accent, theme.border);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 6. Split Samping (split-side — ala @gnfi)
  if (loadedImg && layout === 'split-side') {
    drawEditorialHeader(theme.accent, theme.muted, theme.border);

    const contentTop = topSafeY + 66;
    const contentBottom = footerY - 72;
    const contentH = contentBottom - contentTop;
    const innerW = width - padX * 2;
    const leftW = Math.round(innerW * 0.45);
    const gapCol = Math.round(innerW * 0.04);
    const rightX = padX + leftW + gapCol;
    const rightW = innerW - leftW - gapCol;

    // Left column tall portrait frame
    drawCoverImage(ctx, loadedImg, padX, contentTop, leftW, contentH, focus, 20);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, padX, contentTop, leftW, contentH, 20);
    ctx.stroke();

    // Large semi-transparent editorial slide index at top of right column
    const bigIndex = String(slide.index).padStart(2, '0');
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'left';
    ctx.font = '800 118px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(bigIndex, rightX, contentTop + 96);
    ctx.restore();

    const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, true, fontSizePct);
    const rightTextTop = contentTop + 126;
    const rightTextAvailH = contentBottom - rightTextTop;

    const fitted = fitSlideTextToBox({
      ctx,
      headline: slide.headline,
      body: slide.body,
      maxWidth: rightW,
      maxHeight: rightTextAvailH - 42,
      fontMeta,
      baseHeadlinePx: headlinePx,
      baseBodyPx: bodyPx,
      baseGapPx: 16,
    });

    const rightBlockH = 38 + fitted.totalHeight;
    let rightStartY: number;
    if (textPosition === 'top') {
      rightStartY = rightTextTop;
    } else if (textPosition === 'bottom') {
      rightStartY = contentBottom - rightBlockH;
    } else {
      rightStartY = rightTextTop + Math.max(0, (rightTextAvailH - rightBlockH) / 2);
    }

    const rightAlignX =
      textAlign === 'center'
        ? rightX + rightW / 2
        : textAlign === 'right'
          ? rightX + rightW
          : rightX;

    ctx.textAlign = textAlign;
    ctx.fillStyle = theme.accent;
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText((slide.label || 'POIN UTAMA').toUpperCase(), rightAlignX, rightStartY + 20, rightW);

    drawFittedLines({
      ctx,
      fitted,
      fontMeta,
      textAlign,
      alignX: rightAlignX,
      startTopY: rightStartY + 38,
      headlineColor: theme.text,
      bodyColor: theme.muted,
    });

    drawEditorialFooter(theme.text, theme.accent, theme.border);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // 7. Latar Penuh (full-scrim) OR Standard Typographic Editorial Card (no photo)
  const isFullPhotoScrim = Boolean(loadedImg && layout === 'full-scrim');
  if (loadedImg && isFullPhotoScrim) {
    drawCoverImage(ctx, loadedImg, 0, 0, width, height, focus);

    const rgb = (OVERLAY_TONE_OPTIONS[overlayTone] || OVERLAY_TONE_OPTIONS.dark).rgb;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    for (const stop of getDirectionalScrimStops(textPosition, scrimOpacity)) {
      grad.addColorStop(stop.offset, `rgba(${rgb}, ${stop.alpha})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const pal = isFullPhotoScrim
    ? resolveOverlayTextPalette(overlayTone, textTone)
    : {
        isLightText: themeKey !== 'cream',
        headline: theme.text,
        body: theme.muted,
        accent: theme.accent,
        badgeBg: theme.accent,
        badgeText: theme.accentText,
        hairline: theme.border,
      };

  drawEditorialHeader(pal.accent, pal.body, pal.hairline);

  const { headlinePx, bodyPx } = computeScaledFontPx(slide.headline, slide.index, false, fontSizePct);
  const safeTop = topSafeY + 78;
  const safeBottom = footerY - 76;
  const availableH = Math.max(220, safeBottom - safeTop);

  const fitted = fitSlideTextToBox({
    ctx,
    headline: slide.headline,
    body: slide.body,
    maxWidth: width - padX * 2,
    maxHeight: availableH,
    fontMeta,
    baseHeadlinePx: headlinePx,
    baseBodyPx: bodyPx,
    baseGapPx: 22,
  });

  let baseStartY: number;
  if (textPosition === 'top') {
    baseStartY = safeTop;
  } else if (textPosition === 'bottom') {
    baseStartY = safeBottom - fitted.totalHeight;
  } else {
    baseStartY = safeTop + Math.max(0, (availableH - fitted.totalHeight) / 2);
  }
  const shiftPx = Math.round((availableH * textOffsetPct) / 100);
  const startTopY = Math.max(safeTop, Math.min(safeBottom - fitted.totalHeight, baseStartY + shiftPx));

  drawFittedLines({
    ctx,
    fitted,
    fontMeta,
    textAlign,
    alignX,
    startTopY,
    headlineColor: pal.headline,
    bodyColor: pal.body,
  });

  drawEditorialFooter(pal.headline, pal.accent, pal.hairline);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
