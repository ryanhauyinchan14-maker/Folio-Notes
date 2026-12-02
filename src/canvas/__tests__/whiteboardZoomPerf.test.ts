import { describe, expect, it, vi } from 'vitest';
import { Path2D as NapiPath2D } from '@napi-rs/canvas';
import { computeBoundsFromPoints } from '../geometry';
import { renderWhiteboardBackground } from '../paperRenderer';
import { drawCommittedStroke } from '../strokeRenderer';
import {
  clampWhiteboardZoom,
  createOriginCamera,
  DEFAULT_WHITEBOARD_PAPER,
  screenToWorld,
  stepCanvasZoom,
  WHITEBOARD_MAX_ZOOM,
  WHITEBOARD_MIN_ZOOM,
  zoomCameraAtPoint,
} from '../whiteboard';
import type { Stroke, StrokePoint } from '../../types/notes';

if (typeof globalThis.Path2D === 'undefined') {
  (globalThis as unknown as { Path2D: unknown }).Path2D = NapiPath2D;
}

function makeMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt' as CanvasLineCap,
    lineJoin: 'miter' as CanvasLineJoin,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
    shadowColor: '',
    shadowBlur: 0,
  };
}

describe('Infinite Whiteboard Deep Zoom-Out & Anti-Lag Performance', () => {
  it('1. Supports zooming down to 1% (0.01) with smooth proportional stepping & exact cursor pivot', () => {
    expect(WHITEBOARD_MIN_ZOOM).toBe(0.01);
    expect(clampWhiteboardZoom(0.002)).toBe(0.01);
    expect(clampWhiteboardZoom(0.01)).toBe(0.01);
    expect(clampWhiteboardZoom(10)).toBe(WHITEBOARD_MAX_ZOOM);

    // Smooth step down from 100% to 1% without getting stuck
    let z = 1;
    for (let i = 0; i < 40 && z > WHITEBOARD_MIN_ZOOM; i++) {
      const next = stepCanvasZoom(z, -1, WHITEBOARD_MIN_ZOOM, WHITEBOARD_MAX_ZOOM);
      expect(next).toBeLessThan(z);
      z = next;
    }
    expect(z).toBe(0.01);

    // Smooth step back up from 1%
    const up1 = stepCanvasZoom(0.01, 1, WHITEBOARD_MIN_ZOOM, WHITEBOARD_MAX_ZOOM);
    expect(up1).toBeGreaterThan(0.01);
    expect(up1).toBeLessThan(0.05);

    // Cursor pivot remains anchored at 1% zoom
    const cam = createOriginCamera(1200, 800, 1);
    const pivotX = 420;
    const pivotY = 260;
    const worldBefore = screenToWorld(pivotX, pivotY, cam);
    const zoomedOut = zoomCameraAtPoint(cam, 0.01, pivotX, pivotY);
    expect(zoomedOut.zoom).toBe(0.01);
    const worldAfter = screenToWorld(pivotX, pivotY, zoomedOut);
    expect(Math.abs(worldAfter.x - worldBefore.x)).toBeLessThan(1e-2);
    expect(Math.abs(worldAfter.y - worldBefore.y)).toBeLessThan(1e-2);
  });

  it('2. Bounds background dot/grid primitives tightly at 1%, 2%, and 5% zoom on a 1920x1080 viewport', () => {
    for (const zoom of [0.01, 0.02, 0.05]) {
      const ctx = makeMockCtx();
      const visibleWorld = {
        minX: -960 / zoom,
        minY: -540 / zoom,
        maxX: 960 / zoom,
        maxY: 540 / zoom,
      };

      renderWhiteboardBackground(
        ctx as unknown as CanvasRenderingContext2D,
        { ...DEFAULT_WHITEBOARD_PAPER, pattern: 'dotted', spacing: 32 },
        visibleWorld,
        zoom,
      );

      // Uses fast batched rects instead of thousands of Bezier arc calls at low zoom
      expect(ctx.arc).not.toHaveBeenCalled();
      expect(ctx.rect.mock.calls.length).toBeGreaterThan(50);
      expect(ctx.rect.mock.calls.length).toBeLessThan(4000);

      const gridCtx = makeMockCtx();
      renderWhiteboardBackground(
        gridCtx as unknown as CanvasRenderingContext2D,
        { ...DEFAULT_WHITEBOARD_PAPER, pattern: 'grid', spacing: 32 },
        visibleWorld,
        zoom,
      );
      expect(gridCtx.lineTo.mock.calls.length).toBeLessThan(400);
    }
  });

  it('3. Applies stroke Level-of-Detail (LOD) culling, fillRect proxy, and strided polyline at deep zoom', () => {
    // Sub-pixel stroke at 1% zoom -> skipped before ctx.save()
    const tinyPts: StrokePoint[] = [
      { x: 0, y: 0, pressure: 0.5 },
      { x: 10, y: 10, pressure: 0.5 },
    ];
    const subPixelStroke: Stroke = {
      id: 'subpx',
      tool: 'pen',
      color: '#072D59',
      size: 2,
      opacity: 1,
      simulatePressure: false,
      points: tinyPts,
      bounds: computeBoundsFromPoints(tinyPts, 1),
      createdAt: 1,
    };
    const subCtx = makeMockCtx();
    drawCommittedStroke(subCtx as unknown as CanvasRenderingContext2D, subPixelStroke, true, false, 0.01);
    expect(subCtx.save).not.toHaveBeenCalled();

    // Small stroke (~4px on screen at 2% zoom) -> draws fast fillRect instead of Path2D tessellation
    const smallPts: StrokePoint[] = [
      { x: 0, y: 0, pressure: 0.5 },
      { x: 180, y: 120, pressure: 0.5 },
    ];
    const smallStroke: Stroke = {
      id: 'small',
      tool: 'pen',
      color: '#072D59',
      size: 4,
      opacity: 1,
      simulatePressure: false,
      points: smallPts,
      bounds: computeBoundsFromPoints(smallPts, 2),
      brushId: 'watercolor',
      createdAt: 1,
    };
    const smallCtx = makeMockCtx();
    drawCommittedStroke(smallCtx as unknown as CanvasRenderingContext2D, smallStroke, true, false, 0.02);
    expect(smallCtx.fillRect).toHaveBeenCalledTimes(1);
    expect(smallCtx.fill).not.toHaveBeenCalled();
    expect(smallCtx.shadowBlur).toBe(0);

    // Long dense stroke at 2% zoom -> draws strided polyline (< 20 lineTo segments instead of 200+)
    const longPts: StrokePoint[] = [];
    for (let i = 0; i < 200; i++) {
      longPts.push({ x: i * 15, y: Math.sin(i * 0.2) * 300, pressure: 0.5 });
    }
    const longStroke: Stroke = {
      id: 'long',
      tool: 'pen',
      color: '#072D59',
      size: 4,
      opacity: 1,
      simulatePressure: true,
      points: longPts,
      bounds: computeBoundsFromPoints(longPts, 2),
      createdAt: 1,
    };
    const longCtx = makeMockCtx();
    drawCommittedStroke(longCtx as unknown as CanvasRenderingContext2D, longStroke, true, false, 0.02);
    expect(longCtx.stroke).toHaveBeenCalledTimes(1);
    expect(longCtx.fill).not.toHaveBeenCalled();
    expect(longCtx.lineTo.mock.calls.length).toBeLessThanOrEqual(20);
  });

  it('4. Keeps normal handwritten letters & decimal dots crisp at 18%-30% zoom without square fillRect proxies', () => {
    const letterPts: StrokePoint[] = [
      { x: 100, y: 100, pressure: 0.5 },
      { x: 112, y: 114, pressure: 0.5 },
      { x: 125, y: 128, pressure: 0.5 },
    ];
    const letterStroke: Stroke = {
      id: 'letter-x',
      tool: 'pen',
      color: '#072D59',
      size: 3,
      opacity: 1,
      simulatePressure: false,
      points: letterPts,
      bounds: computeBoundsFromPoints(letterPts, 1.5),
      createdAt: 1,
    };

    const dotPts: StrokePoint[] = [
      { x: 140, y: 120, pressure: 0.5 },
      { x: 143, y: 123, pressure: 0.5 },
    ];
    const dotStroke: Stroke = {
      id: 'decimal-dot',
      tool: 'pen',
      color: '#072D59',
      size: 3,
      opacity: 1,
      simulatePressure: false,
      points: dotPts,
      bounds: computeBoundsFromPoints(dotPts, 1.5),
      createdAt: 1,
    };

    for (const zoom of [0.30, 0.18]) {
      const letterCtx = makeMockCtx();
      drawCommittedStroke(letterCtx as unknown as CanvasRenderingContext2D, letterStroke, true, false, zoom);
      expect(letterCtx.fill).toHaveBeenCalledTimes(1);
      expect(letterCtx.fillRect).not.toHaveBeenCalled();

      const dotCtx = makeMockCtx();
      drawCommittedStroke(dotCtx as unknown as CanvasRenderingContext2D, dotStroke, true, false, zoom);
      expect(dotCtx.fill).toHaveBeenCalledTimes(1);
      expect(dotCtx.fillRect).not.toHaveBeenCalled();
    }

    // Only falls back to fillRect proxy once zoomed far out (<12% zoom AND <4.5px on screen)
    const farLetterCtx = makeMockCtx();
    drawCommittedStroke(farLetterCtx as unknown as CanvasRenderingContext2D, letterStroke, true, false, 0.05);
    expect(farLetterCtx.fillRect).toHaveBeenCalledTimes(1);
    expect(farLetterCtx.fill).not.toHaveBeenCalled();
  });
});
