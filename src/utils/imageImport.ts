import type { PageImage, PaperConfig } from '../types/notes';
import { createId } from './id';

export const MAX_IMAGE_LONGEST_EDGE = 6144;
export const MAX_BOUNDED_PAGE_BACKING_DIMENSION = 6144;

export function computeBoundedPageBacking(params: {
  paperWidth: number;
  paperHeight: number;
  zoom: number;
  dpr: number;
  hasPhotoImages: boolean;
}): {
  effectiveDpr: number;
  renderScale: number;
  isOversizedPage: boolean;
  backingWidth: number;
  backingHeight: number;
} {
  const safeW = Math.max(1, params.paperWidth);
  const safeH = Math.max(1, params.paperHeight);
  const safeZoom = Math.max(0.05, params.zoom || 1);
  const baseDpr = Math.min(3, Math.max(1, params.dpr || 1));
  const effectiveDpr = params.hasPhotoImages
    ? Math.min(3, Math.max(baseDpr, 2))
    : baseDpr;
  const rawScale = effectiveDpr * safeZoom;
  const rawBackingW = safeW * rawScale;
  const rawBackingH = safeH * rawScale;
  const isOversizedPage =
    rawBackingW > MAX_BOUNDED_PAGE_BACKING_DIMENSION ||
    rawBackingH > MAX_BOUNDED_PAGE_BACKING_DIMENSION;
  const maxAllowed = Math.min(
    MAX_BOUNDED_PAGE_BACKING_DIMENSION / safeW,
    MAX_BOUNDED_PAGE_BACKING_DIMENSION / safeH,
  );
  const renderScale = Math.min(rawScale, maxAllowed);
  return {
    effectiveDpr,
    renderScale,
    isOversizedPage,
    backingWidth: Math.max(1, Math.round(safeW * renderScale)),
    backingHeight: Math.max(1, Math.round(safeH * renderScale)),
  };
}

const SUPPORTED_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
    return true;
  }
  return SUPPORTED_EXTENSIONS.test(file.name);
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

export async function processUploadedImage(file: Blob): Promise<{
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}> {
  const rawDataUrl = await readBlobAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const origW = Math.max(1, img.naturalWidth || img.width);
  const origH = Math.max(1, img.naturalHeight || img.height);
  const maxEdge = Math.max(origW, origH);

  // Keep images <= 6144px unmodified so PNG/WebP transparency, GIFs, and 4K/5K photos remain exact
  if (maxEdge <= MAX_IMAGE_LONGEST_EDGE) {
    return {
      dataUrl: rawDataUrl,
      naturalWidth: origW,
      naturalHeight: origH,
    };
  }

  const scale = MAX_IMAGE_LONGEST_EDGE / maxEdge;
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: rawDataUrl,
      naturalWidth: origW,
      naturalHeight: origH,
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Preserve transparency for PNG/WebP/GIF; use high-quality JPEG/WebP for opaque photos
  const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
  const outMime = isJpeg ? 'image/jpeg' : file.type === 'image/webp' ? 'image/webp' : 'image/png';
  const encoded = canvas.toDataURL(outMime, isJpeg || outMime === 'image/webp' ? 0.95 : undefined);

  return {
    dataUrl: encoded,
    naturalWidth: targetW,
    naturalHeight: targetH,
  };
}

export function buildPlacedPageImage(params: {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  paper: Pick<PaperConfig, 'width' | 'height'>;
  centerX: number;
  centerY: number;
  zIndex: number;
  unbounded?: boolean;
}): PageImage {
  const {
    dataUrl,
    naturalWidth,
    naturalHeight,
    paper,
    centerX,
    centerY,
    zIndex,
    unbounded = false,
  } = params;
  const safeNatW = Math.max(1, naturalWidth);
  const safeNatH = Math.max(1, naturalHeight);
  const maxW = unbounded
    ? 960
    : Math.max(1, Math.min(paper.width * 0.85, Math.max(paper.width * 0.5, paper.width - 32)));
  const maxH = unbounded
    ? 720
    : Math.max(1, Math.min(paper.height * 0.72, Math.max(paper.height * 0.6, paper.height - 32)));
  const fitScale = Math.min(maxW / safeNatW, maxH / safeNatH, 1);

  const width = Math.max(1, Number((safeNatW * fitScale).toFixed(2)));
  const height = Math.max(1, Number((safeNatH * fitScale).toFixed(2)));

  const rawX = Number((centerX - width / 2).toFixed(2));
  const rawY = Number((centerY - height / 2).toFixed(2));
  const padX = Math.min(8, Math.max(0, (paper.width - width) / 2));
  const padY = Math.min(8, Math.max(0, (paper.height - height) / 2));
  const x = unbounded ? rawX : Math.max(padX, Math.min(paper.width - width - padX, rawX));
  const y = unbounded ? rawY : Math.max(padY, Math.min(paper.height - height - padY, rawY));

  const now = Date.now();
  return {
    id: createId(),
    dataUrl,
    x,
    y,
    width,
    height,
    naturalWidth,
    naturalHeight,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    borderRadius: 0,
    opacity: 1,
    flipX: false,
    flipY: false,
    zIndex,
    createdAt: now,
    updatedAt: now,
  };
}
