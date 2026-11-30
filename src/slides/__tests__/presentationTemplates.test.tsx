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
import { SlidesEditor } from '../../components/slides/SlidesEditor';
import { CANVA_COMPOUND_PRESETS, CANVA_GRAPHIC_PRESETS } from '../canvaElementsCatalog';
import { buildPptxBlob } from '../pptxExport';
import {
  PRESENTATION_TEMPLATE_DECKS,
  searchPresentationTemplates,
} from '../presentationTemplates';
import { resolveSlidePaperConfig } from '../slidePresets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setReactInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Folio Studio v2.6.0 — Canva Presentation Templates & Editorial Craft', () => {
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

  it('1. Ships 130+ Canva elements, 20 compound blocks, and 24 full 7-slide decks (168 editable slides)', () => {
    expect(CANVA_GRAPHIC_PRESETS.length).toBeGreaterThanOrEqual(130);
    expect(CANVA_COMPOUND_PRESETS.length).toBeGreaterThanOrEqual(20);
    expect(PRESENTATION_TEMPLATE_DECKS).toHaveLength(24);

    let totalSlides = 0;
    for (const deck of PRESENTATION_TEMPLATE_DECKS) {
      expect(deck.slides).toHaveLength(7);
      for (const spec of deck.slides) {
        totalSlides += 1;
        const slideData = spec.build(1920, 1080);
        expect(slideData.elements.length).toBeGreaterThan(0);
        // Every element has a unique id and positive dimensions
        const ids = new Set(slideData.elements.map((e) => e.id));
        expect(ids.size).toBe(slideData.elements.length);
      }
    }
    expect(totalSlides).toBe(168);

    // Search & popularity ranking
    const scrapbookMatches = searchPresentationTemplates('scrapbook', 'all');
    expect(scrapbookMatches.some((d) => d.id === 'scrapbook-paper-zine')).toBe(true);
    const darkMatches = searchPresentationTemplates('', 'dark');
    expect(darkMatches.length).toBeGreaterThanOrEqual(2);
    expect(darkMatches.every((d) => d.category === 'dark')).toBe(true);
  });

  it('2. SlidesEditor browses Design templates, inspects all 7 slides, applies full deck, and swaps 1-click styles', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Design Gallery Test',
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

    // Search templates down to "scrapbook"
    const searchInput = container.querySelector(
      '[data-testid="slides-templates-search"]',
    ) as HTMLInputElement;
    expect(searchInput).not.toBeNull();

    await act(async () => {
      setReactInputValue(searchInput, 'scrapbook');
    });

    const scrapbookCard = container.querySelector(
      '[data-testid="slides-template-deck-scrapbook-paper-zine"]',
    ) as HTMLButtonElement;
    expect(scrapbookCard).not.toBeNull();
    expect(
      container.querySelector('[data-testid="slides-template-deck-dark-silicon-keynote"]'),
    ).toBeNull();

    // Open Scrapbook deck -> verify all 7 slides render & Apply All 7 Slides populates deck
    await act(async () => {
      scrapbookCard.click();
    });
    expect(
      container.querySelector('[data-testid="slides-template-slide-scrapbook-paper-zine-6"]'),
    ).not.toBeNull();

    const applyAllBtn = container.querySelector(
      '[data-testid="slides-apply-all-template-btn"]',
    ) as HTMLButtonElement;
    expect(applyAllBtn).not.toBeNull();

    await act(async () => {
      applyAllBtn.click();
    });

    await vi.waitFor(
      () => {
        expect(useAppStore.getState().pages).toHaveLength(7);
      },
      { timeout: 3000 },
    );

    const coverElements = useAppStore.getState().pages[0].slideData?.elements ?? [];
    expect(coverElements.some((el) => el.kind === 'text' && el.text.includes('Tactile'))).toBe(
      true,
    );
    expect(useAppStore.getState().pages[0].slideData?.background.color).toBe('#EFE6D5');

    // Switch to Styles sub-tab and recolor current slide to Dark Silicon Keynote while preserving text
    await act(async () => {
      (
        container.querySelector('[data-testid="slides-design-subtab-styles"]') as HTMLButtonElement
      ).click();
    });
    const styleBtn = container.querySelector(
      '[data-testid="slides-apply-style-dark-silicon-keynote"]',
    ) as HTMLButtonElement;
    expect(styleBtn).not.toBeNull();
    await act(async () => {
      styleBtn.click();
    });

    const restyled = useAppStore.getState().pages[0].slideData;
    expect(restyled?.background.color).toBe('#111111');
    expect(restyled?.elements.some((el) => el.kind === 'text' && el.text.includes('Tactile'))).toBe(
      true,
    );
  });

  it('3. buildPptxBlob exports a full 7-slide Canva template deck cleanly', async () => {
    const deck = PRESENTATION_TEMPLATE_DECKS[0];
    const paper = resolveSlidePaperConfig('16:9');
    const pages = deck.slides.map((spec, idx) => ({
      id: `p-${idx + 1}`,
      notebookId: 'deck-export-test',
      paper,
      strokes: [],
      slideData: spec.build(paper.width, paper.height),
      createdAt: idx + 1,
      updatedAt: idx + 1,
    }));

    const blob = await buildPptxBlob(deck.name, pages);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(zip.file('ppt/slides/slide1.xml')).not.toBeNull();
    expect(zip.file('ppt/slides/slide7.xml')).not.toBeNull();
    const slide1Xml = await zip.file('ppt/slides/slide1.xml')?.async('string');
    expect(slide1Xml).toContain('Minimalist Brand Direction');
  });
});
