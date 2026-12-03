import { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, Layers } from 'lucide-react';
import type { TargetAccount } from '../types/creator';

interface ParsedSlide {
  index: number;
  label: string;
  headline: string;
  body: string;
}

type SlideTheme = 'cream' | 'navy' | 'charcoal';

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

export function parseCarouselOutline(rawOutline: string, fallbackTitle: string): ParsedSlide[] {
  const cleaned = (rawOutline || '').trim();
  if (!cleaned) {
    return [
      {
        index: 1,
        label: 'Slide 1',
        headline: fallbackTitle || 'Judul Cover Carousel',
        body: 'Isi kolom Kerangka Carousel Turunan di atas (pisahkan tiap slide dengan tanda | atau baris baru) untuk melihat preview visual 4:5 otomatis.',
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
    const match = seg.match(/^(Slide\s*\d+)\s*[:.-]\s*(.+)$/i);
    const label = match ? match[1].replace(/\s+/, ' ') : `Slide ${idx + 1}`;
    const content = match ? match[2].trim() : seg;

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

function renderSlideToPngBlob(
  slide: ParsedSlide,
  totalSlides: number,
  themeKey: SlideTheme,
  accountLabel: string,
  seriesTitle: string
): Promise<Blob | null> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const theme = THEME_STYLES[themeKey];

  // Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle 3:4 Instagram Grid Safe Zone hairline margin guide (top & bottom 90px margin)
  const padX = 96;
  const topSafeY = 128;

  // Top Header Row
  ctx.fillStyle = theme.accent;
  ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`0${slide.index}`.slice(-2) + ` / 0${totalSlides}`.slice(-3), padX, topSafeY);

  ctx.fillStyle = theme.muted;
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  const headerSeries = seriesTitle.length > 42 ? `${seriesTitle.slice(0, 42)}…` : seriesTitle;
  if (slide.index > 1 && headerSeries) {
    ctx.fillText(headerSeries, padX, topSafeY + 48);
  }

  // Divider line
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, topSafeY + 86);
  ctx.lineTo(width - padX, topSafeY + 86);
  ctx.stroke();

  // Headline (kept comfortably inside center 3:4 zone)
  ctx.fillStyle = theme.text;
  const headlineSize = slide.headline.length > 72 ? 54 : slide.index === 1 ? 68 : 60;
  ctx.font = `700 ${headlineSize}px Georgia, "Times New Roman", serif`;
  const headlineLines = wrapCanvasText(ctx, slide.headline, width - padX * 2);
  let cursorY = slide.index === 1 ? 370 : 340;
  const headlineLeading = Math.round(headlineSize * 1.24);
  for (const line of headlineLines.slice(0, 6)) {
    ctx.fillText(line, padX, cursorY);
    cursorY += headlineLeading;
  }

  // Body Copy
  if (slide.body) {
    cursorY += 36;
    ctx.fillStyle = theme.muted;
    ctx.font = '400 34px system-ui, -apple-system, sans-serif';
    const bodyLines = wrapCanvasText(ctx, slide.body, width - padX * 2);
    for (const line of bodyLines.slice(0, 7)) {
      ctx.fillText(line, padX, cursorY);
      cursorY += 50;
    }
  }

  // Bottom Safe Footer (within 3:4 grid safe margin)
  const footerY = height - 135;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 46);
  ctx.lineTo(width - padX, footerY - 46);
  ctx.stroke();

  ctx.fillStyle = theme.text;
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(accountLabel || '@lalumahendra', padX, footerY);

  ctx.fillStyle = theme.accent;
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  const rightTag = slide.index === totalSlides ? 'SIMPAN & BAGIKAN' : 'SWIPE →';
  const tagWidth = ctx.measureText(rightTag).width;
  ctx.fillText(rightTag, width - padX - tagWidth, footerY);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

interface CarouselStudioPreviewProps {
  outline: string;
  title: string;
  targetAccount: TargetAccount;
  seoCaption: string;
}

export function CarouselStudioPreview({
  outline,
  title,
  targetAccount,
  seoCaption,
}: CarouselStudioPreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [theme, setTheme] = useState<SlideTheme>('cream');
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const slides = useMemo(() => parseCarouselOutline(outline, title), [outline, title]);
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeSelectedIdx];
  const themeStyle = THEME_STYLES[theme];

  const handleCopyBrief = () => {
    const lines = [
      `BRIEF DESAIN CAROUSEL (1080×1350 px · Rasio 4:5 · Safe-Zone 3:4)`,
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
        title
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (title || 'carousel')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      a.href = url;
      a.download = `${slug}-slide-${slideToExport.index}.png`;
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
          title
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

  return (
    <div className="border border-stone-200 bg-white">
      <div className="px-4 py-3 bg-[#F4F0E8]/70 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-stone-900">
              Preview &amp; Export Slide Carousel 4:5 ({slides.length} Slide)
            </p>
            <p className="text-[11px] text-stone-500">
              Dilengkapi garis aman grid profil IG 3:4 &amp; ekspor PNG 1080×1350 px siap pakai tim desain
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
            <span>{expanded ? 'Tutup Preview' : 'Buka Preview 4:5'}</span>
          </button>
        </div>
      </div>

      {expanded && activeSlide && (
        <div className="p-4 space-y-4">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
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

            <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSafeZone}
                onChange={(e) => setShowSafeZone(e.target.checked)}
                className="accent-[#1E3A8A]"
              />
              <span>Tampilkan Safe-Zone Grid 3:4</span>
            </label>
          </div>

          {/* Preview Canvas + Slide Selector */}
          <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-5 items-start">
            {/* Active 4:5 Visual Slide Preview */}
            <div className="mx-auto w-full max-w-[260px]">
              <div
                className="relative w-full aspect-[4/5] border shadow-xs flex flex-col justify-between p-5 overflow-hidden select-none"
                style={{
                  backgroundColor: themeStyle.bg,
                  color: themeStyle.text,
                  borderColor: themeStyle.border,
                }}
              >
                {/* 3:4 Safe-Zone Overlay Guide (6.67% top & bottom crop margin) */}
                {showSafeZone && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[6.67%] bottom-[6.67%] border border-dashed border-amber-500/75 flex items-end justify-end p-1"
                  >
                    <span className="text-[9px] font-mono bg-amber-500/90 text-white px-1 py-0.5">
                      Safe-Zone 3:4
                    </span>
                  </div>
                )}

                <div className="relative z-10 space-y-2 pt-2">
                  <div
                    className="flex items-center justify-between text-[10px] font-mono pb-2 border-b"
                    style={{ borderColor: themeStyle.border }}
                  >
                    <span style={{ color: themeStyle.accent }}>
                      {String(activeSlide.index).padStart(2, '0')} /{' '}
                      {String(slides.length).padStart(2, '0')}
                    </span>
                    <span style={{ color: themeStyle.muted }}>{activeSlide.label}</span>
                  </div>
                </div>

                <div className="relative z-10 space-y-2.5 my-auto py-2">
                  <h4 className="font-serif text-base font-bold leading-snug">
                    {activeSlide.headline}
                  </h4>
                  {activeSlide.body && (
                    <p
                      className="text-[11px] leading-relaxed line-clamp-5"
                      style={{ color: themeStyle.muted }}
                    >
                      {activeSlide.body}
                    </p>
                  )}
                </div>

                <div
                  className="relative z-10 pt-2 pb-2 border-t flex items-center justify-between text-[10px]"
                  style={{ borderColor: themeStyle.border }}
                >
                  <span className="font-semibold truncate max-w-[140px]">{targetAccount}</span>
                  <span className="font-mono font-semibold" style={{ color: themeStyle.accent }}>
                    {activeSlide.index === slides.length ? 'SIMPAN' : 'SWIPE →'}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2">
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

            {/* Slide Outline Step List */}
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {slides.map((s, idx) => {
                const isSelected = idx === safeSelectedIdx;
                return (
                  <button
                    key={s.index}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F4F0E8] border-[#1E3A8A]'
                        : 'bg-white border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-mono font-semibold text-[#1E3A8A]">
                        {s.label}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        {isSelected ? 'Sedang Dipratinjau' : 'Klik untuk preview'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-stone-900 leading-snug">
                      {s.headline}
                    </p>
                    {s.body && (
                      <p className="text-[11px] text-stone-600 mt-1 line-clamp-2">{s.body}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
