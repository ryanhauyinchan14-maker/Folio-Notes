// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeBoundsFromPoints } from '../geometry';
import { findScribbleEraseTargets, isScribbleEraseGesture } from '../scribbleErase';
import { DEFAULT_WHITEBOARD_PAPER } from '../whiteboard';
import { CustomizePaperModal } from '../../components/modals/CustomizePaperModal';
import { NotebookEditor } from '../../components/editor/NotebookEditor';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Page, Stroke, StrokePoint } from '../../types/notes';
import { getWorkspacePreferences } from '../../utils/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeLinearStrokes(): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= 10; i++) {
    pts.push({ x: 100 + i * 20, y: 120, pressure: 0.5 });
  }
  return pts;
}

function makeZigZagScribble(
  cx: number,
  cy: number,
  width = 100,
  height = 42,
  sweeps = 6,
  angleDeg = 0,
): StrokePoint[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = width / 2;
  const halfH = height / 2;
  const raw: StrokePoint[] = [];

  for (let s = 0; s <= sweeps; s++) {
    const xLocal = s % 2 === 0 ? -halfW : halfW;
    const yLocal = -halfH + (s / sweeps) * height;
    raw.push({
      x: cx + xLocal * cos - yLocal * sin,
      y: cy + xLocal * sin + yLocal * cos,
      pressure: 0.5,
    });
  }

  // Densify points along each sweep like real pointermove sampling
  const dense: StrokePoint[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i];
    for (let step = 1; step <= 4; step++) {
      const t = step / 4;
      dense.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        pressure: 0.5,
      });
    }
  }
  return dense;
}

function makeStroke(id: string, points: StrokePoint[], overrides?: Partial<Stroke>): Stroke {
  return {
    id,
    tool: 'pen',
    color: '#072D59',
    size: 4,
    opacity: 1,
    simulatePressure: true,
    points,
    bounds: computeBoundsFromPoints(points, 4),
    createdAt: 1,
    ...overrides,
  };
}

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY: number,
): void {
  const evt = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    button: 0,
  });
  Object.defineProperty(evt, 'pointerId', { value: 1 });
  Object.defineProperty(evt, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(evt);
}

describe('Scribble-to-Erase gesture detection, hit-testing, undo, and Customize Board/Paper toggle', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    await db.notebooks.clear();
    await db.pages.clear();
    await db.folders.clear();
    useAppStore.setState({
      scribbleToEraseEnabled: true,
      activeTool: 'pen',
      symmetryMode: 'off',
      holdToSnapEnabled: false,
      handwritingCorrectionEnabled: false,
      penSize: 4,
      undoStack: [],
      redoStack: [],
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('1. Detects intentional back-and-forth scribbles at any angle while rejecting words, circles, and lines', () => {
    // Horizontal, vertical, diagonal, and loopy tight scribbles -> true
    expect(isScribbleEraseGesture(makeZigZagScribble(200, 200, 90, 36, 6, 0))).toBe(true);
    expect(isScribbleEraseGesture(makeZigZagScribble(200, 200, 90, 36, 6, 90))).toBe(true);
    expect(isScribbleEraseGesture(makeZigZagScribble(200, 200, 90, 36, 6, 42))).toBe(true);

    const tightLoop: StrokePoint[] = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 24) * Math.PI * 2;
      tightLoop.push({
        x: 200 + Math.cos(a) * 35 + Math.sin(a * 2) * 8,
        y: 200 + Math.sin(a) * 18,
        pressure: 0.5,
      });
    }
    expect(isScribbleEraseGesture(tightLoop)).toBe(true);

    // Straight line -> false
    expect(isScribbleEraseGesture(makeLinearStrokes())).toBe(false);

    // Linear cursive wave ("wwwwww") -> false
    const cursiveWave: StrokePoint[] = [];
    for (let i = 0; i < 24; i++) {
      cursiveWave.push({
        x: 80 + i * 14,
        y: 150 + (i % 2 === 0 ? -12 : 12),
        pressure: 0.5,
      });
    }
    expect(isScribbleEraseGesture(cursiveWave)).toBe(false);

    // Single smooth circle -> false
    const singleCircle: StrokePoint[] = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      singleCircle.push({ x: 200 + Math.cos(a) * 45, y: 200 + Math.sin(a) * 45, pressure: 0.5 });
    }
    expect(isScribbleEraseGesture(singleCircle)).toBe(false);
  });

  it('2. Targets unlocked strokes, textboxes, and images underneath while sparing locked/hidden/distant items', () => {
    const scribble = makeZigZagScribble(220, 160, 120, 70, 6, 0);
    const page: Page = {
      id: 'p1',
      notebookId: 'nb1',
      paper: { ...DEFAULT_WHITEBOARD_PAPER },
      layers: [
        {
          id: 'layer-visible',
          name: 'Ink',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
          alphaLock: false,
        },
        {
          id: 'layer-hidden',
          name: 'Hidden',
          visible: false,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
          alphaLock: false,
        },
        {
          id: 'layer-locked',
          name: 'Locked',
          visible: true,
          locked: true,
          opacity: 1,
          blendMode: 'source-over',
          alphaLock: false,
        },
      ],
      strokes: [
        makeStroke(
          's-hit',
          [
            { x: 180, y: 160, pressure: 0.5 },
            { x: 260, y: 162, pressure: 0.5 },
          ],
          { layerId: 'layer-visible' },
        ),
        makeStroke(
          's-locked',
          [
            { x: 185, y: 150, pressure: 0.5 },
            { x: 255, y: 150, pressure: 0.5 },
          ],
          { locked: true, layerId: 'layer-visible' },
        ),
        makeStroke(
          's-hidden-layer',
          [
            { x: 185, y: 155, pressure: 0.5 },
            { x: 255, y: 155, pressure: 0.5 },
          ],
          { layerId: 'layer-hidden' },
        ),
        makeStroke(
          's-locked-layer',
          [
            { x: 185, y: 165, pressure: 0.5 },
            { x: 255, y: 165, pressure: 0.5 },
          ],
          { layerId: 'layer-locked' },
        ),
        makeStroke(
          's-far',
          [
            { x: 650, y: 650, pressure: 0.5 },
            { x: 750, y: 650, pressure: 0.5 },
          ],
          { layerId: 'layer-visible' },
        ),
      ],
      textboxes: [
        {
          id: 'tb-hit',
          x: 190,
          y: 145,
          text: 'Delete me',
          fontSize: 20,
          fontFamily: 'sans',
          bold: false,
          italic: false,
          color: '#072D59',
          wrapWidth: 160,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'tb-locked',
          x: 190,
          y: 145,
          text: 'Keep locked',
          fontSize: 20,
          fontFamily: 'sans',
          bold: false,
          italic: false,
          color: '#072D59',
          wrapWidth: 160,
          locked: true,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'tb-far',
          x: 680,
          y: 680,
          text: 'Far away',
          fontSize: 20,
          fontFamily: 'sans',
          bold: false,
          italic: false,
          color: '#072D59',
          wrapWidth: 160,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      images: [
        {
          id: 'img-hit',
          x: 160,
          y: 130,
          width: 120,
          height: 80,
          dataUrl: 'data:image/png;base64,',
          naturalWidth: 120,
          naturalHeight: 80,
          crop: { x: 0, y: 0, width: 1, height: 1 },
          borderRadius: 0,
          opacity: 1,
          flipX: false,
          flipY: false,
          zIndex: 1,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'img-locked',
          x: 160,
          y: 130,
          width: 120,
          height: 80,
          dataUrl: 'data:image/png;base64,',
          naturalWidth: 120,
          naturalHeight: 80,
          crop: { x: 0, y: 0, width: 1, height: 1 },
          borderRadius: 0,
          opacity: 1,
          flipX: false,
          flipY: false,
          zIndex: 2,
          locked: true,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };

    const targets = findScribbleEraseTargets(scribble, 4, page);
    expect(targets.strokeIds).toEqual(['s-hit']);
    expect(targets.textboxIds).toEqual(['tb-hit']);
    expect(targets.imageIds).toEqual(['img-hit']);
  });

  it('3. Exposes Scribble to Erase toggle in Customize Board & Customize Paper modals and persists the preference', async () => {
    // Whiteboard ("Customize Board")
    await act(async () => {
      root.render(
        <CustomizePaperModal
          open
          pageId="p1"
          initialPaper={{ ...DEFAULT_WHITEBOARD_PAPER }}
          isWhiteboard
          onClose={() => {}}
        />,
      );
    });
    expect(container.textContent).toContain('Customize Board');
    const boardToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="customize-scribble-erase-toggle"]',
    )!;
    expect(boardToggle).not.toBeNull();
    expect(boardToggle.getAttribute('aria-checked')).toBe('true');

    await act(async () => {
      boardToggle.click();
    });
    expect(useAppStore.getState().scribbleToEraseEnabled).toBe(false);
    expect(getWorkspacePreferences().scribbleToEraseEnabled).toBe(false);
    expect(boardToggle.getAttribute('aria-checked')).toBe('false');

    // Drawing Canvas ("Customize Paper")
    await act(async () => {
      root.render(
        <CustomizePaperModal
          open
          pageId="p1"
          initialPaper={{ ...DEFAULT_WHITEBOARD_PAPER, width: 816, height: 1056 }}
          isWhiteboard={false}
          onClose={() => {}}
        />,
      );
    });
    expect(container.textContent).toContain('Customize Paper');
    const paperToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="customize-scribble-erase-toggle"]',
    )!;
    expect(paperToggle.getAttribute('aria-checked')).toBe('false');

    await act(async () => {
      paperToggle.click();
    });
    expect(useAppStore.getState().scribbleToEraseEnabled).toBe(true);
    expect(getWorkspacePreferences().scribbleToEraseEnabled).toBe(true);
  });

  it('4. Scribbling on PageCanvas deletes itself + items underneath with 1-step Undo, and respects OFF toggle', async () => {
    await act(async () => {
      await useAppStore.getState().initApp();
      await useAppStore.getState().createNotebook({
        title: 'Whiteboard Scribble Test',
        mode: 'whiteboard',
        folderId: null,
        cover: {
          styleId: 'classic-navy',
          primaryColor: '#1E3A5F',
          accentColor: '#60A5FA',
          pattern: 'spine-band',
        },
        paper: { ...DEFAULT_WHITEBOARD_PAPER },
      });
      root.render(<NotebookEditor />);
    });

    const canvas = container.querySelector<HTMLCanvasElement>('[data-testid="active-canvas-1"]')!;
    expect(canvas).not.toBeNull();
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 800,
      right: 1000,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Draw a normal stroke directly on the whiteboard canvas
    await act(async () => {
      dispatchPointer(canvas, 'pointerdown', 150, 180);
      dispatchPointer(canvas, 'pointermove', 205, 180);
      dispatchPointer(canvas, 'pointermove', 260, 180);
      dispatchPointer(canvas, 'pointerup', 260, 180);
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);
    const targetStrokeId = useAppStore.getState().pages[0].strokes[0].id;

    const scribble = makeZigZagScribble(205, 180, 110, 44, 6, 0);
    await act(async () => {
      dispatchPointer(canvas, 'pointerdown', scribble[0].x, scribble[0].y);
      for (let i = 1; i < scribble.length; i++) {
        dispatchPointer(canvas, 'pointermove', scribble[i].x, scribble[i].y);
      }
      dispatchPointer(
        canvas,
        'pointerup',
        scribble[scribble.length - 1].x,
        scribble[scribble.length - 1].y,
      );
    });

    // Both scribble and underlying stroke are gone
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);

    // 1-step Undo restores the underlying stroke (and NOT the discarded scribble)
    await act(async () => {
      useAppStore.getState().undo();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);
    expect(useAppStore.getState().pages[0].strokes[0].id).toBe(targetStrokeId);

    // Scribbling on empty space with Scribble-to-Erase ON does NOT delete itself — commits as ink
    const emptyScribble = makeZigZagScribble(700, 500, 110, 44, 6, 0);
    await act(async () => {
      dispatchPointer(canvas, 'pointerdown', emptyScribble[0].x, emptyScribble[0].y);
      for (let i = 1; i < emptyScribble.length; i++) {
        dispatchPointer(canvas, 'pointermove', emptyScribble[i].x, emptyScribble[i].y);
      }
      dispatchPointer(
        canvas,
        'pointerup',
        emptyScribble[emptyScribble.length - 1].x,
        emptyScribble[emptyScribble.length - 1].y,
      );
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(2);

    // Disable Scribble-to-Erase -> scribble over existing stroke commits normally as ink
    await act(async () => {
      useAppStore.getState().setScribbleToEraseEnabled(false);
    });
    await act(async () => {
      dispatchPointer(canvas, 'pointerdown', scribble[0].x, scribble[0].y);
      for (let i = 1; i < scribble.length; i++) {
        dispatchPointer(canvas, 'pointermove', scribble[i].x, scribble[i].y);
      }
      dispatchPointer(
        canvas,
        'pointerup',
        scribble[scribble.length - 1].x,
        scribble[scribble.length - 1].y,
      );
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(3);
  });
});
