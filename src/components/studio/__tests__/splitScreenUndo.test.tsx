// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { repository } from '../../../db/repository';
import { createSlideTextElement } from '../../../slides/slideLayouts';
import { createStarterSlideData, resolveSlidePaperConfig } from '../../../slides/slidePresets';
import { useAppStore } from '../../../store/useAppStore';
import { StudioSplitShell } from '../StudioSplitShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function dispatchPointerDown(target: EventTarget): void {
  const evt = new MouseEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    button: 0,
  });
  Object.defineProperty(evt, 'pointerId', { value: 1 });
  Object.defineProperty(evt, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(evt);
}

function fireTextareaInput(textarea: HTMLTextAreaElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  )?.set;
  nativeSetter?.call(textarea, value);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function pressCtrlZ(): void {
  const evt = new KeyboardEvent('keydown', {
    key: 'z',
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  window.dispatchEvent(evt);
}

describe('Split Screen Ctrl+Z Focused Pane Targeting', () => {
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

  it('targets only the focused Drawing Board pane on Ctrl+Z after editing text in Slides, then targets only Slides when re-focused', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const slidePaper = resolveSlidePaperConfig('16:9');
    const starter = createStarterSlideData(slidePaper.width, slidePaper.height, 'Original Heading');
    const titleEl = createSlideTextElement('heading', slidePaper.width, slidePaper.height, 2);
    titleEl.text = 'Initial Slide Title';

    const { notebook: boardNb, firstPage: boardFirstPage } = await repository.createNotebook({
      title: 'Sketch Pad',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });

    const { notebook: slidesNb } = await repository.createNotebook({
      title: 'Lecture Deck',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover,
      paper: slidePaper,
      initialSlides: [{ ...starter, elements: [titleEl] }],
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(boardNb.id);
      await useAppStore.getState().openSplitNotebook(slidesNb.id);
      root.render(<StudioSplitShell />);
    });

    // Wait for lazy SlidesEditor inside split pane to mount
    await vi.waitFor(
      () => {
        expect(container.querySelector('[data-testid="slides-editor-shell"]')).not.toBeNull();
      },
      { timeout: 3000 },
    );

    const leftPane = container.querySelector<HTMLElement>('[data-testid="studio-split-pane-left"]')!;
    const rightPane = container.querySelector<HTMLElement>('[data-testid="studio-split-pane-right"]')!;
    expect(leftPane.getAttribute('data-focused')).toBe('true');

    // 1. Draw a "hat" stroke on the Drawing Board (left pane)
    await act(async () => {
      useAppStore.getState().commitNewStroke(boardFirstPage.id, {
        id: 'hat-stroke-1',
        tool: 'pen',
        brushId: 'fountain',
        color: '#072D59',
        size: 4,
        opacity: 1,
        simulatePressure: true,
        bounds: { minX: 100, minY: 100, maxX: 160, maxY: 120 },
        createdAt: Date.now(),
        points: [
          { x: 100, y: 100, pressure: 0.5 },
          { x: 160, y: 120, pressure: 0.5 },
        ],
      });
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);

    // 2. Equip Slides (right pane), enter inline text editing, type "hello", keeping textarea focused
    await act(async () => {
      dispatchPointerDown(rightPane);
    });
    expect(useAppStore.getState().activePaneSide).toBe('right');
    expect(useAppStore.getState().activeNotebook?.id).toBe(slidesNb.id);

    const slideElNode = rightPane.querySelector<HTMLElement>(
      `[data-testid="slide-element-${titleEl.id}"]`,
    )!;
    expect(slideElNode).not.toBeNull();

    await act(async () => {
      slideElNode.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });

    const textarea = rightPane.querySelector<HTMLTextAreaElement>(
      `[data-testid="slide-text-editor-${titleEl.id}"]`,
    )!;
    expect(textarea).not.toBeNull();
    await act(async () => {
      textarea.focus();
      fireTextareaInput(textarea, 'hello');
    });
    expect(document.activeElement).toBe(textarea);

    // 3. Re-equip Drawing Board (left pane) — must blur unfocused Slides textarea and commit "hello"
    await act(async () => {
      dispatchPointerDown(leftPane);
    });
    expect(useAppStore.getState().activePaneSide).toBe('left');
    expect(useAppStore.getState().activeNotebook?.id).toBe(boardNb.id);
    expect(document.activeElement).not.toBe(textarea);

    const getSlideHeadingText = () => {
      const st = useAppStore.getState();
      const slidePage =
        st.activeNotebook?.id === slidesNb.id ? st.pages[0] : st.splitPane?.pages[0];
      const found = slidePage?.slideData?.elements.find((el) => el.id === titleEl.id);
      return found?.kind === 'text' ? found.text : undefined;
    };
    const getBoardStrokeCount = () => {
      const st = useAppStore.getState();
      const boardPage =
        st.activeNotebook?.id === boardNb.id ? st.pages[0] : st.splitPane?.pages[0];
      return boardPage?.strokes.length ?? 0;
    };

    expect(getSlideHeadingText()).toBe('hello');
    expect(getBoardStrokeCount()).toBe(1);

    // 4. Press Ctrl+Z while Drawing Board is equipped -> undoes Drawing Board stroke, ignores Slides "hello"
    await act(async () => {
      pressCtrlZ();
    });
    expect(getBoardStrokeCount()).toBe(0);
    expect(getSlideHeadingText()).toBe('hello');

    // 5. Equip Slides (right pane) and press Ctrl+Z -> undoes Slides "hello" back to "Initial Slide Title"
    await act(async () => {
      dispatchPointerDown(rightPane);
    });
    expect(useAppStore.getState().activePaneSide).toBe('right');

    // Wait for React effects in SlidesEditor to re-bind keydown after paneRole switch
    await act(async () => {});
    await act(async () => {
      pressCtrlZ();
    });
    expect(getSlideHeadingText()).toBe('Initial Slide Title');
    expect(getBoardStrokeCount()).toBe(0);
  });

  it('keeps Ctrl+Z undo isolated when two Slides decks are open side-by-side in split screen', async () => {
    const cover = { ...COVER_PRESETS[1].cover };
    const slidePaper = resolveSlidePaperConfig('16:9');
    const starterLeft = createStarterSlideData(slidePaper.width, slidePaper.height, 'Left Deck');
    const leftTextEl = createSlideTextElement('heading', slidePaper.width, slidePaper.height, 2);
    leftTextEl.text = 'Left Original';

    const starterRight = createStarterSlideData(slidePaper.width, slidePaper.height, 'Right Deck');
    const rightTextEl = createSlideTextElement('heading', slidePaper.width, slidePaper.height, 2);
    rightTextEl.text = 'Right Original';

    const { notebook: leftNb } = await repository.createNotebook({
      title: 'Left Slides',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover,
      paper: slidePaper,
      initialSlides: [{ ...starterLeft, elements: [leftTextEl] }],
    });

    const { notebook: rightNb } = await repository.createNotebook({
      title: 'Right Slides',
      mode: 'slides',
      slideSizePreset: '16:9',
      folderId: null,
      cover,
      paper: slidePaper,
      initialSlides: [{ ...starterRight, elements: [rightTextEl] }],
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(leftNb.id);
      await useAppStore.getState().openSplitNotebook(rightNb.id);
      root.render(<StudioSplitShell />);
    });

    await vi.waitFor(
      () => {
        expect(container.querySelectorAll('[data-testid="slides-editor-shell"]')).toHaveLength(2);
      },
      { timeout: 3000 },
    );

    const leftPane = container.querySelector<HTMLElement>('[data-testid="studio-split-pane-left"]')!;
    const rightPane = container.querySelector<HTMLElement>('[data-testid="studio-split-pane-right"]')!;

    // Edit left slide
    await act(async () => {
      dispatchPointerDown(leftPane);
      leftPane
        .querySelector<HTMLElement>(`[data-testid="slide-element-${leftTextEl.id}"]`)!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    const leftTextarea = leftPane.querySelector<HTMLTextAreaElement>(
      `[data-testid="slide-text-editor-${leftTextEl.id}"]`,
    )!;
    await act(async () => {
      leftTextarea.focus();
      fireTextareaInput(leftTextarea, 'Left Edited');
    });

    // Switch to right slide (blurs left textarea and commits 'Left Edited') and edit right slide
    await act(async () => {
      dispatchPointerDown(rightPane);
    });
    await act(async () => {
      rightPane
        .querySelector<HTMLElement>(`[data-testid="slide-element-${rightTextEl.id}"]`)!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    const rightTextarea = rightPane.querySelector<HTMLTextAreaElement>(
      `[data-testid="slide-text-editor-${rightTextEl.id}"]`,
    )!;
    await act(async () => {
      rightTextarea.focus();
      fireTextareaInput(rightTextarea, 'Right Edited');
    });

    // Focus left deck again and press Ctrl+Z -> ONLY left deck undoes
    await act(async () => {
      dispatchPointerDown(leftPane);
    });
    await act(async () => {});
    await act(async () => {
      pressCtrlZ();
    });

    const getDeckText = (nbId: string, elId: string) => {
      const st = useAppStore.getState();
      const page = st.activeNotebook?.id === nbId ? st.pages[0] : st.splitPane?.pages[0];
      const found = page?.slideData?.elements.find((el) => el.id === elId);
      return found?.kind === 'text' ? found.text : undefined;
    };

    expect(getDeckText(leftNb.id, leftTextEl.id)).toBe('Left Original');
    expect(getDeckText(rightNb.id, rightTextEl.id)).toBe('Right Edited');
  });
});
