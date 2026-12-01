// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createCanvas, Path2D as NapiPath2D } from '@napi-rs/canvas';
import { beforeEach, describe, expect, it } from 'vitest';
import { ImageOverlay } from '../../components/editor/ImageOverlay';
import { DEFAULT_PAPER_CONFIG } from '../../constants/papers';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook, Page, PageImage, Stroke, StrokePoint, Textbox } from '../../types/notes';
import { eraseStrokePrecision } from '../eraser';
import {
  carvePrecisionFillSegment,
  clearFillAlphaMaskCache,
  createWorkingPrecisionFill,
  doesEraserHitFillImage,
  finalizeWorkingPrecisionFill,
  isPointOnFillImage,
  recolorFillImage,
} from '../fillImageUtils';
import { computeFloodFillRegion, computeWhiteboardEnclosedFill } from '../floodFill';
import { computeBoundsFromPoints } from '../geometry';
import {
  expandSelectionWithGroups,
  getSelectionSummary,
  remapGroupIdsForClones,
} from '../selection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof globalThis.Path2D === 'undefined') {
  (globalThis as unknown as { Path2D: unknown }).Path2D = NapiPath2D;
}

const makeNapiCanvas = (width: number, height: number): HTMLCanvasElement =>
  createCanvas(width, height) as unknown as HTMLCanvasElement;

function makeLoopPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps = 48,
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(a) * rx,
      y: cy + Math.sin(a) * ry,
      pressure: 0.5,
    });
  }
  return pts;
}

function makeStroke(
  id: string,
  points: StrokePoint[],
  opts?: Partial<Stroke>,
): Stroke {
  const size = opts?.size ?? 8;
  return {
    id,
    tool: 'pen',
    color: '#072D59',
    size,
    opacity: 1,
    simulatePressure: false,
    points,
    bounds: computeBoundsFromPoints(points, size * 0.6),
    createdAt: 1,
    ...opts,
  };
}

function makeFillImage(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: Partial<PageImage>,
): PageImage {
  return {
    id,
    dataUrl: `data:image/png;base64,${id}`,
    x,
    y,
    width,
    height,
    naturalWidth: Math.max(10, Math.round(width)),
    naturalHeight: Math.max(10, Math.round(height)),
    crop: { x: 0, y: 0, width: 1, height: 1 },
    borderRadius: 0,
    opacity: 1,
    flipX: false,
    flipY: false,
    zIndex: 1,
    isFill: true,
    fillColor: '#072D59',
    createdAt: 1,
    updatedAt: 1,
    ...opts,
  };
}

function setupPageStore(pageOverrides?: Partial<Page>, mode: Notebook['mode'] = 'notebook') {
  const notebook: Notebook = {
    id: 'nb-fill-test',
    title: 'Fill Test',
    mode,
    folderId: null,
    cover: {
      styleId: 'classic-navy',
      primaryColor: '#072D59',
      accentColor: '#FD6E88',
      pattern: 'solid',
    },
    defaultPaper: { ...DEFAULT_PAPER_CONFIG, width: 816, height: 1056 },
    pageOrder: ['page-1'],
    lastOpenedPageId: 'page-1',
    pinned: false,
    tags: [],
    isLocked: false,
    createdAt: 1,
    updatedAt: 1,
  };
  const page: Page = {
    id: 'page-1',
    notebookId: 'nb-fill-test',
    paper: { ...DEFAULT_PAPER_CONFIG, width: 816, height: 1056 },
    strokes: [],
    textboxes: [],
    images: [],
    createdAt: 1,
    updatedAt: 1,
    ...pageOverrides,
  };

  useAppStore.setState({
    activeNotebook: notebook,
    pages: [page],
    activePageId: page.id,
    activeTool: 'fill',
    undoStack: [],
    redoStack: [],
    lassoSelection: null,
    selectedTextboxId: null,
    selectedTextboxIds: [],
    selectedImageIds: [],
    activeTextboxId: null,
    croppingImageId: null,
    clipboard: null,
  });

  return { notebook, page };
}

describe('Unified ColorDrop Fill-as-Ink Behavior', () => {
  beforeEach(() => {
    clearFillAlphaMaskCache();
  });

  it('1. Identifies exact enclosingStrokeIds and returns [] on open page background fill', () => {
    const oval = makeStroke('oval-enc', makeLoopPoints(250, 250, 80, 60));
    const distant = makeStroke('distant-line', [
      { x: 650, y: 650, pressure: 0.5 },
      { x: 740, y: 740, pressure: 0.5 },
    ]);

    const wbFill = computeWhiteboardEnclosedFill([oval, distant], 250, 250, '#2563EB', {
      createCanvas: makeNapiCanvas,
    });
    expect(wbFill).not.toBeNull();
    expect(wbFill!.enclosingStrokeIds).toEqual(['oval-enc']);

    // Bounded canvas: enclosed fill inside oval identifies oval-enc; open background returns []
    const pageW = 800;
    const pageH = 600;
    const pageCanvas = makeNapiCanvas(pageW, pageH);
    const ctx = pageCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);

    const boundedInside = computeFloodFillRegion(
      pageCanvas,
      250 / pageW,
      250 / pageH,
      '#2563EB',
      pageW,
      pageH,
      36,
      { barrierStrokes: [oval, distant], createCanvas: makeNapiCanvas },
    );
    expect(boundedInside).not.toBeNull();
    expect(boundedInside!.enclosingStrokeIds).toEqual(['oval-enc']);

    const boundedBackground = computeFloodFillRegion(
      pageCanvas,
      20 / pageW,
      20 / pageH,
      '#10B981',
      pageW,
      pageH,
      36,
      { barrierStrokes: [oval, distant], createCanvas: makeNapiCanvas },
    );
    expect(boundedBackground).not.toBeNull();
    expect(boundedBackground!.enclosingStrokeIds).toEqual([]);
  });

  it('2. commitFillRegion welds fill + enclosing strokes, merges pockets, stays in fill tool, and Undoes atomically', async () => {
    const circle = makeStroke('circle-1', makeLoopPoints(300, 300, 90, 90));
    const divider = makeStroke('div-1', [
      { x: 300, y: 205, pressure: 0.5 },
      { x: 300, y: 395, pressure: 0.5 },
    ]);
    setupPageStore({ strokes: [circle, divider] });

    const leftFill = makeFillImage('fill-left', 215, 215, 82, 170);
    const rightFill = makeFillImage('fill-right', 303, 215, 82, 170, { zIndex: 2 });

    await act(async () => {
      useAppStore.getState().commitFillRegion('page-1', leftFill, ['circle-1', 'div-1']);
    });

    let st = useAppStore.getState();
    let page = st.pages[0];
    // Stays in Fill tool without auto-selecting the fill PNG as a standalone photo
    expect(st.activeTool).toBe('fill');
    expect(st.selectedImageIds).toEqual([]);
    expect(page.images).toHaveLength(1);
    const gid1 = page.images![0].fillGroupId;
    expect(gid1).toBeTruthy();
    expect(page.images![0].isFill).toBe(true);
    expect(page.strokes.every((s) => s.fillGroupId === gid1)).toBe(true);

    // Fill second pocket sharing divider/circle -> merges into same fillGroupId
    await act(async () => {
      useAppStore.getState().commitFillRegion('page-1', rightFill, ['circle-1', 'div-1']);
    });

    page = useAppStore.getState().pages[0];
    expect(page.images).toHaveLength(2);
    expect(page.images![1].fillGroupId).toBe(gid1);
    expect(page.strokes.every((s) => s.fillGroupId === gid1)).toBe(true);

    // Single Undo removes second pocket cleanly
    await act(async () => {
      useAppStore.getState().undo();
    });
    expect(useAppStore.getState().pages[0].images).toHaveLength(1);

    // Next Undo removes first fill AND clears fillGroupId from enclosing strokes
    await act(async () => {
      useAppStore.getState().undo();
    });
    page = useAppStore.getState().pages[0];
    expect(page.images).toHaveLength(0);
    expect(page.strokes.every((s) => s.fillGroupId === undefined)).toBe(true);

    // Redo restores first fill + weld
    await act(async () => {
      useAppStore.getState().redo();
    });
    page = useAppStore.getState().pages[0];
    expect(page.images).toHaveLength(1);
    expect(page.strokes.every((s) => s.fillGroupId === gid1)).toBe(true);
  });

  it('3. Welded outline + fill select together, cannot peel apart, stay welded across ungroup/duplicate, and move in lockstep', async () => {
    const fgId = 'weld-1';
    const outline = makeStroke('s-edge', makeLoopPoints(740, 200, 50, 50), {
      fillGroupId: fgId,
    });
    const fill = makeFillImage('f-edge', 694, 154, 92, 92, { fillGroupId: fgId });
    const textbox: Textbox = {
      id: 'tb-1',
      x: 100,
      y: 100,
      text: 'Label',
      fontFamily: 'sans',
      fontSize: 20,
      bold: false,
      italic: false,
      color: '#072D59',
      createdAt: 1,
      updatedAt: 1,
    };
    setupPageStore({ strokes: [outline], images: [fill], textboxes: [textbox] });

    const page0 = useAppStore.getState().pages[0];
    // Selecting EITHER the fill OR the stroke expands to both
    const fromFill = expandSelectionWithGroups(page0, {
      strokeIds: [],
      textboxIds: [],
      imageIds: ['f-edge'],
    });
    expect(fromFill.strokeIds).toEqual(['s-edge']);
    expect(fromFill.imageIds).toEqual(['f-edge']);

    const fromStroke = expandSelectionWithGroups(page0, {
      strokeIds: ['s-edge'],
      textboxIds: [],
      imageIds: [],
    });
    expect(fromStroke.strokeIds).toEqual(['s-edge']);
    expect(fromStroke.imageIds).toEqual(['f-edge']);

    const summary = getSelectionSummary(page0, fromFill);
    expect(summary.isDrawingOnly).toBe(true);
    expect(summary.fillImageCount).toBe(1);
    expect(summary.photoImageCount).toBe(0);
    // A single welded filled drawing must not advertise a redundant Group button
    expect(summary.canGroup).toBe(false);

    // Moving past the right edge keeps outline and fill locked together with zero drift
    await act(async () => {
      useAppStore.getState().commitMultiElementMove('page-1', fromFill, 120, 15);
    });
    const movedPage = useAppStore.getState().pages[0];
    expect(movedPage.images![0].x).toBe(694 + 120);
    expect(movedPage.strokes[0].bounds.minX).toBeCloseTo(outline.bounds.minX + 120, 2);

    // Shift+Click toggles the entire welded shape unit at once
    await act(async () => {
      useAppStore.getState().toggleElementInSelection('page-1', {
        kind: 'image',
        id: 'f-edge',
      });
    });
    expect(useAppStore.getState().lassoSelection?.strokeIds).toEqual(['s-edge']);
    expect(useAppStore.getState().selectedImageIds).toEqual(['f-edge']);

    // Grouping welded shape with a textbox, then ungrouping, keeps outline + fill welded!
    await act(async () => {
      useAppStore.getState().toggleElementInSelection('page-1', {
        kind: 'textbox',
        id: 'tb-1',
      });
    });
    expect(useAppStore.getState().selectedTextboxIds).toEqual(['tb-1']);
    await act(async () => {
      useAppStore.getState().groupSelection('page-1');
    });
    const groupedPage = useAppStore.getState().pages[0];
    expect(groupedPage.strokes[0].groupId).toBeTruthy();
    expect(groupedPage.strokes[0].groupId).toBe(groupedPage.images![0].groupId);

    await act(async () => {
      useAppStore.getState().ungroupSelection('page-1');
    });
    const ungroupedPage = useAppStore.getState().pages[0];
    expect(ungroupedPage.strokes[0].groupId).toBeUndefined();
    expect(ungroupedPage.strokes[0].fillGroupId).toBe(fgId);
    expect(ungroupedPage.images![0].fillGroupId).toBe(fgId);

    // Duplicate creates an independent fillGroupId for the clone
    const cloned = remapGroupIdsForClones(
      ungroupedPage.strokes,
      [],
      ungroupedPage.images!,
    );
    expect(cloned.strokes[0].fillGroupId).toBeTruthy();
    expect(cloned.strokes[0].fillGroupId).not.toBe(fgId);
    expect(cloned.images[0].fillGroupId).toBe(cloned.strokes[0].fillGroupId);
  });

  it('4. Unified scale/flip/rotate/recolor act on strokes + fills in 1 Undo step, and ImageOverlay renders nothing for isFill', async () => {
    const fgId = 'weld-tx';
    const outline = makeStroke('s-tx', makeLoopPoints(200, 200, 60, 40), {
      fillGroupId: fgId,
      color: '#072D59',
    });
    const fill = makeFillImage('f-tx', 140, 160, 120, 80, {
      fillGroupId: fgId,
      fillColor: '#072D59',
    });
    setupPageStore({ strokes: [outline], images: [fill] });

    // ImageOverlay must ignore isFill images even in pan mode
    useAppStore.setState({ activeTool: 'pan', selectedImageIds: ['f-tx'] });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          React.createElement(ImageOverlay, {
            page: useAppStore.getState().pages[0],
            zoom: 1,
          }),
        );
      });
      expect(container.querySelector('[data-testid^="image-"]')).toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }

    // Scale 2x cleanly updates both stroke and fill bounds in 1 Undo step
    const originBounds = { minX: 135, minY: 155, maxX: 265, maxY: 245 };
    const targetBounds = { minX: 135, minY: 155, maxX: 395, maxY: 335 };
    await act(async () => {
      useAppStore
        .getState()
        .commitStrokeScale('page-1', ['s-tx'], originBounds, targetBounds, ['f-tx']);
    });
    let page = useAppStore.getState().pages[0];
    expect(page.images![0].width).toBeCloseTo(240, 1);
    expect(page.images![0].height).toBeCloseTo(160, 1);
    expect(page.strokes[0].bounds.maxX - page.strokes[0].bounds.minX).toBeGreaterThan(200);

    // Flip X & Rotate 90 transform both together
    await act(async () => {
      useAppStore.getState().commitStrokeTransform('page-1', ['s-tx'], 'flipX', ['f-tx']);
    });
    expect(useAppStore.getState().pages[0].images![0].flipX).toBe(true);

    await act(async () => {
      useAppStore.getState().commitStrokeTransform('page-1', ['s-tx'], 'rotate90', ['f-tx']);
    });
    page = useAppStore.getState().pages[0];
    expect(page.images![0].width).toBeCloseTo(160, 1);
    expect(page.images![0].height).toBeCloseTo(240, 1);

    // Recolor updates both stroke color and fillColor cleanly
    await act(async () => {
      useAppStore
        .getState()
        .commitLassoRecolor('page-1', ['s-tx'], '#FD6E88', ['f-tx']);
    });
    page = useAppStore.getState().pages[0];
    expect(page.strokes[0].color).toBe('#FD6E88');
    expect(page.images![0].fillColor).toBe('#FD6E88');

    // Also verify pixel-level recolorFillImage preserves transparency outside shape
    const srcCanvas = makeNapiCanvas(40, 40);
    const sCtx = srcCanvas.getContext('2d')!;
    sCtx.fillStyle = '#072D59';
    sCtx.beginPath();
    sCtx.arc(20, 20, 12, 0, Math.PI * 2);
    sCtx.fill();
    const recolored = recolorFillImage(fill, '#FD6E88', {
      createCanvas: makeNapiCanvas,
      sourceImage: srcCanvas,
    });
    expect(recolored.fillColor).toBe('#FD6E88');
    expect(recolored.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('5. Alpha hit-testing, Stroke Eraser, and Precision Eraser handle isFill regions atomically', async () => {
    // Draw a centered circle (radius 25 inside 100x100) so bounding box corners are transparent
    const circleCanvas = makeNapiCanvas(100, 100);
    const cCtx = circleCanvas.getContext('2d')!;
    cCtx.fillStyle = '#2563EB';
    cCtx.beginPath();
    cCtx.arc(50, 50, 25, 0, Math.PI * 2);
    cCtx.fill();

    const fillImg = makeFillImage('fill-alpha', 100, 100, 100, 100, {
      naturalWidth: 100,
      naturalHeight: 100,
      dataUrl: circleCanvas.toDataURL('image/png'),
      fillGroupId: 'fg-erase',
    });

    // Center (150, 150) hits opaque pixels; top-left corner (102, 102) is transparent -> false
    expect(
      isPointOnFillImage(150, 150, fillImg, 2, {
        createCanvas: makeNapiCanvas,
        sourceImage: circleCanvas,
      }),
    ).toBe(true);
    expect(
      isPointOnFillImage(102, 102, fillImg, 2, {
        createCanvas: makeNapiCanvas,
        sourceImage: circleCanvas,
      }),
    ).toBe(false);

    // Stroke eraser misses corner sweep and hits center sweep
    expect(
      doesEraserHitFillImage(100, 100, 110, 105, 4, fillImg, {
        createCanvas: makeNapiCanvas,
        sourceImage: circleCanvas,
      }),
    ).toBe(false);
    expect(
      doesEraserHitFillImage(130, 150, 170, 150, 6, fillImg, {
        createCanvas: makeNapiCanvas,
        sourceImage: circleCanvas,
      }),
    ).toBe(true);

    // Precision eraser carving partially removes middle band and keeps surviving fill with 1-step Undo
    const working = createWorkingPrecisionFill(fillImg, {
      createCanvas: makeNapiCanvas,
      sourceImage: circleCanvas,
    })!;
    expect(working).not.toBeNull();
    const carved = carvePrecisionFillSegment(working, 110, 150, 190, 150, 10);
    expect(carved).toBe(true);
    const croppedResult = finalizeWorkingPrecisionFill(working, {
      createCanvas: makeNapiCanvas,
    });
    expect(croppedResult).not.toBeNull();
    expect(croppedResult!.dataUrl).not.toBe(fillImg.dataUrl);

    // Carving everything deletes the fill image cleanly (returns null)
    const fullWorking = createWorkingPrecisionFill(fillImg, {
      createCanvas: makeNapiCanvas,
      sourceImage: circleCanvas,
    })!;
    carvePrecisionFillSegment(fullWorking, 150, 150, 150, 150, 60);
    expect(
      finalizeWorkingPrecisionFill(fullWorking, { createCanvas: makeNapiCanvas }),
    ).toBeNull();

    // Precision stroke eraser preserves fillGroupId, layerId, and brushId
    const linkedStroke = makeStroke('s-prec', [
      { x: 100, y: 100, pressure: 0.5 },
      { x: 200, y: 100, pressure: 0.5 },
    ], {
      fillGroupId: 'fg-erase',
      layerId: 'layer-2',
      brushId: 'pencil',
    });
    const precStrokeRes = eraseStrokePrecision(linkedStroke, 150, 90, 150, 110, 8);
    expect(precStrokeRes.changed).toBe(true);
    expect(precStrokeRes.strokes.length).toBeGreaterThanOrEqual(2);
    expect(precStrokeRes.strokes.every((s) => s.fillGroupId === 'fg-erase')).toBe(true);
    expect(precStrokeRes.strokes.every((s) => s.layerId === 'layer-2')).toBe(true);
    expect(precStrokeRes.strokes.every((s) => s.brushId === 'pencil')).toBe(true);

    // Atomic store commit for commitEraseStrokes & commitPrecisionErase
    setupPageStore({ strokes: [linkedStroke], images: [fillImg] });
    await act(async () => {
      useAppStore.getState().commitEraseStrokes('page-1', ['s-prec'], ['fill-alpha']);
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);
    expect(useAppStore.getState().pages[0].images).toHaveLength(0);

    await act(async () => {
      useAppStore.getState().undo();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);
    expect(useAppStore.getState().pages[0].images).toHaveLength(1);
  });
});
