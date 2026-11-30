// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import JSZip from 'jszip';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../constants/covers';
import { db } from '../../db/database';
import { repository } from '../../db/repository';
import { useAppStore } from '../../store/useAppStore';
import type { Page, SlideGraphicElement } from '../../types/notes';
import { SlidesEditor } from '../../components/slides/SlidesEditor';
import {
  buildGraphicSvgDataUrl,
  CANVA_COMPOUND_PRESETS,
  CANVA_GRAPHIC_PRESET_MAP,
  CANVA_GRAPHIC_PRESETS,
  createSlideGraphicElement,
  searchCanvaCatalog,
} from '../canvaElementsCatalog';
import { buildPptxBlob } from '../pptxExport';
import {
  deleteSavedCustomElement,
  instantiateSavedCustomElements,
  loadFavoriteElementIds,
  loadRecentElementIds,
  loadSavedCustomElements,
  recordRecentElementId,
  saveCustomElementPreset,
  toggleFavoriteElementId,
} from '../savedSlideElements';
import { createSlideShapeElement, createSlideTextElement } from '../slideLayouts';
import { resolveSlidePaperConfig } from '../slidePresets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setReactInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Folio Studio v2.5.0 — Canva Elements & Saved Library', () => {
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

  it('1. Canva catalog ships 130+ vector elements & 20+ compound templates with keyword search and SVG export URLs', () => {
    expect(CANVA_GRAPHIC_PRESETS.length).toBeGreaterThanOrEqual(130);
    expect(CANVA_COMPOUND_PRESETS.length).toBeGreaterThanOrEqual(20);

    const categories = new Set(CANVA_GRAPHIC_PRESETS.map((g) => g.category));
    expect(categories).toEqual(
      new Set([
        'editorial',
        'gradients',
        'scrapbook',
        'lines',
        'shapes',
        'blobs',
        'icons',
        'badges',
        'frames',
      ]),
    );

    const rocketSearch = searchCanvaCatalog('startup', 'all');
    expect(rocketSearch.graphics.some((g) => g.id === 'icon-rocket')).toBe(true);

    const kpiSearch = searchCanvaCatalog('kpi', 'templates');
    expect(kpiSearch.compounds.some((c) => c.id === 'kpi-card')).toBe(true);

    const rocketPreset = CANVA_GRAPHIC_PRESET_MAP.get('icon-rocket')!;
    const rocketEl = createSlideGraphicElement(rocketPreset, 1920, 1080, 1);
    const svgUrl = buildGraphicSvgDataUrl(rocketEl);
    expect(svgUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(svgUrl)).toContain('<svg');

    // Gradient SVGs emit scoped <defs> gradients cleanly
    const auroraPreset = CANVA_GRAPHIC_PRESET_MAP.get('grad-aurora-peach')!;
    const auroraEl = createSlideGraphicElement(auroraPreset, 1920, 1080, 2);
    const auroraMarkup = decodeURIComponent(buildGraphicSvgDataUrl(auroraEl));
    expect(auroraMarkup).toContain('<radialGradient');
    expect(auroraMarkup).toContain('url(#');
  });

  it('2. savedSlideElements persists favorites, MRU recents, and normalized multi-element saved presets', () => {
    expect(loadFavoriteElementIds()).toEqual([]);
    toggleFavoriteElementId('icon-rocket');
    toggleFavoriteElementId('sticky-note');
    expect(loadFavoriteElementIds()).toEqual(['sticky-note', 'icon-rocket']);
    toggleFavoriteElementId('sticky-note');
    expect(loadFavoriteElementIds()).toEqual(['icon-rocket']);

    recordRecentElementId('line-solid');
    recordRecentElementId('icon-rocket');
    recordRecentElementId('line-solid');
    expect(loadRecentElementIds()).toEqual(['line-solid', 'icon-rocket']);

    const rect = { ...createSlideShapeElement('rect', 1920, 1080, 1), x: 300, y: 200, width: 200, height: 120 };
    const text = { ...createSlideTextElement('heading', 1920, 1080, 2), x: 320, y: 230, width: 160, height: 60, text: 'Callout' };
    const saved = saveCustomElementPreset('My Callout Card', [rect, text]);
    expect(saved).toHaveLength(1);
    expect(saved[0].previewKind).toBe('group');
    // Origin normalized to (0, 0)
    expect(saved[0].elements[0].x).toBe(0);
    expect(saved[0].elements[0].y).toBe(0);
    expect(saved[0].elements[1].x).toBe(20);
    expect(saved[0].elements[1].y).toBe(30);

    const cloned = instantiateSavedCustomElements(loadSavedCustomElements()[0], 1920, 1080, 10);
    expect(cloned).toHaveLength(2);
    expect(cloned[0].id).not.toBe(rect.id);
    expect(cloned[1].id).not.toBe(text.id);
    expect(cloned[0].groupId).toBeTruthy();
    expect(cloned[0].groupId).toBe(cloned[1].groupId);

    deleteSavedCustomElement(saved[0].id);
    expect(loadSavedCustomElements()).toEqual([]);
  });

  it('3. SlidesEditor searches, stars, inserts, recolors, saves to My Saved Elements, clones & inserts stickers', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Canva Studio Deck',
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

    // Switch to Elements tab
    await act(async () => {
      (container.querySelector('[data-testid="slides-rail-tab-elements"]') as HTMLButtonElement).click();
    });

    const searchInput = container.querySelector('[data-testid="slides-elements-search"]') as HTMLInputElement;
    expect(searchInput).not.toBeNull();

    // Filter down to "rocket"
    await act(async () => {
      setReactInputValue(searchInput, 'rocket');
    });

    const rocketBtn = container.querySelector('[data-testid="canva-graphic-icon-rocket"]') as HTMLButtonElement;
    expect(rocketBtn).not.toBeNull();
    expect(container.querySelector('[data-testid="canva-graphic-line-solid"]')).toBeNull();

    // Star the Rocket graphic & insert it
    await act(async () => {
      (container.querySelector('[data-testid="canva-fav-toggle-icon-rocket"]') as HTMLButtonElement).click();
      rocketBtn.click();
    });

    expect(container.querySelector('[data-testid="slide-graphic-icon-rocket"]')).not.toBeNull();

    // Clear search and verify Favorites + Recently Used sections appear
    await act(async () => {
      setReactInputValue(searchInput, '');
    });
    expect(container.querySelector('[data-testid="slides-favorite-elements-section"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="slides-recent-elements-section"]')).not.toBeNull();

    // Recolor selected graphic in SlidesPropertyBar
    const fillInput = container.querySelector('input[aria-label="Graphic fill color"]') as HTMLInputElement;
    expect(fillInput).not.toBeNull();
    await act(async () => {
      setReactInputValue(fillInput, '#123456');
    });

    const activeElsAfterRecolor = useAppStore.getState().pages[0].slideData?.elements ?? [];
    const rocketEl = activeElsAfterRecolor.find(
      (e): e is SlideGraphicElement => e.kind === 'graphic' && e.presetId === 'icon-rocket',
    );
    expect(rocketEl?.fillColor.toLowerCase()).toBe('#123456');

    // Save recolored graphic to My Saved Elements
    const saveBtn = container.querySelector('[data-testid="slides-save-element-btn"]') as HTMLButtonElement;
    expect(saveBtn).not.toBeNull();
    await act(async () => {
      saveBtn.click();
    });

    const savedSection = container.querySelector('[data-testid="slides-saved-elements-section"]');
    expect(savedSection).not.toBeNull();
    const savedCards = loadSavedCustomElements();
    expect(savedCards).toHaveLength(1);
    expect((savedCards[0].elements[0] as SlideGraphicElement).fillColor.toLowerCase()).toBe('#123456');
    const savedPreview = container.querySelector(
      `[data-testid="slides-saved-preview-${savedCards[0].id}"]`,
    );
    expect(savedPreview).not.toBeNull();
    expect(savedPreview?.querySelector('svg')).not.toBeNull();

    // Compound Canva cards render live scaled element thumbnails instead of plain badge chips
    const stickyPreview = container.querySelector('[data-testid="canva-compound-preview-sticky-note"]');
    expect(stickyPreview).not.toBeNull();
    expect(stickyPreview?.textContent).toContain('Key Idea');
    const vsPreview = container.querySelector('[data-testid="canva-compound-preview-vs-comparison"]');
    expect(vsPreview).not.toBeNull();
    expect(vsPreview?.textContent).toContain('VS');

    // Insert a fresh copy from My Saved Elements
    const countBeforeClone = useAppStore.getState().pages[0].slideData?.elements.length ?? 0;
    const savedItemBtn = container.querySelector(
      `[data-testid="slides-saved-element-${savedCards[0].id}"]`,
    ) as HTMLButtonElement;
    expect(savedItemBtn).not.toBeNull();
    await act(async () => {
      savedItemBtn.click();
    });
    const countAfterClone = useAppStore.getState().pages[0].slideData?.elements.length ?? 0;
    expect(countAfterClone).toBe(countBeforeClone + 1);

    // Delete saved preset from library
    await act(async () => {
      (container.querySelector(
        `[data-testid="slides-delete-saved-${savedCards[0].id}"]`,
      ) as HTMLButtonElement).click();
    });
    expect(loadSavedCustomElements()).toEqual([]);

    // Insert a compound Canva template (Sticky Note -> 3 grouped elements)
    const beforeSticky = useAppStore.getState().pages[0].slideData?.elements.length ?? 0;
    await act(async () => {
      (container.querySelector('[data-testid="canva-compound-sticky-note"]') as HTMLButtonElement).click();
    });
    const elsAfterSticky = useAppStore.getState().pages[0].slideData?.elements ?? [];
    expect(elsAfterSticky.length).toBe(beforeSticky + 3);
    const stickyEls = elsAfterSticky.slice(-3);
    expect(stickyEls[0].groupId).toBeTruthy();
    expect(stickyEls.every((e) => e.groupId === stickyEls[0].groupId)).toBe(true);
  });

  it('4. buildPptxBlob exports SlideGraphicElement cleanly into valid slide XML', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const graphic = createSlideGraphicElement(
      CANVA_GRAPHIC_PRESET_MAP.get('shape-heart')!,
      paper.width,
      paper.height,
      1,
    );
    const page: Page = {
      id: 'slide-1',
      notebookId: 'deck-canva',
      paper,
      strokes: [],
      slideData: {
        background: { kind: 'solid', color: '#FFFFFF' },
        speakerNotes: '',
        transition: 'none',
        elements: [graphic],
        inkStrokes: [],
      },
      createdAt: 1,
      updatedAt: 1,
    };

    const blob = await buildPptxBlob('Canva Deck', [page]);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file('ppt/slides/slide1.xml')?.async('string');
    expect(xml).toContain('Heart');
    expect(xml).toContain('prst="heart"');
  });
});
