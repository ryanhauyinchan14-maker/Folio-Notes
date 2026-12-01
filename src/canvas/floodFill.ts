import { clampFillGrow, DEFAULT_FILL_GROW } from '../utils/settings';
import { hexToRgb } from './colorMath';
import { boundsOverlap, sampleShapePoints } from './geometry';
import { drawCommittedStroke, getCachedStrokePath } from './strokeRenderer';
import type { BoundingBox, Stroke } from '../types/notes';

export interface FloodFillResult {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
  enclosingStrokeIds: string[];
}

export interface BoundedFillOptions {
  barrierStrokes?: Stroke[];
  visibleLayerIds?: Set<string> | null;
  fallbackLayerId?: string | null;
  growPx?: number;
  createCanvas?: (width: number, height: number) => HTMLCanvasElement;
}

export interface WhiteboardFillOptions {
  visibleLayerIds?: Set<string> | null;
  fallbackLayerId?: string | null;
  smartDark?: boolean;
  growPx?: number;
  maxWorkDim?: number;
  createCanvas?: (width: number, height: number) => HTMLCanvasElement;
}

const MAX_FILL_WORK_DIM = 2048;
const MAX_FILL_WORK_PIXELS = 3_200_000;
const EDT_INF = 1e12;

function defaultCreateCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function filterVisibleStrokes(
  strokes: Stroke[],
  visibleLayerIds?: Set<string> | null,
  fallbackLayerId?: string | null,
): Stroke[] {
  if (!visibleLayerIds) return strokes;
  return strokes.filter((s) => {
    const effectiveLayerId = s.layerId ?? fallbackLayerId;
    return effectiveLayerId ? visibleLayerIds.has(effectiveLayerId) : true;
  });
}

/**
 * 1D squared Euclidean distance transform in O(n) via Felzenszwalb-Huttenlocher
 * parabolic lower envelope.
 */
function dt1d(
  f: Float64Array,
  n: number,
  v: Int32Array,
  z: Float64Array,
  out: Float64Array,
  outOffset = 0,
  outStride = 1,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;

  for (let q = 1; q < n; q++) {
    let s =
      (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (k > 0 && s <= z[k]) {
      k--;
      s =
        (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) {
      k++;
    }
    const dq = q - v[k];
    out[outOffset + q * outStride] = dq * dq + f[v[k]];
  }
}

/**
 * Exact O(roiW * roiH) 2D squared Euclidean distance transform from all `mask === 1`
 * pixels inside the specified ROI rectangle.
 */
function computeMaskDistSqInRoi(
  mask: Uint8Array,
  workW: number,
  roiX: number,
  roiY: number,
  roiW: number,
  roiH: number,
): Float64Array {
  const maxDim = Math.max(roiW, roiH);
  const v = new Int32Array(maxDim);
  const z = new Float64Array(maxDim + 1);
  const line = new Float64Array(maxDim);
  const colDt = new Float64Array(roiW * roiH);
  const distSq = new Float64Array(roiW * roiH);

  // Vertical pass
  for (let x = 0; x < roiW; x++) {
    const wx = roiX + x;
    for (let y = 0; y < roiH; y++) {
      line[y] = mask[(roiY + y) * workW + wx] ? 0 : EDT_INF;
    }
    dt1d(line, roiH, v, z, colDt, x, roiW);
  }

  // Horizontal pass
  const rowOut = new Float64Array(roiW);
  for (let y = 0; y < roiH; y++) {
    const rowStart = y * roiW;
    for (let x = 0; x < roiW; x++) {
      line[x] = colDt[rowStart + x];
    }
    dt1d(line, roiW, v, z, rowOut);
    distSq.set(rowOut, rowStart);
  }

  return distSq;
}

/**
 * Writes the filled RGBA pixels directly into a tightly cropped ImageData buffer
 * and encodes a transparent PNG, applying smooth anti-aliased Kleki Euclidean Grow
 * when `growPx > 0`.
 */
function renderGrownMaskToCroppedPng(
  mask: Uint8Array,
  workW: number,
  workH: number,
  maskMinX: number,
  maskMinY: number,
  maskMaxX: number,
  maskMaxY: number,
  fillHex: string,
  growPx: number,
  scale: number,
  makeCanvas: (width: number, height: number) => HTMLCanvasElement,
): {
  dataUrl: string;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
} | null {
  const fillRgb = hexToRgb(fillHex);
  const safeGrow = clampFillGrow(growPx);
  const radiusWork = safeGrow > 0 ? safeGrow * Math.max(0.25, scale) : 0;

  let cropX: number;
  let cropY: number;
  let cropW: number;
  let cropH: number;
  let cropCanvas: HTMLCanvasElement;
  let cropCtx: CanvasRenderingContext2D | null;

  if (radiusWork <= 0) {
    cropX = Math.max(0, maskMinX - 1);
    cropY = Math.max(0, maskMinY - 1);
    cropW = Math.min(workW - cropX, maskMaxX - maskMinX + 3);
    cropH = Math.min(workH - cropY, maskMaxY - maskMinY + 3);
    cropCanvas = makeCanvas(cropW, cropH);
    cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) {
      cropCanvas.width = 0;
      cropCanvas.height = 0;
      return null;
    }

    const imgData = cropCtx.createImageData(cropW, cropH);
    const out = imgData.data;
    for (let y = maskMinY; y <= maskMaxY; y++) {
      const ly = y - cropY;
      for (let x = maskMinX; x <= maskMaxX; x++) {
        if (!mask[y * workW + x]) continue;
        const o4 = (ly * cropW + (x - cropX)) * 4;
        out[o4] = fillRgb.r;
        out[o4 + 1] = fillRgb.g;
        out[o4 + 2] = fillRgb.b;
        out[o4 + 3] = 255;
      }
    }
    cropCtx.putImageData(imgData, 0, 0);
  } else {
    const pad = Math.ceil(radiusWork) + 2;
    const roiX = Math.max(0, maskMinX - pad);
    const roiY = Math.max(0, maskMinY - pad);
    const roiMaxX = Math.min(workW - 1, maskMaxX + pad);
    const roiMaxY = Math.min(workH - 1, maskMaxY + pad);
    const roiW = roiMaxX - roiX + 1;
    const roiH = roiMaxY - roiY + 1;

    const distSq = computeMaskDistSqInRoi(mask, workW, roiX, roiY, roiW, roiH);
    const fullCutoffSq =
      radiusWork > 0.5 ? (radiusWork - 0.5) * (radiusWork - 0.5) : -1;
    const outerCutoff = radiusWork + 0.5;
    const outerCutoffSq = outerCutoff * outerCutoff;

    let outMinX = workW;
    let outMinY = workH;
    let outMaxX = -1;
    let outMaxY = -1;
    const alphaBuf = new Uint8ClampedArray(roiW * roiH);

    for (let ry = 0; ry < roiH; ry++) {
      const wy = roiY + ry;
      const rowOff = ry * roiW;
      for (let rx = 0; rx < roiW; rx++) {
        const d2 = distSq[rowOff + rx];
        if (d2 >= outerCutoffSq) continue;

        let alpha: number;
        if (d2 <= fullCutoffSq || d2 === 0) {
          alpha = 255;
        } else {
          const d = Math.sqrt(d2);
          alpha = Math.max(0, Math.min(255, Math.round(255 * (outerCutoff - d))));
        }
        if (alpha <= 0) continue;

        alphaBuf[rowOff + rx] = alpha;
        const wx = roiX + rx;
        if (wx < outMinX) outMinX = wx;
        if (wx > outMaxX) outMaxX = wx;
        if (wy < outMinY) outMinY = wy;
        if (wy > outMaxY) outMaxY = wy;
      }
    }

    if (outMaxX < outMinX || outMaxY < outMinY) {
      return null;
    }

    cropX = Math.max(0, outMinX - 1);
    cropY = Math.max(0, outMinY - 1);
    cropW = Math.min(workW - cropX, outMaxX - outMinX + 3);
    cropH = Math.min(workH - cropY, outMaxY - outMinY + 3);

    cropCanvas = makeCanvas(cropW, cropH);
    cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) {
      cropCanvas.width = 0;
      cropCanvas.height = 0;
      return null;
    }

    const imgData = cropCtx.createImageData(cropW, cropH);
    const out = imgData.data;
    for (let wy = outMinY; wy <= outMaxY; wy++) {
      const ry = wy - roiY;
      const ly = wy - cropY;
      for (let wx = outMinX; wx <= outMaxX; wx++) {
        const alpha = alphaBuf[ry * roiW + (wx - roiX)];
        if (alpha === 0) continue;
        const o4 = (ly * cropW + (wx - cropX)) * 4;
        out[o4] = fillRgb.r;
        out[o4 + 1] = fillRgb.g;
        out[o4 + 2] = fillRgb.b;
        out[o4 + 3] = alpha;
      }
    }
    cropCtx.putImageData(imgData, 0, 0);
  }

  const dataUrl = cropCanvas.toDataURL('image/png');
  cropCanvas.width = 0;
  cropCanvas.height = 0;
  return { dataUrl, cropX, cropY, cropW, cropH };
}

/**
 * Rasterizes a stroke as a watertight flood-fill barrier using exact opaque vector
 * outlines without bloating normal strokes, while reinforcing ultra-thin or tapered lines.
 */
function drawStrokeBarrier(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  scale: number,
): void {
  drawCommittedStroke(ctx, stroke, false, false, 1);

  const safeScale = Math.max(0.05, scale);
  const workStrokeWidth = stroke.size * safeScale;
  const needsThinReinforce = workStrokeWidth < 2.2;

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.shape) {
    ctx.lineWidth = Math.max(stroke.size, 2.2 / safeScale);
    ctx.beginPath();
    if (stroke.shape.kind === 'line') {
      ctx.moveTo(stroke.shape.x1, stroke.shape.y1);
      ctx.lineTo(stroke.shape.x2, stroke.shape.y2);
    } else if (stroke.shape.kind === 'rect') {
      ctx.rect(stroke.shape.x, stroke.shape.y, stroke.shape.width, stroke.shape.height);
    } else {
      ctx.arc(stroke.shape.cx, stroke.shape.cy, stroke.shape.r, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.points.length === 1) {
    const pt = stroke.points[0];
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(stroke.size * 0.5, 1.1 / safeScale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (stroke.points.length >= 2) {
    const outlinePath = getCachedStrokePath(stroke);
    ctx.fill(outlinePath);
    // Seal tapered tips (perfect-freehand applies endpoint taper regardless of simulatePressure)
    // and reinforce ultra-thin <2.2 work-px strokes without bloating thick outlines.
    ctx.lineWidth = needsThinReinforce
      ? Math.max(1.2 / safeScale, 2.6 / safeScale - stroke.size)
      : 1.0 / safeScale;
    ctx.stroke(outlinePath);
  }
  ctx.restore();
}

/**
 * Finds IDs of strokes that directly border/enclose `filledMask` by probing
 * a stroke-thickness neighborhood around densely sampled points along each stroke.
 */
function findEnclosingStrokeIds(
  candidateStrokes: Stroke[],
  filledMask: Uint8Array,
  workW: number,
  workH: number,
  worldMaskBounds: BoundingBox,
  worldToWorkX: (wx: number) => number,
  worldToWorkY: (wy: number) => number,
  scale: number,
): string[] {
  if (candidateStrokes.length === 0 || workW <= 0 || workH <= 0) return [];

  const safeScale = Math.max(0.05, scale);
  const worldStep = Math.max(1.5, Math.min(4, 2 / safeScale));
  const enclosingIds: string[] = [];

  const touchesMaskAtPoint = (wxWorld: number, wyWorld: number, radiusWork: number): boolean => {
    const cx = Math.round(worldToWorkX(wxWorld));
    const cy = Math.round(worldToWorkY(wyWorld));
    const step = Math.max(1, Math.floor(radiusWork / 3));
    const offsets = new Set<number>([-radiusWork, 0, radiusWork]);
    for (let d = -radiusWork; d <= radiusWork; d += step) {
      offsets.add(d);
    }

    for (const dy of offsets) {
      const qy = Math.max(0, Math.min(workH - 1, cy + dy));
      const rowOffset = qy * workW;
      for (const dx of offsets) {
        const qx = Math.max(0, Math.min(workW - 1, cx + dx));
        if (filledMask[rowOffset + qx] === 1) {
          return true;
        }
      }
    }
    return false;
  };

  for (const stroke of candidateStrokes) {
    const padWorld = Math.max(4, stroke.size * 0.75 + 3);
    const expandedMaskBounds: BoundingBox = {
      minX: worldMaskBounds.minX - padWorld,
      minY: worldMaskBounds.minY - padWorld,
      maxX: worldMaskBounds.maxX + padWorld,
      maxY: worldMaskBounds.maxY + padWorld,
    };
    if (!boundsOverlap(expandedMaskBounds, stroke.bounds)) {
      continue;
    }

    const pts = stroke.shape ? sampleShapePoints(stroke.shape) : stroke.points;
    if (pts.length === 0) continue;

    const r = Math.max(2, Math.ceil((stroke.size * 0.55 + 2.5) * safeScale));
    let hit = false;

    if (pts.length === 1) {
      hit = touchesMaskAtPoint(pts[0].x, pts[0].y, r);
    } else {
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const steps = Math.max(1, Math.ceil(segLen / worldStep));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const sx = p0.x + (p1.x - p0.x) * t;
          const sy = p0.y + (p1.y - p0.y) * t;
          if (touchesMaskAtPoint(sx, sy, r)) {
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
    }

    if (hit) {
      enclosingIds.push(stroke.id);
    }
  }

  return enclosingIds;
}

export function computeFloodFillRegion(
  sourceCanvas: HTMLCanvasElement,
  seedNormX: number,
  seedNormY: number,
  fillHex: string,
  pageWidth: number,
  pageHeight: number,
  tolerance = 36,
  opts?: BoundedFillOptions,
): FloodFillResult | null {
  if (sourceCanvas.width <= 0 || sourceCanvas.height <= 0) return null;
  if (seedNormX < 0 || seedNormX > 1 || seedNormY < 0 || seedNormY > 1) return null;

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const maxDim = Math.max(sourceCanvas.width, sourceCanvas.height);
  const pixelDownscale = Math.sqrt(
    MAX_FILL_WORK_PIXELS / Math.max(1, sourceCanvas.width * sourceCanvas.height),
  );
  const downscale = Math.min(
    1,
    maxDim > MAX_FILL_WORK_DIM ? MAX_FILL_WORK_DIM / maxDim : 1,
    pixelDownscale,
  );
  const workW = Math.max(1, Math.round(sourceCanvas.width * downscale));
  const workH = Math.max(1, Math.round(sourceCanvas.height * downscale));

  const workCanvas = makeCanvas(workW, workH);
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    workCanvas.width = 0;
    workCanvas.height = 0;
    return null;
  }

  workCtx.drawImage(sourceCanvas, 0, 0, workW, workH);
  const srcData = workCtx.getImageData(0, 0, workW, workH).data;
  workCanvas.width = 0;
  workCanvas.height = 0;

  let barrierData: Uint8ClampedArray | null = null;
  let visibleBarriers: Stroke[] = [];
  const rawBarriers = opts?.barrierStrokes;
  if (rawBarriers && rawBarriers.length > 0 && pageWidth > 0 && pageHeight > 0) {
    visibleBarriers = filterVisibleStrokes(
      rawBarriers,
      opts?.visibleLayerIds,
      opts?.fallbackLayerId,
    );
    if (visibleBarriers.length > 0) {
      const barrierCanvas = makeCanvas(workW, workH);
      const barrierCtx = barrierCanvas.getContext('2d', { willReadFrequently: true });
      if (barrierCtx) {
        const scaleX = workW / pageWidth;
        const scaleY = workH / pageHeight;
        barrierCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
        const barrierScale = Math.min(scaleX, scaleY);
        for (const stroke of visibleBarriers) {
          drawStrokeBarrier(barrierCtx, stroke, barrierScale);
        }
        barrierData = barrierCtx.getImageData(0, 0, workW, workH).data;
      }
      barrierCanvas.width = 0;
      barrierCanvas.height = 0;
    }
  }

  const seedX = Math.max(0, Math.min(workW - 1, Math.floor(seedNormX * workW)));
  const seedY = Math.max(0, Math.min(workH - 1, Math.floor(seedNormY * workH)));
  const seedIdx = (seedY * workW + seedX) * 4;
  const targetR = srcData[seedIdx];
  const targetG = srcData[seedIdx + 1];
  const targetB = srcData[seedIdx + 2];
  const targetA = srcData[seedIdx + 3];

  const fillRgb = hexToRgb(fillHex);
  const alreadyFilledDist =
    Math.abs(targetR - fillRgb.r) +
    Math.abs(targetG - fillRgb.g) +
    Math.abs(targetB - fillRgb.b);
  if (targetA > 240 && alreadyFilledDist <= 12) {
    return null;
  }

  const visited = new Uint8Array(workW * workH);

  const matchesTarget = (pixelIdx: number): boolean => {
    if (barrierData && barrierData[pixelIdx * 4 + 3] >= 128) {
      return false;
    }
    const i4 = pixelIdx * 4;
    return (
      Math.abs(srcData[i4] - targetR) <= tolerance &&
      Math.abs(srcData[i4 + 1] - targetG) <= tolerance &&
      Math.abs(srcData[i4 + 2] - targetB) <= tolerance &&
      Math.abs(srcData[i4 + 3] - targetA) <= tolerance
    );
  };

  if (!matchesTarget(seedY * workW + seedX)) return null;

  let minX = workW;
  let minY = workH;
  let maxX = -1;
  let maxY = -1;
  let filledCount = 0;

  const stack: number[] = [seedX, seedY];
  while (stack.length > 0) {
    const y = stack.pop()!;
    const startX = stack.pop()!;

    let lx = startX;
    while (lx >= 0 && !visited[y * workW + lx] && matchesTarget(y * workW + lx)) {
      lx--;
    }
    lx++;

    let rx = startX;
    while (rx < workW && !visited[y * workW + rx] && matchesTarget(y * workW + rx)) {
      rx++;
    }
    rx--;

    if (lx > rx) continue;

    if (lx < minX) minX = lx;
    if (rx > maxX) maxX = rx;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    let aboveAdded = false;
    let belowAdded = false;

    for (let x = lx; x <= rx; x++) {
      const pIdx = y * workW + x;
      visited[pIdx] = 1;
      filledCount++;

      if (y > 0) {
        const upIdx = (y - 1) * workW + x;
        const upMatch = !visited[upIdx] && matchesTarget(upIdx);
        if (upMatch && !aboveAdded) {
          stack.push(x, y - 1);
          aboveAdded = true;
        } else if (!upMatch) {
          aboveAdded = false;
        }
      }

      if (y < workH - 1) {
        const downIdx = (y + 1) * workW + x;
        const downMatch = !visited[downIdx] && matchesTarget(downIdx);
        if (downMatch && !belowAdded) {
          stack.push(x, y + 1);
          belowAdded = true;
        } else if (!downMatch) {
          belowAdded = false;
        }
      }
    }
  }

  if (filledCount === 0 || maxX < minX || maxY < minY) {
    return null;
  }

  const growPx = clampFillGrow(opts?.growPx ?? DEFAULT_FILL_GROW);
  const workScale = Math.min(workW / Math.max(1, pageWidth), workH / Math.max(1, pageHeight));
  const encoded = renderGrownMaskToCroppedPng(
    visited,
    workW,
    workH,
    minX,
    minY,
    maxX,
    maxY,
    fillHex,
    growPx,
    workScale,
    makeCanvas,
  );
  if (!encoded) return null;

  const touchesPageEdge =
    minX <= 0 || maxX >= workW - 1 || minY <= 0 || maxY >= workH - 1;
  const worldMaskBounds: BoundingBox = {
    minX: (minX / workW) * pageWidth,
    minY: (minY / workH) * pageHeight,
    maxX: ((maxX + 1) / workW) * pageWidth,
    maxY: ((maxY + 1) / workH) * pageHeight,
  };
  const enclosingStrokeIds =
    !touchesPageEdge && visibleBarriers.length > 0
      ? findEnclosingStrokeIds(
          visibleBarriers,
          visited,
          workW,
          workH,
          worldMaskBounds,
          (wx) => (wx / pageWidth) * workW,
          (wy) => (wy / pageHeight) * workH,
          workScale,
        )
      : [];

  return {
    dataUrl: encoded.dataUrl,
    x: Number(((encoded.cropX / workW) * pageWidth).toFixed(2)),
    y: Number(((encoded.cropY / workH) * pageHeight).toFixed(2)),
    width: Math.max(2, Number(((encoded.cropW / workW) * pageWidth).toFixed(2))),
    height: Math.max(2, Number(((encoded.cropH / workH) * pageHeight).toFixed(2))),
    naturalWidth: encoded.cropW,
    naturalHeight: encoded.cropH,
    enclosingStrokeIds,
  };
}

/**
 * Flood-fills an enclosed ink region on an infinite whiteboard by rasterizing
 * only the connected cluster of visible strokes surrounding `(seedWorldX, seedWorldY)`
 * inside a transparent sentinel-bordered offscreen canvas. Returns `null` if the
 * tap is outside a shape, on an ink line, or leaks to the canvas boundary (open/unenclosed).
 */
export function computeWhiteboardEnclosedFill(
  strokes: Stroke[],
  seedWorldX: number,
  seedWorldY: number,
  fillHex: string,
  opts?: WhiteboardFillOptions,
): FloodFillResult | null {
  const visibleLayerIds = opts?.visibleLayerIds ?? null;
  const fallbackLayerId = opts?.fallbackLayerId ?? null;
  const visibleStrokes = filterVisibleStrokes(strokes, visibleLayerIds, fallbackLayerId);

  if (visibleStrokes.length === 0) return null;

  let hasLeft = false;
  let hasRight = false;
  let hasTop = false;
  let hasBottom = false;
  let nearestLeftIdx = -1;
  let nearestLeftDist = Infinity;
  let nearestRightIdx = -1;
  let nearestRightDist = Infinity;
  let nearestTopIdx = -1;
  let nearestTopDist = Infinity;
  let nearestBottomIdx = -1;
  let nearestBottomDist = Infinity;

  const seedIndices = new Set<number>();

  for (let i = 0; i < visibleStrokes.length; i++) {
    const s = visibleStrokes[i];
    const pad = Math.max(4, s.size * 0.6);
    const minX = s.bounds.minX - pad;
    const minY = s.bounds.minY - pad;
    const maxX = s.bounds.maxX + pad;
    const maxY = s.bounds.maxY + pad;

    if (
      seedWorldX >= minX &&
      seedWorldX <= maxX &&
      seedWorldY >= minY &&
      seedWorldY <= maxY
    ) {
      seedIndices.add(i);
    }

    if (seedWorldY >= minY && seedWorldY <= maxY) {
      if (minX <= seedWorldX) {
        hasLeft = true;
        const d = Math.max(0, seedWorldX - maxX);
        if (d < nearestLeftDist) {
          nearestLeftDist = d;
          nearestLeftIdx = i;
        }
      }
      if (maxX >= seedWorldX) {
        hasRight = true;
        const d = Math.max(0, minX - seedWorldX);
        if (d < nearestRightDist) {
          nearestRightDist = d;
          nearestRightIdx = i;
        }
      }
    }

    if (seedWorldX >= minX && seedWorldX <= maxX) {
      if (minY <= seedWorldY) {
        hasTop = true;
        const d = Math.max(0, seedWorldY - maxY);
        if (d < nearestTopDist) {
          nearestTopDist = d;
          nearestTopIdx = i;
        }
      }
      if (maxY >= seedWorldY) {
        hasBottom = true;
        const d = Math.max(0, minY - seedWorldY);
        if (d < nearestBottomDist) {
          nearestBottomDist = d;
          nearestBottomIdx = i;
        }
      }
    }
  }

  if (!hasLeft || !hasRight || !hasTop || !hasBottom) {
    return null;
  }

  if (nearestLeftIdx >= 0) seedIndices.add(nearestLeftIdx);
  if (nearestRightIdx >= 0) seedIndices.add(nearestRightIdx);
  if (nearestTopIdx >= 0) seedIndices.add(nearestTopIdx);
  if (nearestBottomIdx >= 0) seedIndices.add(nearestBottomIdx);

  // BFS-expand connected component so distant drawings don't waste raster resolution
  const clusterIndices = new Set<number>(seedIndices);
  const queue = Array.from(seedIndices);
  while (queue.length > 0) {
    const idx = queue.pop()!;
    const s = visibleStrokes[idx];
    const expanded: BoundingBox = {
      minX: s.bounds.minX - 10,
      minY: s.bounds.minY - 10,
      maxX: s.bounds.maxX + 10,
      maxY: s.bounds.maxY + 10,
    };
    for (let j = 0; j < visibleStrokes.length; j++) {
      if (clusterIndices.has(j)) continue;
      if (boundsOverlap(expanded, visibleStrokes[j].bounds)) {
        clusterIndices.add(j);
        queue.push(j);
      }
    }
  }

  let cMinX = Infinity;
  let cMinY = Infinity;
  let cMaxX = -Infinity;
  let cMaxY = -Infinity;
  let maxStrokeSize = 4;
  for (const idx of clusterIndices) {
    const s = visibleStrokes[idx];
    if (s.bounds.minX < cMinX) cMinX = s.bounds.minX;
    if (s.bounds.minY < cMinY) cMinY = s.bounds.minY;
    if (s.bounds.maxX > cMaxX) cMaxX = s.bounds.maxX;
    if (s.bounds.maxY > cMaxY) cMaxY = s.bounds.maxY;
    if (s.size > maxStrokeSize) maxStrokeSize = s.size;
  }

  const growPx = clampFillGrow(opts?.growPx ?? DEFAULT_FILL_GROW);
  const margin = Math.max(16, maxStrokeSize + Math.ceil(growPx) + 4);
  const clusterBounds: BoundingBox = {
    minX: cMinX - margin,
    minY: cMinY - margin,
    maxX: cMaxX + margin,
    maxY: cMaxY + margin,
  };

  // Include interior island strokes overlapping clusterBounds so holes stay preserved
  const renderStrokes = visibleStrokes.filter(
    (s, idx) => clusterIndices.has(idx) || boundsOverlap(clusterBounds, s.bounds),
  );

  const worldX = clusterBounds.minX;
  const worldY = clusterBounds.minY;
  const worldW = Math.max(1, clusterBounds.maxX - clusterBounds.minX);
  const worldH = Math.max(1, clusterBounds.maxY - clusterBounds.minY);

  const borderPx = 3;
  const maxInnerDim = Math.max(32, (opts?.maxWorkDim ?? MAX_FILL_WORK_DIM) - borderPx * 2);
  const pixelScaleCap = Math.sqrt(MAX_FILL_WORK_PIXELS / Math.max(1, worldW * worldH));
  const scale = Math.max(
    0.05,
    Math.min(4, maxInnerDim / Math.max(worldW, worldH), pixelScaleCap),
  );
  const innerW = Math.max(1, Math.ceil(worldW * scale));
  const innerH = Math.max(1, Math.ceil(worldH * scale));
  const workW = innerW + borderPx * 2;
  const workH = innerH + borderPx * 2;

  const makeCanvas = opts?.createCanvas ?? defaultCreateCanvas;
  const workCanvas = makeCanvas(workW, workH);
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    workCanvas.width = 0;
    workCanvas.height = 0;
    return null;
  }

  workCtx.setTransform(scale, 0, 0, scale, borderPx - worldX * scale, borderPx - worldY * scale);
  for (const stroke of renderStrokes) {
    drawStrokeBarrier(workCtx, stroke, scale);
  }

  const srcData = workCtx.getImageData(0, 0, workW, workH).data;
  workCanvas.width = 0;
  workCanvas.height = 0;

  const seedX = Math.floor((seedWorldX - worldX) * scale + borderPx);
  const seedY = Math.floor((seedWorldY - worldY) * scale + borderPx);
  if (seedX <= 0 || seedX >= workW - 1 || seedY <= 0 || seedY >= workH - 1) {
    return null;
  }

  const alphaThreshold = 128;
  const isTransparentFillable = (pixelIdx: number): boolean =>
    srcData[pixelIdx * 4 + 3] < alphaThreshold;

  if (!isTransparentFillable(seedY * workW + seedX)) {
    return null;
  }

  const filledMask = new Uint8Array(workW * workH);
  let minX = workW;
  let minY = workH;
  let maxX = -1;
  let maxY = -1;
  let filledCount = 0;

  const stack: number[] = [seedX, seedY];
  while (stack.length > 0) {
    const y = stack.pop()!;
    const startX = stack.pop()!;

    let lx = startX;
    while (lx >= 0 && !filledMask[y * workW + lx] && isTransparentFillable(y * workW + lx)) {
      lx--;
    }
    lx++;

    let rx = startX;
    while (rx < workW && !filledMask[y * workW + rx] && isTransparentFillable(y * workW + rx)) {
      rx++;
    }
    rx--;

    if (lx > rx) continue;

    // Escaped to outer sentinel border -> region is open/unenclosed
    if (lx <= 0 || rx >= workW - 1 || y <= 0 || y >= workH - 1) {
      return null;
    }

    if (lx < minX) minX = lx;
    if (rx > maxX) maxX = rx;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    let aboveAdded = false;
    let belowAdded = false;

    for (let x = lx; x <= rx; x++) {
      const pIdx = y * workW + x;
      filledMask[pIdx] = 1;
      filledCount++;

      const upIdx = (y - 1) * workW + x;
      const upMatch = !filledMask[upIdx] && isTransparentFillable(upIdx);
      if (upMatch && !aboveAdded) {
        stack.push(x, y - 1);
        aboveAdded = true;
      } else if (!upMatch) {
        aboveAdded = false;
      }

      const downIdx = (y + 1) * workW + x;
      const downMatch = !filledMask[downIdx] && isTransparentFillable(downIdx);
      if (downMatch && !belowAdded) {
        stack.push(x, y + 1);
        belowAdded = true;
      } else if (!downMatch) {
        belowAdded = false;
      }
    }
  }

  if (filledCount === 0 || maxX < minX || maxY < minY) {
    return null;
  }

  const encoded = renderGrownMaskToCroppedPng(
    filledMask,
    workW,
    workH,
    minX,
    minY,
    maxX,
    maxY,
    fillHex,
    growPx,
    scale,
    makeCanvas,
  );
  if (!encoded) return null;

  const worldMaskBounds: BoundingBox = {
    minX: worldX + (minX - borderPx) / scale,
    minY: worldY + (minY - borderPx) / scale,
    maxX: worldX + (maxX + 1 - borderPx) / scale,
    maxY: worldY + (maxY + 1 - borderPx) / scale,
  };
  const enclosingStrokeIds = findEnclosingStrokeIds(
    renderStrokes,
    filledMask,
    workW,
    workH,
    worldMaskBounds,
    (wx) => (wx - worldX) * scale + borderPx,
    (wy) => (wy - worldY) * scale + borderPx,
    scale,
  );

  return {
    dataUrl: encoded.dataUrl,
    x: Number((worldX + (encoded.cropX - borderPx) / scale).toFixed(2)),
    y: Number((worldY + (encoded.cropY - borderPx) / scale).toFixed(2)),
    width: Math.max(2, Number((encoded.cropW / scale).toFixed(2))),
    height: Math.max(2, Number((encoded.cropH / scale).toFixed(2))),
    naturalWidth: encoded.cropW,
    naturalHeight: encoded.cropH,
    enclosingStrokeIds,
  };
}
