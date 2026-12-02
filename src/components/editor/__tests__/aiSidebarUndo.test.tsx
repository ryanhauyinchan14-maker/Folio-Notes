// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeBoundsFromPoints } from '../../../canvas/geometry';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Stroke } from '../../../types/notes';
import { NotebookEditor } from '../NotebookEditor';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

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
    size: 4,
    opacity: 1,
    simulatePressure: false,
    points,
    bounds: computeBoundsFromPoints(points, 4),
    createdAt: Date.now(),
  };
}

function setTextareaValue(el: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function dispatchPointerDown(target: EventTarget, clientX = 240, clientY = 260): void {
  const Ctor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
  const ev = new Ctor('pointerdown', {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    button: 0,
    buttons: 1,
  });
  Object.defineProperty(ev, 'pointerId', { value: 1 });
  Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(ev);
}

function dispatchCtrlZ(): KeyboardEvent {
  const target = document.activeElement && document.activeElement !== document.body
    ? document.activeElement
    : window;
  const ev = new KeyboardEvent('keydown', {
    key: 'z',
    code: 'KeyZ',
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(ev);
  return ev;
}

describe('Ctrl+Z Page Undo when AI Study Panel is Open', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return {
        left: 0,
        top: 0,
        right: 900,
        bottom: 700,
        width: 900,
        height: 700,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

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
      useAppStore.getState().setGeminiApiKey('AIzaUnitTestKey');
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    await useAppStore.getState().closeNotebook();
    container.remove();
    vi.restoreAllMocks();
  });

  it('1. Bounded Paper Notebook: pointerdown on page blurs AI Study textarea so Ctrl+Z undoes page strokes', async () => {
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'AI Undo Bounded Canvas',
        mode: 'notebook',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
      root.render(<NotebookEditor />);
    });

    const pageId = useAppStore.getState().pages[0].id;
    await act(async () => {
      useAppStore.getState().commitNewStroke(pageId, makeStroke('stroke-b1', 80, 90, 200, 180));
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);

    // Open AI Study and focus its prompt textarea with text
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="ai-sidebar-toggle"]')!.click();
    });
    const chatInput = container.querySelector<HTMLTextAreaElement>('[data-testid="ai-chat-input"]')!;
    expect(chatInput).not.toBeNull();
    await act(async () => {
      chatInput.focus();
      setTextareaValue(chatInput, 'Draft question in AI Study');
    });
    expect(document.activeElement).toBe(chatInput);

    // Draw/tap back on the bounded page canvas -> blurs AI textarea
    const canvas = container.querySelector<HTMLElement>('[data-testid="active-canvas-1"]')!;
    await act(async () => {
      dispatchPointerDown(canvas);
    });
    expect(document.activeElement).not.toBe(chatInput);

    // Ctrl+Z now undoes the page stroke cleanly
    await act(async () => {
      dispatchCtrlZ();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);
  });

  it('2. Infinite Whiteboard: pointerdown on whiteboard blurs AI Study textarea so Ctrl+Z undoes whiteboard strokes', async () => {
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'AI Undo Whiteboard',
        mode: 'whiteboard',
        folderId: null,
        cover: COVER_PRESETS[1].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
      root.render(<NotebookEditor />);
    });

    const pageId = useAppStore.getState().pages[0].id;
    await act(async () => {
      useAppStore.getState().commitNewStroke(pageId, makeStroke('stroke-w1', 120, 140, 260, 220));
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="ai-sidebar-toggle"]')!.click();
    });
    const chatInput = container.querySelector<HTMLTextAreaElement>('[data-testid="ai-chat-input"]')!;
    await act(async () => {
      chatInput.focus();
      setTextareaValue(chatInput, 'Explain parabola vertex');
    });
    expect(document.activeElement).toBe(chatInput);

    const wbCanvas = container.querySelector<HTMLElement>('[data-testid="active-canvas-1"]')!;
    await act(async () => {
      dispatchPointerDown(wbCanvas);
    });
    expect(document.activeElement).not.toBe(chatInput);

    await act(async () => {
      dispatchCtrlZ();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);
  });

  it('3. Empty vs non-empty AI Study input: Ctrl+Z undoes on page when AI input is empty, preserves native undo when typing', async () => {
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'AI Input Pass-Through Undo',
        mode: 'notebook',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
      root.render(<NotebookEditor />);
    });

    const pageId = useAppStore.getState().pages[0].id;
    await act(async () => {
      useAppStore.getState().commitNewStroke(pageId, makeStroke('stroke-p1', 60, 70, 180, 150));
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="ai-sidebar-toggle"]')!.click();
    });
    const chatInput = container.querySelector<HTMLTextAreaElement>('[data-testid="ai-chat-input"]')!;

    // Non-empty text in AI textarea -> Ctrl+Z does NOT undo page stroke (preserves typing undo)
    await act(async () => {
      chatInput.focus();
      setTextareaValue(chatInput, 'explain step 2');
    });
    await act(async () => {
      dispatchCtrlZ();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(1);

    // Empty AI textarea (e.g. just submitted prompt) -> Ctrl+Z undoes page stroke
    await act(async () => {
      setTextareaValue(chatInput, '');
      chatInput.focus();
    });
    await act(async () => {
      dispatchCtrlZ();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);
  });

  it('4. Keeps an active in-page textbox focused when clicking inside it in editor-canvas-viewport', async () => {
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'In-Page Textbox Focus Preservation',
        mode: 'notebook',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
      root.render(<NotebookEditor />);
    });

    const pageId = useAppStore.getState().pages[0].id;
    await act(async () => {
      useAppStore.getState().spawnTextbox({
        pageId,
        x: 120,
        y: 120,
        initialText: 'Keep me focused',
      });
    });

    const tbTextarea = container.querySelector<HTMLTextAreaElement>(
      '[data-testid="editor-canvas-viewport"] textarea',
    )!;
    expect(tbTextarea).not.toBeNull();
    await act(async () => {
      tbTextarea.focus();
      dispatchPointerDown(tbTextarea, 130, 130);
    });
    expect(document.activeElement).toBe(tbTextarea);
  });

  it('5. Clicking BottomDocks blurs AI Study input & clears AI text selection, while clicking inside AI Study or ContextualSubBar preserves focus', async () => {
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'AI Click-Off Chrome & Textbox Preservation',
        mode: 'notebook',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
      root.render(<NotebookEditor />);
    });

    const pageId = useAppStore.getState().pages[0].id;
    await act(async () => {
      useAppStore.getState().commitNewStroke(pageId, makeStroke('stroke-c1', 90, 100, 210, 190));
      container.querySelector<HTMLButtonElement>('[data-testid="ai-sidebar-toggle"]')!.click();
    });

    const aiSidebar = container.querySelector<HTMLElement>('[data-testid="ai-sidebar"]')!;
    const chatInput = container.querySelector<HTMLTextAreaElement>('[data-testid="ai-chat-input"]')!;

    // Focus AI chat input and click inside AI sidebar -> keeps focus
    await act(async () => {
      chatInput.focus();
      setTextareaValue(chatInput, 'Keep focus inside AI');
      dispatchPointerDown(aiSidebar, 820, 300);
    });
    expect(document.activeElement).toBe(chatInput);

    // Clicking a BottomDocks tool button (which calls preventDefault on mousedown) blurs AI chat input
    const eraserBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Eraser"]')!;
    expect(eraserBtn).not.toBeNull();
    await act(async () => {
      dispatchPointerDown(eraserBtn, 200, 650);
      eraserBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      eraserBtn.click();
    });
    expect(document.activeElement).not.toBe(chatInput);
    expect(useAppStore.getState().activeTool).toBe('eraser');

    // Ctrl+Z works immediately after clicking the tool dock
    await act(async () => {
      dispatchCtrlZ();
    });
    expect(useAppStore.getState().pages[0].strokes).toHaveLength(0);

    // Highlighted text inside AI Study gets cleared when pointerdown occurs on the drawing board
    const textHolder = container.querySelector<HTMLElement>('[data-testid="ai-sidebar"] h2')!;
    const range = document.createRange();
    range.selectNodeContents(textHolder);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    expect(sel.isCollapsed).toBe(false);

    const canvas = container.querySelector<HTMLElement>('[data-testid="active-canvas-1"]')!;
    await act(async () => {
      dispatchPointerDown(canvas, 220, 220);
    });
    expect(window.getSelection()?.isCollapsed).toBe(true);

    // Clicking ContextualSubBar formatting button while editing an in-page textbox does NOT blur the textbox
    await act(async () => {
      useAppStore.getState().spawnTextbox({
        pageId,
        x: 110,
        y: 110,
        initialText: 'In-page text stays focused',
      });
    });
    const tbTextarea = container.querySelector<HTMLTextAreaElement>(
      '[data-testid="editor-canvas-viewport"] textarea',
    )!;
    const decFontBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="contextual-subbar"] button[aria-label="Decrease font size"]',
    )!;
    expect(tbTextarea).not.toBeNull();
    expect(decFontBtn).not.toBeNull();

    await act(async () => {
      tbTextarea.focus();
      dispatchPointerDown(decFontBtn, 320, 90);
      decFontBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(tbTextarea);
  });
});
