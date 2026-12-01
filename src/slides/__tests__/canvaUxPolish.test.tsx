// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getImagesInLasso, getTextboxesInLasso } from '../../canvas/geometry';
import { SlidesEditor } from '../../components/slides/SlidesEditor';
import { COVER_PRESETS } from '../../constants/covers';
import { db } from '../../db/database';
import { repository } from '../../db/repository';
import { useAppStore } from '../../store/useAppStore';
import type { PageImage, Textbox } from '../../types/notes';
import { resolveSlidePaperConfig } from '../slidePresets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY = 240,
  button = 0,
): void {
  const evt =
    typeof PointerEvent !== 'undefined'
      ? new PointerEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button })
      : Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button }), {
          pointerType: 'mouse',
        });
  target.dispatchEvent(evt);
}

describe('Folio Studio v2.6.1 — Canva Floating Box, Lasso Image Grab & Resizable Drawer', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    await db.audioClips.clear();
    await db.flashcards.clear();
    await db.pdfAssets.clear();
    await db.pages.clear();
    await db.notebooks.clear();
    await db.folders.clear();
    await db.templates.clear();
    await db.trashedNotebooks.clear();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      await useAppStore.getState().initApp();
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    await useAppStore.getState().closeNotebook();
    vi.restoreAllMocks();
  });

  it('1. getImagesInLasso & getTextboxesInLasso capture encircled, overlapped, and interior-lassoed items', () => {
    const imgInside: PageImage = {
      id: 'img-inside',
      dataUrl: 'data:image/png;base64,AA==',
      x: 100,
      y: 100,
      width: 120,
      height: 100,
      naturalWidth: 120,
      naturalHeight: 100,
      borderRadius: 0,
      opacity: 1,
      zIndex: 1,
      crop: { x: 0, y: 0, width: 1, height: 1 },
      flipX: false,
      flipY: false,
      createdAt: 1,
      updatedAt: 1,
    };
    const imgLarge: PageImage = {
      ...imgInside,
      id: 'img-large',
      x: 400,
      y: 400,
      width: 500,
      height: 400,
    };
    const imgOutside: PageImage = {
      ...imgInside,
      id: 'img-outside',
      x: 1100,
      y: 1100,
      width: 100,
      height: 100,
    };

    // Lasso encircling imgInside
    const polyAround = [
      { x: 80, y: 80 },
      { x: 240, y: 80 },
      { x: 240, y: 220 },
      { x: 80, y: 220 },
    ];
    expect(getImagesInLasso(polyAround, [imgInside, imgLarge, imgOutside])).toEqual(['img-inside']);

    // Lasso drawn inside large image
    const polyInner = [
      { x: 520, y: 520 },
      { x: 640, y: 520 },
      { x: 640, y: 640 },
      { x: 520, y: 640 },
    ];
    expect(getImagesInLasso(polyInner, [imgInside, imgLarge, imgOutside])).toEqual(['img-large']);

    const tb: Textbox = {
      id: 'tb-1',
      x: 95,
      y: 95,
      text: 'Hello Lasso',
      fontSize: 16,
      fontFamily: 'sans',
      color: '#072D59',
      bold: false,
      italic: false,
      wrapWidth: 130,
      createdAt: 1,
      updatedAt: 1,
    };
    expect(getTextboxesInLasso(polyAround, [tb])).toEqual(['tb-1']);
    expect(getTextboxesInLasso(polyInner, [tb])).toEqual([]);
  });

  it('2. Left-clicking a slide element reveals floating quick bar & Canva context box (Copy/Paste/Full Width/Full Slide/Delete)', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Canva Context Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover: { ...COVER_PRESETS[0].cover },
      paper,
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(notebook.id);
      root.render(<SlidesEditor />);
    });

    const initialEls = useAppStore.getState().pages[0].slideData?.elements ?? [];
    expect(initialEls.length).toBeGreaterThan(0);
    const firstEl = initialEls[0];

    // Left-click element -> selects & displays floating quick-action bar
    const elNode = container.querySelector(`[data-testid="slide-element-${firstEl.id}"]`) as HTMLElement;
    expect(elNode).not.toBeNull();
    await act(async () => {
      dispatchPointer(elNode, 'pointerdown', 200, 200, 0);
      dispatchPointer(window, 'pointerup', 200, 200, 0);
    });

    const floatingBar = container.querySelector('[data-testid="slide-element-floating-bar"]');
    expect(floatingBar).not.toBeNull();

    // Open Canva context menu via More button
    await act(async () => {
      (container.querySelector('[data-testid="slide-element-more-btn"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="slide-context-menu"]')).not.toBeNull();

    // Expand to full width -> x=0, width=slideWidth
    await act(async () => {
      (container.querySelector('[data-testid="slide-ctx-full-width"]') as HTMLButtonElement).click();
    });
    const afterWidth = useAppStore.getState().pages[0].slideData?.elements.find((e) => e.id === firstEl.id)!;
    expect(afterWidth.x).toBe(0);
    expect(afterWidth.width).toBe(paper.width);

    // Right-click element -> Copy -> then open menu -> Paste -> creates a clone
    await act(async () => {
      elNode.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 220 }),
      );
    });
    await act(async () => {
      (container.querySelector('[data-testid="slide-ctx-copy"]') as HTMLButtonElement).click();
    });

    const countBeforePaste = useAppStore.getState().pages[0].slideData?.elements.length ?? 0;
    await act(async () => {
      (container.querySelector('[data-testid="slide-element-more-btn"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="slide-ctx-paste"]') as HTMLButtonElement).click();
    });
    const elsAfterPaste = useAppStore.getState().pages[0].slideData?.elements ?? [];
    expect(elsAfterPaste.length).toBe(countBeforePaste + 1);

    // Set pasted element as full slide -> x=0, y=0, width=paper.width, height=paper.height
    await act(async () => {
      (container.querySelector('[data-testid="slide-element-more-btn"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="slide-ctx-full-slide"]') as HTMLButtonElement).click();
    });
    const fullSlideEl = useAppStore.getState().pages[0].slideData?.elements.slice(-1)[0]!;
    expect(fullSlideEl.x).toBe(0);
    expect(fullSlideEl.y).toBe(0);
    expect(fullSlideEl.width).toBe(paper.width);
    expect(fullSlideEl.height).toBe(paper.height);

    // Delete via context menu removes it cleanly
    await act(async () => {
      (container.querySelector('[data-testid="slide-element-more-btn"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="slide-ctx-delete"]') as HTMLButtonElement).click();
    });
    expect(useAppStore.getState().pages[0].slideData?.elements.length).toBe(countBeforePaste);
  });

  it('3. SlidesLeftRail drags outward via resize handle, persists width, and resets on double-click', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1440 });
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Resize Rail Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover: { ...COVER_PRESETS[0].cover },
      paper,
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(notebook.id);
      root.render(<SlidesEditor />);
    });

    const drawer = container.querySelector('[data-testid="slides-rail-drawer"]') as HTMLDivElement;
    const handle = container.querySelector('[data-testid="slides-rail-resize-handle"]') as HTMLDivElement;
    expect(drawer).not.toBeNull();
    expect(handle).not.toBeNull();
    expect(drawer.style.width).toBe('288px');

    // Slides property bar stays hidden when nothing is selected, while header & left rail carry the glassy gradient
    const headerEl = container.querySelector('[data-testid="slides-editor-shell"] > header');
    const propBarInitial = container.querySelector('[data-testid="slides-property-bar"]');
    const leftRail = container.querySelector('[data-testid="slides-left-rail"]');
    const activeDesignBtn = container.querySelector('[data-testid="slides-rail-tab-layouts"]');
    expect(headerEl?.className).toContain('folio-glassy-gradient-bar');
    expect(propBarInitial).toBeNull();
    expect(leftRail?.className).toContain('folio-glassy-gradient-rail');
    expect(activeDesignBtn?.className).toContain('folio-glass-active');

    // Selecting an element reveals the property bar with its glassy gradient ribbon
    const firstEl = useAppStore.getState().pages[0].slideData?.elements[0]!;
    const elNode = container.querySelector(`[data-testid="slide-element-${firstEl.id}"]`) as HTMLElement;
    await act(async () => {
      dispatchPointer(elNode, 'pointerdown', 200, 200, 0);
      dispatchPointer(window, 'pointerup', 200, 200, 0);
    });
    const propBarSelected = container.querySelector('[data-testid="slides-property-bar"]');
    expect(propBarSelected).not.toBeNull();
    expect(propBarSelected?.className).toContain('folio-glassy-gradient-ribbon');

    await act(async () => {
      dispatchPointer(handle, 'pointerdown', 350);
      dispatchPointer(window, 'pointermove', 510);
      dispatchPointer(window, 'pointerup', 510);
    });

    expect(drawer.style.width).toBe('448px');
    expect(window.localStorage.getItem('folio_slides_rail_width_v1')).toBe('448');

    await act(async () => {
      handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(drawer.style.width).toBe('288px');
  });

  it('4. Auto-removes empty textboxes in Slides mode when editing finishes', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Empty Textbox Cleanup Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover: { ...COVER_PRESETS[0].cover },
      paper,
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(notebook.id);
      root.render(<SlidesEditor />);
    });

    const initialEls = useAppStore.getState().pages[0].slideData?.elements ?? [];
    const textEl = initialEls.find((e) => e.kind === 'text');
    expect(textEl).toBeDefined();

    // Double-click text element to enter edit mode
    const elNode = container.querySelector(`[data-testid="slide-element-${textEl!.id}"]`) as HTMLElement;
    await act(async () => {
      elNode.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });

    const textarea = container.querySelector(
      `[data-testid="slide-text-editor-${textEl!.id}"]`,
    ) as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();

    // Clear text to whitespace while still editing -> remains on slide while editing
    await act(async () => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
      descriptor?.set?.call(textarea, '   ');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(
      useAppStore.getState().pages[0].slideData?.elements.some((e) => e.id === textEl!.id),
    ).toBe(true);

    // Exiting edit mode via Escape removes the empty textbox cleanly (Canva-style)
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(
      useAppStore.getState().pages[0].slideData?.elements.some((e) => e.id === textEl!.id),
    ).toBe(false);
    expect(container.querySelector('[data-testid="slides-property-bar"]')).toBeNull();
  });

  it('5. Applies clean white + light-green chrome with Olive & Cream/Ivory glassy buttons strictly to Slides mode without touching root navy/crimson tokens', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Clean White & Light Green with Olive Buttons Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover: { ...COVER_PRESETS[0].cover },
      paper,
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(notebook.id);
      root.render(<SlidesEditor />);
    });

    const shell = container.querySelector('[data-testid="slides-editor-shell"]');
    const filmstrip = container.querySelector('[data-testid="slides-filmstrip"]');
    const stageViewport = container.querySelector('[data-testid="slide-stage-viewport"]');
    const modeBadge = container.querySelector('[data-testid="editor-mode-badge"]');
    const firstThumb = container.querySelector('[data-testid="slides-thumb-1"]');
    expect(shell?.className).toContain('folio-slides-theme');
    expect(filmstrip?.className).toContain('folio-slides-filmstrip');
    expect(stageViewport?.className).toContain('folio-slides-stage');
    expect(modeBadge?.className).not.toContain('folio-glass-badge');
    expect(firstThumb?.querySelector('.folio-glass-badge')).toBeNull();

    const indexCss = fs.readFileSync(path.resolve(__dirname, '../../index.css'), 'utf8');
    expect(indexCss).toContain('.folio-slides-theme');
    expect(indexCss).toContain('--surface-canvas: #f7f8f7;');
    expect(indexCss).toContain('rgba(171, 255, 167, 0.24)');
    expect(indexCss).toContain('#3c4b22');
    expect(indexCss).toContain('#566a33');
    expect(indexCss).toContain('#e6dec2');
    expect(indexCss).toContain('#313f1b');
    expect(indexCss).toContain('.folio-slides-theme .folio-btn-crimson');
    expect(indexCss).toContain('.folio-slides-theme .folio-glass-active');
    // Root palette for Drawing Board / Notes / Home Shelf stays untouched
    expect(indexCss).toContain('--navy-900: #072D59;');
    expect(indexCss).toContain('--crimson-500: #FD6E88;');
  });
});
