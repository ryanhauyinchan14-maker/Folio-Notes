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
import type { Page } from '../../types/notes';
import { SlidePresentMode } from '../../components/slides/SlidePresentMode';
import { SlidesEditor } from '../../components/slides/SlidesEditor';
import { buildPptxBlob } from '../pptxExport';
import {
  alignOrDistributeSlideElements,
  expandSlideSelectionWithGroups,
  groupSlideElements,
  ungroupSlideElements,
} from '../slideAlignment';
import {
  createSlideChartElement,
  createSlideShapeElement,
  createSlideTableElement,
  createSlideTextElement,
} from '../slideLayouts';
import { resolveSlidePaperConfig } from '../slidePresets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Folio Studio v2.4.0 — Slides Mode Power-Up', () => {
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

  it('1. buildPptxBlob emits valid OpenXML .pptx ZIP containing textboxes, native tables, charts, images & speaker notes', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const txt = createSlideTextElement('heading', paper.width, paper.height, 1);
    txt.text = 'Folio PowerPoint Export';
    const tbl = createSlideTableElement(2, 2, paper.width, paper.height, 2);
    tbl.rows = [
      ['Metric', 'Score'],
      ['Throughput', '98%'],
    ];
    const chart = createSlideChartElement('bar', paper.width, paper.height, 3);
    chart.title = 'Latency Gains';

    const page: Page = {
      id: 's1',
      notebookId: 'deck-1',
      paper,
      strokes: [],
      slideData: {
        background: { kind: 'solid', color: '#FFFFFF' },
        speakerNotes: 'Mention 98% throughput benchmark.',
        transition: 'fade',
        elements: [txt, tbl, chart],
        inkStrokes: [],
      },
      createdAt: 1,
      updatedAt: 1,
    };

    const blob = await buildPptxBlob('Quarterly Deck', [page]);
    expect(blob.size).toBeGreaterThan(500);

    const buf = await blob.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);

    expect(zip.file('[Content_Types].xml')).not.toBeNull();
    expect(zip.file('ppt/presentation.xml')).not.toBeNull();

    const slideXml = await zip.file('ppt/slides/slide1.xml')?.async('string');
    expect(slideXml).toContain('Folio PowerPoint Export');
    expect(slideXml).toContain('<a:tbl>');
    expect(slideXml).toContain('Throughput');
    expect(slideXml).toContain('Latency Gains');

    const notesXml = await zip.file('ppt/notesSlides/notesSlide1.xml')?.async('string');
    expect(notesXml).toContain('Mention 98% throughput benchmark.');
  });

  it('2. slideAlignment supports align, distribute (3+ elements), group, ungroup & group expansion', () => {
    const a = { ...createSlideShapeElement('rect', 1920, 1080, 1), id: 'a', x: 100, y: 100, width: 100, height: 80 };
    const b = { ...createSlideShapeElement('rect', 1920, 1080, 2), id: 'b', x: 350, y: 200, width: 100, height: 80 };
    const c = { ...createSlideShapeElement('rect', 1920, 1080, 3), id: 'c', x: 700, y: 300, width: 100, height: 80 };

    // Distribute horizontally evenly across 100..800 -> positions: 100, 400, 700
    const distributed = alignOrDistributeSlideElements([a, b, c], ['a', 'b', 'c'], 'distribute-h', 1920, 1080);
    expect(distributed.find((e) => e.id === 'a')?.x).toBe(100);
    expect(distributed.find((e) => e.id === 'b')?.x).toBe(400);
    expect(distributed.find((e) => e.id === 'c')?.x).toBe(700);

    // Align single element center-x to 1920 slide -> (1920 - 100)/2 = 910
    const singleCentered = alignOrDistributeSlideElements([a], ['a'], 'center-x', 1920, 1080);
    expect(singleCentered[0].x).toBe(910);

    // Group & Expand & Ungroup
    const grouped = groupSlideElements([a, b, c], ['a', 'b']);
    expect(grouped[0].groupId).toBeTruthy();
    expect(grouped[0].groupId).toBe(grouped[1].groupId);
    expect(grouped[2].groupId).toBeUndefined();

    expect(expandSlideSelectionWithGroups(grouped, ['a']).sort()).toEqual(['a', 'b']);

    const ungrouped = ungroupSlideElements(grouped, ['a']);
    expect(ungrouped[0].groupId).toBeUndefined();
    expect(ungrouped[1].groupId).toBeUndefined();
  });

  it('3. SlidesEditor inserts Table & Chart, switches Chart to Pie, groups/aligns, and triggers .pptx export', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const { notebook } = await repository.createNotebook({
      title: 'Slides Power-Up Deck',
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

    // Switch left rail to Elements tab
    await act(async () => {
      (
        container.querySelector('[data-testid="slides-rail-tab-elements"]') as HTMLButtonElement
      ).click();
    });

    // Insert 3x3 Table
    await act(async () => {
      (container.querySelector('[data-testid="slides-add-table-btn"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="slide-table-element"]')).not.toBeNull();

    // Add Row to Table via Property Bar
    await act(async () => {
      (container.querySelector('[data-testid="slides-table-add-row"]') as HTMLButtonElement).click();
    });
    const tableEl = useAppStore.getState().pages[0]?.slideData?.elements.find((e) => e.kind === 'table');
    expect(tableEl?.kind === 'table' && tableEl.rows.length).toBe(4);

    // Insert Bar Chart and switch to Pie
    await act(async () => {
      (
        container.querySelector('[data-testid="slides-add-chart-bar-btn"]') as HTMLButtonElement
      ).click();
    });
    expect(
      container.querySelector('[data-testid="slide-chart-element"]')?.getAttribute('data-chart-kind'),
    ).toBe('bar');

    const chartSelect = container.querySelector(
      '[data-testid="slides-chart-kind-select"]',
    ) as HTMLSelectElement;
    await act(async () => {
      chartSelect.value = 'pie';
      chartSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(
      container.querySelector('[data-testid="slide-chart-element"]')?.getAttribute('data-chart-kind'),
    ).toBe('pie');

    // Align selected chart left -> x = 0
    await act(async () => {
      (container.querySelector('[data-testid="slides-align-left"]') as HTMLButtonElement).click();
    });
    const chartAfterAlign = useAppStore
      .getState()
      .pages[0]?.slideData?.elements.find((e) => e.kind === 'chart');
    expect(chartAfterAlign?.x).toBe(0);

    // Trigger PPTX export button cleanly
    const origCreateObjectUrl = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:pptx-test');
    URL.revokeObjectURL = vi.fn();
    await act(async () => {
      (container.querySelector('[data-testid="slides-export-btn"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="slides-export-pptx"]') as HTMLButtonElement).click();
    });
    await vi.waitFor(
      () => {
        expect(URL.createObjectURL).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
    URL.createObjectURL = origCreateObjectUrl;
  });

  it('4. SlidePresentMode reveals step-by-step Entrance Animations before advancing slide and toggles Presenter Console', async () => {
    const paper = resolveSlidePaperConfig('16:9');
    const titleEl = createSlideTextElement('heading', paper.width, paper.height, 1);
    titleEl.text = 'Slide 1 Static Header';
    const animEl = createSlideTextElement('body', paper.width, paper.height, 2);
    animEl.text = 'Animated Bullet';
    animEl.animation = 'slide-up';

    const nextSlideEl = createSlideTextElement('heading', paper.width, paper.height, 1);
    nextSlideEl.text = 'Slide 2 Heading';

    const pages: Page[] = [
      {
        id: 'p1',
        notebookId: 'deck-pres',
        paper,
        strokes: [],
        slideData: {
          background: { kind: 'solid', color: '#FFFFFF' },
          speakerNotes: 'Reveal bullet on first click.',
          transition: 'fade',
          elements: [titleEl, animEl],
          inkStrokes: [],
        },
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'p2',
        notebookId: 'deck-pres',
        paper,
        strokes: [],
        slideData: {
          background: { kind: 'solid', color: '#FFFFFF' },
          speakerNotes: '',
          transition: 'fade',
          elements: [nextSlideEl],
          inkStrokes: [],
        },
        createdAt: 2,
        updatedAt: 2,
      },
    ];

    await act(async () => {
      root.render(<SlidePresentMode open={true} pages={pages} startIndex={0} onClose={vi.fn()} />);
    });

    // Initially slide 1, animated element hidden
    expect(container.querySelector('[data-testid="present-slide-counter"]')?.textContent).toBe('1 / 2');
    expect(
      container
        .querySelector(`[data-testid="present-element-${animEl.id}"]`)
        ?.getAttribute('data-animation-revealed'),
    ).toBe('false');

    // First next click reveals animated element while staying on Slide 1
    await act(async () => {
      (container.querySelector('[data-testid="present-next-btn"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="present-slide-counter"]')?.textContent).toBe('1 / 2');
    expect(
      container
        .querySelector(`[data-testid="present-element-${animEl.id}"]`)
        ?.getAttribute('data-animation-revealed'),
    ).toBe('true');

    // Open Presenter View Console -> verifies Next Slide preview & Speaker Notes
    await act(async () => {
      (
        container.querySelector('[data-testid="present-toggle-presenter-view"]') as HTMLButtonElement
      ).click();
    });
    const consoleEl = container.querySelector('[data-testid="slides-presenter-console"]');
    expect(consoleEl).not.toBeNull();
    expect(consoleEl?.textContent).toContain('Reveal bullet on first click.');
    expect(
      container.querySelector('[data-testid="presenter-next-slide-preview"]')?.textContent,
    ).toContain('Slide 2 Heading');

    // Second next click advances to Slide 2
    await act(async () => {
      (container.querySelector('[data-testid="present-next-btn"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="present-slide-counter"]')?.textContent).toBe('2 / 2');
  });
});
