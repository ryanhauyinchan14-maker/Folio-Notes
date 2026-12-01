// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { generateRecoveryKey } from '../../../utils/vaultCrypto';
import { HomeShelf } from '../HomeShelf';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function waitForUi(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    if (predicate()) return;
  }
}

describe('Google Photos-Style Mass Delete Selection on HomeShelf', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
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
      await useAppStore.getState().navigateToFolder(null);
      await useAppStore.getState().initApp();
      await db.notebooks.clear();
      await db.pages.clear();
      await useAppStore.getState().refreshShelf();
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    await useAppStore.getState().closeNotebook();
  });

  it('places the garbage can toggle after Import .folio, toggles top-right card checkboxes & exits on Escape or Cancel', async () => {
    const pinnedDoc = await useAppStore.getState().createNotebook({
      title: 'Pinned Sheet',
      mode: 'notes',
      folderId: null,
      cover: COVER_PRESETS[0].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    await useAppStore.getState().togglePinNotebook(pinnedDoc.id);

    const canvasNb = await useAppStore.getState().createNotebook({
      title: 'Scratchpad Canvas',
      mode: 'notebook',
      folderId: null,
      cover: COVER_PRESETS[1].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });

    await act(async () => {
      root.render(<HomeShelf />);
    });

    // Quick-create row has garbage can button right after Import .folio
    const quickCreateRow = container.querySelector('[data-testid="quick-create-row"]')!;
    const buttonsInRow = Array.from(quickCreateRow.querySelectorAll('button'));
    const importIdx = buttonsInRow.findIndex(
      (b) => b.getAttribute('data-testid') === 'import-folio-btn',
    );
    const trashToggleIdx = buttonsInRow.findIndex(
      (b) => b.getAttribute('data-testid') === 'shelf-mass-delete-toggle-btn',
    );
    expect(importIdx).toBeGreaterThan(-1);
    expect(trashToggleIdx).toBe(importIdx + 1);

    // Before activating selection mode: no checkboxes and no action bar
    expect(container.querySelector('[data-testid="mass-delete-action-bar"]')).toBeNull();
    expect(
      container.querySelector(`[data-testid="notebook-select-checkbox-${pinnedDoc.id}"]`),
    ).toBeNull();
    expect(
      container.querySelector(`button[aria-label="Notebook options for ${canvasNb.title}"]`),
    ).not.toBeNull();

    // Enter selection mode
    const toggleBtn = buttonsInRow[trashToggleIdx];
    await act(async () => {
      toggleBtn.click();
    });

    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-testid="mass-delete-action-bar"]')).not.toBeNull();
    expect(
      container.querySelector(`[data-testid="notebook-select-checkbox-${pinnedDoc.id}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(`[data-testid="notebook-select-checkbox-${canvasNb.id}"]`),
    ).not.toBeNull();
    // Per-card options "..." menu is hidden while selecting
    expect(
      container.querySelector(`button[aria-label="Notebook options for ${canvasNb.title}"]`),
    ).toBeNull();

    // Escape exits selection mode
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[data-testid="mass-delete-action-bar"]')).toBeNull();
    expect(
      container.querySelector(`[data-testid="notebook-select-checkbox-${canvasNb.id}"]`),
    ).toBeNull();

    // Re-enter and exit via Cancel button
    await act(async () => {
      toggleBtn.click();
    });
    expect(container.querySelector('[data-testid="mass-delete-action-bar"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mass-delete-cancel-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="mass-delete-action-bar"]')).toBeNull();
  });

  it('supports clicking cards/checkboxes, Shift+Click range select, Select All, and batch delete with Undo toast', async () => {
    const nb1 = await useAppStore.getState().createNotebook({
      title: 'Book One',
      folderId: null,
      cover: COVER_PRESETS[0].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    await new Promise((r) => setTimeout(r, 15));
    const nb2 = await useAppStore.getState().createNotebook({
      title: 'Book Two',
      folderId: null,
      cover: COVER_PRESETS[1].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    await new Promise((r) => setTimeout(r, 15));
    const nb3 = await useAppStore.getState().createNotebook({
      title: 'Book Three',
      folderId: null,
      cover: COVER_PRESETS[2].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    await new Promise((r) => setTimeout(r, 15));
    const nbKeep = await useAppStore.getState().createNotebook({
      title: 'Book Keeper',
      folderId: null,
      cover: COVER_PRESETS[3].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });

    await act(async () => {
      root.render(<HomeShelf />);
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="shelf-mass-delete-toggle-btn"]')!
        .click();
    });

    // Clicking the card surface in selection mode toggles selection instead of opening the notebook
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(`[data-testid="book-card-open-surface-${nb1.id}"]`)!
        .click();
    });
    expect(useAppStore.getState().activeNotebook).toBeNull();
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nb1.id}"]`)?.getAttribute('data-selected'),
    ).toBe('true');
    expect(container.querySelector('[data-testid="mass-delete-count"]')?.textContent).toBe(
      '1 selected',
    );

    // Shift+Click on nb3's top-right checkbox selects the inclusive range (nb3, nb2, nb1)
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(`[data-testid="notebook-select-checkbox-${nb3.id}"]`)!
        .dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    });
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nb2.id}"]`)?.getAttribute('data-selected'),
    ).toBe('true');
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nb3.id}"]`)?.getAttribute('data-selected'),
    ).toBe('true');
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nbKeep.id}"]`)?.getAttribute('data-selected'),
    ).toBe('false');
    expect(container.querySelector('[data-testid="mass-delete-count"]')?.textContent).toBe(
      '3 selected',
    );

    // Select All / Deselect All verification
    const selectAllBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="mass-delete-select-all-btn"]',
    )!;
    await act(async () => {
      selectAllBtn.click();
    });
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nbKeep.id}"]`)?.getAttribute('data-selected'),
    ).toBe('true');
    expect(selectAllBtn.textContent).toBe('Deselect All');

    // Deselect nbKeep using its checkbox so only nb1..nb3 remain selected
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(`[data-testid="notebook-select-checkbox-${nbKeep.id}"]`)!
        .click();
    });
    expect(
      container.querySelector(`[data-testid="book-tilt-card-${nbKeep.id}"]`)?.getAttribute('data-selected'),
    ).toBe('false');

    // Confirm batch delete
    const deleteBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="mass-delete-confirm-btn"]',
    )!;
    expect(deleteBtn.textContent).toContain('Delete (3)');
    await act(async () => {
      deleteBtn.click();
    });

    await waitForUi(() => container.querySelector('[data-testid="mass-delete-action-bar"]') === null);
    expect(await db.notebooks.get(nb1.id)).toBeUndefined();
    expect(await db.notebooks.get(nb2.id)).toBeUndefined();
    expect(await db.notebooks.get(nb3.id)).toBeUndefined();
    expect(await db.notebooks.get(nbKeep.id)).toBeDefined();

    // Moved to Trash and undo toast is visible
    expect(await db.trashedNotebooks.get(nb1.id)).toBeDefined();
    expect(await db.trashedNotebooks.get(nb2.id)).toBeDefined();
    expect(await db.trashedNotebooks.get(nb3.id)).toBeDefined();
    expect(container.querySelector('[data-testid="delete-undo-toast"]')).not.toBeNull();
  });

  it('requires Vault Password when mass deletion selection includes a locked Doc', async () => {
    const unlockedCanvas = await useAppStore.getState().createNotebook({
      title: 'Regular Sketch',
      mode: 'notebook',
      folderId: null,
      cover: COVER_PRESETS[0].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    const lockedDoc = await useAppStore.getState().createNotebook({
      title: 'Top Secret Doc',
      mode: 'notes',
      folderId: null,
      cover: COVER_PRESETS[1].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    await useAppStore
      .getState()
      .setupVaultAndMaybeLockNotebook('MassVault99!', generateRecoveryKey(), lockedDoc.id);

    await act(async () => {
      root.render(<HomeShelf />);
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="shelf-mass-delete-toggle-btn"]')!
        .click();
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="mass-delete-select-all-btn"]')!
        .click();
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="mass-delete-confirm-btn"]')!
        .click();
    });

    // Opens Vault password modal for delete-many
    await waitForUi(() => Boolean(container.querySelector('#unlock-notebook-title')));
    expect(container.querySelector('#unlock-notebook-title')?.textContent).toBe(
      'Delete Selected Items',
    );
    expect(container.querySelector('[data-testid="unlock-delete-warning"]')?.textContent).toContain(
      '1 Vault locked Doc',
    );

    // Wrong password rejects & leaves BOTH items untouched
    await act(async () => {
      setInputValue(container.querySelector<HTMLInputElement>('#unlock-vault-password')!, 'wrong-pw');
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="unlock-confirm-delete-btn"]')!
        .click();
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="unlock-error-message"]')));
    expect(await db.notebooks.get(unlockedCanvas.id)).toBeDefined();
    expect(await db.notebooks.get(lockedDoc.id)).toBeDefined();

    // Correct password deletes both items cleanly and exits selection mode
    await act(async () => {
      setInputValue(
        container.querySelector<HTMLInputElement>('#unlock-vault-password')!,
        'MassVault99!',
      );
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="unlock-confirm-delete-btn"]')!
        .click();
    });

    await waitForUi(() => container.querySelector('#unlock-notebook-title') === null);
    await waitForUi(() => container.querySelector('[data-testid="mass-delete-action-bar"]') === null);
    expect(await db.notebooks.get(unlockedCanvas.id)).toBeUndefined();
    expect(await db.notebooks.get(lockedDoc.id)).toBeUndefined();
    const trashedLocked = await db.trashedNotebooks.get(lockedDoc.id);
    expect(trashedLocked?.notebook.isLocked).toBe(true);
    expect(trashedLocked?.pages[0].encryptedStrokes?.ciphertext).toBeTruthy();
  });
});
