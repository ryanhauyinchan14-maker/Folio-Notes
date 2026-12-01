// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../../constants/covers';
import { db } from '../../../db/database';
import { renderSlideToCanvas } from '../../../slides/slideExport';
import { createSlideImageElement, createSlideTextElement } from '../../../slides/slideLayouts';
import { DEFAULT_SLIDE_PAPER } from '../../../slides/slidePresets';
import { useAppStore } from '../../../store/useAppStore';
import type { Page, SlideImageElement } from '../../../types/notes';
import { SlidesEditor } from '../SlidesEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makePngFile(name = 'pasted-shot.png'): File {
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1,
    0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 11, 73, 68, 65, 84,
    120, 156, 99, 96, 0, 0, 0, 2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69,
    78, 68, 174, 66, 96, 130,
  ]);
  return new File([pngBytes], name, { type: 'image/png' });
}

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  coords: { clientX: number; clientY: number; shiftKey?: boolean },
): void {
  const evt = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: coords.clientX,
    clientY: coords.clientY,
    button: 0,
    shiftKey: Boolean(coords.shiftKey),
  });
  Object.defineProperty(evt, 'pointerId', { value: 1 });
  Object.defineProperty(evt, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(evt);
}

describe('Slides Mode Image Copy/Paste, Drag-Drop, Aspect Ratio & Export Fidelity', () => {
  let container: HTMLDivElement;
  let root: Root;
  const OriginalImage = globalThis.Image;
  let mockNaturalW = 3840;
  let mockNaturalH = 2160;

  beforeEach(async () => {
    mockNaturalW = 3840;
    mockNaturalH = 2160;
    HTMLElement.prototype.scrollIntoView = vi.fn();
    await db.pdfAssets.clear();
    await db.pages.clear();
    await db.notebooks.clear();
    await db.folders.clear();
    await db.templates.clear();
    await db.trashedNotebooks.clear();

    globalThis.Image = class MockImage {
      naturalWidth = 0;
      naturalHeight = 0;
      width = 0;
      height = 0;
      complete = false;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';
      get src() {
        return this._src;
      }
      set src(val: string) {
        this._src = val;
        this.naturalWidth = mockNaturalW;
        this.naturalHeight = mockNaturalH;
        this.width = mockNaturalW;
        this.height = mockNaturalH;
        this.complete = true;
        queueMicrotask(() => this.onload?.());
      }
    } as unknown as typeof Image;

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      await useAppStore.getState().initApp();
      await useAppStore.getState().createNotebook({
        title: 'Slides Paste Test',
        mode: 'slides',
        slideSizePreset: '16:9',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_SLIDE_PAPER },
        openImmediately: true,
      });
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.Image = OriginalImage;
    await useAppStore.getState().closeNotebook();
    vi.restoreAllMocks();
  });

  it('keeps 1:1 size for small/medium images and exact aspect ratio without distortion for 4K & extreme aspect strips', () => {
    const img600 = createSlideImageElement(
      { dataUrl: 'data:image/png;base64,600', naturalWidth: 600, naturalHeight: 400 },
      1920,
      1080,
      1,
    );
    expect(img600.width).toBe(600);
    expect(img600.height).toBe(400);
    expect(img600.objectFit).toBe('contain');
    expect(img600.borderRadius).toBe(0);

    const img1200 = createSlideImageElement(
      { dataUrl: 'data:image/png;base64,1200', naturalWidth: 1200, naturalHeight: 675 },
      1920,
      1080,
      2,
    );
    expect(img1200.width).toBe(1200);
    expect(img1200.height).toBe(675);

    // 4K 16:9 -> 72% of 1920 = 1382px width -> 1382 x 777.38 (exact 16:9)
    const img4k = createSlideImageElement(
      { dataUrl: 'data:image/png;base64,4k', naturalWidth: 3840, naturalHeight: 2160 },
      1920,
      1080,
      3,
    );
    expect(img4k.naturalWidth).toBe(3840);
    expect(img4k.naturalHeight).toBe(2160);
    expect(img4k.width).toBeCloseTo(1382, 1);
    expect(img4k.height).toBeCloseTo(777.38, 1);
    expect(img4k.width / img4k.height).toBeCloseTo(16 / 9, 3);

    // Wide thin toolbar screenshot (1000x64) keeps exact 1000:64 ratio without min 80px clamp
    const toolbar = createSlideImageElement(
      { dataUrl: 'data:image/png;base64,bar', naturalWidth: 1000, naturalHeight: 64 },
      1920,
      1080,
      4,
    );
    expect(toolbar.width).toBe(1000);
    expect(toolbar.height).toBe(64);

    // Tall thin strip (40x1200) keeps exact 1:30 ratio
    const tall = createSlideImageElement(
      { dataUrl: 'data:image/png;base64,tall', naturalWidth: 40, naturalHeight: 1200 },
      1920,
      1080,
      5,
    );
    expect(tall.height / tall.width).toBeCloseTo(1200 / 40, 2);
  });

  it('pastes external clipboard images with untouched 4K fidelity, prioritizes clipboard image over internal element copy, and respects text editing + Ctrl+Z undo', async () => {
    await act(async () => {
      root.render(<SlidesEditor />);
    });

    const initialCount = useAppStore.getState().pages[0].slideData?.elements.length ?? 0;

    // Paste external 4K image via ClipboardEvent
    const pasteFile = makePngFile('diagram-4k.png');
    const pasteEvt = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: {
        items: { kind: string; type: string; getAsFile: () => File }[];
        files: File[];
      };
    };
    pasteEvt.clipboardData = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => pasteFile }],
      files: [pasteFile],
    };

    await act(async () => {
      window.dispatchEvent(pasteEvt);
    });

    await vi.waitFor(() => {
      const els = useAppStore.getState().pages[0].slideData?.elements ?? [];
      expect(els.length).toBe(initialCount + 1);
    });

    const elsAfterPaste = useAppStore.getState().pages[0].slideData!.elements;
    const pastedEl = elsAfterPaste[elsAfterPaste.length - 1] as SlideImageElement;
    expect(pastedEl.kind).toBe('image');
    expect(pastedEl.naturalWidth).toBe(3840);
    expect(pastedEl.naturalHeight).toBe(2160);
    expect(pastedEl.objectFit).toBe('contain');
    expect(pastedEl.width / pastedEl.height).toBeCloseTo(16 / 9, 3);
    expect(pastedEl.dataUrl).toMatch(/^data:image\/png;base64,/);

    // Copy the image internally (Ctrl+C)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
    });

    // External image in clipboard still takes priority over copied internal slide element
    mockNaturalW = 640;
    mockNaturalH = 360;
    const pasteFile2 = makePngFile('second-shot.png');
    const pasteEvt2 = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: {
        items: { kind: string; type: string; getAsFile: () => File }[];
        files: File[];
      };
    };
    pasteEvt2.clipboardData = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => pasteFile2 }],
      files: [pasteFile2],
    };
    await act(async () => {
      window.dispatchEvent(pasteEvt2);
    });
    await vi.waitFor(() => {
      expect(useAppStore.getState().pages[0].slideData!.elements.length).toBe(initialCount + 2);
    });
    const secondPasted = useAppStore.getState().pages[0].slideData!.elements[
      initialCount + 1
    ] as SlideImageElement;
    expect(secondPasted.naturalWidth).toBe(640);
    expect(secondPasted.naturalHeight).toBe(360);

    // Pasting when clipboard has NO image pastes the internally copied element
    const pasteEmptyEvt = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { items: unknown[]; files: File[] };
    };
    pasteEmptyEvt.clipboardData = { items: [], files: [] };
    await act(async () => {
      window.dispatchEvent(pasteEmptyEvt);
    });
    expect(useAppStore.getState().pages[0].slideData!.elements.length).toBe(initialCount + 3);

    // Ctrl+Z cleanly reverts the pasted slide element
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    });
    expect(useAppStore.getState().pages[0].slideData!.elements.length).toBe(initialCount + 2);

    // Pasting while focused inside a <textarea> (e.g. text editing / speaker notes) must NOT hijack paste
    const tb = createSlideTextElement('body', 1920, 1080, 50);
    await act(async () => {
      const page = useAppStore.getState().pages[0];
      useAppStore.getState().saveSlidePageData(page.id, {
        ...page.slideData!,
        elements: [...page.slideData!.elements, tb],
      });
    });
    const textElDom = container.querySelector<HTMLElement>(`[data-testid="slide-element-${tb.id}"]`)!;
    await act(async () => {
      textElDom.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    const textarea = container.querySelector<HTMLTextAreaElement>(
      `[data-testid="slide-text-editor-${tb.id}"]`,
    )!;
    expect(textarea).not.toBeNull();
    const countBeforeTextareaPaste = useAppStore.getState().pages[0].slideData!.elements.length;
    const taPasteEvt = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: {
        items: { kind: string; type: string; getAsFile: () => File }[];
        files: File[];
      };
    };
    taPasteEvt.clipboardData = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => makePngFile('ignored.png') }],
      files: [makePngFile('ignored.png')],
    };
    await act(async () => {
      textarea.dispatchEvent(taPasteEvt);
    });
    expect(useAppStore.getState().pages[0].slideData!.elements.length).toBe(countBeforeTextareaPaste);
  });

  it('supports drag-and-drop images onto the slide stage, proportional corner resize, and high-quality contain export rendering', async () => {
    mockNaturalW = 800;
    mockNaturalH = 400;
    await act(async () => {
      root.render(<SlidesEditor />);
    });

    const viewport = container.querySelector<HTMLElement>('[data-testid="slide-stage-viewport"]')!;
    const dropFile = makePngFile('dropped-photo.png');
    const dropEvt = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
      dataTransfer: { files: File[]; types: string[] };
    };
    dropEvt.dataTransfer = {
      files: [dropFile],
      types: ['Files'],
    };

    const initialCount = useAppStore.getState().pages[0].slideData!.elements.length;
    await act(async () => {
      viewport.dispatchEvent(dropEvt);
    });
    await vi.waitFor(() => {
      expect(useAppStore.getState().pages[0].slideData!.elements.length).toBe(initialCount + 1);
    });

    const droppedImg = useAppStore.getState().pages[0].slideData!.elements[
      initialCount
    ] as SlideImageElement;
    expect(droppedImg.width).toBe(800);
    expect(droppedImg.height).toBe(400);

    // Proportional corner resize via slide-resize-se preserves 2:1 aspect ratio
    const seHandle = container.querySelector<HTMLElement>('[data-testid="slide-resize-se"]')!;
    expect(seHandle).not.toBeNull();
    await act(async () => {
      dispatchPointer(seHandle, 'pointerdown', { clientX: 100, clientY: 100 });
    });
    await act(async () => {
      dispatchPointer(window, 'pointermove', { clientX: 200, clientY: 115 });
    });
    await act(async () => {
      dispatchPointer(window, 'pointerup', { clientX: 200, clientY: 115 });
    });
    const resized = useAppStore
      .getState()
      .pages[0].slideData!.elements.find((e) => e.id === droppedImg.id) as SlideImageElement;
    expect(resized.width / resized.height).toBeCloseTo(2, 2);

    // Export renderSlideToCanvas enables high smoothing quality & respects objectFit: 'contain'
    const drawImageCalls: Array<number[]> = [];
    const mockCtx = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low' as ImageSmoothingQuality,
      globalAlpha: 1,
      fillStyle: '#FFFFFF',
      strokeStyle: '#000000',
      lineWidth: 1,
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn((...args: unknown[]) => {
        drawImageCalls.push(args.slice(1).map((v) => Number(v)));
      }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    const sampleSlidePage: Page = {
      id: 'export-slide',
      notebookId: 'deck',
      paper: { ...DEFAULT_SLIDE_PAPER },
      strokes: [],
      slideData: {
        background: { kind: 'solid', color: '#FFFFFF' },
        speakerNotes: '',
        transition: 'none',
        elements: [
          {
            ...droppedImg,
            width: 800,
            height: 800, // Square container with 800x400 image under contain -> must letterbox vertically!
            objectFit: 'contain',
          },
        ],
      },
      createdAt: 1,
      updatedAt: 1,
    };

    await renderSlideToCanvas(sampleSlidePage, 1);
    expect(mockCtx.imageSmoothingEnabled).toBe(true);
    expect(mockCtx.imageSmoothingQuality).toBe('high');
    // Contain draws 800x400 centered at y=200 inside 800x800 box
    expect(drawImageCalls[0]).toEqual([0, 200, 800, 400]);
  });
});
