import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpenCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Images,
  Layers,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { requestSlideSubtitles, type BenchmarkSource } from '../services/aiService';
import type { TargetAccount } from '../types/creator';
import {
  loadPersistedSlideStudio,
  readImageFileAsOptimizedDataUrl,
  savePersistedSlideStudio,
  type SlideFontFamily,
  type SlidePhotoFocus,
  type SlidePhotoLayout,
  type SlideTextAlign,
  type SlideTextPosition,
  type SlideVisualConfig,
} from '../utils/slideImageStore';

interface ParsedSlide {
  index: number;
  label: string;
  headline: string;
  body: string;
}

type SlideTheme = 'cream' | 'navy' | 'charcoal';

const DEFAULT_SLIDE_CONFIG: SlideVisualConfig = {
  layout: 'full-scrim',
  focus: 'center',
  scrimOpacity: 0.56,
  showCleanFooter: true,
  textPosition: 'bottom',
  textOffsetPct: 0,
  textAlign: 'left',
  fontFamily: 'playfair',
  fontSizePct: 100,
};

const FONT_OPTIONS: Record<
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
    leadingFactor: 1.24,
  },
  jakarta: {
    label: 'Modern Sans',
    headlineCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.22,
  },
  oswald: {
    label: 'Bold Poster',
    headlineCss: '"Oswald", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.16,
  },
  space: {
    label: 'Creative Tech',
    headlineCss: '"Space Grotesk", system-ui, sans-serif',
    bodyCss: '"Plus Jakarta Sans", system-ui, sans-serif',
    headlineWeight: '700',
    leadingFactor: 1.2,
  },
  mono: {
    label: 'Studio Mono',
    headlineCss: '"JetBrains Mono", ui-monospace, monospace',
    bodyCss: '"JetBrains Mono", ui-monospace, monospace',
    headlineWeight: '700',
    leadingFactor: 1.26,
  },
};

const LAYOUT_OPTIONS: Array<{
  id: SlidePhotoLayout;
  label: string;
  hint: string;
}> = [
  {
    id: 'full-scrim',
    label: 'Foto Full + Teks',
    hint: 'Foto memenuhi 4:5 dengan gradasi otomatis mengikuti posisi teks (Atas/Tengah/Bawah).',
  },
  {
    id: 'split-top',
    label: 'Foto Atas + Teks',
    hint: 'Foto utuh di bagian atas, teks editorial bersih di bawah tanpa menutup subjek.',
  },
  {
    id: 'split-bottom',
    label: 'Teks + Foto Bawah',
    hint: 'Headline di area atas, foto showcase bersih di bagian bawah.',
  },
  {
    id: 'clean-poster',
    label: 'Poster Jadi (Foto Saja)',
    hint: 'Khusus gambar dari Google Flow/Gemini yang sudah berisi teks poster.',
  },
];

const THEME_STYLES: Record<
  SlideTheme,
  {
    name: string;
    bg: string;
    text: string;
    muted: string;
    accent: string;
    border: string;
  }
> = {
  cream: {
    name: 'Editorial Cream',
    bg: '#FBF9F5',
    text: '#1C1917',
    muted: '#57534E',
    accent: '#1E3A8A',
    border: '#E7E5E4',
  },
  navy: {
    name: 'Studio Navy',
    bg: '#162A47',
    text: '#FBF9F5',
    muted: '#CBD5E1',
    accent: '#F59E0B',
    border: '#2B446B',
  },
  charcoal: {
    name: 'Dark Moody',
    bg: '#1C1917',
    text: '#FBF9F5',
    muted: '#A8A29E',
    accent: '#E7E5E4',
    border: '#33302E',
  },
};

function getDirectionalScrimStops(
  textPosition: SlideTextPosition,
  scrimOpacity: number
): Array<{ offset: number; alpha: number }> {
  const strong = Math.min(0.94, scrimOpacity + 0.25);
  const mid = Math.min(0.84, scrimOpacity * 0.72);
  const soft = Math.max(0.06, scrimOpacity * 0.16);

  if (textPosition === 'top') {
    return [
      { offset: 0, alpha: strong },
      { offset: 0.48, alpha: mid },
      { offset: 0.8, alpha: soft * 1.4 },
      { offset: 1, alpha: soft },
    ];
  }

  if (textPosition === 'center') {
    return [
      { offset: 0, alpha: soft * 1.8 },
      { offset: 0.35, alpha: mid },
      { offset: 0.52, alpha: strong * 0.92 },
      { offset: 0.72, alpha: mid },
      { offset: 1, alpha: soft * 2 },
    ];
  }

  return [
    { offset: 0, alpha: soft },
    { offset: 0.38, alpha: soft * 1.5 },
    { offset: 0.65, alpha: mid },
    { offset: 1, alpha: strong },
  ];
}

function buildCssScrimGradient(textPosition: SlideTextPosition, scrimOpacity: number): string {
  const stops = getDirectionalScrimStops(textPosition, scrimOpacity);
  const parts = stops.map(
    (s) => `rgba(12,10,9,${s.alpha.toFixed(2)}) ${Math.round(s.offset * 100)}%`
  );
  return `linear-gradient(180deg, ${parts.join(', ')})`;
}

function sanitizeOutlineField(value: string): string {
  return (value || '').replace(/\|/g, '/').replace(/\r?\n+/g, ' ').trim();
}

export function serializeCarouselOutline(slides: ParsedSlide[]): string {
  const formatted = slides.map((slide, idx) => {
    const label = `Slide ${idx + 1}`;
    const cleanHeadline = sanitizeOutlineField(slide.headline);
    const cleanBody = sanitizeOutlineField(slide.body);
    return cleanBody
      ? `${label}: ${cleanHeadline} — ${cleanBody}`
      : `${label}: ${cleanHeadline} —`;
  });
  return formatted.join(' | ').slice(0, 2500);
}

export function parseCarouselOutline(rawOutline: string, fallbackTitle: string): ParsedSlide[] {
  const cleaned = (rawOutline || '').trim();
  if (!cleaned) {
    return [
      {
        index: 1,
        label: 'Slide 1',
        headline: fallbackTitle || 'Judul Cover Carousel',
        body: 'Edit teks slide ini langsung di panel sebelah kanan, atau isi Kerangka Carousel Turunan di atas.',
      },
    ];
  }

  let segments = cleaned
    .split(/\s*\|\s*|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 1 && /Slide\s+\d+/i.test(cleaned)) {
    segments = cleaned
      .split(/(?=Slide\s+\d+\s*[:.-])/i)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return segments.map((seg, idx) => {
    const match = seg.match(/^(Slide\s*\d+)\s*[:.-]\s*([\s\S]*)$/i);
    const label = match ? match[1].replace(/\s+/, ' ') : `Slide ${idx + 1}`;
    const content = match ? match[2].trim() : seg;

    // Exact separator written by the per-slide editor ("Headline — Body" or "Headline —")
    const emDashMatch = content.match(/^(?:([\s\S]*?)\s+)?—(?:\s+([\s\S]*))?$/);
    if (emDashMatch) {
      return {
        index: idx + 1,
        label,
        headline: (emDashMatch[1] || '').trim(),
        body: (emDashMatch[2] || '').trim(),
      };
    }

    const splitSentence = content.match(/^(.+?)(?:\s+[-—:]\s+|\.\s+)(.+)$/);
    if (splitSentence && splitSentence[1].length <= 95) {
      return {
        index: idx + 1,
        label,
        headline: splitSentence[1].trim(),
        body: splitSentence[2].trim(),
      };
    }

    return {
      index: idx + 1,
      label,
      headline: content,
      body:
        idx === 0
          ? 'Swipe untuk membedah poin dan penerapan studio selengkapnya →'
          : idx === segments.length - 1
            ? 'Simpan slide ini untuk referensi produksi tim berikutnya.'
            : '',
    };
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk render PNG.'));
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focus: SlidePhotoFocus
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
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
  ctx.restore();
}

function computeScaledFontPx(
  headline: string,
  slideIndex: number,
  isSplit: boolean,
  fontSizePct: number
): { headlinePx: number; bodyPx: number } {
  const baseHeadline = isSplit
    ? headline.length > 72
      ? 40
      : 46
    : headline.length > 82
      ? 48
      : slideIndex === 1
        ? 60
        : 54;
  const baseBody = isSplit ? 27 : 31;
  const scale = Math.max(0.75, Math.min(1.45, fontSizePct / 100));
  return {
    headlinePx: Math.round(baseHeadline * scale),
    bodyPx: Math.round(baseBody * (0.88 + (scale - 1) * 0.65)),
  };
}

async function renderSlideToPngBlob(
  slide: ParsedSlide,
  totalSlides: number,
  themeKey: SlideTheme,
  accountLabel: string,
  seriesTitle: string,
  visualConfig?: SlideVisualConfig
): Promise<Blob | null> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue even if font readiness rejects
    }
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const theme = THEME_STYLES[themeKey];
  const cfg: SlideVisualConfig = { ...DEFAULT_SLIDE_CONFIG, ...visualConfig };
  const hasPhoto = Boolean(cfg.imageDataUrl);
  const layout: SlidePhotoLayout = cfg.layout;
  const focus: SlidePhotoFocus = cfg.focus;
  const scrimOpacity = cfg.scrimOpacity;
  const showCleanFooter = cfg.showCleanFooter;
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

  const padX = 92;
  const topSafeY = 126;
  const footerY = height - 130;
  const rightTag =
    totalSlides <= 1 ? '4:5 STUDIO' : slide.index === totalSlides ? 'SIMPAN & BAGIKAN' : 'SWIPE →';

  const alignX =
    textAlign === 'center' ? width / 2 : textAlign === 'right' ? width - padX : padX;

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

  if (loadedImg && layout === 'full-scrim') {
    drawCoverImage(ctx, loadedImg, 0, 0, width, height, focus);

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    for (const stop of getDirectionalScrimStops(textPosition, scrimOpacity)) {
      grad.addColorStop(stop.offset, `rgba(12, 10, 9, ${stop.alpha})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 26px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      totalSlides > 1
        ? `${String(slide.index).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`
        : '4:5 FEATURE',
      padX,
      topSafeY
    );

    ctx.fillStyle = 'rgba(245, 245, 244, 0.78)';
    ctx.font = '500 23px "Plus Jakarta Sans", system-ui, sans-serif';
    const headerSeries = seriesTitle.length > 40 ? `${seriesTitle.slice(0, 40)}…` : seriesTitle;
    if (slide.index > 1 && headerSeries) {
      ctx.fillText(headerSeries, padX, topSafeY + 46);
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, topSafeY + 80);
    ctx.lineTo(width - padX, topSafeY + 80);
    ctx.stroke();

    const { headlinePx, bodyPx } = computeScaledFontPx(
      slide.headline,
      slide.index,
      false,
      fontSizePct
    );
    ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
    const headlineLines = wrapCanvasText(ctx, slide.headline, width - padX * 2).slice(0, 6);
    const headlineLeading = Math.round(headlinePx * fontMeta.leadingFactor);

    ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
    const bodyLines = slide.body
      ? wrapCanvasText(ctx, slide.body, width - padX * 2).slice(0, 5)
      : [];
    const bodyLeading = Math.round(bodyPx * 1.42);
    const blockH =
      headlineLines.length * headlineLeading +
      (bodyLines.length > 0 ? 22 + bodyLines.length * bodyLeading : 0);

    const safeTop = topSafeY + 125;
    const safeBottom = footerY - 82;
    const availableH = Math.max(200, safeBottom - safeTop);

    let baseStartY: number;
    if (textPosition === 'top') {
      baseStartY = safeTop + headlinePx;
    } else if (textPosition === 'center') {
      baseStartY = safeTop + Math.max(0, (availableH - blockH) / 2) + headlinePx;
    } else {
      baseStartY = safeBottom - blockH + headlinePx;
    }
    const shiftPx = Math.round((availableH * textOffsetPct) / 100);
    let cursorY = Math.max(
      safeTop + headlinePx,
      Math.min(safeBottom - blockH + headlinePx, baseStartY + shiftPx)
    );

    ctx.textAlign = textAlign;
    ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
    ctx.fillStyle = '#FBF9F5';
    for (const line of headlineLines) {
      ctx.fillText(line, alignX, cursorY);
      cursorY += headlineLeading;
    }

    if (bodyLines.length > 0) {
      cursorY += 20;
      ctx.fillStyle = 'rgba(245, 245, 244, 0.9)';
      ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
      for (const line of bodyLines) {
        ctx.fillText(line, alignX, cursorY);
        cursorY += bodyLeading;
      }
    }

    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 46);
    ctx.lineTo(width - padX, footerY - 46);
    ctx.stroke();

    ctx.fillStyle = '#FBF9F5';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(accountLabel || '@lalumahendra', padX, footerY);

    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
    const tagW = ctx.measureText(rightTag).width;
    ctx.fillText(rightTag, width - padX - tagW, footerY);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  if (loadedImg && (layout === 'split-top' || layout === 'split-bottom')) {
    const imgPadX = 64;
    const imgW = width - imgPadX * 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      totalSlides > 1
        ? `${String(slide.index).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`
        : '4:5 FEATURE',
      padX,
      106
    );
    ctx.fillStyle = theme.muted;
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const slideBadge = totalSlides > 1 ? slide.label : 'FOTO TUNGGAL';
    const badgeW = ctx.measureText(slideBadge).width;
    ctx.fillText(slideBadge, width - padX - badgeW, 106);

    const { headlinePx, bodyPx } = computeScaledFontPx(
      slide.headline,
      slide.index,
      true,
      fontSizePct
    );
    const headlineLeading = Math.round(headlinePx * fontMeta.leadingFactor);
    const bodyLeading = Math.round(bodyPx * 1.4);

    if (layout === 'split-top') {
      const photoY = 140;
      const photoH = 600;
      drawCoverImage(ctx, loadedImg, imgPadX, photoY, imgW, photoH, focus);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(imgPadX, photoY, imgW, photoH);

      ctx.textAlign = textAlign;
      let cursorY = photoY + photoH + 68;
      ctx.fillStyle = theme.text;
      ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
      const headlineLines = wrapCanvasText(ctx, slide.headline, width - padX * 2).slice(0, 4);
      for (const line of headlineLines) {
        ctx.fillText(line, alignX, cursorY);
        cursorY += headlineLeading;
      }

      if (slide.body) {
        cursorY += 14;
        ctx.fillStyle = theme.muted;
        ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
        const bodyLines = wrapCanvasText(ctx, slide.body, width - padX * 2).slice(0, 4);
        for (const line of bodyLines) {
          ctx.fillText(line, alignX, cursorY);
          cursorY += bodyLeading;
        }
      }
    } else {
      ctx.textAlign = textAlign;
      let cursorY = 186;
      ctx.fillStyle = theme.text;
      ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
      const headlineLines = wrapCanvasText(ctx, slide.headline, width - padX * 2).slice(0, 4);
      for (const line of headlineLines) {
        ctx.fillText(line, alignX, cursorY);
        cursorY += headlineLeading;
      }

      if (slide.body) {
        cursorY += 12;
        ctx.fillStyle = theme.muted;
        ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
        const bodyLines = wrapCanvasText(ctx, slide.body, width - padX * 2).slice(0, 3);
        for (const line of bodyLines) {
          ctx.fillText(line, alignX, cursorY);
          cursorY += bodyLeading;
        }
      }

      const photoY = Math.max(cursorY + 24, 540);
      const photoH = Math.min(620, footerY - 70 - photoY);
      drawCoverImage(ctx, loadedImg, imgPadX, photoY, imgW, photoH, focus);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(imgPadX, photoY, imgW, photoH);
    }

    ctx.textAlign = 'left';
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 42);
    ctx.lineTo(width - padX, footerY - 42);
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(accountLabel || '@lalumahendra', padX, footerY);

    ctx.fillStyle = theme.accent;
    ctx.font = '600 23px "JetBrains Mono", ui-monospace, monospace';
    const tagW = ctx.measureText(rightTag).width;
    ctx.fillText(rightTag, width - padX - tagW, footerY);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  // Standard typographic editorial card (no photo attached)
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.accent;
  ctx.font = '600 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    totalSlides > 1
      ? `${String(slide.index).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`
      : '4:5 FEATURE',
    padX,
    topSafeY
  );

  ctx.fillStyle = theme.muted;
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  const headerSeries = seriesTitle.length > 42 ? `${seriesTitle.slice(0, 42)}…` : seriesTitle;
  if (slide.index > 1 && headerSeries) {
    ctx.fillText(headerSeries, padX, topSafeY + 48);
  }

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, topSafeY + 86);
  ctx.lineTo(width - padX, topSafeY + 86);
  ctx.stroke();

  const { headlinePx, bodyPx } = computeScaledFontPx(
    slide.headline,
    slide.index,
    false,
    fontSizePct
  );
  ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
  const headlineLines = wrapCanvasText(ctx, slide.headline, width - padX * 2).slice(0, 6);
  const headlineLeading = Math.round(headlinePx * fontMeta.leadingFactor);

  ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
  const bodyLines = slide.body
    ? wrapCanvasText(ctx, slide.body, width - padX * 2).slice(0, 6)
    : [];
  const bodyLeading = Math.round(bodyPx * 1.44);
  const blockH =
    headlineLines.length * headlineLeading +
    (bodyLines.length > 0 ? 30 + bodyLines.length * bodyLeading : 0);

  const safeTop = topSafeY + 135;
  const safeBottom = footerY - 82;
  const availableH = Math.max(200, safeBottom - safeTop);

  let baseStartY: number;
  if (textPosition === 'top') {
    baseStartY = safeTop + headlinePx;
  } else if (textPosition === 'bottom') {
    baseStartY = safeBottom - blockH + headlinePx;
  } else {
    baseStartY = safeTop + Math.max(0, (availableH - blockH) / 2) + headlinePx;
  }
  const shiftPx = Math.round((availableH * textOffsetPct) / 100);
  let cursorY = Math.max(
    safeTop + headlinePx,
    Math.min(safeBottom - blockH + headlinePx, baseStartY + shiftPx)
  );

  ctx.textAlign = textAlign;
  ctx.font = `${fontMeta.headlineWeight} ${headlinePx}px ${fontMeta.headlineCss}`;
  ctx.fillStyle = theme.text;
  for (const line of headlineLines) {
    ctx.fillText(line, alignX, cursorY);
    cursorY += headlineLeading;
  }

  if (bodyLines.length > 0) {
    cursorY += 28;
    ctx.fillStyle = theme.muted;
    ctx.font = `400 ${bodyPx}px ${fontMeta.bodyCss}`;
    for (const line of bodyLines) {
      ctx.fillText(line, alignX, cursorY);
      cursorY += bodyLeading;
    }
  }

  ctx.textAlign = 'left';
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 46);
  ctx.lineTo(width - padX, footerY - 46);
  ctx.stroke();

  ctx.fillStyle = theme.text;
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(accountLabel || '@lalumahendra', padX, footerY);

  ctx.fillStyle = theme.accent;
  ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
  const tagWidth = ctx.measureText(rightTag).width;
  ctx.fillText(rightTag, width - padX - tagWidth, footerY);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

interface CarouselStudioPreviewProps {
  projectKey?: string;
  outline: string;
  title: string;
  targetAccount: TargetAccount;
  seoCaption: string;
  pillar?: string;
  researchSource?: string;
  researchInsight?: string;
  hook3s?: string;
  body30s?: string;
  cta15s?: string;
  onChangeOutline?: (nextOutline: string) => void;
  autoSaveStatus?: 'idle' | 'pending' | 'saving' | 'saved' | 'error';
  isSavedItem?: boolean;
}

export function CarouselStudioPreview({
  projectKey,
  outline,
  title,
  targetAccount,
  seoCaption,
  pillar,
  researchSource,
  researchInsight,
  hook3s,
  body30s,
  cta15s,
  onChangeOutline,
  autoSaveStatus = 'idle',
  isSavedItem = false,
}: CarouselStudioPreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const [postMode, setPostMode] = useState<'carousel' | 'single'>('carousel');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [theme, setTheme] = useState<SlideTheme>('cream');
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [slideConfigs, setSlideConfigs] = useState<Record<number, SlideVisualConfig>>({});
  const [isDragOver, setIsDragOver] = useState(false);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [generatingSubtitlesMode, setGeneratingSubtitlesMode] = useState<
    'single' | 'fill-empty' | 'all' | null
  >(null);
  const [subtitlesError, setSubtitlesError] = useState<string | null>(null);
  const [slideBasisNotes, setSlideBasisNotes] = useState<Record<number, string>>({});
  const [subtitlesResearchSummary, setSubtitlesResearchSummary] = useState<string | null>(null);
  const [subtitlesSources, setSubtitlesSources] = useState<BenchmarkSource[]>([]);

  const singleFileInputRef = useRef<HTMLInputElement | null>(null);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const perRowInputSlideRef = useRef<number>(1);
  const perRowFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveProjectKey = useMemo(
    () => (projectKey || title || 'draft-studio').trim().slice(0, 120),
    [projectKey, title]
  );

  useEffect(() => {
    let active = true;
    setHydratedKey(null);
    setSubtitlesError(null);
    setSlideBasisNotes({});
    setSubtitlesResearchSummary(null);
    setSubtitlesSources([]);
    void loadPersistedSlideStudio(effectiveProjectKey).then((saved) => {
      if (!active) return;
      if (saved) {
        setPostMode(saved.postMode || 'carousel');
        setSlideConfigs(saved.slides || {});
      } else {
        setSlideConfigs({});
      }
      setHydratedKey(effectiveProjectKey);
    });
    return () => {
      active = false;
    };
  }, [effectiveProjectKey]);

  useEffect(() => {
    if (hydratedKey !== effectiveProjectKey) return;
    void savePersistedSlideStudio(effectiveProjectKey, {
      postMode,
      slides: slideConfigs,
    });
  }, [effectiveProjectKey, hydratedKey, postMode, slideConfigs]);

  const parsedSlides = useMemo(() => parseCarouselOutline(outline, title), [outline, title]);
  const slides = useMemo(
    () => (postMode === 'single' ? parsedSlides.slice(0, 1) : parsedSlides),
    [parsedSlides, postMode]
  );
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeSelectedIdx];
  const themeStyle = THEME_STYLES[theme];

  const activeConfig: SlideVisualConfig = activeSlide
    ? { ...DEFAULT_SLIDE_CONFIG, ...(slideConfigs[activeSlide.index] || {}) }
    : DEFAULT_SLIDE_CONFIG;

  const attachedCount = slides.filter((s) => Boolean(slideConfigs[s.index]?.imageDataUrl)).length;

  const updateSlideConfig = (
    slideIndex: number,
    patch: Partial<SlideVisualConfig>
  ) => {
    setSlideConfigs((prev) => ({
      ...prev,
      [slideIndex]: {
        ...DEFAULT_SLIDE_CONFIG,
        ...(prev[slideIndex] || {}),
        ...patch,
      },
    }));
  };

  const assignImageFileToSlide = async (file: File, targetSlideIndex: number) => {
    if (!file.type.startsWith('image/')) {
      setUploadError('Hanya file gambar (PNG, JPG, WEBP) yang dapat dimasukkan ke slide.');
      return;
    }
    setUploadError(null);
    try {
      const dataUrl = await readImageFileAsOptimizedDataUrl(file);
      updateSlideConfig(targetSlideIndex, {
        imageDataUrl: dataUrl,
        fileName: file.name,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal membaca file gambar.'
      );
    }
  };

  const handleBatchUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setUploadError('Pilih file gambar (PNG/JPG/WEBP) dari hasil Google Flow atau studio Anda.');
      return;
    }

    const startOffset = files.length === 1 && activeSlide ? activeSlide.index - 1 : 0;
    const updates: Record<number, SlideVisualConfig> = {};

    for (let i = 0; i < imageFiles.length; i++) {
      const targetSlide = slides[startOffset + i];
      if (!targetSlide) break;
      try {
        const dataUrl = await readImageFileAsOptimizedDataUrl(imageFiles[i]);
        updates[targetSlide.index] = {
          ...DEFAULT_SLIDE_CONFIG,
          ...(slideConfigs[targetSlide.index] || {}),
          imageDataUrl: dataUrl,
          fileName: imageFiles[i].name,
        };
      } catch {
        // skip unreadable image
      }
    }

    setSlideConfigs((prev) => ({ ...prev, ...updates }));
  };

  const handleApplyPhotoToAll = () => {
    if (!activeConfig.imageDataUrl) return;
    setSlideConfigs((prev) => {
      const next = { ...prev };
      for (const s of slides) {
        next[s.index] = {
          ...DEFAULT_SLIDE_CONFIG,
          ...(next[s.index] || {}),
          imageDataUrl: activeConfig.imageDataUrl,
          fileName: activeConfig.fileName,
          layout: activeConfig.layout,
          focus: activeConfig.focus,
          scrimOpacity: activeConfig.scrimOpacity,
          showCleanFooter: activeConfig.showCleanFooter,
        };
      }
      return next;
    });
  };

  const handleApplyTypographyToAll = () => {
    setSlideConfigs((prev) => {
      const next = { ...prev };
      for (const s of slides) {
        next[s.index] = {
          ...DEFAULT_SLIDE_CONFIG,
          ...(next[s.index] || {}),
          textPosition: activeConfig.textPosition,
          textOffsetPct: activeConfig.textOffsetPct,
          textAlign: activeConfig.textAlign,
          fontFamily: activeConfig.fontFamily,
          fontSizePct: activeConfig.fontSizePct,
        };
      }
      return next;
    });
  };

  const handleUpdateSlideText = (
    slideIndex: number,
    patch: { headline?: string; body?: string }
  ) => {
    if (!onChangeOutline) return;
    const nextSlides = parsedSlides.map((s) =>
      s.index === slideIndex
        ? {
            ...s,
            headline: patch.headline !== undefined ? patch.headline : s.headline,
            body: patch.body !== undefined ? patch.body : s.body,
          }
        : s
    );
    onChangeOutline(serializeCarouselOutline(nextSlides));
  };

  const handleAddSlide = () => {
    if (!onChangeOutline) return;
    const nextNumber = parsedSlides.length + 1;
    const nextSlides: ParsedSlide[] = [
      ...parsedSlides,
      {
        index: nextNumber,
        label: `Slide ${nextNumber}`,
        headline: `Poin Utama Slide ${nextNumber}`,
        body: 'Tambahkan ringkasan atau ajakan diskusi pada slide ini.',
      },
    ];
    onChangeOutline(serializeCarouselOutline(nextSlides));
    setPostMode('carousel');
    setSelectedIdx(nextSlides.length - 1);
  };

  const handleDeleteSlide = (targetIndex: number) => {
    if (!onChangeOutline || parsedSlides.length <= 1) return;
    const filtered = parsedSlides
      .filter((s) => s.index !== targetIndex)
      .map((s, idx) => ({
        ...s,
        index: idx + 1,
        label: `Slide ${idx + 1}`,
      }));

    setSlideConfigs((prev) => {
      const shifted: Record<number, SlideVisualConfig> = {};
      Object.entries(prev).forEach(([k, cfg]) => {
        const num = Number(k);
        if (num < targetIndex) {
          shifted[num] = cfg;
        } else if (num > targetIndex) {
          shifted[num - 1] = cfg;
        }
      });
      return shifted;
    });

    setSlideBasisNotes((prev) => {
      const shifted: Record<number, string> = {};
      Object.entries(prev).forEach(([k, note]) => {
        const num = Number(k);
        if (num < targetIndex) {
          shifted[num] = note;
        } else if (num > targetIndex) {
          shifted[num - 1] = note;
        }
      });
      return shifted;
    });

    onChangeOutline(serializeCarouselOutline(filtered));
    setSelectedIdx((prevIdx) => Math.max(0, Math.min(prevIdx, filtered.length - 1)));
  };

  const handleGenerateSubtitles = async (mode: 'single' | 'fill-empty' | 'all') => {
    if (!onChangeOutline || parsedSlides.length === 0) return;
    setGeneratingSubtitlesMode(mode);
    setSubtitlesError(null);

    try {
      const res = await requestSlideSubtitles({
        title,
        pillar,
        targetAccount,
        researchSource,
        researchInsight,
        hook3s,
        body30s,
        cta15s,
        mode,
        targetSlideIndex: activeSlide?.index,
        slides: parsedSlides.map((s) => ({
          index: s.index,
          label: s.label,
          headline: s.headline,
          body: s.body,
        })),
      });

      const byIndex = new Map(res.slides.map((item) => [item.index, item]));
      const nextSlides = parsedSlides.map((s) => {
        const generated = byIndex.get(s.index);
        return generated ? { ...s, body: generated.subtext } : s;
      });

      onChangeOutline(serializeCarouselOutline(nextSlides));

      setSlideBasisNotes((prev) => {
        const next = { ...prev };
        for (const item of res.slides) {
          if (item.basisNote) {
            next[item.index] = item.basisNote;
          }
        }
        return next;
      });
      setSubtitlesResearchSummary(res.researchSummaryId || null);
      setSubtitlesSources(res.sources || []);
    } catch (err) {
      setSubtitlesError(
        err instanceof Error
          ? err.message
          : 'Gagal meracik subteks berbasis riset. Silakan coba lagi.'
      );
    } finally {
      setGeneratingSubtitlesMode(null);
    }
  };

  const handleCanvasDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!activeSlide) return;
    const files = e.dataTransfer.files;
    if (files.length === 1) {
      void assignImageFileToSlide(files[0], activeSlide.index);
    } else if (files.length > 1) {
      void handleBatchUploadFiles(files);
    }
  };

  const handleContainerPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (!activeSlide) return;
    const items = Array.from(e.clipboardData.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (file) {
      e.preventDefault();
      void assignImageFileToSlide(file, activeSlide.index);
    }
  };

  const handleCopyBrief = () => {
    const lines = [
      `BRIEF DESAIN ${postMode === 'single' ? 'FOTO TUNGGAL' : 'CAROUSEL'} (1080×1350 px · Rasio 4:5 · Safe-Zone 3:4)`,
      `Judul Proyek: ${title || '-'}`,
      `Akun: ${targetAccount}`,
      ``,
      ...slides.map(
        (s) =>
          `${s.label.toUpperCase()} (${s.index}/${slides.length})\nHeadline: ${s.headline}${
            s.body ? `\nSubteks: ${s.body}` : ''
          }`
      ),
    ];
    if (seoCaption.trim()) {
      lines.push('', `CAPTION SEO:\n${seoCaption.trim()}`);
    }
    void navigator.clipboard.writeText(lines.join('\n'));
    setCopiedBrief(true);
    window.setTimeout(() => setCopiedBrief(false), 2200);
  };

  const handleDownloadSlide = async (slideToExport: ParsedSlide) => {
    setDownloading(true);
    try {
      const blob = await renderSlideToPngBlob(
        slideToExport,
        slides.length,
        theme,
        targetAccount,
        title,
        slideConfigs[slideToExport.index]
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (title || 'konten')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      a.href = url;
      a.download =
        postMode === 'single'
          ? `${slug}-foto-4x5.png`
          : `${slug}-slide-${slideToExport.index}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadAll = async () => {
    setDownloading(true);
    try {
      for (const slide of slides) {
        const blob = await renderSlideToPngBlob(
          slide,
          slides.length,
          theme,
          targetAccount,
          title,
          slideConfigs[slide.index]
        );
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const slug = (title || 'carousel')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 32);
        a.href = url;
        a.download = `${slug}-slide-${slide.index}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        await new Promise((r) => setTimeout(r, 180));
      }
    } finally {
      setDownloading(false);
    }
  };

  const focusClass =
    activeConfig.focus === 'top'
      ? 'object-top'
      : activeConfig.focus === 'bottom'
        ? 'object-bottom'
        : 'object-center';

  const activeTextPosition: SlideTextPosition = activeConfig.textPosition || 'bottom';
  const activeTextOffsetPct = activeConfig.textOffsetPct ?? 0;
  const activeTextAlign: SlideTextAlign = activeConfig.textAlign || 'left';
  const activeFontFamily: SlideFontFamily = activeConfig.fontFamily || 'playfair';
  const activeFontSizePct = activeConfig.fontSizePct ?? 100;
  const activeFontMeta = FONT_OPTIONS[activeFontFamily];

  const hasActivePhoto = Boolean(activeConfig.imageDataUrl);
  const activeLayout = activeConfig.layout;
  const isSplitActive =
    hasActivePhoto && (activeLayout === 'split-top' || activeLayout === 'split-bottom');

  const { headlinePx: canvasHeadlinePx, bodyPx: canvasBodyPx } = computeScaledFontPx(
    activeSlide?.headline || '',
    activeSlide?.index || 1,
    isSplitActive,
    activeFontSizePct
  );

  // Preview card is 300px wide (exact 1:3.6 ratio to 1080px Canvas export)
  const previewHeadlinePx = Math.max(10, Math.round((canvasHeadlinePx / 3.6) * 10) / 10);
  const previewBodyPx = Math.max(8, Math.round((canvasBodyPx / 3.6) * 10) / 10);

  const previewAlignClass =
    activeTextAlign === 'center'
      ? 'text-center'
      : activeTextAlign === 'right'
        ? 'text-right'
        : 'text-left';

  const previewJustifyClass =
    activeTextPosition === 'top'
      ? 'justify-start pt-2'
      : activeTextPosition === 'center'
        ? 'justify-center'
        : 'justify-end pb-2';

  const showTypographyControls = !(hasActivePhoto && activeLayout === 'clean-poster');
  const showVerticalPositionControls = !hasActivePhoto || activeLayout === 'full-scrim';

  return (
    <div className="border border-stone-200 bg-white" onPaste={handleContainerPaste}>
      <div className="px-4 py-3 bg-[#F4F0E8]/70 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-stone-900">
              Preview &amp; Export Foto / Carousel 4:5 ({slides.length}{' '}
              {postMode === 'single' ? 'Foto Tunggal' : 'Slide'}
              {attachedCount > 0 ? ` · ${attachedCount} Foto Terpasang` : ''})
            </p>
            <p className="text-[11px] text-stone-500">
              Pasang foto hasil prompt ke tiap slide, atur posisi teks, font &amp; alignment, lalu ekspor PNG 1080×1350
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 hover:bg-stone-50 cursor-pointer"
          >
            {copiedBrief ? (
              <>
                <Check className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                <span>Brief Slide Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin Brief Slide</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{expanded ? 'Tutup Studio 4:5' : 'Rakit & Preview 4:5'}</span>
          </button>
        </div>
      </div>

      {/* Hidden inputs for file uploads */}
      <input
        ref={singleFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && activeSlide) void assignImageFileToSlide(f, activeSlide.index);
          e.target.value = '';
        }}
      />
      <input
        ref={batchFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleBatchUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={perRowFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void assignImageFileToSlide(f, perRowInputSlideRef.current);
          e.target.value = '';
        }}
      />

      {expanded && activeSlide && (
        <div className="p-4 space-y-4">
          {/* Top Controls: Post Mode + Theme + Safe-Zone */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex bg-[#F4F0E8] p-0.5 border border-stone-200">
                <button
                  type="button"
                  onClick={() => setPostMode('carousel')}
                  className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    postMode === 'carousel'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  Carousel ({parsedSlides.length} Slide)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPostMode('single');
                    setSelectedIdx(0);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    postMode === 'single'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-stone-700 hover:text-stone-900'
                  }`}
                >
                  Foto Tunggal 4:5
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(THEME_STYLES) as SlideTheme[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTheme(k)}
                    className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                      theme === k
                        ? 'border-[#1E3A8A] bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                        : 'border-stone-200 bg-white text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {THEME_STYLES[k].name}
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSafeZone}
                onChange={(e) => setShowSafeZone(e.target.checked)}
                className="accent-[#1E3A8A]"
              />
              <span>Garis Safe-Zone 3:4</span>
            </label>
          </div>

          {uploadError && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-xs text-red-800">
              {uploadError}
            </div>
          )}

          {/* Preview Canvas + Controls Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 items-start">
            {/* Left Column: Active 4:5 Visual Slide Preview (300x375 = 1:3.6 of 1080x1350) + Download Actions */}
            <div className="mx-auto w-full max-w-[300px]">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleCanvasDrop}
                className={`relative w-full aspect-[4/5] border shadow-xs flex flex-col justify-between overflow-hidden select-none transition-all ${
                  isDragOver ? 'ring-2 ring-[#1E3A8A]' : ''
                }`}
                style={{
                  backgroundColor: themeStyle.bg,
                  color:
                    hasActivePhoto && activeLayout === 'full-scrim'
                      ? '#FBF9F5'
                      : themeStyle.text,
                  borderColor: themeStyle.border,
                }}
              >
                {/* 3:4 Safe-Zone Overlay Guide */}
                {showSafeZone && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[6.67%] bottom-[6.67%] z-30 border border-dashed border-amber-500/80"
                  >
                    <span className="absolute left-1/2 -translate-x-1/2 -top-2 text-[9px] font-mono bg-amber-500 text-white px-1.5 py-0.5 leading-none whitespace-nowrap">
                      Safe-Zone 3:4
                    </span>
                  </div>
                )}

                {/* Background photo layer for full-scrim & clean-poster */}
                {hasActivePhoto &&
                  (activeLayout === 'full-scrim' || activeLayout === 'clean-poster') && (
                    <>
                      <img
                        src={activeConfig.imageDataUrl}
                        alt={`Slide ${activeSlide.index}`}
                        className={`absolute inset-0 w-full h-full object-cover ${focusClass}`}
                      />
                      {activeLayout === 'full-scrim' && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-0"
                          style={{
                            background: buildCssScrimGradient(
                              activeTextPosition,
                              activeConfig.scrimOpacity
                            ),
                          }}
                        />
                      )}
                      {activeLayout === 'clean-poster' && activeConfig.showCleanFooter && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-20"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(12, 10, 9, 0) 0%, rgba(12, 10, 9, 0.72) 100%)',
                          }}
                        />
                      )}
                    </>
                  )}

                {/* RENDER MODE 1: Clean Poster (Image with baked-in typography) */}
                {hasActivePhoto && activeLayout === 'clean-poster' ? (
                  <div className="relative z-10 h-full flex flex-col justify-end px-6 py-7">
                    {activeConfig.showCleanFooter && (
                      <div className="flex items-center justify-between text-[10px] text-[#FBF9F5]">
                        <span className="font-semibold truncate max-w-[150px]">
                          {targetAccount}
                        </span>
                        {slides.length > 1 && (
                          <span className="font-mono font-semibold text-amber-400">
                            {activeSlide.index === slides.length ? 'SIMPAN' : 'SWIPE →'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ) : hasActivePhoto &&
                  (activeLayout === 'split-top' || activeLayout === 'split-bottom') ? (
                  /* RENDER MODE 2: Split Editorial Card */
                  <div className="relative z-10 h-full flex flex-col justify-between px-5 py-6 gap-2">
                    <div className="flex items-center justify-between text-[10px] font-mono shrink-0 pt-1">
                      <span style={{ color: themeStyle.accent }}>
                        {slides.length > 1
                          ? `${String(activeSlide.index).padStart(2, '0')} / ${String(
                              slides.length
                            ).padStart(2, '0')}`
                          : '4:5 FEATURE'}
                      </span>
                      <span style={{ color: themeStyle.muted }}>
                        {slides.length > 1 ? activeSlide.label : 'FOTO TUNGGAL'}
                      </span>
                    </div>

                    {activeLayout === 'split-top' ? (
                      <>
                        <div
                          className="w-full h-[50%] shrink-0 overflow-hidden border"
                          style={{ borderColor: themeStyle.border }}
                        >
                          <img
                            src={activeConfig.imageDataUrl}
                            alt={`Slide ${activeSlide.index}`}
                            className={`w-full h-full object-cover ${focusClass}`}
                          />
                        </div>
                        <div
                          className={`flex-1 flex flex-col justify-center min-h-0 overflow-hidden space-y-1 ${previewAlignClass}`}
                        >
                          <h4
                            className="font-bold line-clamp-3"
                            style={{
                              fontFamily: activeFontMeta.headlineCss,
                              fontSize: `${previewHeadlinePx}px`,
                              lineHeight: activeFontMeta.leadingFactor,
                            }}
                          >
                            {activeSlide.headline}
                          </h4>
                          {activeSlide.body && (
                            <p
                              className="leading-snug line-clamp-2"
                              style={{
                                color: themeStyle.muted,
                                fontFamily: activeFontMeta.bodyCss,
                                fontSize: `${previewBodyPx}px`,
                              }}
                            >
                              {activeSlide.body}
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className={`flex-1 flex flex-col justify-center min-h-0 overflow-hidden space-y-1 ${previewAlignClass}`}
                        >
                          <h4
                            className="font-bold line-clamp-3"
                            style={{
                              fontFamily: activeFontMeta.headlineCss,
                              fontSize: `${previewHeadlinePx}px`,
                              lineHeight: activeFontMeta.leadingFactor,
                            }}
                          >
                            {activeSlide.headline}
                          </h4>
                          {activeSlide.body && (
                            <p
                              className="leading-snug line-clamp-2"
                              style={{
                                color: themeStyle.muted,
                                fontFamily: activeFontMeta.bodyCss,
                                fontSize: `${previewBodyPx}px`,
                              }}
                            >
                              {activeSlide.body}
                            </p>
                          )}
                        </div>
                        <div
                          className="w-full h-[49%] shrink-0 overflow-hidden border"
                          style={{ borderColor: themeStyle.border }}
                        >
                          <img
                            src={activeConfig.imageDataUrl}
                            alt={`Slide ${activeSlide.index}`}
                            className={`w-full h-full object-cover ${focusClass}`}
                          />
                        </div>
                      </>
                    )}

                    <div
                      className="pt-1.5 pb-1 border-t flex items-center justify-between text-[10px] shrink-0"
                      style={{ borderColor: themeStyle.border }}
                    >
                      <span className="font-semibold truncate max-w-[150px]">{targetAccount}</span>
                      <span className="font-mono font-semibold" style={{ color: themeStyle.accent }}>
                        {slides.length <= 1
                          ? '4:5 STUDIO'
                          : activeSlide.index === slides.length
                            ? 'SIMPAN'
                            : 'SWIPE →'}
                      </span>
                    </div>
                  </div>
                ) : (
                  /* RENDER MODE 3: Full Scrim Photo OR Typographic Editorial Card */
                  <div className="relative z-10 h-full flex flex-col justify-between px-6 py-7">
                    <div
                      className="flex items-center justify-between text-[10px] font-mono pb-2 border-b shrink-0"
                      style={{
                        borderColor:
                          hasActivePhoto && activeLayout === 'full-scrim'
                            ? 'rgba(255,255,255,0.24)'
                            : themeStyle.border,
                      }}
                    >
                      <span
                        style={{
                          color:
                            hasActivePhoto && activeLayout === 'full-scrim'
                              ? '#F59E0B'
                              : themeStyle.accent,
                        }}
                      >
                        {slides.length > 1
                          ? `${String(activeSlide.index).padStart(2, '0')} / ${String(
                              slides.length
                            ).padStart(2, '0')}`
                          : '4:5 FEATURE'}
                      </span>
                      <span
                        style={{
                          color:
                            hasActivePhoto && activeLayout === 'full-scrim'
                              ? 'rgba(245,245,244,0.82)'
                              : themeStyle.muted,
                        }}
                      >
                        {slides.length > 1 ? activeSlide.label : 'FOTO TUNGGAL'}
                      </span>
                    </div>

                    <div
                      className={`flex-1 flex flex-col min-h-0 overflow-hidden py-2 ${previewJustifyClass} ${previewAlignClass}`}
                    >
                      <div
                        className="space-y-2"
                        style={{
                          transform:
                            activeTextOffsetPct !== 0
                              ? `translateY(${activeTextOffsetPct}%)`
                              : undefined,
                        }}
                      >
                        <h4
                          className="font-bold line-clamp-6"
                          style={{
                            fontFamily: activeFontMeta.headlineCss,
                            fontSize: `${previewHeadlinePx}px`,
                            lineHeight: activeFontMeta.leadingFactor,
                          }}
                        >
                          {activeSlide.headline}
                        </h4>
                        {activeSlide.body && (
                          <p
                            className="leading-snug line-clamp-5"
                            style={{
                              color:
                                hasActivePhoto && activeLayout === 'full-scrim'
                                  ? 'rgba(245,245,244,0.9)'
                                  : themeStyle.muted,
                              fontFamily: activeFontMeta.bodyCss,
                              fontSize: `${previewBodyPx}px`,
                            }}
                          >
                            {activeSlide.body}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t flex items-center justify-between text-[10px] shrink-0"
                      style={{
                        borderColor:
                          hasActivePhoto && activeLayout === 'full-scrim'
                            ? 'rgba(255,255,255,0.26)'
                            : themeStyle.border,
                      }}
                    >
                      <span className="font-semibold truncate max-w-[150px]">{targetAccount}</span>
                      <span
                        className="font-mono font-semibold"
                        style={{
                          color:
                            hasActivePhoto && activeLayout === 'full-scrim'
                              ? '#F59E0B'
                              : themeStyle.accent,
                        }}
                      >
                        {slides.length <= 1
                          ? '4:5 STUDIO'
                          : activeSlide.index === slides.length
                            ? 'SIMPAN'
                            : 'SWIPE →'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-1.5 text-[10px] text-stone-500 text-center">
                Seret &amp; lepas foto ke preview atau tekan Ctrl+V untuk tempel gambar.
              </p>

              <div className="mt-2.5 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => void handleDownloadSlide(activeSlide)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {downloading
                      ? 'Merender PNG...'
                      : postMode === 'single'
                        ? 'Unduh Foto 4:5 (1080×1350 PNG)'
                        : `Unduh Slide ${activeSlide.index} (1080×1350 PNG)`}
                  </span>
                </button>
                {slides.length > 1 && (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownloadAll()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unduh Semua ({slides.length} Slide PNG)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Slide Text Editor + Photo Controls + Typography/Placement Controls + Slide List */}
            <div className="space-y-3">
              {/* 0. Direct Per-Slide Text & Script Editor */}
              {onChangeOutline && (
                <div className="p-3.5 bg-white border border-stone-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <PenLine className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                        Edit Teks {postMode === 'single' ? 'Foto Tunggal' : activeSlide.label}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isSavedItem ? (
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 border ${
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
                                ? 'Menunggu simpan...'
                                : 'Auto-simpan aktif ✓'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-stone-500">
                          Klik Simpan ke Pipeline untuk menyimpan konten baru
                        </span>
                      )}

                      {postMode === 'carousel' && (
                        <>
                          <button
                            type="button"
                            onClick={handleAddSlide}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>Tambah Slide</span>
                          </button>
                          {parsedSlides.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlide(activeSlide.index)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 bg-white border border-stone-200 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Hapus Slide</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                        Headline / Kalimat Utama ({activeSlide.label})
                      </label>
                      <input
                        type="text"
                        maxLength={220}
                        value={activeSlide.headline}
                        onChange={(e) =>
                          handleUpdateSlideText(activeSlide.index, {
                            headline: e.target.value,
                          })
                        }
                        placeholder="Tulis headline tajam untuk slide ini..."
                        className="w-full px-3 py-1.5 bg-[#FBF9F5] border border-stone-300 text-xs sm:text-sm font-medium text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label className="block text-[11px] font-semibold text-stone-600">
                          Subteks / Penjelasan (Opsional)
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={
                              generatingSubtitlesMode !== null || !activeSlide.headline.trim()
                            }
                            onClick={() => void handleGenerateSubtitles('single')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-[#1E3A8A]/30 hover:bg-[#EAE3D5] disabled:opacity-50 cursor-pointer"
                          >
                            {generatingSubtitlesMode === 'single' ? (
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>
                              {generatingSubtitlesMode === 'single'
                                ? 'Meracik...'
                                : activeSlide.body.trim()
                                  ? `Regenerate Subteks ${activeSlide.label}`
                                  : `Generate Subteks ${activeSlide.label}`}
                            </span>
                          </button>

                          {postMode === 'carousel' &&
                            parsedSlides.length > 1 &&
                            (() => {
                              const emptyCount = parsedSlides.filter((s) => !s.body.trim()).length;
                              const targetMode = emptyCount > 0 ? 'fill-empty' : 'all';
                              const isLoadingBatch =
                                generatingSubtitlesMode === 'fill-empty' ||
                                generatingSubtitlesMode === 'all';
                              return (
                                <button
                                  type="button"
                                  disabled={generatingSubtitlesMode !== null}
                                  onClick={() => void handleGenerateSubtitles(targetMode)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                                >
                                  {isLoadingBatch ? (
                                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Sparkles className="w-3 h-3 text-amber-600" aria-hidden="true" />
                                  )}
                                  <span>
                                    {isLoadingBatch
                                      ? 'Melengkapi...'
                                      : emptyCount > 0
                                        ? `Lengkapi ${emptyCount} Slide Kosong`
                                        : 'Regenerate Semua Slide'}
                                  </span>
                                </button>
                              );
                            })()}
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        maxLength={400}
                        value={activeSlide.body}
                        onChange={(e) =>
                          handleUpdateSlideText(activeSlide.index, {
                            body: e.target.value,
                          })
                        }
                        placeholder="Kosongkan jika slide hanya memakai Headline, atau klik Generate Subteks berbasis riset..."
                        className="w-full px-3 py-1.5 bg-[#FBF9F5] border border-stone-300 text-xs text-stone-800 focus:outline-none focus:border-[#1E3A8A]"
                      />

                      {subtitlesError && (
                        <div className="mt-2 p-2 bg-red-50 border border-red-200 text-[11px] text-red-800">
                          {subtitlesError}
                        </div>
                      )}

                      {(slideBasisNotes[activeSlide.index] || subtitlesResearchSummary) && (
                        <div className="mt-2 p-2.5 bg-[#FBF9F5] border border-stone-200 space-y-1">
                          <div className="flex items-start gap-1.5 text-[11px] text-stone-700">
                            <BookOpenCheck
                              className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <div className="space-y-0.5">
                              {slideBasisNotes[activeSlide.index] && (
                                <p>
                                  <span className="font-semibold text-stone-900">
                                    Dasar Riset &amp; Praktisi ({activeSlide.label}):
                                  </span>{' '}
                                  {slideBasisNotes[activeSlide.index]}
                                </p>
                              )}
                              {subtitlesResearchSummary && (
                                <p className="text-[10px] text-stone-500">
                                  Ringkasan pijakan: {subtitlesResearchSummary}
                                </p>
                              )}
                            </div>
                          </div>
                          {subtitlesSources.length > 0 && (
                            <div className="pl-5 flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                              {subtitlesSources.map((src) => (
                                <a
                                  key={src.url}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-[#1E3A8A] hover:underline max-w-[230px] truncate"
                                  title={src.title}
                                >
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{src.title}</span>
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 1. Photo Attachment & Layout Panel */}
              <div className="p-3.5 bg-[#FBF9F5] border border-stone-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                      Foto Hasil Prompt · {postMode === 'single' ? 'Foto Tunggal' : activeSlide.label}
                    </p>
                    <p className="text-[11px] text-stone-600">
                      {hasActivePhoto
                        ? `Terpasang: ${activeConfig.fileName || 'Gambar siap ekspor'}`
                        : 'Belum ada foto terpasang di slide ini (masih menggunakan latar tipografi).'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => singleFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{hasActivePhoto ? 'Ganti Foto' : 'Unggah Foto'}</span>
                    </button>

                    {postMode === 'carousel' && slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => batchFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                      >
                        <Images className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Isi Banyak Slide</span>
                      </button>
                    )}

                    {hasActivePhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSlideConfig(activeSlide.index, {
                            imageDataUrl: undefined,
                            fileName: undefined,
                          })
                        }
                        aria-label="Hapus foto dari slide ini"
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-red-700 bg-white border border-stone-300 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                {hasActivePhoto && (
                  <div className="space-y-2.5 pt-2 border-t border-stone-200">
                    <div>
                      <p className="text-[11px] font-semibold text-stone-700 mb-1.5">
                        Tata Letak Foto &amp; Teks:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {LAYOUT_OPTIONS.map((opt) => {
                          const selected = activeLayout === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updateSlideConfig(activeSlide.index, { layout: opt.id })
                              }
                              className={`px-2 py-1.5 text-left border text-[11px] font-medium cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1">
                        {LAYOUT_OPTIONS.find((l) => l.id === activeLayout)?.hint}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-stone-600">Fokus Crop:</span>
                        {(
                          [
                            { id: 'top', label: 'Atas' },
                            { id: 'center', label: 'Tengah' },
                            { id: 'bottom', label: 'Bawah' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              updateSlideConfig(activeSlide.index, { focus: f.id })
                            }
                            className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                              activeConfig.focus === f.id
                                ? 'border-[#1E3A8A] bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                                : 'border-stone-200 bg-white text-stone-600'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {activeLayout === 'full-scrim' && (
                        <label className="flex items-center gap-2 text-[11px] text-stone-700">
                          <span className="font-semibold">Gelap Overlay:</span>
                          <input
                            type="range"
                            min={15}
                            max={85}
                            value={Math.round(activeConfig.scrimOpacity * 100)}
                            onChange={(e) =>
                              updateSlideConfig(activeSlide.index, {
                                scrimOpacity: Number(e.target.value) / 100,
                              })
                            }
                            className="w-24 accent-[#1E3A8A]"
                          />
                          <span className="font-mono tabular-nums w-8">
                            {Math.round(activeConfig.scrimOpacity * 100)}%
                          </span>
                        </label>
                      )}

                      {activeLayout === 'clean-poster' && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeConfig.showCleanFooter}
                            onChange={(e) =>
                              updateSlideConfig(activeSlide.index, {
                                showCleanFooter: e.target.checked,
                              })
                            }
                            className="accent-[#1E3A8A]"
                          />
                          <span>Tampilkan handle akun di bawah</span>
                        </label>
                      )}
                    </div>

                    {postMode === 'carousel' && slides.length > 1 && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={handleApplyPhotoToAll}
                          className="text-[11px] font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                        >
                          Terapkan Foto &amp; Layout Ini ke Semua {slides.length} Slide
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Typography, Alignment & Safe-Zone Position Panel (Per Slide) */}
              {showTypographyControls && (
                <div className="p-3.5 bg-white border border-stone-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                      Posisi Teks, Alignment &amp; Gaya Font ({activeSlide.label})
                    </p>
                    {postMode === 'carousel' && slides.length > 1 && (
                      <button
                        type="button"
                        onClick={handleApplyTypographyToAll}
                        className="text-[11px] font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                      >
                        Terapkan Gaya Teks ke Semua Slide
                      </button>
                    )}
                  </div>

                  {/* Row A: Text Position (Top / Center / Bottom) + Fine Vertical Shift + Text Alignment */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {showVerticalPositionControls && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-stone-600">
                          Posisi Teks:
                        </span>
                        <div className="inline-flex border border-stone-200 bg-[#FBF9F5]">
                          {(
                            [
                              { id: 'top', label: 'Atas' },
                              { id: 'center', label: 'Tengah' },
                              { id: 'bottom', label: 'Bawah' },
                            ] as const
                          ).map((pos) => (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() =>
                                updateSlideConfig(activeSlide.index, {
                                  textPosition: pos.id,
                                  textOffsetPct: 0,
                                })
                              }
                              className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                                activeTextPosition === pos.id
                                  ? 'bg-[#1E3A8A] text-white'
                                  : 'text-stone-700 hover:bg-stone-100'
                              }`}
                            >
                              {pos.label}
                            </button>
                          ))}
                        </div>

                        <label
                          className="inline-flex items-center gap-1.5 text-[11px] text-stone-600"
                          title="Geser halus posisi teks secara vertikal di dalam Safe-Zone 3:4"
                        >
                          <span>Geser:</span>
                          <input
                            type="range"
                            min={-18}
                            max={18}
                            step={2}
                            value={activeTextOffsetPct}
                            onChange={(e) =>
                              updateSlideConfig(activeSlide.index, {
                                textOffsetPct: Number(e.target.value),
                              })
                            }
                            className="w-16 accent-[#1E3A8A]"
                          />
                          <span className="font-mono tabular-nums w-8">
                            {activeTextOffsetPct > 0 ? `+${activeTextOffsetPct}` : activeTextOffsetPct}%
                          </span>
                        </label>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-stone-600">Rata Teks:</span>
                      <div className="inline-flex border border-stone-200 bg-[#FBF9F5]">
                        {(
                          [
                            { id: 'left', label: 'Rata Kiri', icon: AlignLeft },
                            { id: 'center', label: 'Rata Tengah', icon: AlignCenter },
                            { id: 'right', label: 'Rata Kanan', icon: AlignRight },
                          ] as const
                        ).map((align) => {
                          const Icon = align.icon;
                          const selected = activeTextAlign === align.id;
                          return (
                            <button
                              key={align.id}
                              type="button"
                              title={align.label}
                              aria-label={align.label}
                              onClick={() =>
                                updateSlideConfig(activeSlide.index, { textAlign: align.id })
                              }
                              className={`p-1.5 cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#1E3A8A] text-white'
                                  : 'text-stone-700 hover:bg-stone-100'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Row B: Font Family Variations + Per-Slide Font Size */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-stone-600 mr-0.5">
                        Font:
                      </span>
                      {(Object.keys(FONT_OPTIONS) as SlideFontFamily[]).map((fk) => {
                        const f = FONT_OPTIONS[fk];
                        const selected = activeFontFamily === fk;
                        return (
                          <button
                            key={fk}
                            type="button"
                            onClick={() =>
                              updateSlideConfig(activeSlide.index, { fontFamily: fk })
                            }
                            style={{ fontFamily: f.headlineCss }}
                            className={`px-2 py-1 text-[11px] border cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#1E3A8A] bg-[#F4F0E8] text-[#1E3A8A] font-semibold'
                                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                            }`}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-stone-600">
                        Ukuran Font:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSlideConfig(activeSlide.index, {
                            fontSizePct: Math.max(75, activeFontSizePct - 5),
                          })
                        }
                        aria-label="Perkecil font slide ini"
                        className="w-6 h-6 flex items-center justify-center border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        -
                      </button>
                      <input
                        type="range"
                        min={75}
                        max={145}
                        step={5}
                        value={activeFontSizePct}
                        onChange={(e) =>
                          updateSlideConfig(activeSlide.index, {
                            fontSizePct: Number(e.target.value),
                          })
                        }
                        className="w-20 accent-[#1E3A8A]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSlideConfig(activeSlide.index, {
                            fontSizePct: Math.min(145, activeFontSizePct + 5),
                          })
                        }
                        aria-label="Perbesar font slide ini"
                        className="w-6 h-6 flex items-center justify-center border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        +
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-stone-700 w-9">
                        {activeFontSizePct}%
                      </span>
                      {activeFontSizePct !== 100 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSlideConfig(activeSlide.index, { fontSizePct: 100 })
                          }
                          className="text-[10px] text-stone-500 hover:text-stone-900 underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Slide Outline Step List */}
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {slides.map((s, idx) => {
                  const isSelected = idx === safeSelectedIdx;
                  const rowConfig = slideConfigs[s.index];
                  const hasRowPhoto = Boolean(rowConfig?.imageDataUrl);
                  return (
                    <div
                      key={s.index}
                      onClick={() => setSelectedIdx(idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedIdx(idx);
                        }
                      }}
                      className={`w-full text-left p-2.5 border transition-colors cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? 'bg-[#F4F0E8] border-[#1E3A8A]'
                          : 'bg-white border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {hasRowPhoto ? (
                        <img
                          src={rowConfig.imageDataUrl}
                          alt={s.label}
                          className="w-10 h-12 object-cover border border-stone-300 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-12 bg-stone-100 border border-dashed border-stone-300 flex items-center justify-center shrink-0 text-[10px] font-mono text-stone-400">
                          {String(s.index).padStart(2, '0')}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-[11px] font-mono font-semibold text-[#1E3A8A]">
                            {postMode === 'single' ? 'Foto Tunggal 4:5' : s.label}
                            {rowConfig?.fontSizePct && rowConfig.fontSizePct !== 100
                              ? ` · Font ${rowConfig.fontSizePct}%`
                              : ''}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIdx(idx);
                                perRowInputSlideRef.current = s.index;
                                perRowFileInputRef.current?.click();
                              }}
                              className="text-[11px] font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                            >
                              {hasRowPhoto ? 'Ganti Foto' : '+ Pasang Foto'}
                            </button>
                            <span className="text-[11px] text-stone-400 hidden sm:inline">
                              {isSelected ? 'Aktif' : 'Preview'}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs font-semibold text-stone-900 leading-snug line-clamp-2">
                          {s.headline}
                        </p>
                        {s.body && (
                          <p className="text-[11px] text-stone-600 mt-0.5 line-clamp-1">
                            {s.body}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
