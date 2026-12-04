import type { BrollClipMotionEffect, FootageFrameInput } from '../services/aiService';

export type ClipOutputRatio = '9:16' | '16:9' | '1:1';

export interface ExtractedVideoInfo {
  durationSec: number;
  width: number;
  height: number;
  frames: FootageFrameInput[];
}

export interface RenderedBrollClip {
  id: string;
  label: string;
  blobUrl: string;
  fileName: string;
  mimeType: string;
  fileExtension: string;
  durationSec: number;
  aspectRatio: ClipOutputRatio;
  motionEffect: BrollClipMotionEffect;
  speedRate: 1 | 1.25 | 1.5;
  sizeKb: number;
}

export function formatTimecode(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function waitForEvent(target: EventTarget, eventName: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      target.removeEventListener(eventName, onEvent);
      target.removeEventListener('error', onError);
      reject(new Error(`Timeout menunggu proses video (${eventName}).`));
    }, timeoutMs);

    const onEvent = () => {
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onEvent);
      target.removeEventListener('error', onError);
      resolve();
    };

    const onError = () => {
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onEvent);
      target.removeEventListener('error', onError);
      reject(new Error('Format video tidak dapat diproses oleh browser ini.'));
    };

    target.addEventListener(eventName, onEvent, { once: true });
    target.addEventListener('error', onError, { once: true });
  });
}

async function seekVideo(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const clamped = Math.max(0, Math.min(Math.max(0, (video.duration || 1) - 0.05), targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.04 && video.readyState >= 2) {
    return;
  }
  const promise = waitForEvent(video, 'seeked', 7000);
  video.currentTime = clamped;
  await promise;
}

export async function readVideoMetadata(videoUrl: string): Promise<{
  durationSec: number;
  width: number;
  height: number;
}> {
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = videoUrl;

  if (video.readyState < 1) {
    await waitForEvent(video, 'loadedmetadata', 10000);
  }

  return {
    durationSec: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10,
    width: video.videoWidth || 1080,
    height: video.videoHeight || 1920,
  };
}

export async function extractStoryboardFrames(
  videoUrl: string,
  maxFrames = 10
): Promise<ExtractedVideoInfo> {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.src = videoUrl;

  await waitForEvent(video, 'loadedmetadata', 12000);

  const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const width = video.videoWidth || 1080;
  const height = video.videoHeight || 1920;

  const targetCount = Math.min(
    maxFrames,
    Math.max(4, Math.min(10, Math.ceil(durationSec / 2)))
  );

  const maxDim = 360;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const canvasW = Math.max(120, Math.round((width * scale) / 2) * 2);
  const canvasH = Math.max(120, Math.round((height * scale) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung ekstraksi canvas video.');
  }

  const frames: FootageFrameInput[] = [];
  const startOffset = Math.min(0.25, durationSec * 0.05);
  const endLimit = Math.max(startOffset + 0.1, durationSec - Math.min(0.25, durationSec * 0.05));
  const span = Math.max(0.1, endLimit - startOffset);

  for (let i = 0; i < targetCount; i++) {
    const ratio = targetCount === 1 ? 0.5 : i / (targetCount - 1);
    const ts = startOffset + span * ratio;
    await seekVideo(video, ts);
    ctx.drawImage(video, 0, 0, canvasW, canvasH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    const base64Jpeg = dataUrl.split(',')[1] || '';
    if (base64Jpeg) {
      frames.push({
        timestampSec: Math.round(ts * 10) / 10,
        timeLabel: formatTimecode(ts),
        base64Jpeg,
      });
    }
  }

  video.removeAttribute('src');
  video.load();

  return { durationSec, width, height, frames };
}

function selectBestRecorderMime(): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser Anda belum mendukung MediaRecorder untuk ekspor klip B-Roll.');
  }

  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  for (const cand of candidates) {
    if (MediaRecorder.isTypeSupported(cand.mimeType)) {
      return cand;
    }
  }

  return { mimeType: '', extension: 'webm' };
}

function getTargetDimensions(ratio: ClipOutputRatio): { width: number; height: number } {
  if (ratio === '16:9') return { width: 1280, height: 720 };
  if (ratio === '1:1') return { width: 1080, height: 1080 };
  return { width: 720, height: 1280 };
}

function drawWrappedOverlayText(
  ctx: CanvasRenderingContext2D,
  text: string,
  canvasW: number,
  canvasH: number
) {
  const clean = text.trim();
  if (!clean) return;

  ctx.save();
  const fontSize = Math.round(canvasW * 0.052);
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxLineWidth = canvasW * 0.8;
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxLineWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  const visibleLines = lines.slice(0, 3);

  const lineHeight = fontSize * 1.32;
  const blockH = visibleLines.length * lineHeight + 28;
  const centerY = canvasH * 0.72;
  const boxTop = centerY - blockH / 2;

  const grad = ctx.createLinearGradient(0, boxTop - 30, 0, boxTop + blockH + 40);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  grad.addColorStop(0.25, 'rgba(15, 23, 42, 0.72)');
  grad.addColorStop(0.75, 'rgba(15, 23, 42, 0.72)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, boxTop - 30, canvasW, blockH + 70);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#FBF9F5';

  visibleLines.forEach((line, idx) => {
    const y = boxTop + 14 + lineHeight * (idx + 0.5);
    ctx.fillText(line, canvasW / 2, y);
  });
  ctx.restore();
}

export async function renderDynamicBrollClip(params: {
  videoUrl: string;
  startSec: number;
  endSec: number;
  aspectRatio: ClipOutputRatio;
  motionEffect: BrollClipMotionEffect;
  speedRate: 1 | 1.25 | 1.5;
  keepAudio: boolean;
  overlayText?: string;
  label?: string;
  onProgress?: (pct: number) => void;
}): Promise<RenderedBrollClip> {
  const { width: outW, height: outH } = getTargetDimensions(params.aspectRatio);
  const { mimeType, extension } = selectBestRecorderMime();

  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.muted = !params.keepAudio;
  video.volume = params.keepAudio ? 1 : 0;
  video.crossOrigin = 'anonymous';
  video.src = params.videoUrl;

  await waitForEvent(video, 'loadedmetadata', 12000);

  const totalDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const safeStart = Math.max(0, Math.min(totalDur - 0.5, params.startSec));
  const safeEnd = Math.max(safeStart + 0.5, Math.min(totalDur, params.endSec));
  const segmentSpan = safeEnd - safeStart;

  await seekVideo(video, safeStart);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal menginisialisasi kanvas rendering video.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const stream = canvas.captureStream(30);

  if (params.keepAudio) {
    try {
      const capVideo = video as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const mediaStream = capVideo.captureStream
        ? capVideo.captureStream()
        : capVideo.mozCaptureStream?.();
      mediaStream?.getAudioTracks().forEach((track) => stream.addTrack(track));
    } catch {
      // Keep video-only B-roll cleanly if browser restricts audio capture
    }
  }

  const chunks: BlobPart[] = [];
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 })
    : new MediaRecorder(stream);

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const srcW = video.videoWidth || 1080;
  const srcH = video.videoHeight || 1920;

  const drawCurrentFrame = (progress: number) => {
    // Cover fit scale
    const baseScale = Math.max(outW / srcW, outH / srcH);
    let dynamicZoom = 1;
    let panOffsetXRatio = 0;

    switch (params.motionEffect) {
      case 'zoom-in':
        dynamicZoom = 1 + 0.16 * progress;
        break;
      case 'zoom-out':
        dynamicZoom = 1.16 - 0.16 * progress;
        break;
      case 'pan-sweep':
        dynamicZoom = 1.12;
        panOffsetXRatio = (progress - 0.5) * 0.09;
        break;
      case 'punch-zoom':
        dynamicZoom = progress < 0.42 ? 1 : progress < 0.78 ? 1.13 : 1.05;
        break;
      case 'clean-cut':
      default:
        dynamicZoom = 1;
        break;
    }

    const drawW = srcW * baseScale * dynamicZoom;
    const drawH = srcH * baseScale * dynamicZoom;
    const maxPanPx = Math.max(0, (drawW - outW) / 2);
    const dx = (outW - drawW) / 2 - panOffsetXRatio * maxPanPx * 2;
    const dy = (outH - drawH) / 2;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(video, dx, dy, drawW, drawH);

    if (params.overlayText && params.overlayText.trim()) {
      drawWrappedOverlayText(ctx, params.overlayText, outW, outH);
    }
  };

  drawCurrentFrame(0);

  return new Promise<RenderedBrollClip>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    const safetyTimeoutMs = Math.max(15000, Math.round((segmentSpan / params.speedRate) * 1000) + 12000);
    const safetyTimer = window.setTimeout(() => {
      if (!finished) {
        finished = true;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        cleanup();
        reject(new Error('Rendering klip melewati batas waktu. Coba durasi segmen lebih singkat.'));
      }
    }, safetyTimeoutMs);

    recorder.onstop = () => {
      window.clearTimeout(safetyTimer);
      if (finished) return;
      finished = true;
      const finalMime = mimeType || recorder.mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: finalMime });
      const blobUrl = URL.createObjectURL(blob);
      const timeTag = `${formatTimecode(safeStart).replace(':', '')}-${formatTimecode(safeEnd).replace(':', '')}`;
      const fileName = `broll_${timeTag}_${params.aspectRatio.replace(':', 'x')}.${extension}`;
      cleanup();
      params.onProgress?.(100);
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label:
          params.label ||
          `${formatTimecode(safeStart)} - ${formatTimecode(safeEnd)} (${params.aspectRatio})`,
        blobUrl,
        fileName,
        mimeType: finalMime,
        fileExtension: extension,
        durationSec: Math.round((segmentSpan / params.speedRate) * 10) / 10,
        aspectRatio: params.aspectRatio,
        motionEffect: params.motionEffect,
        speedRate: params.speedRate,
        sizeKb: Math.max(1, Math.round(blob.size / 1024)),
      });
    };

    recorder.onerror = () => {
      window.clearTimeout(safetyTimer);
      if (!finished) {
        finished = true;
        cleanup();
        reject(new Error('Gagal merekam klip B-Roll di browser.'));
      }
    };

    video.playbackRate = params.speedRate;
    recorder.start(150);

    const step = () => {
      if (finished) return;
      const elapsed = Math.max(0, video.currentTime - safeStart);
      const progress = Math.min(1, elapsed / segmentSpan);
      drawCurrentFrame(progress);
      params.onProgress?.(Math.min(99, Math.round(progress * 100)));

      if (video.currentTime >= safeEnd || video.ended) {
        video.pause();
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    video
      .play()
      .then(() => {
        rafId = requestAnimationFrame(step);
      })
      .catch((err) => {
        window.clearTimeout(safetyTimer);
        if (!finished) {
          finished = true;
          if (recorder.state !== 'inactive') recorder.stop();
          cleanup();
          reject(err instanceof Error ? err : new Error('Gagal memutar video sumber untuk pemotongan.'));
        }
      });
  });
}
