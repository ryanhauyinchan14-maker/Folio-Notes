import type { BoundingBox, Page, StrokePoint } from '../types/notes';
import {
  boundsOverlap,
  computeBoundsFromPoints,
  doesEraserHitStroke,
  isPointInPolygon,
  sampleShapePoints,
  segmentToSegmentDistance,
} from './geometry';
import { doesEraserHitFillImage, isPointOnFillImage } from './fillImageUtils';
import { getImageBounds } from './imageRenderer';
import { measureTextboxLayout } from './textLayout';

export interface ScribbleEraseTargets {
  strokeIds: string[];
  textboxIds: string[];
  imageIds: string[];
}

interface Vec2 {
  x: number;
  y: number;
}

/**
 * Downsamples raw pointer input by a minimum spatial step while preserving the
 * first and last points so high-frequency jitter does not inflate reversal counts.
 */
function decimateScribblePoints(points: StrokePoint[], minStep: number): StrokePoint[] {
  if (points.length <= 2) return points;
  const out: StrokePoint[] = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const pt = points[i];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) >= minStep) {
      out.push(pt);
      last = pt;
    }
  }
  const tail = points[points.length - 1];
  if (Math.hypot(tail.x - last.x, tail.y - last.y) > 0.5 || out.length === 1) {
    out.push(tail);
  }
  return out;
}

/**
 * Computes the convex hull of 2D points (monotone chain) for testing whether
 * small interior strokes lie enclosed beneath a scribble's folds.
 */
function computeConvexHull(points: ReadonlyArray<Vec2>): Vec2[] {
  if (points.length < 3) return [];
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Vec2, a: Vec2, b: Vec2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Vec2[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Detects an intentional back-and-forth scribble-to-erase gesture while
 * rejecting linear cursive words (e.g. "minimum"/"wwwwww"), circles, lines,
 * single crosses, and pen taps.
 */
export function isScribbleEraseGesture(
  points: StrokePoint[],
  strokeSize = 4,
): boolean {
  const minStep = Math.max(6, strokeSize * 0.85);
  const decimated = decimateScribblePoints(points, minStep);
  if (decimated.length < 6) return false;

  const bounds = computeBoundsFromPoints(decimated, 0);
  const diag = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  if (diag < 24) return false;

  let totalLength = 0;
  for (let i = 1; i < decimated.length; i++) {
    totalLength += Math.hypot(
      decimated[i].x - decimated[i - 1].x,
      decimated[i].y - decimated[i - 1].y,
    );
  }
  if (totalLength < 140 || totalLength / diag < 3.2) return false;

  const minSweepDist = Math.max(10, diag * 0.12);
  let sweepOrigin = decimated[0];
  let anchorDir: Vec2 | null = null;
  const sweeps: number[] = [];
  let reversals = 0;

  for (let i = 1; i < decimated.length; i++) {
    const prev = decimated[i - 1];
    const curr = decimated[i];
    const segDx = curr.x - prev.x;
    const segDy = curr.y - prev.y;
    const segLen = Math.hypot(segDx, segDy);
    if (segLen < 1e-4) continue;
    const ux = segDx / segLen;
    const uy = segDy / segLen;

    if (!anchorDir) {
      const spanDx = curr.x - sweepOrigin.x;
      const spanDy = curr.y - sweepOrigin.y;
      const spanLen = Math.hypot(spanDx, spanDy);
      if (spanLen >= minSweepDist) {
        anchorDir = { x: spanDx / spanLen, y: spanDy / spanLen };
      }
      continue;
    }

    const dot = ux * anchorDir.x + uy * anchorDir.y;
    if (dot <= -0.4) {
      const sweepSpan = Math.hypot(prev.x - sweepOrigin.x, prev.y - sweepOrigin.y);
      sweeps.push(sweepSpan);
      reversals += 1;
      sweepOrigin = prev;
      anchorDir = { x: ux, y: uy };
    }
  }

  const tail = decimated[decimated.length - 1];
  sweeps.push(Math.hypot(tail.x - sweepOrigin.x, tail.y - sweepOrigin.y));

  if (reversals < 4 || sweeps.length === 0) return false;
  const avgSweepSpan = sweeps.reduce((sum, v) => sum + v, 0) / sweeps.length;
  return avgSweepSpan >= diag * 0.36;
}

function doesScribbleHitRect(
  pts: StrokePoint[],
  scribbleBounds: BoundingBox,
  hitRadius: number,
  rect: BoundingBox,
): boolean {
  if (!boundsOverlap(scribbleBounds, rect)) return false;

  const pad = hitRadius * 0.5;
  const paddedMinX = rect.minX - pad;
  const paddedMinY = rect.minY - pad;
  const paddedMaxX = rect.maxX + pad;
  const paddedMaxY = rect.maxY + pad;

  for (const pt of pts) {
    if (
      pt.x >= paddedMinX &&
      pt.x <= paddedMaxX &&
      pt.y >= paddedMinY &&
      pt.y <= paddedMaxY
    ) {
      return true;
    }
  }

  const edges: [number, number, number, number][] = [
    [rect.minX, rect.minY, rect.maxX, rect.minY],
    [rect.maxX, rect.minY, rect.maxX, rect.maxY],
    [rect.maxX, rect.maxY, rect.minX, rect.maxY],
    [rect.minX, rect.maxY, rect.minX, rect.minY],
  ];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    for (const [ex1, ey1, ex2, ey2] of edges) {
      if (segmentToSegmentDistance(a.x, a.y, b.x, b.y, ex1, ey1, ex2, ey2) <= hitRadius) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Collects IDs of all unlocked strokes, textboxes, and images intersected or
 * enclosed by a scribble-to-erase gesture.
 */
export function findScribbleEraseTargets(
  scribblePoints: StrokePoint[],
  scribbleSize: number,
  page: Page,
): ScribbleEraseTargets {
  const pts = decimateScribblePoints(scribblePoints, 6);
  if (pts.length === 0) {
    return { strokeIds: [], textboxIds: [], imageIds: [] };
  }

  const hitRadius = Math.max(12, scribbleSize * 1.4);
  const scribbleBounds = computeBoundsFromPoints(pts, hitRadius);
  const hull = computeConvexHull(pts);

  const layerById = new Map((page.layers ?? []).map((l) => [l.id, l]));
  const isLayerEditable = (layerId?: string): boolean => {
    if (!layerId || layerById.size === 0) return true;
    const layer = layerById.get(layerId);
    if (!layer) return true;
    return layer.visible && !layer.locked;
  };

  const strokeIds: string[] = [];
  for (const stroke of page.strokes) {
    if (stroke.locked || !isLayerEditable(stroke.layerId)) continue;
    if (!boundsOverlap(scribbleBounds, stroke.bounds)) continue;

    let hit = false;
    if (pts.length === 1) {
      hit = doesEraserHitStroke(pts[0].x, pts[0].y, pts[0].x, pts[0].y, hitRadius, stroke);
    } else {
      for (let i = 1; i < pts.length; i++) {
        if (doesEraserHitStroke(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, hitRadius, stroke)) {
          hit = true;
          break;
        }
      }
    }

    if (!hit && hull.length >= 3) {
      const samplePts = stroke.shape ? sampleShapePoints(stroke.shape) : stroke.points;
      for (const sp of samplePts) {
        if (isPointInPolygon(sp.x, sp.y, hull)) {
          hit = true;
          break;
        }
      }
    }

    if (hit) strokeIds.push(stroke.id);
  }

  const textboxIds: string[] = [];
  for (const tb of page.textboxes ?? []) {
    if (tb.locked) continue;
    const layout = measureTextboxLayout(tb);
    const rect: BoundingBox = {
      minX: tb.x,
      minY: tb.y,
      maxX: tb.x + layout.width,
      maxY: tb.y + layout.height,
    };
    if (doesScribbleHitRect(pts, scribbleBounds, hitRadius, rect)) {
      textboxIds.push(tb.id);
    }
  }

  const imageIds: string[] = [];
  for (const img of page.images ?? []) {
    if (img.locked) continue;
    if (img.isFill && !isLayerEditable(img.layerId)) continue;
    const rect = getImageBounds(img);
    if (!img.isFill) {
      if (doesScribbleHitRect(pts, scribbleBounds, hitRadius, rect)) {
        imageIds.push(img.id);
      }
      continue;
    }

    if (!boundsOverlap(scribbleBounds, rect)) continue;
    let hit = false;
    if (pts.length === 1) {
      hit = doesEraserHitFillImage(pts[0].x, pts[0].y, pts[0].x, pts[0].y, hitRadius, img);
    } else {
      for (let i = 1; i < pts.length; i++) {
        if (doesEraserHitFillImage(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, hitRadius, img)) {
          hit = true;
          break;
        }
      }
    }

    if (!hit && hull.length >= 3) {
      for (let gy = 0; gy <= 4 && !hit; gy++) {
        const py = img.y + (img.height * (gy + 0.5)) / 5;
        for (let gx = 0; gx <= 4; gx++) {
          const px = img.x + (img.width * (gx + 0.5)) / 5;
          if (isPointInPolygon(px, py, hull) && isPointOnFillImage(px, py, img, hitRadius)) {
            hit = true;
            break;
          }
        }
      }
    }

    if (hit) {
      imageIds.push(img.id);
    }
  }

  return { strokeIds, textboxIds, imageIds };
}
