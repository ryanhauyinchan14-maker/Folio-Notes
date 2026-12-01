// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../../App';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { createDefaultNoteDocumentData, repository } from '../../../db/repository';
import { convertNoteDocToSlides } from '../../../slides/docToSlides';
import { createSlideTextElement } from '../../../slides/slideLayouts';
import { createStarterSlideData, resolveSlidePaperConfig } from '../../../slides/slidePresets';
import { useAppStore } from '../../../store/useAppStore';
import type { NoteDocumentData } from '../../../types/notes';
import { HomeShelf } from '../../shelf/HomeShelf';
import { CommandPaletteModal } from '../../modals/CommandPaletteModal';
import { InsertSketchModal } from '../../modals/InsertSketchModal';
import { NotesEditor } from '../../notes/NotesEditor';
import { SlidesEditor } from '../../slides/SlidesEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fireInput(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Folio Studio v2.2.0 — Studio Unifiers', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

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

  it('1. Pins, color-coded tags, full-text search across Docs/Slides, and Vault-safe exclusion', async () => {
    const cover = { ...COVER_PRESETS[0].cover };

    const docData: NoteDocumentData = {
      ...createDefaultNoteDocumentData(),
      plainText: 'Zero Product Property quadratic factoring lecture notes',
    };
    const { notebook: docNb } = await repository.createNotebook({
      title: 'Calculus Study Doc',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      initialNoteData: docData,
      tags: ['Math', 'Exam'],
    });

    const slidePaper = resolveSlidePaperConfig('16:9');
    const slideBase = createStarterSlideData(slidePaper.width, slidePaper.height, 'Design Review');
    const extraText = createSlideTextElement('body', slidePaper.width, slidePaper.height, 4);
    extraText.text = 'Photonic Waveguide Benchmark Targets';
    const { notebook: slidesNb } = await repository.createNotebook({
      title: 'Optics Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover,
      paper: slidePaper,
      initialSlides: [{ ...slideBase, elements: [...slideBase.elements, extraText] }],
      tags: ['Physics'],
    });

    const { notebook: lockedDoc } = await repository.createNotebook({
      title: 'Private Vault Journal',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      initialNoteData: {
        ...createDefaultNoteDocumentData(),
        plainText: 'TopSecretVaultPhraseNeverLeakInSearch',
      },
      tags: ['Personal'],
    });

    await useAppStore.getState().setupVaultAndMaybeLockNotebook(
      'StrongPass#220',
      'RECOVERY-KEY-STUDIO-UNIFIERS',
      lockedDoc.id,
    );

    const lockedRecord = await db.notebooks.get(lockedDoc.id);
    expect(lockedRecord?.isLocked).toBe(true);
    expect(lockedRecord?.searchSnippet).toBe('');

    await act(async () => {
      await useAppStore.getState().refreshShelf();
      root.render(<HomeShelf />);
    });

    // Pin the Docs item via store toggle and verify Pinned section renders above Library
    await act(async () => {
      await useAppStore.getState().togglePinNotebook(docNb.id);
    });
    expect(container.querySelector('[data-testid="pinned-notebooks-section"]')).not.toBeNull();
    expect(
      container.querySelector(`[data-testid="pinned-notebooks-grid"] [data-testid="book-tilt-card-${docNb.id}"]`),
    ).not.toBeNull();

    // Tag Filter Bar shows Math / Exam / Physics and filters cleanly
    const tagBar = container.querySelector('[data-testid="shelf-tag-filter-bar"]');
    expect(tagBar).not.toBeNull();
    const physicsFilterBtn = container.querySelector(
      '[data-testid="shelf-tag-filter-Physics"]',
    ) as HTMLButtonElement;
    expect(physicsFilterBtn).not.toBeNull();

    await act(async () => {
      physicsFilterBtn.click();
    });
    expect(container.querySelector(`[data-testid="book-tilt-card-${slidesNb.id}"]`)).not.toBeNull();
    expect(container.querySelector(`[data-testid="book-tilt-card-${docNb.id}"]`)).toBeNull();

    // Clear tag filter & search by Slide full-text body phrase
    await act(async () => {
      (container.querySelector('[data-testid="shelf-tag-filter-all"]') as HTMLButtonElement).click();
    });
    const searchInput = container.querySelector(
      '[data-testid="shelf-search-input"]',
    ) as HTMLInputElement;
    expect(searchInput).not.toBeNull();

    await act(async () => {
      fireInput(searchInput, 'Waveguide Benchmark');
    });
    expect(container.querySelector(`[data-testid="book-tilt-card-${slidesNb.id}"]`)).not.toBeNull();
    expect(
      container.querySelector(`[data-testid="card-search-excerpt-${slidesNb.id}"]`)?.textContent,
    ).toContain('Waveguide Benchmark');

    // Vault secret string must NEVER match or appear in HomeShelf or CommandPaletteModal
    await act(async () => {
      fireInput(searchInput, 'TopSecretVaultPhraseNeverLeakInSearch');
    });
    expect(container.querySelector(`[data-testid="book-tilt-card-${lockedDoc.id}"]`)).toBeNull();

    const cmdContainer = document.createElement('div');
    document.body.appendChild(cmdContainer);
    const cmdRoot = createRoot(cmdContainer);
    await act(async () => {
      cmdRoot.render(
        <CommandPaletteModal
          open={true}
          notebooks={useAppStore.getState().notebooks}
          folders={[]}
          customTemplates={[]}
          onClose={vi.fn()}
          onSelectNotebook={vi.fn()}
          onSelectFolder={vi.fn()}
          onLaunchTemplate={vi.fn()}
          onNewNotebook={vi.fn()}
          onNewWhiteboard={vi.fn()}
          onImportPdf={vi.fn()}
          onImportFolio={vi.fn()}
          onNewFolder={vi.fn()}
          onOpenTemplates={vi.fn()}
          onOpenSettings={vi.fn()}
        />,
      );
    });
    const paletteInput = cmdContainer.querySelector(
      '[data-testid="command-palette-modal"] input[type="text"]',
    ) as HTMLInputElement;
    await act(async () => {
      fireInput(paletteInput, 'Zero Product Property');
    });
    expect(cmdContainer.querySelector(`[data-testid="command-item-nb-${docNb.id}"]`)).not.toBeNull();

    await act(async () => {
      fireInput(paletteInput, 'TopSecretVaultPhraseNeverLeakInSearch');
    });
    expect(cmdContainer.querySelector(`[data-testid="command-item-nb-${lockedDoc.id}"]`)).toBeNull();

    await act(async () => {
      cmdRoot.unmount();
    });
    cmdContainer.remove();
  });

  it('2. Cross-Mode Split View pairs Drawing Board + Notes Doc, swaps panes, saves independently, and closes cleanly', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const { notebook: boardNb } = await repository.createNotebook({
      title: 'Linear Algebra PDF',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });
    const { notebook: docNb, firstPage: docPage } = await repository.createNotebook({
      title: 'Proof Summary Doc',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });

    await act(async () => {
      await useAppStore.getState().refreshShelf();
      await useAppStore.getState().openNotebook(boardNb.id);
      await useAppStore.getState().openSplitNotebook(docNb.id);
      root.render(<App />);
    });

    await vi.waitFor(
      () => {
        expect(container.querySelector('[data-testid="studio-split-shell"]')).not.toBeNull();
      },
      { timeout: 3000 },
    );

    const leftBar = container.querySelector('[data-testid="studio-split-bar-left"]');
    const rightBar = container.querySelector('[data-testid="studio-split-bar-right"]');
    expect(leftBar?.textContent).toContain('Linear Algebra PDF');
    expect(rightBar?.textContent).toContain('Proof Summary Doc');

    // Swap panes via button in right bar -> Doc moves Left, Board moves Right
    await act(async () => {
      (
        container.querySelector('[data-testid="studio-split-swap-right"]') as HTMLButtonElement
      ).click();
    });

    expect(
      container.querySelector('[data-testid="studio-split-bar-left"]')?.textContent,
    ).toContain('Proof Summary Doc');
    expect(
      container.querySelector('[data-testid="studio-split-bar-right"]')?.textContent,
    ).toContain('Linear Algebra PDF');

    // Save Note Doc content while it sits in the unfocused split pane (activeNotebook is Drawing Board!)
    expect(useAppStore.getState().activeNotebook?.id).toBe(boardNb.id);
    await act(async () => {
      useAppStore.getState().saveNotePageData(docPage.id, {
        ...createDefaultNoteDocumentData(),
        plainText: 'Eigenvalues saved cleanly from unfocused cross-mode split pane',
      });
    });

    await vi.waitFor(
      async () => {
        const persistedDoc = await db.notebooks.get(docNb.id);
        expect(persistedDoc?.searchSnippet).toContain('Eigenvalues saved cleanly');
      },
      { timeout: 3000 },
    );

    // Close the Drawing Board pane (now right) and verify single-mode Notes Editor renders cleanly
    await act(async () => {
      (
        container.querySelector('[data-testid="studio-split-close-right"]') as HTMLButtonElement
      ).click();
    });

    await vi.waitFor(
      () => {
        expect(container.querySelector('[data-testid="studio-split-shell"]')).toBeNull();
        expect(container.querySelector('[data-testid="notes-editor-shell"]')).not.toBeNull();
      },
      { timeout: 3000 },
    );
  });

  it('3. convertNoteDocToSlides generates Title Hero, chunked bullets, Quote slides, and embedded images offline, plus NotesEditor UI conversion', async () => {
    const noteData: NoteDocumentData = {
      ...createDefaultNoteDocumentData(),
      plainText: 'Quarterly Architecture Review',
      contentJson: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Offline Studio Engineering Brief' }],
          },
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Core Milestones' }],
          },
          {
            type: 'bulletList',
            content: Array.from({ length: 8 }, (_, idx) => ({
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: `Deliverable ${idx + 1}` }],
                },
              ],
            })),
          },
          {
            type: 'blockquote',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Local-first software respects user ownership.' }],
              },
            ],
          },
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Visual Sketch' }],
          },
          {
            type: 'image',
            attrs: {
              src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
              alt: 'Diagram',
            },
          },
        ],
      },
    };

    const result = convertNoteDocToSlides('Architecture Brief', noteData, '16:9');
    // Cover slide + 2 chunked bullets slides (8 items -> 6 + 2) + 1 quote slide + 1 image slide = 5
    expect(result.slides.length).toBe(5);

    const coverTexts = result.slides[0].elements.filter((el) => el.kind === 'text');
    expect(coverTexts[0].kind === 'text' && coverTexts[0].text).toBe('Architecture Brief');
    expect(coverTexts[1].kind === 'text' && coverTexts[1].text).toContain('Engineering Brief');

    expect(
      result.slides[2].elements.some(
        (el) => el.kind === 'text' && el.text.includes('(cont.)'),
      ),
    ).toBe(true);
    expect(
      result.slides[3].elements.some(
        (el) => el.kind === 'text' && el.text.includes('Local-first software'),
      ),
    ).toBe(true);
    expect(result.slides[4].elements.some((el) => el.kind === 'image')).toBe(true);

    // UI action: NotesEditor Export -> Convert & Open Split View
    const { notebook: docNb } = await repository.createNotebook({
      title: 'Brief Source Doc',
      mode: 'notes',
      folderId: null,
      cover: { ...COVER_PRESETS[0].cover },
      paper: { ...DEFAULT_PAPER_CONFIG },
      initialNoteData: noteData,
    });
    await act(async () => {
      await useAppStore.getState().openNotebook(docNb.id);
      root.render(<NotesEditor />);
    });

    const exportBtn = container.querySelector(
      '[data-testid="notes-export-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      exportBtn.click();
    });
    const convertSplitBtn = container.querySelector(
      '[data-testid="notes-convert-to-slides-split-btn"]',
    ) as HTMLButtonElement;
    expect(convertSplitBtn).not.toBeNull();

    await act(async () => {
      convertSplitBtn.click();
    });

    await vi.waitFor(
      () => {
        const st = useAppStore.getState();
        expect(st.splitPane?.notebook.mode).toBe('slides');
        expect(st.splitPane?.pages.length).toBe(5);
      },
      { timeout: 3000 },
    );
  });

  it('4. InsertSketchModal lists unlocked boards only and embeds sketch snapshots into Notes & Slides', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const { notebook: sketchNb } = await repository.createNotebook({
      title: 'Physics Freebody Sketch',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });
    const { notebook: lockedSketch } = await repository.createNotebook({
      title: 'Locked Secret Sketch',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });
    await expect(
      useAppStore.getState().setupVaultAndMaybeLockNotebook(
        'StrongPass#220',
        'RECOVERY-KEY-SKETCH-LOCK',
        lockedSketch.id,
      ),
    ).rejects.toThrow(/only available for Docs/i);
    // Simulate a legacy locked board to verify InsertSketchModal defense-in-depth filtering
    await db.notebooks.update(lockedSketch.id, { isLocked: true });

    await useAppStore.getState().refreshShelf();
    const onInsertMock = vi.fn();

    await act(async () => {
      root.render(
        <InsertSketchModal open={true} onInsert={onInsertMock} onClose={vi.fn()} />,
      );
    });

    await vi.waitFor(
      () => {
        expect(
          container.querySelector(`[data-testid="insert-sketch-board-${sketchNb.id}"]`),
        ).not.toBeNull();
      },
      { timeout: 3000 },
    );

    // Locked drawing board must NEVER be listed
    expect(
      container.querySelector(`[data-testid="insert-sketch-board-${lockedSketch.id}"]`),
    ).toBeNull();

    await act(async () => {
      (
        container.querySelector('[data-testid="insert-sketch-confirm-btn"]') as HTMLButtonElement
      ).click();
    });

    await vi.waitFor(
      () => {
        expect(onInsertMock).toHaveBeenCalledTimes(1);
      },
      { timeout: 3000 },
    );
    const payload = onInsertMock.mock.calls[0][0];
    expect(payload.dataUrl).toMatch(/^data:image\//);
    expect(payload.label).toContain('Physics Freebody Sketch');

    // Also verify SlidesEditor's left rail exposes Insert Canvas Sketch button
    const { notebook: slideNb } = await repository.createNotebook({
      title: 'Sketch Presentation',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover,
      paper: resolveSlidePaperConfig('16:9'),
    });
    await act(async () => {
      await useAppStore.getState().openNotebook(slideNb.id);
      root.render(<SlidesEditor />);
    });
    await act(async () => {
      (
        container.querySelector('[data-testid="slides-rail-tab-elements"]') as HTMLButtonElement
      ).click();
    });
    await act(async () => {
      (
        container.querySelector('[data-testid="slides-elements-insert-sketch-btn"]') as HTMLButtonElement
      ).click();
    });
    await vi.waitFor(
      () => {
        expect(container.querySelector('[data-testid="insert-sketch-modal"]')).not.toBeNull();
      },
      { timeout: 3000 },
    );
    await act(async () => {
      (
        container.querySelector('[data-testid="insert-sketch-confirm-btn"]') as HTMLButtonElement
      ).click();
    });
    await vi.waitFor(
      () => {
        const activeSlide = useAppStore.getState().pages[0]?.slideData;
        expect(activeSlide?.elements.some((el) => el.kind === 'image')).toBe(true);
      },
      { timeout: 3000 },
    );
  });
});
