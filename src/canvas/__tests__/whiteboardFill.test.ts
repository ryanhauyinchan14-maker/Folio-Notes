// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createCanvas, loadImage, Path2D as NapiPath2D } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { BottomDocks } from '../../components/editor/BottomDocks';
import { useAppStore } from '../../store/useAppStore';
import {
  DEFAULT_FILL_GROW,
  getWorkspacePreferences,
} from '../../utils/settings';
import { computeFloodFillRegion, computeWhiteboardEnclosedFill } from '../floodFill';
import { computeBoundsFromPoints } from '../geometry';
import { drawCommittedStroke } from '../strokeRenderer';
import type { Stroke, StrokePoint } from '../../types/notes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof globalThis.Path2D === 'undefined') {
  (globalThis as unknown as { Path2D: unknown }).Path2D = NapiPath2D;
}

const makeNapiCanvas = (width: number, height: number): HTMLCanvasElement =>
  createCanvas(width, height) as unknown as HTMLCanvasElement;

function makeStroke(
  id: string,
  points: StrokePoint[],
  size = 10,
  layerId?: string,
): Stroke {
  return {
    id,
    tool: 'pen',
    color: '#072D59',
    size,
    opacity: 1,
    simulatePressure: false,
    points,
    bounds: computeBoundsFromPoints(points, size * 0.6),
    ...(layerId ? { layerId } : {}),
    createdAt: 1,
  };
}

function makeLinePoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  steps = 12,
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t,
      pressure: 0.5,
    });
  }
  return pts;
}

function makeLoopPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad = 0,
  endRad = Math.PI * 2,
  steps = 48,
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startRad + ((endRad - startRad) * i) / steps;
    pts.push({
      x: cx + Math.cos(a) * rx,
      y: cy + Math.sin(a) * ry,
      pressure: 0.5,
    });
  }
  return pts;
}

describe('Infinite Whiteboard Enclosed-Shape ColorDrop Fill', () => {
  it('1. Fills a closed freehand loop on Infinite Whiteboard (including negative world coordinates)', () => {
    const oval = makeStroke('oval-1', makeLoopPoints(-240, -180, 90, 65), 12);
    const res = computeWhiteboardEnclosedFill([oval], -240, -180, '#FD6E88', {
      createCanvas: makeNapiCanvas,
    });

    expect(res).not.toBeNull();
    expect(res!.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(res!.x).toBeGreaterThan(-340);
    expect(res!.y).toBeGreaterThan(-255);
    expect(res!.x + res!.width).toBeLessThan(-140);
    expect(res!.y + res!.height).toBeLessThan(-105);
    expect(res!.naturalWidth).toBeGreaterThan(20);
  });

  it('2. Fills an enclosed polygon formed by multiple separate strokes', () => {
    const top = makeStroke('top', makeLinePoints(100, 100, 260, 100));
    const right = makeStroke('right', makeLinePoints(260, 100, 260, 220));
    const bottom = makeStroke('bottom', makeLinePoints(260, 220, 100, 220));
    const left = makeStroke('left', makeLinePoints(100, 220, 100, 100));

    const res = computeWhiteboardEnclosedFill(
      [top, right, bottom, left],
      180,
      160,
      '#2563EB',
      { createCanvas: makeNapiCanvas },
    );

    expect(res).not.toBeNull();
    expect(res!.width).toBeGreaterThan(120);
    expect(res!.width).toBeLessThan(180);
    expect(res!.height).toBeGreaterThan(80);
    expect(res!.height).toBeLessThan(140);
  });

  it('3. Refuses to fill open shapes with a gap (does not flood outward)', () => {
    const openArc = makeStroke(
      'open-c',
      makeLoopPoints(0, 0, 80, 80, 0.35 * Math.PI, 1.65 * Math.PI),
      10,
    );
    const res = computeWhiteboardEnclosedFill([openArc], 0, 0, '#10B981', {
      createCanvas: makeNapiCanvas,
    });
    expect(res).toBeNull();
  });

  it('4. Refuses clicks outside enclosed shapes or directly on ink outlines', () => {
    const oval = makeStroke('oval-2', makeLoopPoints(200, 200, 70, 50), 14);

    // Outside click
    expect(
      computeWhiteboardEnclosedFill([oval], 40, 40, '#10B981', {
        createCanvas: makeNapiCanvas,
      }),
    ).toBeNull();

    // Slightly outside corner of bounding box where strokes still cover left/right/top/bottom rays
    const box = [
      makeStroke('b1', [
        { x: 100, y: 100, pressure: 0.5 },
        { x: 200, y: 100, pressure: 0.5 },
      ]),
      makeStroke('b2', [
        { x: 200, y: 100, pressure: 0.5 },
        { x: 200, y: 200, pressure: 0.5 },
      ]),
      makeStroke('b3', [
        { x: 200, y: 200, pressure: 0.5 },
        { x: 100, y: 200, pressure: 0.5 },
      ]),
      makeStroke('b4', [
        { x: 100, y: 200, pressure: 0.5 },
        { x: 100, y: 100, pressure: 0.5 },
      ]),
      // Extra distant stroke framing top-left outside box so 4-ray check passes while leak test catches it
      makeStroke('outer-bracket', [
        { x: 20, y: 20, pressure: 0.5 },
        { x: 140, y: 20, pressure: 0.5 },
      ]),
      makeStroke('outer-left', [
        { x: 20, y: 20, pressure: 0.5 },
        { x: 20, y: 140, pressure: 0.5 },
      ]),
    ];
    expect(
      computeWhiteboardEnclosedFill(box, 60, 60, '#10B981', {
        createCanvas: makeNapiCanvas,
      }),
    ).toBeNull();

    // Direct click on ink outline (270, 200)
    expect(
      computeWhiteboardEnclosedFill([oval], 270, 200, '#10B981', {
        createCanvas: makeNapiCanvas,
      }),
    ).toBeNull();
  });

  it('5. Isolates local shape cluster across huge world distances & respects hidden layers', () => {
    const distant = makeStroke(
      'far-away',
      [
        { x: -5000, y: -5000, pressure: 0.5 },
        { x: -4900, y: -4900, pressure: 0.5 },
      ],
      8,
      'layer-visible',
    );
    const localOval = makeStroke(
      'local-oval',
      makeLoopPoints(2000, 1500, 80, 60),
      10,
      'layer-visible',
    );
    const hiddenOval = makeStroke(
      'hidden-oval',
      makeLoopPoints(600, 600, 80, 60),
      10,
      'layer-hidden',
    );

    const visibleLayers = new Set(['layer-visible']);

    const localRes = computeWhiteboardEnclosedFill(
      [distant, localOval, hiddenOval],
      2000,
      1500,
      '#F59E0B',
      {
        visibleLayerIds: visibleLayers,
        fallbackLayerId: 'layer-visible',
        createCanvas: makeNapiCanvas,
      },
    );
    expect(localRes).not.toBeNull();
    expect(localRes!.naturalWidth).toBeGreaterThanOrEqual(100);

    // Hidden layer shape cannot be filled
    expect(
      computeWhiteboardEnclosedFill(
        [distant, localOval, hiddenOval],
        600,
        600,
        '#F59E0B',
        {
          visibleLayerIds: visibleLayers,
          fallbackLayerId: 'layer-visible',
          createCanvas: makeNapiCanvas,
        },
      ),
    ).toBeNull();
  });

  it('6. Seals very thin (1px / 1.5px) large tapered/crossing freehand loops without leaking', () => {
    // Reproduces drawing a large oval quickly with a thin tapered brush whose tails slightly cross
    const pts = makeLoopPoints(900, 600, 600, 325, -0.15, Math.PI * 2 + 0.12, 96).map(
      (p, idx, arr) => ({
        ...p,
        pressure: idx < 6 || idx > arr.length - 6 ? 0.15 : 0.45,
      }),
    );

    for (const [size, brushId] of [
      [1, 'technical'],
      [1.5, 'pencil'],
    ] as const) {
      const thinOval: Stroke = {
        id: `thin-${size}`,
        tool: 'pen',
        brushId,
        color: '#072D59',
        size,
        opacity: 1,
        simulatePressure: true,
        points: pts,
        bounds: computeBoundsFromPoints(pts, 2),
        createdAt: 1,
      };

      const res = computeWhiteboardEnclosedFill([thinOval], 900, 600, '#2563EB', {
        createCanvas: makeNapiCanvas,
      });

      expect(res).not.toBeNull();
      expect(res!.x).toBeGreaterThan(250);
      expect(res!.x + res!.width).toBeLessThan(1550);
      expect(res!.y).toBeGreaterThan(240);
      expect(res!.y + res!.height).toBeLessThan(960);
    }
  });

  it('7. Prevents thin 1px enclosed loops from leaking to whole page in bounded raster flood fill', () => {
    const pageW = 2400;
    const pageH = 1600;
    const pts = makeLoopPoints(1200, 800, 550, 300, -0.1, Math.PI * 2 + 0.1, 80);
    const thinOval: Stroke = {
      id: 'bounded-thin-oval',
      tool: 'pen',
      brushId: 'technical',
      color: '#072D59',
      size: 1,
      opacity: 1,
      simulatePressure: true,
      points: pts,
      bounds: computeBoundsFromPoints(pts, 2),
      createdAt: 1,
    };

    const pageCanvas = makeNapiCanvas(pageW, pageH);
    const ctx = pageCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);
    drawCommittedStroke(ctx, thinOval, true, false, 1);

    const res = computeFloodFillRegion(
      pageCanvas,
      1200 / pageW,
      800 / pageH,
      '#FD6E88',
      pageW,
      pageH,
      36,
      {
        barrierStrokes: [thinOval],
        createCanvas: makeNapiCanvas,
      },
    );

    expect(res).not.toBeNull();
    expect(res!.width).toBeGreaterThan(950);
    expect(res!.width).toBeLessThan(1250);
    expect(res!.height).toBeGreaterThan(500);
    expect(res!.height).toBeLessThan(750);
  });

  it('8. Smoothly expands fill monotonically for Grow 0..7 with anti-aliased edge pixels and defaults fillGrow to 1', async () => {
    window.localStorage.clear();
    expect(DEFAULT_FILL_GROW).toBe(1);
    expect(getWorkspacePreferences().fillGrow).toBe(1);
    expect(useAppStore.getState().fillGrow).toBe(1);

    const oval = makeStroke('grow-oval', makeLoopPoints(200, 200, 70, 50), 10);
    const decodeMaskMetrics = async (dataUrl: string) => {
      const b64 = dataUrl.split(',')[1] ?? '';
      const img = await loadImage(Buffer.from(b64, 'base64'));
      const c = createCanvas(img.width, img.height);
      const cx = c.getContext('2d')!;
      cx.drawImage(img, 0, 0);
      const data = cx.getImageData(0, 0, img.width, img.height).data;
      let nonZeroPixels = 0;
      let antiAliasedEdgePixels = 0;
      for (let i = 3; i < data.length; i += 4) {
        const a = data[i];
        if (a > 0) {
          nonZeroPixels++;
          if (a < 255) antiAliasedEdgePixels++;
        }
      }
      return { nonZeroPixels, antiAliasedEdgePixels };
    };

    const counts: number[] = [];
    for (const growPx of [0, 1, 4, 7]) {
      const res = computeWhiteboardEnclosedFill([oval], 200, 200, '#2563EB', {
        growPx,
        createCanvas: makeNapiCanvas,
      });
      expect(res).not.toBeNull();
      const { nonZeroPixels, antiAliasedEdgePixels } = await decodeMaskMetrics(res!.dataUrl);
      counts.push(nonZeroPixels);
      if (growPx > 0) {
        expect(antiAliasedEdgePixels).toBeGreaterThan(0);
      }
    }

    // Monotonic expansion across Grow 0 < 1 < 4 < 7
    expect(counts[0]).toBeLessThan(counts[1]);
    expect(counts[1]).toBeLessThan(counts[2]);
    expect(counts[2]).toBeLessThan(counts[3]);

    // Store setter clamps and persists to localStorage
    await act(async () => {
      useAppStore.getState().setFillGrow(5);
    });
    expect(useAppStore.getState().fillGrow).toBe(5);
    expect(getWorkspacePreferences().fillGrow).toBe(5);
    await act(async () => {
      useAppStore.getState().setFillGrow(1);
    });
  });

  it('9. Opens Kleki-style Grow (0..7) hover popover on BottomDocks Fill button and updates store cleanly', async () => {
    await act(async () => {
      useAppStore.setState({ activeTool: 'pen', fillGrow: 1 });
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(BottomDocks, {
            pageIndex: 0,
            totalPages: 1,
            spacePressed: false,
            onPrevPage: () => {},
            onNextPage: () => {},
            onFitWidth: () => {},
          }),
        );
      });

      const fillBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Fill"]')!;
      expect(fillBtn).not.toBeNull();
      expect(document.body.querySelector('[data-testid="fill-grow-popover"]')).toBeNull();

      await act(async () => {
        fillBtn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      });

      const popover = document.body.querySelector<HTMLElement>(
        '[data-testid="fill-grow-popover"]',
      )!;
      expect(popover).not.toBeNull();
      for (let v = 0; v <= 7; v++) {
        expect(popover.querySelector(`[data-testid="fill-grow-option-${v}"]`)).not.toBeNull();
      }
      expect(
        popover
          .querySelector('[data-testid="fill-grow-option-1"]')
          ?.getAttribute('aria-pressed'),
      ).toBe('true');

      await act(async () => {
        popover
          .querySelector<HTMLButtonElement>('[data-testid="fill-grow-option-4"]')!
          .click();
      });

      expect(useAppStore.getState().fillGrow).toBe(4);
      expect(useAppStore.getState().activeTool).toBe('fill');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      await act(async () => {
        useAppStore.setState({ fillGrow: 1 });
      });
    }
  });

  it('10. Fills across a shape on lined paper cleanly without horizontal splitting on clean content buffer', () => {
    const pageW = 816;
    const pageH = 1056;
    const circle = makeStroke('lined-circle', makeLoopPoints(408, 420, 140, 140), 6);

    // Content-only buffer (flat white + NO horizontal ruled lines)
    const contentCanvas = makeNapiCanvas(pageW, pageH);
    const ctx = contentCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);

    const res = computeFloodFillRegion(
      contentCanvas,
      408 / pageW,
      420 / pageH,
      '#072D59',
      pageW,
      pageH,
      36,
      {
        barrierStrokes: [circle],
        growPx: 1,
        createCanvas: makeNapiCanvas,
      },
    );

    expect(res).not.toBeNull();
    // Covers full vertical diameter (~280px) without being sliced in half by a horizontal rule line
    expect(res!.height).toBeGreaterThan(255);
    expect(res!.height).toBeLessThan(305);
    expect(res!.y).toBeLessThan(295);
    expect(res!.y + res!.height).toBeGreaterThan(545);
  });
});
