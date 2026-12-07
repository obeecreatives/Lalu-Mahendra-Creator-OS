export type SlidePhotoLayout =
  | 'split-top'
  | 'split-bottom'
  | 'bright-vignette'
  | 'news-card'
  | 'gallery-frame'
  | 'split-side'
  | 'full-scrim'
  | 'clean-poster';
export type SlidePhotoFocus = 'top' | 'center' | 'bottom';
export type SlideTextPosition = 'top' | 'center' | 'bottom';
export type SlideTextAlign = 'left' | 'center' | 'right';
export type SlideFontFamily = 'playfair' | 'jakarta' | 'oswald' | 'space' | 'mono';
export type SlideOverlayTone = 'dark' | 'navy' | 'cream' | 'emerald';
export type SlideTextTone = 'auto' | 'light' | 'dark';

export interface SlideVisualConfig {
  imageDataUrl?: string;
  fileName?: string;
  layout: SlidePhotoLayout;
  focus: SlidePhotoFocus;
  scrimOpacity: number; // 0 to 1 (0% to 100%)
  overlayTone?: SlideOverlayTone;
  textTone?: SlideTextTone;
  showCleanFooter: boolean;
  textPosition?: SlideTextPosition;
  textOffsetPct?: number; // -18 to +18
  textAlign?: SlideTextAlign;
  fontFamily?: SlideFontFamily;
  fontSizePct?: number; // 75 to 145
}

export interface PersistedSlideStudioState {
  postMode: 'carousel' | 'single';
  slides: Record<number, SlideVisualConfig>;
}

const DB_NAME = 'obeecreatives_slide_studio_v1';
const STORE_NAME = 'slide_assets';

function openSlideDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPersistedSlideStudio(
  projectKey: string
): Promise<PersistedSlideStudioState | null> {
  if (!projectKey) return null;
  const db = await openSlideDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(projectKey);
      req.onsuccess = () => {
        resolve((req.result as PersistedSlideStudioState | undefined) || null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePersistedSlideStudio(
  projectKey: string,
  state: PersistedSlideStudioState
): Promise<void> {
  if (!projectKey) return;
  const db = await openSlideDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(state, projectKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readImageFileAsOptimizedDataUrl(
  file: File,
  maxDimension = 1800
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Gagal memuat gambar ${file.name}.`));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1080) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1350) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser gagal memproses kanvas gambar.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const isPng = file.type === 'image/png';
    return canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.92);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
