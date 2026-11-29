// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER_PRESETS } from '../../constants/covers';
import { DEFAULT_PAPER_CONFIG } from '../../constants/papers';
import { db } from '../../db/database';
import { createDefaultNoteDocumentData, repository } from '../../db/repository';
import { createSlideTextElement } from '../../slides/slideLayouts';
import { createStarterSlideData, resolveSlidePaperConfig } from '../../slides/slidePresets';
import { useAppStore } from '../../store/useAppStore';
import {
  extractLinkedNotebookIdsFromNoteJson,
  generateFlashcardsFromNoteDoc,
  generateFlashcardsFromSlides,
  reviewFlashcardSm2,
} from '../flashcardsEngine';
import { FlashcardsStudioModal } from '../../components/modals/FlashcardsStudioModal';
import { SplitWorkspacePickerModal } from '../../components/modals/SplitWorkspacePickerModal';
import { NotesEditor } from '../../components/notes/NotesEditor';
import { AudioNotesPopover } from '../../components/studio/AudioNotesPopover';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fireInput(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  nativeSetter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Folio Studio v2.3.0 — Active Study & Knowledge Links', () => {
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

  it('1. SM-2 spaced repetition engine & offline flashcard extraction from Docs and Slides', () => {
    const baseCard = {
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      lapses: 0,
    };

    const firstGood = reviewFlashcardSm2(baseCard, 'good', 1_000_000);
    expect(firstGood.repetitions).toBe(1);
    expect(firstGood.intervalDays).toBe(1);

    const secondGood = reviewFlashcardSm2(firstGood, 'good', 2_000_000);
    expect(secondGood.repetitions).toBe(2);
    expect(secondGood.intervalDays).toBe(6);

    const lapsedAgain = reviewFlashcardSm2(secondGood, 'again', 3_000_000);
    expect(lapsedAgain.repetitions).toBe(0);
    expect(lapsedAgain.lapses).toBe(1);
    expect(lapsedAgain.dueAt).toBe(3_000_000 + 10 * 60 * 1000);
    expect(lapsedAgain.easeFactor).toBeGreaterThanOrEqual(1.3);

    const easyBoost = reviewFlashcardSm2(firstGood, 'easy', 4_000_000);
    expect(easyBoost.intervalDays).toBeGreaterThan(firstGood.intervalDays);

    const docCards = generateFlashcardsFromNoteDoc('nb-doc', 'Biology', {
      ...createDefaultNoteDocumentData(),
      plainText: 'Mitochondria & ATP',
      contentJson: {
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Cellular Respiration' }],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Glycolysis: Splits glucose in cytosol' }],
                  },
                ],
              },
            ],
          },
          {
            type: 'calloutBlock',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'ATP synthase uses the proton gradient.' }],
              },
            ],
          },
        ],
      },
    });
    expect(docCards.length).toBeGreaterThanOrEqual(3);
    expect(docCards.some((c) => c.front.includes('Cellular Respiration'))).toBe(true);
    expect(docCards.some((c) => c.front.includes('Glycolysis'))).toBe(true);

    const paper = resolveSlidePaperConfig('16:9');
    const slide = createStarterSlideData(paper.width, paper.height, 'Quantum Mechanics');
    const bodyEl = createSlideTextElement('body', paper.width, paper.height, 4);
    bodyEl.text = 'Wavefunction collapse on measurement';
    const slideCards = generateFlashcardsFromSlides('nb-slide', [
      {
        id: 'p1',
        notebookId: 'nb-slide',
        paper,
        strokes: [],
        slideData: { ...slide, elements: [...slide.elements, bodyEl] },
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
    expect(slideCards).toHaveLength(1);
    expect(slideCards[0].back).toContain('Wavefunction collapse');
  });

  it('2. [[Wiki Backlinks]] link modes, surface in NotesOutlineSidebar & Split Picker, and stay Vault-safe', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const { notebook: mathBoard } = await repository.createNotebook({
      title: 'Geometry Proof Canvas',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });

    const linkedDocJson = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'See diagram in ' },
            {
              type: 'wikiLink',
              attrs: {
                targetId: mathBoard.id,
                title: mathBoard.title,
                mode: 'notebook',
              },
            },
          ],
        },
      ],
    };

    expect(extractLinkedNotebookIdsFromNoteJson(linkedDocJson)).toEqual([mathBoard.id]);

    const { notebook: notesNb } = await repository.createNotebook({
      title: 'Study Synthesis Doc',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      initialNoteData: {
        ...createDefaultNoteDocumentData(),
        contentJson: linkedDocJson,
        plainText: 'See diagram in [[Geometry Proof Canvas]]',
      },
    });

    // IndexedDB maintains linkedNotebookIds and returns incoming backlinks
    const storedNotes = await db.notebooks.get(notesNb.id);
    expect(storedNotes?.linkedNotebookIds).toEqual([mathBoard.id]);
    const incoming = await repository.getIncomingBacklinks(mathBoard.id);
    expect(incoming.map((n) => n.id)).toEqual([notesNb.id]);

    // SplitWorkspacePickerModal on mathBoard surfaces Study Synthesis Doc under Linked References
    await act(async () => {
      await useAppStore.getState().refreshShelf();
      await useAppStore.getState().openNotebook(mathBoard.id);
      root.render(<SplitWorkspacePickerModal open={true} onClose={vi.fn()} />);
    });
    await vi.waitFor(
      () => {
        expect(
          container.querySelector(`[data-testid="split-backlink-chip-${notesNb.id}"]`),
        ).not.toBeNull();
      },
      { timeout: 3000 },
    );

    // NotesOutlineSidebar on target Doc also surfaces incoming backlinks
    const { notebook: targetDoc } = await repository.createNotebook({
      title: 'Target Reference Doc',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });
    const { notebook: sourceDoc } = await repository.createNotebook({
      title: 'Citing Doc',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
      initialNoteData: {
        ...createDefaultNoteDocumentData(),
        contentJson: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'wikiLink',
                  attrs: { targetId: targetDoc.id, title: targetDoc.title, mode: 'notes' },
                },
              ],
            },
          ],
        },
        plainText: '[[Target Reference Doc]]',
      },
    });

    await act(async () => {
      await useAppStore.getState().openNotebook(targetDoc.id);
      root.render(<NotesEditor />);
    });
    await vi.waitFor(
      () => {
        expect(container.querySelector(`[data-testid="backlink-item-${sourceDoc.id}"]`)).not.toBeNull();
      },
      { timeout: 3000 },
    );

    // Vault Lock clears linkedNotebookIds so locked docs never leak backlinks
    await useAppStore.getState().setupVaultAndMaybeLockNotebook(
      'StrongPass#230',
      'RECOVERY-KEY-V230-LINKS',
      notesNb.id,
    );
    const lockedAfter = await db.notebooks.get(notesNb.id);
    expect(lockedAfter?.linkedNotebookIds).toEqual([]);
    const incomingAfterLock = await repository.getIncomingBacklinks(mathBoard.id);
    expect(incomingAfterLock).toEqual([]);
  });

  it('3. Flashcards Studio supports doc generation, SM-2 review rating, and Image Occlusion masks', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const { notebook: boardNb } = await repository.createNotebook({
      title: 'Neuroanatomy Atlas',
      mode: 'notebook',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });

    await act(async () => {
      await useAppStore.getState().refreshShelf();
      root.render(
        <FlashcardsStudioModal
          open={true}
          initialTab="create"
          initialKind="image-occlusion"
          scopeNotebookId={boardNb.id}
          onClose={vi.fn()}
        />,
      );
    });

    const frontInput = container.querySelector(
      '[data-testid="flashcard-front-input"]',
    ) as HTMLInputElement;
    await act(async () => {
      fireInput(frontInput, 'Identify Brain Lobes');
      (
        container.querySelector('[data-testid="occlusion-add-mask-btn"]') as HTMLButtonElement
      ).click();
    });
    await act(async () => {
      (
        container.querySelector('[data-testid="flashcard-save-btn"]') as HTMLButtonElement
      ).click();
    });

    await vi.waitFor(
      () => {
        expect(useAppStore.getState().flashcards.length).toBe(1);
      },
      { timeout: 3000 },
    );
    const createdCard = useAppStore.getState().flashcards[0];
    expect(createdCard.kind).toBe('image-occlusion');
    expect(createdCard.masks?.length).toBe(1);

    // Switch to Review tab -> verify mask hidden initially -> reveal -> rate Good -> dueAt advances
    await act(async () => {
      (container.querySelector('[data-testid="flashcards-tab-review"]') as HTMLButtonElement).click();
    });
    const maskId = createdCard.masks![0].id;
    expect(
      container.querySelector(`[data-testid="occlusion-mask-${maskId}"]`)?.getAttribute('data-revealed'),
    ).toBe('false');

    await act(async () => {
      (container.querySelector('[data-testid="flashcard-flip-btn"]') as HTMLButtonElement).click();
    });
    expect(
      container.querySelector(`[data-testid="occlusion-mask-${maskId}"]`)?.getAttribute('data-revealed'),
    ).toBe('true');

    await act(async () => {
      (container.querySelector('[data-testid="flashcard-rate-good"]') as HTMLButtonElement).click();
    });

    await vi.waitFor(
      async () => {
        const updated = await db.flashcards.get(createdCard.id);
        expect(updated?.repetitions).toBe(1);
        expect(updated?.intervalDays).toBe(1);
      },
      { timeout: 3000 },
    );
  });

  it('4. Audio Lecture Notes persist imported clips & timestamp bookmarks, and stay blocked on Vault-locked items', async () => {
    const cover = { ...COVER_PRESETS[0].cover };
    const { notebook: docNb, firstPage } = await repository.createNotebook({
      title: 'Organic Chemistry Lecture 4',
      mode: 'notes',
      folderId: null,
      cover,
      paper: { ...DEFAULT_PAPER_CONFIG },
    });

    const clip = await repository.createAudioClip({
      notebookId: docNb.id,
      pageId: firstPage.id,
      title: 'SN1 vs SN2 Mechanism',
      mimeType: 'audio/webm',
      durationSec: 120,
      audioData: new Uint8Array([1, 2, 3, 4]).buffer,
    });

    const onInsertTs = vi.fn();
    await act(async () => {
      root.render(
        <AudioNotesPopover
          open={true}
          notebook={docNb}
          activePageId={firstPage.id}
          onInsertTimestampNote={onInsertTs}
          onClose={vi.fn()}
        />,
      );
    });

    await vi.waitFor(
      () => {
        expect(container.querySelector(`[data-testid="audio-clip-item-${clip.id}"]`)).not.toBeNull();
      },
      { timeout: 3000 },
    );

    const bmInput = container.querySelector(
      '[data-testid="audio-bookmark-input"]',
    ) as HTMLInputElement;
    await act(async () => {
      fireInput(bmInput, 'Carbocation rearrangement');
    });
    await act(async () => {
      (
        container.querySelector('[data-testid="audio-add-bookmark-btn"]') as HTMLButtonElement
      ).click();
    });

    await vi.waitFor(
      async () => {
        const persisted = await db.audioClips.get(clip.id);
        expect(persisted?.bookmarks.length).toBe(1);
        expect(persisted?.bookmarks[0].label).toBe('Carbocation rearrangement');
      },
      { timeout: 3000 },
    );

    // Locked notebook renders privacy block & repository rejects audio persistence
    await useAppStore.getState().setupVaultAndMaybeLockNotebook(
      'StrongPass#230',
      'RECOVERY-KEY-AUDIO-LOCK',
      docNb.id,
    );
    const lockedNb = (await db.notebooks.get(docNb.id))!;

    await expect(
      repository.createAudioClip({
        notebookId: lockedNb.id,
        title: 'Should Fail',
        mimeType: 'audio/webm',
        durationSec: 10,
        audioData: new Uint8Array([9]).buffer,
      }),
    ).rejects.toThrow();

    await act(async () => {
      root.render(
        <AudioNotesPopover
          open={true}
          notebook={lockedNb}
          activePageId={firstPage.id}
          onClose={vi.fn()}
        />,
      );
    });
    expect(container.querySelector('[data-testid="audio-vault-blocked-notice"]')).not.toBeNull();
  });
});
