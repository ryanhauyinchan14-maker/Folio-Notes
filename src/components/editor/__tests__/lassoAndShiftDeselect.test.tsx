// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeBoundsFromPoints } from '../../../canvas/geometry';
import { useAppStore } from '../../../store/useAppStore';
import type { PageImage, SlideData, SlideElement, Stroke } from '../../../types/notes';
import { SlideStageCanvas } from '../../slides/SlideStageCanvas';
import { NotebookEditor } from '../NotebookEditor';
import { UnifiedSelectionOverlay } from '../UnifiedSelectionOverlay';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  opts: {
    clientX: number;
    clientY: number;
    button?: number;
    buttons?: number;
    pointerId?: number;
    shiftKey?: boolean;
  },
): void {
  const Ctor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
  const ev = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX,
    clientY: opts.clientY,
    button: opts.button ?? 0,
    buttons: opts.buttons ?? (opts.button === 2 ? 2 : 1),
    shiftKey: opts.shiftKey ?? false,
  });
  Object.defineProperty(ev, 'pointerId', { value: opts.pointerId ?? 1 });
  Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(ev);
}

function makeStroke(id: string, x1: number, y1: number, x2: number, y2: number): Stroke {
  const points = [
    { x: x1, y: y1, pressure: 0.5, t: 0 },
    { x: (x1 + x2) / 2, y: (y1 + y2) / 2, pressure: 0.5, t: 20 },
    { x: x2, y: y2, pressure: 0.5, t: 40 },
  ];
  return {
    id,
    tool: 'pen',
    color: '#072D59',
    size: 6,
    opacity: 1,
    simulatePressure: false,
    points,
    bounds: computeBoundsFromPoints(points, 6),
    createdAt: Date.now(),
  };
}

function makeImage(id: string, x: number, y: number, width: number, height: number, zIndex = 1): PageImage {
  return {
    id,
    dataUrl: 'data:image/png;base64,AAA',
    x,
    y,
    width,
    height,
    naturalWidth: width,
    naturalHeight: height,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    borderRadius: 0,
    opacity: 1,
    flipX: false,
    flipY: false,
    zIndex,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

describe('Exact sliver Lasso & Canva-style Shift+Click deselection', () => {
  let container: HTMLDivElement;
  let root: Root;
  const origImage = globalThis.Image;

  beforeEach(async () => {
    window.localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    globalThis.Image = class MockImage {
      naturalWidth = 200;
      naturalHeight = 140;
      width = 200;
      height = 140;
      complete = true;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    } as unknown as typeof Image;

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const testid = this.dataset?.testid;
      if (
        testid === 'active-canvas-1' ||
        testid === 'static-canvas-1' ||
        testid === 'page-surface-1'
      ) {
        return {
          left: 0,
          top: 0,
          right: 816,
          bottom: 1056,
          width: 816,
          height: 1056,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return {
        left: 0,
        top: 0,
        right: 120,
        bottom: 40,
        width: 120,
        height: 40,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      await useAppStore.getState().initApp();
      await useAppStore.getState().createNotebook({
        title: 'Lasso & Shift Notebook',
        folderId: null,
        cover: {
          styleId: 'classic-navy',
          primaryColor: '#1E3A5F',
          accentColor: '#60A5FA',
          pattern: 'spine-band',
        },
        paper: {
          sizePreset: 'letter',
          orientation: 'portrait',
          width: 816,
          height: 1056,
          pattern: 'ruled',
          spacing: 32,
          marginLine: true,
          paperColor: '#FFFFFF',
        },
        openImmediately: true,
      });
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.Image = origImage;
    await useAppStore.getState().closeNotebook();
    vi.restoreAllMocks();
  });

  it('right-click lasso selects strokes and photos when grazing just a tiny sliver', async () => {
    const page = useAppStore.getState().pages[0];
    const longStroke = makeStroke('s-long', 80, 150, 500, 150);
    const largeImg = makeImage('img-large', 120, 260, 260, 180, 1);

    await act(async () => {
      useAppStore.setState({
        pages: [{ ...page, strokes: [longStroke], images: [largeImg] }],
        activeTool: 'pen',
        activePageId: page.id,
        zoom: 1,
      });
      root.render(<NotebookEditor />);
    });

    const activeCanvas = container.querySelector('[data-testid="active-canvas-1"]') as HTMLCanvasElement;
    expect(activeCanvas).not.toBeNull();

    // Right-click lasso slices only a tiny cross-section near x=300 on longStroke (far below 40% points)
    await act(async () => {
      dispatchPointer(activeCanvas, 'pointerdown', {
        clientX: 298,
        clientY: 138,
        button: 2,
        buttons: 2,
        pointerId: 10,
      });
      dispatchPointer(window, 'pointermove', {
        clientX: 304,
        clientY: 162,
        button: 0,
        buttons: 2,
        pointerId: 10,
      });
      dispatchPointer(window, 'pointerup', {
        clientX: 298,
        clientY: 162,
        button: 2,
        buttons: 0,
        pointerId: 10,
      });
    });

    expect(useAppStore.getState().lassoSelection?.strokeIds).toEqual(['s-long']);

    // Dedicated Lasso tool nicks only a corner sliver of largeImg
    await act(async () => {
      useAppStore.getState().setActiveTool('lasso');
      useAppStore.getState().clearSelection();
    });

    await act(async () => {
      dispatchPointer(activeCanvas, 'pointerdown', {
        clientX: 375,
        clientY: 435,
        button: 0,
        buttons: 1,
        pointerId: 11,
      });
      dispatchPointer(activeCanvas, 'pointermove', {
        clientX: 398,
        clientY: 435,
        button: 0,
        buttons: 1,
        pointerId: 11,
      });
      dispatchPointer(activeCanvas, 'pointermove', {
        clientX: 398,
        clientY: 455,
        button: 0,
        buttons: 1,
        pointerId: 11,
      });
      dispatchPointer(activeCanvas, 'pointerup', {
        clientX: 375,
        clientY: 455,
        button: 0,
        buttons: 0,
        pointerId: 11,
      });
    });

    expect(useAppStore.getState().selectedImageIds).toEqual(['img-large']);
  });

  it('Shift+Clicking 2 elements selects both, and Shift+Clicking one again deselects only that one (in Select and Pen modes)', async () => {
    const page = useAppStore.getState().pages[0];
    const img1 = makeImage('img-1', 80, 100, 120, 120, 1);
    const img2 = makeImage('img-2', 260, 100, 120, 120, 2);
    const strokeOnImg1 = makeStroke('s-top', 110, 160, 170, 160);

    await act(async () => {
      useAppStore.setState({
        pages: [{ ...page, images: [img1, img2], strokes: [strokeOnImg1] }],
        activeTool: 'pan',
        activePageId: page.id,
        zoom: 1,
      });
      root.render(<NotebookEditor />);
    });

    // 1. Shift+Click img1 -> selected [img1]
    const hit1 = container.querySelector('[data-testid="image-hit-img-1"]') as HTMLElement;
    await act(async () => {
      dispatchPointer(hit1, 'pointerdown', { clientX: 120, clientY: 140, shiftKey: true });
    });
    expect(useAppStore.getState().selectedImageIds).toEqual(['img-1']);

    // 2. Shift+Click img2 -> selected [img1, img2]
    const hit2 = container.querySelector('[data-testid="image-hit-img-2"]') as HTMLElement;
    await act(async () => {
      dispatchPointer(hit2, 'pointerdown', { clientX: 300, clientY: 140, shiftKey: true });
    });
    expect(useAppStore.getState().selectedImageIds).toEqual(['img-1', 'img-2']);

    // 3. Shift+Click img1 again via UnifiedSelectionOverlay -> only [img2] remains
    const multiBox = container.querySelector('[data-testid="multi-selection-box"]') as HTMLElement;
    expect(multiBox).not.toBeNull();
    await act(async () => {
      dispatchPointer(multiBox, 'pointerdown', { clientX: 120, clientY: 140, shiftKey: true });
    });
    expect(useAppStore.getState().selectedImageIds).toEqual(['img-2']);

    // 4. Switch to Pen tool with [strokeOnImg1, img1, img2] selected; Shift+Click strokeOnImg1 atop img1
    await act(async () => {
      useAppStore.getState().setActiveTool('pen');
      useAppStore.getState().setUnifiedSelection(
        page.id,
        { strokeIds: ['s-top'], textboxIds: [], imageIds: ['img-1', 'img-2'] },
        { expandGroups: false },
      );
    });

    const multiBoxPen = container.querySelector('[data-testid="multi-selection-box"]') as HTMLElement;
    await act(async () => {
      dispatchPointer(multiBoxPen, 'pointerdown', { clientX: 140, clientY: 160, shiftKey: true });
    });
    expect(useAppStore.getState().lassoSelection?.strokeIds ?? []).toEqual([]);
    expect(useAppStore.getState().selectedImageIds).toEqual(['img-1', 'img-2']);

    // 5. Still in Pen mode: Shift+Click img1 -> only img2 remains; then Shift+Click single remaining img2 -> empty
    const multiBoxPen2 = container.querySelector('[data-testid="multi-selection-box"]') as HTMLElement;
    await act(async () => {
      dispatchPointer(multiBoxPen2, 'pointerdown', { clientX: 120, clientY: 140, shiftKey: true });
    });
    expect(useAppStore.getState().selectedImageIds).toEqual(['img-2']);

    const singleImg2Box = container.querySelector('[data-testid="image-box"]') as HTMLElement;
    expect(singleImg2Box).not.toBeNull();
    await act(async () => {
      dispatchPointer(singleImg2Box, 'pointerdown', { clientX: 300, clientY: 140, shiftKey: true });
    });
    expect(useAppStore.getState().selectedImageIds).toEqual([]);
  });

  it('uses clientToWorld and zoom-scaled tolerance in UnifiedSelectionOverlay on zoomed-out canvas', async () => {
    const page = useAppStore.getState().pages[0];
    const s1 = makeStroke('s1', 100, 200, 220, 200);
    const s2 = makeStroke('s2', 600, 200, 720, 200);

    await act(async () => {
      useAppStore.setState({
        pages: [{ ...page, strokes: [s1, s2], images: [], textboxes: [] }],
        activePageId: page.id,
      });
      useAppStore.getState().setUnifiedSelection(
        page.id,
        { strokeIds: ['s1', 's2'], textboxIds: [], imageIds: [] },
        { expandGroups: false },
      );
      root.render(
        <UnifiedSelectionOverlay
          page={useAppStore.getState().pages[0]}
          zoom={0.25}
          isWhiteboard={false}
          clientToWorld={(cx, cy) => ({ x: cx / 0.25, y: cy / 0.25 })}
          onStartMultiDrag={vi.fn()}
        />,
      );
    });

    const box = container.querySelector('[data-testid="lasso-selection-box"]') as HTMLElement;
    expect(box).not.toBeNull();

    // Screen x=40, y=50 maps to world x=160, y=200 (right on s1)
    await act(async () => {
      dispatchPointer(box, 'pointerdown', { clientX: 40, clientY: 50, shiftKey: true });
    });

    expect(useAppStore.getState().lassoSelection?.strokeIds).toEqual(['s2']);
  });

  it('SlideStageCanvas Shift+Click deselects individual/grouped/locked items cleanly without spurious undo', async () => {
    const elements: SlideElement[] = [
      {
        id: 'el-tb',
        kind: 'text',
        x: 40,
        y: 40,
        width: 200,
        height: 80,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
        text: 'Title',
        fontFamily: 'sans',
        fontSize: 24,
        bold: false,
        italic: false,
        color: '#111111',
        align: 'left',
        lineHeight: 1.3,
        padding: 8,
      },
      {
        id: 'el-g1',
        kind: 'shape',
        x: 300,
        y: 60,
        width: 100,
        height: 100,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        shape: 'rect',
        fillColor: '#FF0000',
        strokeColor: '#000000',
        strokeWidth: 2,
        cornerRadius: 0,
        groupId: 'grp-1',
      },
      {
        id: 'el-g2',
        kind: 'shape',
        x: 420,
        y: 60,
        width: 100,
        height: 100,
        rotation: 0,
        opacity: 1,
        zIndex: 3,
        shape: 'circle',
        fillColor: '#0000FF',
        strokeColor: '#000000',
        strokeWidth: 2,
        cornerRadius: 0,
        groupId: 'grp-1',
      },
      {
        id: 'el-locked',
        kind: 'shape',
        x: 600,
        y: 60,
        width: 90,
        height: 90,
        rotation: 0,
        opacity: 1,
        zIndex: 4,
        shape: 'rect',
        fillColor: '#00FF00',
        strokeColor: '#000000',
        strokeWidth: 2,
        cornerRadius: 0,
        locked: true,
      },
    ];

    const slideData: SlideData = {
      background: { kind: 'solid', color: '#FFFFFF' },
      elements,
      speakerNotes: '',
      transition: 'none',
    };

    let selectedIds: string[] = [];
    const onSelectIds = vi.fn((ids: string[]) => {
      selectedIds = ids;
    });
    const onChangeSlideData = vi.fn();

    const renderSlide = async () => {
      await act(async () => {
        root.render(
          <SlideStageCanvas
            slideWidth={960}
            slideHeight={540}
            slideData={slideData}
            selectedIds={selectedIds}
            editingTextId={null}
            drawMode={false}
            drawColor="#111111"
            drawSize={4}
            onSelectIds={onSelectIds}
            onStartEditText={vi.fn()}
            onChangeSlideData={onChangeSlideData}
          />,
        );
      });
    };

    await renderSlide();

    // Shift+Click el-tb -> [el-tb]
    await act(async () => {
      dispatchPointer(container.querySelector('[data-testid="slide-element-el-tb"]')!, 'pointerdown', {
        clientX: 80,
        clientY: 70,
        shiftKey: true,
      });
    });
    expect(selectedIds).toEqual(['el-tb']);
    await renderSlide();

    // Shift+Click grouped el-g1 -> [el-tb, el-g1, el-g2]
    await act(async () => {
      dispatchPointer(container.querySelector('[data-testid="slide-element-el-g1"]')!, 'pointerdown', {
        clientX: 330,
        clientY: 90,
        shiftKey: true,
      });
    });
    expect(selectedIds).toEqual(['el-tb', 'el-g1', 'el-g2']);
    await renderSlide();

    // Shift+Click el-locked -> adds locked item
    await act(async () => {
      dispatchPointer(container.querySelector('[data-testid="slide-element-el-locked"]')!, 'pointerdown', {
        clientX: 620,
        clientY: 90,
        shiftKey: true,
      });
    });
    expect(selectedIds).toEqual(['el-tb', 'el-g1', 'el-g2', 'el-locked']);
    await renderSlide();

    // Shift+Click el-g2 -> removes grp-1 (el-g1 & el-g2), keeps el-tb & el-locked
    await act(async () => {
      dispatchPointer(container.querySelector('[data-testid="slide-element-el-g2"]')!, 'pointerdown', {
        clientX: 440,
        clientY: 90,
        shiftKey: true,
      });
    });
    expect(selectedIds).toEqual(['el-tb', 'el-locked']);
    await renderSlide();

    // Shift+Click el-locked again -> removes el-locked, leaving [el-tb]
    await act(async () => {
      dispatchPointer(container.querySelector('[data-testid="slide-element-el-locked"]')!, 'pointerdown', {
        clientX: 620,
        clientY: 90,
        shiftKey: true,
      });
    });
    expect(selectedIds).toEqual(['el-tb']);
    expect(onChangeSlideData).not.toHaveBeenCalled();
  });
});
