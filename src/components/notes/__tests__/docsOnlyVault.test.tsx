// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../../constants/papers';
import { db } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { DEFAULT_SLIDE_PAPER } from '../../../slides/slidePresets';
import { generateRecoveryKey, hasVaultSetup } from '../../../utils/vaultCrypto';
import { NotebookEditor } from '../../editor/NotebookEditor';
import { HomeShelf } from '../../shelf/HomeShelf';
import { NotesEditor } from '../NotesEditor';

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

describe('Docs-Only Vault Lock', () => {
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
    HTMLElement.prototype.scrollIntoView = vi.fn();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      await useAppStore.getState().navigateToFolder(null);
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

  it('shows Lock Doc ONLY on Docs cards in HomeShelf and omits Lock buttons from Drawing, Whiteboard & Slides', async () => {
    const docNb = await useAppStore.getState().createNotebook({
      title: 'Private Study Doc',
      mode: 'notes',
      folderId: null,
      cover: COVER_PRESETS[0].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    const canvasNb = await useAppStore.getState().createNotebook({
      title: 'Sketch Pad',
      mode: 'notebook',
      folderId: null,
      cover: COVER_PRESETS[1].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: false,
    });
    const wbNb = await useAppStore.getState().createNotebook({
      title: 'Mind Map Board',
      mode: 'whiteboard',
      folderId: null,
      cover: COVER_PRESETS[2].cover,
      paper: { ...DEFAULT_PAPER_CONFIG, width: 1000, height: 1000 },
      openImmediately: false,
    });
    const slidesNb = await useAppStore.getState().createNotebook({
      title: 'Pitch Deck',
      mode: 'slides',
      folderId: null,
      cover: COVER_PRESETS[3].cover,
      paper: { ...DEFAULT_SLIDE_PAPER },
      openImmediately: false,
    });

    await act(async () => {
      root.render(<HomeShelf />);
    });

    // 1. Docs card menu has "Lock Doc"
    const docMenuBtn = container.querySelector<HTMLButtonElement>(
      `button[aria-label="Notebook options for ${docNb.title}"]`,
    )!;
    expect(docMenuBtn).not.toBeNull();
    await act(async () => {
      docMenuBtn.click();
    });
    const docLockBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="notebook-card-lock-btn"]',
    );
    expect(docLockBtn).not.toBeNull();
    expect(docLockBtn?.textContent).toContain('Lock Doc');
    await act(async () => {
      docMenuBtn.click();
    });

    // 2. Non-Doc cards (Drawing Canvas, Whiteboard, Slides) must NOT show Lock button
    for (const nonDoc of [canvasNb, wbNb, slidesNb]) {
      const menuBtn = container.querySelector<HTMLButtonElement>(
        `button[aria-label="Notebook options for ${nonDoc.title}"]`,
      )!;
      expect(menuBtn).not.toBeNull();
      await act(async () => {
        menuBtn.click();
      });
      expect(container.querySelector('[data-testid="notebook-card-lock-btn"]')).toBeNull();
      await act(async () => {
        menuBtn.click();
      });
    }

    // 3. Store lock actions reject non-Doc modes cleanly without configuring Vault
    const rk = generateRecoveryKey();
    await expect(
      useAppStore.getState().setupVaultAndMaybeLockNotebook('DocsVault#1', rk, canvasNb.id),
    ).rejects.toThrow(/only available for Docs/i);
    expect(hasVaultSetup()).toBe(false);

    await expect(
      useAppStore.getState().setupVaultAndMaybeLockNotebook('DocsVault#1', rk, wbNb.id),
    ).rejects.toThrow(/only available for Docs/i);
    await expect(
      useAppStore.getState().setupVaultAndMaybeLockNotebook('DocsVault#1', rk, slidesNb.id),
    ).rejects.toThrow(/only available for Docs/i);

    await expect(
      useAppStore.getState().lockNotebookWithPassword(canvasNb.id, 'DocsVault#1'),
    ).rejects.toThrow(/only available for Docs/i);
  });

  it('provides Lock Doc / Lock Now directly in NotesEditor while omitting lock-now-button from NotebookEditor', async () => {
    // 1. Drawing board TopHeaderBar never renders lock-now-button
    await act(async () => {
      await useAppStore.getState().createNotebook({
        title: 'Canvas Check',
        mode: 'notebook',
        folderId: null,
        cover: COVER_PRESETS[0].cover,
        paper: { ...DEFAULT_PAPER_CONFIG },
        openImmediately: true,
      });
    });
    await act(async () => {
      root.render(<NotebookEditor />);
    });
    expect(container.querySelector('[data-testid="lock-now-button"]')).toBeNull();
    await act(async () => {
      await useAppStore.getState().closeNotebook();
    });

    // 2. Unlocked Doc renders "Lock Doc" in NotesEditor and opens VaultSetupModal when unconfigured
    const doc = await useAppStore.getState().createNotebook({
      title: 'Confidential Lecture Doc',
      mode: 'notes',
      folderId: null,
      cover: COVER_PRESETS[1].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: true,
    });

    await act(async () => {
      root.render(<NotesEditor />);
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="notes-vault-lock-btn"]')));

    const lockDocBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="notes-vault-lock-btn"]',
    )!;
    expect(lockDocBtn.textContent).toContain('Lock Doc');

    await act(async () => {
      lockDocBtn.click();
    });
    await waitForUi(() => Boolean(container.querySelector('#vault-setup-title')));
    expect(container.querySelector('#vault-setup-title')?.textContent).toContain(
      'Set Up Docs Vault Password',
    );

    // Complete Vault setup & lock the open Doc from inside NotesEditor -> seals Doc and closes activeNotebook
    await act(async () => {
      setInputValue(
        container.querySelector<HTMLInputElement>('#vault-setup-password')!,
        'DocsSecret99!',
      );
      setInputValue(
        container.querySelector<HTMLInputElement>('#vault-setup-confirm')!,
        'DocsSecret99!',
      );
      const confirmBox = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      confirmBox.click();
    });
    await act(async () => {
      const submitBtn = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      submitBtn.click();
    });
    await waitForUi(() => useAppStore.getState().activeNotebook === null);

    const sealedDbDoc = await db.notebooks.get(doc.id);
    expect(sealedDbDoc?.isLocked).toBe(true);
    expect(useAppStore.getState().unlockedMasterKey).toBeNull();

    // 3. Re-opening the Vault-locked Doc renders "Lock Now" button and clicking seals & clears Master Key
    await act(async () => {
      await useAppStore.getState().unlockNotebookWithPassword(doc.id, 'DocsSecret99!', 'open');
      root.render(<NotesEditor />);
    });
    await waitForUi(() =>
      Boolean(
        container
          .querySelector('[data-testid="notes-vault-lock-btn"]')
          ?.textContent?.includes('Lock Now'),
      ),
    );

    expect(useAppStore.getState().unlockedMasterKey).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notes-vault-lock-btn"]')!.click();
    });
    await waitForUi(() => useAppStore.getState().activeNotebook === null);
    expect(useAppStore.getState().unlockedMasterKey).toBeNull();
  });

  it('hides the AI Study button on Vault-locked Docs unless allowed in Settings', async () => {
    const doc = await useAppStore.getState().createNotebook({
      title: 'Vault AI Guardrail Doc',
      mode: 'notes',
      folderId: null,
      cover: COVER_PRESETS[0].cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: true,
    });

    await act(async () => {
      root.render(<NotesEditor />);
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="notes-toggle-ai-btn"]')));
    expect(container.querySelector('[data-testid="notes-toggle-ai-btn"]')).not.toBeNull();

    // Lock the Doc via Vault and reopen it (default blockAiOnVaultLocked = true)
    const rk = generateRecoveryKey();
    await act(async () => {
      await useAppStore.getState().closeNotebook();
      await useAppStore.getState().setupVaultAndMaybeLockNotebook('VaultAiPass99!', rk, doc.id);
      await useAppStore.getState().unlockNotebookWithPassword(doc.id, 'VaultAiPass99!', 'open');
      root.render(<NotesEditor />);
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="notes-vault-lock-btn"]')));

    expect(useAppStore.getState().blockAiOnVaultLocked).toBe(true);
    expect(container.querySelector('[data-testid="notes-toggle-ai-btn"]')).toBeNull();
    expect(container.querySelector('[data-testid="notes-ai-panel"]')).toBeNull();

    // Allow AI on Vault-locked Docs in Settings -> AI Study button appears & opens panel
    await act(async () => {
      useAppStore.getState().setBlockAiOnVaultLocked(false);
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="notes-toggle-ai-btn"]')));
    const aiToggleBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="notes-toggle-ai-btn"]',
    )!;
    expect(aiToggleBtn).not.toBeNull();

    await act(async () => {
      aiToggleBtn.click();
    });
    await waitForUi(() => Boolean(container.querySelector('[data-testid="notes-ai-panel"]')));
    expect(container.querySelector('[data-testid="notes-ai-panel"]')).not.toBeNull();

    // Re-blocking AI in Settings hides the button and immediately closes the AI panel
    await act(async () => {
      useAppStore.getState().setBlockAiOnVaultLocked(true);
    });
    await waitForUi(() => container.querySelector('[data-testid="notes-toggle-ai-btn"]') === null);
    expect(container.querySelector('[data-testid="notes-toggle-ai-btn"]')).toBeNull();
    expect(container.querySelector('[data-testid="notes-ai-panel"]')).toBeNull();
  });
});
