import type { BoundingBox, PageImage } from '../types/notes';
import { getCachedHtmlImage } from './imageRenderer';

export type FillImageSource = HTMLImageElement | HTMLCanvasElement;

export interface FillCanvasOptions {
  createCanvas?: (width: number, height: number) => HTMLCanvasElement;
  sourceImage?: FillImageSource | null;
}

interface CachedFillAlphaMask {
  width: number;
  height: number;
  alpha: Uint8Array;
}

const MAX_MASK_CACHE = 64;
const fillAlphaMaskCache = new Map<string, CachedFillAlphaMask>();

function defaultCreateCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function clearFillAlphaMaskCache(): void {
  fillAlphaMaskCache.clear();
}

function getSourceDimensions(
  source: FillImageSource,
  fallbackW: number,
  fallbackH: number,
): { natW: number; natH: number } {
  if ('naturalWidth' in source) {
    return {
      natW: source.naturalWidth || fallbackW,
      natH: source.naturalHeight || fallbackH,
    };
  }
  return {
    natW: source.width || fallbackW,
    natH: source.height || fallbackH,
  };
}

function getOrBuildAlphaMask(
  img: PageImage,
  opts?: FillCanvasOptions,
): CachedFillAlphaMask | null {
  const cached = fillAlphaMaskCache.get(img.dataUrl);
  if (cached) {
    fillAlphaMaskCache.delete(img.dataUrl);
    fillAlphaMaskCache.set(img.dataUrl, cached);
    return cached;
  }

  const source = opts?.sourceImage ?? getCachedHtmlImage(img.dataUrl);
  if (!source) return null;

  const { natW, natH } = getSourceDimensions(source, img.naturalWidth, img.naturalHeight);
  if (natW <= 0 || natH <= 0) return null;

  const maxSide = 256;
  const ds = Math.min(1, maxSide / Math.max(natW, natH));
  const mw = Math.max(1, Math.round(natW * ds));
  const mh = Math.max(1, Math.round(natH * ds));

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const canvas = makeCanvas(mw, mh);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }

  ctx.clearRect(0, 0, mw, mh);
  ctx.drawImage(source, 0, 0, mw, mh);
  const data = ctx.getImageData(0, 0, mw, mh).data;
  canvas.width = 0;
  canvas.height = 0;

  const alpha = new Uint8Array(mw * mh);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
  }

  const entry: CachedFillAlphaMask = { width: mw, height: mh, alpha };
  while (fillAlphaMaskCache.size >= MAX_MASK_CACHE) {
    const oldestKey = fillAlphaMaskCache.keys().next().value;
    if (oldestKey === undefined) break;
    fillAlphaMaskCache.delete(oldestKey);
  }
  fillAlphaMaskCache.set(img.dataUrl, entry);
  return entry;
}

/**
 * Alpha-aware hit-test against a ColorDrop fill PNG accounting for flip, crop,
 * and a world-space tolerance radius. Falls back to tight bounds if not yet decoded.
 */
export function isPointOnFillImage(
  worldX: number,
  worldY: number,
  img: PageImage,
  toleranceWorld = 2,
  opts?: FillCanvasOptions,
): boolean {
  if (
    worldX < img.x - toleranceWorld ||
    worldX > img.x + img.width + toleranceWorld ||
    worldY < img.y - toleranceWorld ||
    worldY > img.y + img.height + toleranceWorld
  ) {
    return false;
  }

  const mask = getOrBuildAlphaMask(img, opts);
  if (!mask) {
    return (
      worldX >= img.x &&
      worldX <= img.x + img.width &&
      worldY >= img.y &&
      worldY <= img.y + img.height
    );
  }

  let nx = Math.max(0, Math.min(1, (worldX - img.x) / Math.max(1e-3, img.width)));
  let ny = Math.max(0, Math.min(1, (worldY - img.y) / Math.max(1e-3, img.height)));
  if (img.flipX) nx = 1 - nx;
  if (img.flipY) ny = 1 - ny;

  const crop = img.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const u = Math.max(0, Math.min(1, crop.x + nx * crop.width));
  const v = Math.max(0, Math.min(1, crop.y + ny * crop.height));

  const cx = Math.round(u * (mask.width - 1));
  const cy = Math.round(v * (mask.height - 1));
  const rx = Math.max(
    1,
    Math.ceil((toleranceWorld / Math.max(1, img.width)) * crop.width * mask.width),
  );
  const ry = Math.max(
    1,
    Math.ceil((toleranceWorld / Math.max(1, img.height)) * crop.height * mask.height),
  );

  const minX = Math.max(0, cx - rx);
  const maxX = Math.min(mask.width - 1, cx + rx);
  const minY = Math.max(0, cy - ry);
  const maxY = Math.min(mask.height - 1, cy + ry);

  for (let y = minY; y <= maxY; y++) {
    const row = y * mask.width;
    for (let x = minX; x <= maxX; x++) {
      if (mask.alpha[row + x] > 16) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns the topmost visible `isFill` image under `(worldX, worldY)`, sorted top-to-bottom.
 */
export function hitTestFillImage(
  worldX: number,
  worldY: number,
  images: PageImage[],
  toleranceWorld = 2,
  opts?: FillCanvasOptions,
): PageImage | null {
  const fillImgs = images.filter((im) => im.isFill);
  if (fillImgs.length === 0) return null;
  const sorted =
    fillImgs.length > 1 ? [...fillImgs].sort((a, b) => b.zIndex - a.zIndex) : fillImgs;
  for (const img of sorted) {
    if (isPointOnFillImage(worldX, worldY, img, toleranceWorld, opts)) {
      return img;
    }
  }
  return null;
}

/**
 * Proportionally scales a fill image from `originBounds` into `targetBounds`,
 * matching `scaleStroke` so outlines and fills resize in lockstep.
 */
export function scaleFillImage(
  img: PageImage,
  originBounds: BoundingBox,
  targetBounds: BoundingBox,
): PageImage {
  const rawOrigW = originBounds.maxX - originBounds.minX;
  const rawOrigH = originBounds.maxY - originBounds.minY;
  const targetW = Math.max(4, targetBounds.maxX - targetBounds.minX);
  const targetH = Math.max(4, targetBounds.maxY - targetBounds.minY);

  const mapX = (x: number) =>
    rawOrigW < 1
      ? (targetBounds.minX + targetBounds.maxX) / 2
      : targetBounds.minX + ((x - originBounds.minX) / rawOrigW) * targetW;
  const mapY = (y: number) =>
    rawOrigH < 1
      ? (targetBounds.minY + targetBounds.maxY) / 2
      : targetBounds.minY + ((y - originBounds.minY) / rawOrigH) * targetH;

  const x1 = mapX(img.x);
  const y1 = mapY(img.y);
  const x2 = mapX(img.x + img.width);
  const y2 = mapY(img.y + img.height);

  return {
    ...img,
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.max(2, Math.abs(x2 - x1)),
    height: Math.max(2, Math.abs(y2 - y1)),
    updatedAt: Date.now(),
  };
}

/**
 * Mirrors a fill image across `x = cx` or `y = cy` in lockstep with `flipStroke`.
 */
export function flipFillImage(
  img: PageImage,
  axis: 'x' | 'y',
  cx: number,
  cy: number,
): PageImage {
  if (axis === 'x') {
    return {
      ...img,
      x: 2 * cx - (img.x + img.width),
      flipX: !img.flipX,
      updatedAt: Date.now(),
    };
  }
  return {
    ...img,
    y: 2 * cy - (img.y + img.height),
    flipY: !img.flipY,
    updatedAt: Date.now(),
  };
}

/**
 * Rotates a fill image 90 degrees clockwise around `(cx, cy)` to match `rotateStroke`.
 */
export function rotateFillImage90(
  img: PageImage,
  cx: number,
  cy: number,
  opts?: FillCanvasOptions,
): PageImage {
  const nextX = cx - (img.y + img.height - cy);
  const nextY = cy + (img.x - cx);
  const nextWidth = img.height;
  const nextHeight = img.width;

  const source = opts?.sourceImage ?? getCachedHtmlImage(img.dataUrl);
  if (!source) {
    return {
      ...img,
      x: nextX,
      y: nextY,
      width: nextWidth,
      height: nextHeight,
      updatedAt: Date.now(),
    };
  }

  const { natW, natH } = getSourceDimensions(source, img.naturalWidth, img.naturalHeight);
  if (natW <= 0 || natH <= 0) {
    return {
      ...img,
      x: nextX,
      y: nextY,
      width: nextWidth,
      height: nextHeight,
      updatedAt: Date.now(),
    };
  }

  const crop = img.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const sx = Math.max(0, crop.x * natW);
  const sy = Math.max(0, crop.y * natH);
  const sw = Math.max(1, crop.width * natW);
  const sh = Math.max(1, crop.height * natH);
  const cw = Math.max(1, Math.round(sw));
  const ch = Math.max(1, Math.round(sh));
  const outW = ch;
  const outH = cw;

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const canvas = makeCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return {
      ...img,
      x: nextX,
      y: nextY,
      width: nextWidth,
      height: nextHeight,
      updatedAt: Date.now(),
    };
  }

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(Math.PI / 2);
  ctx.scale(img.flipX ? -1 : 1, img.flipY ? -1 : 1);
  ctx.drawImage(source, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;

  return {
    ...img,
    dataUrl,
    x: nextX,
    y: nextY,
    width: nextWidth,
    height: nextHeight,
    naturalWidth: outW,
    naturalHeight: outH,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    flipX: false,
    flipY: false,
    updatedAt: Date.now(),
  };
}

/**
 * Recolors a ColorDrop fill PNG in-place via `source-in` compositing, preserving
 * its exact alpha mask and anti-aliased edge pixels.
 */
export function recolorFillImage(
  img: PageImage,
  colorHex: string,
  opts?: FillCanvasOptions,
): PageImage {
  const now = Date.now();
  const source = opts?.sourceImage ?? getCachedHtmlImage(img.dataUrl);
  if (!source) {
    return { ...img, fillColor: colorHex, updatedAt: now };
  }

  const { natW, natH } = getSourceDimensions(source, img.naturalWidth, img.naturalHeight);
  if (natW <= 0 || natH <= 0) {
    return { ...img, fillColor: colorHex, updatedAt: now };
  }

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const canvas = makeCanvas(natW, natH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return { ...img, fillColor: colorHex, updatedAt: now };
  }

  ctx.clearRect(0, 0, natW, natH);
  ctx.drawImage(source, 0, 0, natW, natH);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, natW, natH);

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;

  return {
    ...img,
    dataUrl,
    fillColor: colorHex,
    updatedAt: now,
  };
}

/**
 * Checks whether an eraser capsule segment `(x1, y1) -> (x2, y2)` hits opaque
 * fill pixels inside `img`.
 */
export function doesEraserHitFillImage(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  eraserRadius: number,
  img: PageImage,
  opts?: FillCanvasOptions,
): boolean {
  const minX = Math.min(x1, x2) - eraserRadius;
  const maxX = Math.max(x1, x2) + eraserRadius;
  const minY = Math.min(y1, y2) - eraserRadius;
  const maxY = Math.max(y1, y2) + eraserRadius;

  if (
    maxX < img.x ||
    minX > img.x + img.width ||
    maxY < img.y ||
    minY > img.y + img.height
  ) {
    return false;
  }

  const segLen = Math.hypot(x2 - x1, y2 - y1);
  const step = Math.max(2, eraserRadius * 0.5);
  const count = Math.max(1, Math.ceil(segLen / step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    if (isPointOnFillImage(px, py, img, eraserRadius, opts)) {
      return true;
    }
  }
  return false;
}

export interface WorkingPrecisionFill {
  img: PageImage;
  canvas: HTMLCanvasElement;
  dirty: boolean;
}

/**
 * Allocates a normalized pixel buffer for live Precision Eraser carving of a fill image.
 */
export function createWorkingPrecisionFill(
  img: PageImage,
  opts?: FillCanvasOptions,
): WorkingPrecisionFill | null {
  const source = opts?.sourceImage ?? getCachedHtmlImage(img.dataUrl);
  if (!source) return null;

  const { natW, natH } = getSourceDimensions(source, img.naturalWidth, img.naturalHeight);
  if (natW <= 0 || natH <= 0) return null;

  const crop = img.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const sx = Math.max(0, crop.x * natW);
  const sy = Math.max(0, crop.y * natH);
  const sw = Math.max(1, crop.width * natW);
  const sh = Math.max(1, crop.height * natH);
  const bufW = Math.max(1, Math.round(sw));
  const bufH = Math.max(1, Math.round(sh));

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const canvas = makeCanvas(bufW, bufH);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }

  ctx.save();
  ctx.translate(bufW / 2, bufH / 2);
  ctx.scale(img.flipX ? -1 : 1, img.flipY ? -1 : 1);
  ctx.drawImage(source, sx, sy, sw, sh, -bufW / 2, -bufH / 2, bufW, bufH);
  ctx.restore();

  return { img, canvas, dirty: false };
}

/**
 * Releases a working precision fill canvas's backing store.
 */
export function releaseWorkingPrecisionFill(working: WorkingPrecisionFill): void {
  working.canvas.width = 0;
  working.canvas.height = 0;
}

/**
 * Carves a transparent capsule along `(x1, y1) -> (x2, y2)` out of a live fill buffer.
 */
export function carvePrecisionFillSegment(
  working: WorkingPrecisionFill,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  eraserRadius: number,
): boolean {
  const { img, canvas } = working;
  if (canvas.width <= 0 || canvas.height <= 0 || eraserRadius <= 0) return false;

  const minX = Math.min(x1, x2) - eraserRadius;
  const maxX = Math.max(x1, x2) + eraserRadius;
  const minY = Math.min(y1, y2) - eraserRadius;
  const maxY = Math.max(y1, y2) + eraserRadius;
  if (
    maxX < img.x ||
    minX > img.x + img.width ||
    maxY < img.y ||
    minY > img.y + img.height
  ) {
    return false;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  const sx = canvas.width / Math.max(1e-3, img.width);
  const sy = canvas.height / Math.max(1e-3, img.height);
  const px1 = (x1 - img.x) * sx;
  const py1 = (y1 - img.y) * sy;
  const px2 = (x2 - img.x) * sx;
  const py2 = (y2 - img.y) * sy;
  const radiusPx = eraserRadius * ((sx + sy) / 2);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (Math.hypot(px2 - px1, py2 - py1) < 1e-3) {
    ctx.beginPath();
    ctx.arc(px1, py1, Math.max(0.5, radiusPx), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(1, radiusPx * 2);
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px2, py2);
    ctx.stroke();
  }
  ctx.restore();

  working.dirty = true;
  return true;
}

/**
 * Tightly crops a carved precision-erase fill buffer into a fresh `PageImage` PNG,
 * or returns `null` when zero opaque pixels remain. Always frees `working.canvas`.
 */
export function finalizeWorkingPrecisionFill(
  working: WorkingPrecisionFill,
  opts?: Pick<FillCanvasOptions, 'createCanvas'>,
): PageImage | null {
  const { img, canvas } = working;
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) {
    releaseWorkingPrecisionFill(working);
    return null;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    releaseWorkingPrecisionFill(working);
    return img;
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(row + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    releaseWorkingPrecisionFill(working);
    return null;
  }

  const cMinX = Math.max(0, minX - 1);
  const cMinY = Math.max(0, minY - 1);
  const cMaxX = Math.min(w - 1, maxX + 1);
  const cMaxY = Math.min(h - 1, maxY + 1);
  const outW = cMaxX - cMinX + 1;
  const outH = cMaxY - cMinY + 1;

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const outCanvas = makeCanvas(outW, outH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    outCanvas.width = 0;
    outCanvas.height = 0;
    releaseWorkingPrecisionFill(working);
    return img;
  }

  outCtx.drawImage(canvas, cMinX, cMinY, outW, outH, 0, 0, outW, outH);
  const dataUrl = outCanvas.toDataURL('image/png');
  outCanvas.width = 0;
  outCanvas.height = 0;
  releaseWorkingPrecisionFill(working);
  fillAlphaMaskCache.delete(img.dataUrl);

  const worldPerPxX = img.width / w;
  const worldPerPxY = img.height / h;
  const nextX = Number((img.x + cMinX * worldPerPxX).toFixed(2));
  const nextY = Number((img.y + cMinY * worldPerPxY).toFixed(2));
  const nextW = Math.max(2, Number((outW * worldPerPxX).toFixed(2)));
  const nextH = Math.max(2, Number((outH * worldPerPxY).toFixed(2)));

  return {
    ...img,
    dataUrl,
    x: nextX,
    y: nextY,
    width: nextW,
    height: nextH,
    naturalWidth: outW,
    naturalHeight: outH,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    flipX: false,
    flipY: false,
    updatedAt: Date.now(),
  };
}
