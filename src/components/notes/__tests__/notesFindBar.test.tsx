// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { NotesEditor } from '../NotesEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setReactInputValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function resetDb() {
  await db.folders.clear();
  await db.notebooks.clear();
  await db.pages.clear();
  await db.templates.clear();
  await db.pdfAssets.clear();
  await db.trashedNotebooks.clear();
  useAppStore.setState({
    activeNotebook: null,
    pages: [],
    activePageId: null,
    splitPane: null,
    unlockedMasterKey: null,
  });
}

describe('Docs Mode Ctrl+F Find & Replace', () => {
  let container: HTMLDivElement;
  let root: Root;
  let scrollSpy: ReturnType<typeof vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>>;

  beforeEach(async () => {
    await resetDb();
    scrollSpy = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
    HTMLElement.prototype.scrollIntoView = scrollSpy;
    if (!Range.prototype.getClientRects) {
      Range.prototype.getClientRects = () =>
        [] as unknown as DOMRectList;
    }
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () =>
        ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    await resetDb();
    vi.restoreAllMocks();
  });

  async function mountDocWithSampleContent() {
    await act(async () => {
      await useAppStore.getState().initApp();
      await useAppStore.getState().createNotebook({
        title: 'Searchable Physics Notes',
        mode: 'notes',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        initialNoteData: {
          contentJson: {
            type: 'doc',
            content: [
              {
                type: 'heading',
                attrs: { level: 1 },
                content: [{ type: 'text', text: 'Energy Conservation' }],
              },
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Total ' },
                  { type: 'text', text: 'ene', marks: [{ type: 'bold' }] },
                  { type: 'text', text: 'rgy remains constant, whereas Kinetic Energy scales cleanly.' },
                ],
              },
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Potential energy transforms smoothly.' }],
              },
            ],
          },
          contentHtml:
            '<h1>Energy Conservation</h1><p>Total <strong>ene</strong>rgy remains constant, whereas Kinetic Energy scales cleanly.</p><p>Potential energy transforms smoothly.</p>',
          plainText:
            'Energy Conservation\nTotal energy remains constant, whereas Kinetic Energy scales cleanly.\nPotential energy transforms smoothly.',
          pageStyle: 'paginated',
          pageMargins: 'normal',
          defaultFont: 'Inter, system-ui, sans-serif',
        },
        openImmediately: true,
      });
      root.render(<NotesEditor />);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
  }

  it('opens on Ctrl+F from inside contenteditable, highlights cross-mark matches, cycles/wraps, and scrolls', async () => {
    await mountDocWithSampleContent();

    const prose = container.querySelector<HTMLElement>('[data-testid="notes-tiptap-editor"]')!;
    expect(prose).not.toBeNull();
    prose.focus();

    const ctrlFEvent = new KeyboardEvent('keydown', {
      key: 'f',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      prose.dispatchEvent(ctrlFEvent);
    });
    expect(ctrlFEvent.defaultPrevented).toBe(true);

    const findBar = container.querySelector('[data-testid="notes-find-bar"]');
    expect(findBar).not.toBeNull();
    const findInput = container.querySelector<HTMLInputElement>('[data-testid="notes-find-input"]')!;
    expect(document.activeElement).toBe(findInput);

    // Query "energy" -> 4 matches ("Energy", bold-split "energy", "Energy", "energy")
    await act(async () => {
      setReactInputValue(findInput, 'energy');
    });

    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 4');
    // Match #2 ("ene"+"rgy") spans a bold mark boundary so ProseMirror renders >=4 span nodes for 4 matches
    const decos = container.querySelectorAll('.folio-search-match');
    expect(decos.length).toBeGreaterThanOrEqual(4);
    expect(container.querySelectorAll('.folio-search-match-active').length).toBeGreaterThanOrEqual(1);
    expect(scrollSpy).toHaveBeenCalled();

    // Enter advances to match 2 / 4
    await act(async () => {
      findInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('2 / 4');

    // Shift+Enter steps back to 1 / 4, then wraps around to 4 / 4
    await act(async () => {
      findInput.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 4');

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notes-find-prev-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('4 / 4');

    // Next wraps cleanly back to 1 / 4
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notes-find-next-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 4');
  });

  it('supports Match Case toggle, Escape cleanup without polluting Undo history, and Toolbar Find button', async () => {
    await mountDocWithSampleContent();

    // Open via toolbar Find button
    const toolbarBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="notes-toolbar-find-btn"]',
    )!;
    expect(toolbarBtn).not.toBeNull();
    await act(async () => {
      toolbarBtn.click();
    });

    const findInput = container.querySelector<HTMLInputElement>('[data-testid="notes-find-input"]')!;
    await act(async () => {
      setReactInputValue(findInput, 'Energy');
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 4');

    // Enable Match Case -> only "Energy" (2 matches)
    const caseBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="notes-find-case-btn"]',
    )!;
    await act(async () => {
      caseBtn.click();
    });
    expect(caseBtn.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 2');

    // Escape closes bar & removes highlight decorations
    await act(async () => {
      findInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    });
    expect(container.querySelector('[data-testid="notes-find-bar"]')).toBeNull();
    expect(container.querySelectorAll('.folio-search-match').length).toBe(0);

    // Search actions must not add entries to ProseMirror Undo stack
    const prose = container.querySelector<HTMLElement>('[data-testid="notes-tiptap-editor"]')!;
    const beforeUndo = prose.textContent;
    const undoBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Undo"]')!;
    expect(undoBtn.disabled).toBe(true);
    expect(prose.textContent).toBe(beforeUndo);
  });

  it('prefills query from editor text selection and supports Ctrl+H Replace & Replace All with Undo', async () => {
    await mountDocWithSampleContent();

    const prose = container.querySelector<HTMLElement>('[data-testid="notes-tiptap-editor"]')!;
    prose.focus();
    // Create DOM selection around "constant" and dispatch Ctrl+F
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    let constantNode: Text | null = null;
    while (walker.nextNode()) {
      const n = walker.currentNode as Text;
      if (n.textContent?.includes('constant')) {
        constantNode = n;
        break;
      }
    }
    expect(constantNode).not.toBeNull();

    const range = document.createRange();
    const startIdx = constantNode!.textContent!.indexOf('constant');
    range.setStart(constantNode!, startIdx);
    range.setEnd(constantNode!, startIdx + 'constant'.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    await act(async () => {
      document.dispatchEvent(new Event('selectionchange'));
      await new Promise((r) => setTimeout(r, 20));
    });

    // Open with Ctrl+F -> prefills findInput with selected text ("constant")
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'f',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    const prefilledInput = container.querySelector<HTMLInputElement>(
      '[data-testid="notes-find-input"]',
    )!;
    expect(prefilledInput.value).toBe('constant');

    // Open with Ctrl+H directly into Replace mode
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'h',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    const replaceRow = container.querySelector('[data-testid="notes-replace-row"]');
    expect(replaceRow).not.toBeNull();

    const findInput = container.querySelector<HTMLInputElement>('[data-testid="notes-find-input"]')!;
    await act(async () => {
      setReactInputValue(findInput, 'energy');
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 4');

    const replaceInput = container.querySelector<HTMLInputElement>(
      '[data-testid="notes-replace-input"]',
    )!;
    await act(async () => {
      setReactInputValue(replaceInput, 'power');
    });

    // Replace single match (4 -> 3)
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notes-replace-one-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('1 / 3');
    expect(prose.textContent).toContain('power Conservation');

    // Replace remaining 3 matches in 1 step
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notes-replace-all-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="notes-find-count"]')?.textContent).toBe('0 / 0');
    expect(prose.textContent?.toLowerCase()).not.toContain('energy');

    // Toolbar Undo reverts the Replace All batch cleanly
    const undoBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Undo"]')!;
    expect(undoBtn.disabled).toBe(false);
    await act(async () => {
      undoBtn.click();
    });
    expect(prose.textContent).toContain('Potential energy transforms smoothly.');
  });
});
