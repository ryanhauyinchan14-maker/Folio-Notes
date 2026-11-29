import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  GraduationCap,
  ImagePlus,
  Palette,
  Plus,
  Search,
  Sparkles,
  SquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import { capturePageSnapshot } from '../../ai/pageSnapshot';
import { db } from '../../db/database';
import { repository } from '../../db/repository';
import { useAppStore } from '../../store/useAppStore';
import { formatNextIntervalLabel, type FlashcardRating } from '../../study/flashcardsEngine';
import type { Flashcard, FlashcardKind, ImageOcclusionMask, Notebook } from '../../types/notes';
import { createId } from '../../utils/id';
import { isSupportedImageFile, processUploadedImage } from '../../utils/imageImport';

interface FlashcardsStudioModalProps {
  open: boolean;
  initialTab?: 'review' | 'create' | 'browse';
  initialKind?: FlashcardKind;
  scopeNotebookId?: string | null;
  onClose: () => void;
}

function buildOcclusionFallbackImage(label: string): string {
  const safe = (label || 'Canvas Diagram').replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" rx="20" fill="#F8FBFE" stroke="#CBD5E1" stroke-width="4"/><text x="48" y="84" font-family="Inter, sans-serif" font-size="30" font-weight="700" fill="#072D59">${safe}</text><rect x="64" y="132" width="280" height="120" rx="14" fill="#DBF2FC" stroke="#072D59" stroke-width="2"/><rect x="420" y="132" width="310" height="120" rx="14" fill="#FFF1F3" stroke="#FD6E88" stroke-width="2"/><text x="112" y="200" font-family="Inter, sans-serif" font-size="22" font-weight="600" fill="#072D59">Concept Term A</text><text x="468" y="200" font-family="Inter, sans-serif" font-size="22" font-weight="600" fill="#9F1C36">Formula / Diagram B</text></svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const RATING_BUTTONS: Array<{
  rating: FlashcardRating;
  label: string;
  hotkey: string;
  className: string;
}> = [
  {
    rating: 'again',
    label: 'Again',
    hotkey: '1',
    className:
      'border-[var(--state-danger-border)] bg-[var(--state-danger-bg)] text-[var(--state-danger-text)]',
  },
  {
    rating: 'hard',
    label: 'Hard',
    hotkey: '2',
    className:
      'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-900)] hover:bg-[var(--surface-tint)]',
  },
  {
    rating: 'good',
    label: 'Good',
    hotkey: '3',
    className: 'folio-glass-active border-transparent',
  },
  {
    rating: 'easy',
    label: 'Easy',
    hotkey: '4',
    className: 'folio-btn-crimson border-transparent',
  },
];

export const FlashcardsStudioModal: React.FC<FlashcardsStudioModalProps> = ({
  open,
  initialTab = 'review',
  initialKind = 'basic',
  scopeNotebookId = null,
  onClose,
}) => {
  const flashcards = useAppStore((s) => s.flashcards);
  const storeNotebooks = useAppStore((s) => s.notebooks);
  const refreshFlashcards = useAppStore((s) => s.refreshFlashcards);
  const createFlashcards = useAppStore((s) => s.createFlashcards);
  const reviewFlashcard = useAppStore((s) => s.reviewFlashcard);
  const deleteFlashcard = useAppStore((s) => s.deleteFlashcard);

  const [tab, setTab] = useState<'review' | 'create' | 'browse'>(initialTab);
  const [deckFilterId, setDeckFilterId] = useState<string>(scopeNotebookId ?? 'all');
  const [allNotebooks, setAllNotebooks] = useState<Notebook[]>(storeNotebooks);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Create Tab state
  const [createKind, setCreateKind] = useState<FlashcardKind>(initialKind);
  const [targetNotebookId, setTargetNotebookId] = useState<string>(scopeNotebookId ?? '');
  const [frontDraft, setFrontDraft] = useState('');
  const [backDraft, setBackDraft] = useState('');
  const [occlusionImageUrl, setOcclusionImageUrl] = useState('');
  const [masks, setMasks] = useState<ImageOcclusionMask[]>([]);
  const [sourceBoardId, setSourceBoardId] = useState('');
  const [dragBox, setDragBox] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [browseQuery, setBrowseQuery] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setCreateKind(initialKind);
    setDeckFilterId(scopeNotebookId ?? 'all');
    setCardIndex(0);
    setFlipped(false);
    setFrontDraft(initialKind === 'image-occlusion' ? 'Recall occluded regions' : '');
    setBackDraft('');
    setMasks([]);
    setOcclusionImageUrl('');
    setSaveToast(null);
    setBrowseQuery('');
    void refreshFlashcards();

    const mergeBoards = (items: Notebook[]) => {
      const unlocked = items.filter((nb) => !nb.isLocked);
      setAllNotebooks(unlocked);
      const fallbackTarget =
        scopeNotebookId && unlocked.some((n) => n.id === scopeNotebookId)
          ? scopeNotebookId
          : unlocked[0]?.id ?? '';
      setTargetNotebookId(fallbackTarget);
      const boards = unlocked.filter(
        (n) => n.mode === undefined || n.mode === 'notebook' || n.mode === 'whiteboard',
      );
      const preferredBoard =
        scopeNotebookId && boards.some((b) => b.id === scopeNotebookId)
          ? scopeNotebookId
          : boards[0]?.id ?? '';
      setSourceBoardId(preferredBoard);
    };

    mergeBoards(storeNotebooks);
    void db.notebooks
      .toArray()
      .then((all) => {
        if (all.length > 0) mergeBoards(all);
      })
      .catch(() => {
        // Keep store notebooks
      });
  }, [open, initialTab, initialKind, scopeNotebookId, storeNotebooks, refreshFlashcards]);

  const notebookTitleById = useMemo(
    () => new Map(allNotebooks.map((n) => [n.id, n.title])),
    [allNotebooks],
  );

  const unlockedBoards = useMemo(
    () =>
      allNotebooks.filter(
        (n) => n.mode === undefined || n.mode === 'notebook' || n.mode === 'whiteboard',
      ),
    [allNotebooks],
  );

  const scopedCards = useMemo(
    () =>
      deckFilterId === 'all'
        ? flashcards
        : flashcards.filter((c) => c.notebookId === deckFilterId),
    [flashcards, deckFilterId],
  );

  const nowTs = Date.now();
  const dueCards = useMemo(
    () => scopedCards.filter((c) => c.dueAt <= nowTs),
    [scopedCards, nowTs],
  );
  const practiceAhead = dueCards.length === 0 && scopedCards.length > 0;
  const reviewQueue = practiceAhead ? scopedCards : dueCards;
  const activeCard: Flashcard | null =
    reviewQueue.length > 0 ? reviewQueue[cardIndex % reviewQueue.length] : null;

  const filteredBrowseCards = useMemo(() => {
    const q = browseQuery.trim().toLowerCase();
    return scopedCards.filter(
      (c) =>
        !q ||
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q),
    );
  }, [browseQuery, scopedCards]);

  const handleRate = async (rating: FlashcardRating) => {
    if (!activeCard) return;
    await reviewFlashcard(activeCard.id, rating);
    setFlipped(false);
    setCardIndex((prev) => (prev + 1 >= Math.max(1, reviewQueue.length - 1) ? 0 : prev));
  };

  useEffect(() => {
    if (!open || tab !== 'review' || !activeCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        if (e.key === '1') void handleRate('again');
        else if (e.key === '2') void handleRate('hard');
        else if (e.key === '3') void handleRate('good');
        else if (e.key === '4') void handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const handleCaptureBoardForOcclusion = async (boardId: string) => {
    const res = await repository.getNotebookWithPages(boardId);
    const nb = res?.notebook ?? unlockedBoards.find((b) => b.id === boardId);
    const firstPage = res?.pages[0];
    if (!nb) return;
    let url: string | null = null;
    if (firstPage) {
      try {
        const snap = await capturePageSnapshot(firstPage, 1, {
          scale: 1.25,
          isWhiteboard: nb.mode === 'whiteboard',
          resolvePdfBytes: (id) => repository.getPdfAssetData(id),
        });
        if (snap?.dataUrl && snap.dataUrl !== 'data:,') {
          url = snap.dataUrl;
        }
      } catch {
        // Fallback below
      }
      if (!url && firstPage.thumbnailDataUrl) {
        url = firstPage.thumbnailDataUrl;
      }
    }
    setOcclusionImageUrl(url || buildOcclusionFallbackImage(nb.title));
  };

  const handleUploadOcclusionImage = async (file: File) => {
    if (!isSupportedImageFile(file)) return;
    const processed = await processUploadedImage(file);
    setOcclusionImageUrl(processed.dataUrl);
  };

  const handleAddPresetMask = () => {
    const idx = masks.length;
    const col = idx % 2;
    const row = Math.floor(idx / 2) % 3;
    const nextMask: ImageOcclusionMask = {
      id: createId(),
      x: 0.1 + col * 0.44,
      y: 0.24 + row * 0.22,
      width: 0.34,
      height: 0.16,
      label: `Mask ${idx + 1}`,
    };
    setMasks((prev) => [...prev, nextMask]);
  };

  const getNormalizedStagePoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0.5, y: 0.5 };
    }
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const deckId = targetNotebookId || allNotebooks[0]?.id;
    if (!deckId) return;

    if (createKind === 'image-occlusion') {
      const resolvedImage =
        occlusionImageUrl || buildOcclusionFallbackImage(notebookTitleById.get(deckId) ?? 'Diagram');
      const finalMasks =
        masks.length > 0
          ? masks
          : [{ id: createId(), x: 0.12, y: 0.28, width: 0.34, height: 0.18, label: 'Mask 1' }];
      await createFlashcards([
        {
          notebookId: deckId,
          kind: 'image-occlusion',
          front: frontDraft.trim() || 'Recall occluded diagram regions',
          back: backDraft.trim() || `${finalMasks.length} hidden region(s)`,
          imageDataUrl: resolvedImage,
          masks: finalMasks,
        },
      ]);
      setMasks([]);
    } else {
      if (!frontDraft.trim() || !backDraft.trim()) return;
      await createFlashcards([
        {
          notebookId: deckId,
          kind: 'basic',
          front: frontDraft.trim(),
          back: backDraft.trim(),
        },
      ]);
      setFrontDraft('');
      setBackDraft('');
    }
    setSaveToast('Saved to deck!');
  };

  return (
    <div
      className="folio-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Active Study Flashcards Studio"
        data-testid="flashcards-studio-modal"
        onClick={(e) => e.stopPropagation()}
        className="folio-modal-card flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[22px] text-[var(--navy-900)]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-[var(--crimson-500)]">
              <GraduationCap className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">
                Flashcards &amp; Image Occlusion Studio
              </h2>
              <p className="text-[11px] font-medium text-[var(--navy-600)]">
                SM-2 spaced repetition · {dueCards.length} due across selected scope ({scopedCards.length} total)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="folio-segmented-track inline-flex rounded-full p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'review', label: 'Review' },
                  { id: 'create', label: 'Create' },
                  { id: 'browse', label: `Deck (${scopedCards.length})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`flashcards-tab-${item.id}`}
                  aria-pressed={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`folio-press rounded-full px-3 py-1 ${
                    tab === item.id ? 'folio-glass-active' : 'text-[var(--navy-600)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Close Flashcards Studio"
              onClick={onClose}
              className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scope Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-tint)]/55 px-5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--navy-600)]">Deck Scope:</span>
            <select
              aria-label="Filter flashcards by deck"
              data-testid="flashcards-deck-filter"
              value={deckFilterId}
              onChange={(e) => {
                setDeckFilterId(e.target.value);
                setCardIndex(0);
                setFlipped(false);
              }}
              className="folio-input rounded-lg px-2.5 py-1 text-xs font-semibold"
            >
              <option value="all">All Studio Decks ({flashcards.length})</option>
              {allNotebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </select>
          </div>

          {saveToast && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--state-success)]">
              <Check className="h-3 w-3" />
              {saveToast}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'review' && (
            <div className="flex flex-col items-center space-y-4">
              {!activeCard ? (
                <div className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-tint)]/65 py-14 text-center">
                  <Sparkles className="mx-auto mb-2 h-7 w-7 text-[var(--crimson-500)]" />
                  <p className="text-sm font-bold text-[var(--navy-900)]">No flashcards in this deck yet</p>
                  <p className="mt-1 text-xs text-[var(--navy-600)]">
                    Generate cards from any Notes Doc / Slides Deck, or switch to Create for custom &amp; Image Occlusion cards.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="folio-btn-crimson mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create First Card</span>
                  </button>
                </div>
              ) : (
                <>
                  {practiceAhead && (
                    <div className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-tint)] px-3 py-1 text-[11px] font-semibold text-[var(--navy-700)]">
                      All due cards caught up — practicing ahead ({reviewQueue.length} cards)
                    </div>
                  )}

                  {/* Active Review Card */}
                  <div
                    data-testid="flashcard-review-card"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 shadow-sm"
                  >
                    <div className="mb-3 flex items-center justify-between text-[11px] font-bold text-[var(--navy-600)]">
                      <span>
                        {notebookTitleById.get(activeCard.notebookId) ?? 'Studio Deck'} · Card{' '}
                        {(cardIndex % reviewQueue.length) + 1}/{reviewQueue.length}
                      </span>
                      <span className="rounded-full bg-[var(--surface-seal)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--navy-900)]">
                        {activeCard.kind === 'image-occlusion' ? 'Image Occlusion' : 'Q&A Card'}
                      </span>
                    </div>

                    <div className="text-base font-extrabold leading-snug text-[var(--navy-900)]">
                      {activeCard.front}
                    </div>

                    {activeCard.kind === 'image-occlusion' && activeCard.imageDataUrl && (
                      <div className="relative mt-4 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white">
                        <img
                          src={activeCard.imageDataUrl}
                          alt={activeCard.front}
                          className="block max-h-72 w-full object-contain"
                        />
                        {(activeCard.masks ?? []).map((mask) => (
                          <div
                            key={mask.id}
                            data-testid={`occlusion-mask-${mask.id}`}
                            data-revealed={flipped ? 'true' : 'false'}
                            style={{
                              left: `${mask.x * 100}%`,
                              top: `${mask.y * 100}%`,
                              width: `${mask.width * 100}%`,
                              height: `${mask.height * 100}%`,
                              backgroundColor: flipped
                                ? 'rgba(15, 76, 129, 0.14)'
                                : 'rgba(7, 45, 89, 0.90)',
                              borderColor: 'rgba(253, 110, 136, 0.85)',
                            }}
                            className="pointer-events-none absolute flex items-center justify-center rounded-md border-2 transition-all duration-200"
                          >
                            {!flipped && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white">
                                {mask.label || '?'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {flipped && (
                      <div
                        data-testid="flashcard-review-answer"
                        className="mt-4 whitespace-pre-wrap rounded-xl border border-[var(--crimson-500)]/25 bg-[var(--surface-tint)]/75 p-4 text-sm font-medium leading-relaxed text-[var(--navy-900)]"
                      >
                        {activeCard.back}
                      </div>
                    )}
                  </div>

                  {/* Action Controls */}
                  {!flipped ? (
                    <button
                      type="button"
                      data-testid="flashcard-flip-btn"
                      onClick={() => setFlipped(true)}
                      className="folio-btn-crimson inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-bold"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Reveal Answer (Space)</span>
                    </button>
                  ) : (
                    <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
                      {RATING_BUTTONS.map((btn) => (
                        <button
                          key={btn.rating}
                          type="button"
                          data-testid={`flashcard-rate-${btn.rating}`}
                          onClick={() => void handleRate(btn.rating)}
                          className={`folio-press flex flex-col items-center rounded-xl border px-3 py-2 text-xs font-bold ${btn.className}`}
                        >
                          <span>
                            {btn.hotkey}. {btn.label}
                          </span>
                          <span className="text-[10px] opacity-80">
                            {formatNextIntervalLabel(activeCard, btn.rating)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'create' && (
            <form onSubmit={(e) => void handleSaveCard(e)} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="folio-segmented-track inline-flex rounded-full p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    data-testid="flashcard-kind-basic"
                    aria-pressed={createKind === 'basic'}
                    onClick={() => setCreateKind('basic')}
                    className={`folio-press rounded-full px-3 py-1 ${
                      createKind === 'basic' ? 'folio-glass-active' : 'text-[var(--navy-600)]'
                    }`}
                  >
                    Basic Q&amp;A
                  </button>
                  <button
                    type="button"
                    data-testid="flashcard-kind-occlusion"
                    aria-pressed={createKind === 'image-occlusion'}
                    onClick={() => {
                      setCreateKind('image-occlusion');
                      if (!frontDraft.trim()) setFrontDraft('Recall occluded regions');
                    }}
                    className={`folio-press rounded-full px-3 py-1 ${
                      createKind === 'image-occlusion'
                        ? 'folio-glass-active'
                        : 'text-[var(--navy-600)]'
                    }`}
                  >
                    Image Occlusion
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-[var(--navy-600)]">Save to:</span>
                  <select
                    data-testid="flashcard-deck-select"
                    value={targetNotebookId}
                    onChange={(e) => setTargetNotebookId(e.target.value)}
                    className="folio-input rounded-lg px-2.5 py-1 text-xs font-semibold"
                  >
                    {allNotebooks.map((nb) => (
                      <option key={nb.id} value={nb.id}>
                        {nb.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="folio-section-label mb-1 block">
                  {createKind === 'image-occlusion' ? 'Prompt' : 'Front (Question)'}
                </label>
                <input
                  type="text"
                  data-testid="flashcard-front-input"
                  value={frontDraft}
                  onChange={(e) => setFrontDraft(e.target.value)}
                  placeholder={
                    createKind === 'image-occlusion'
                      ? 'e.g., Label the shaded anatomical regions'
                      : 'e.g., State the Zero Product Property'
                  }
                  className="folio-input w-full rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              {createKind === 'image-occlusion' ? (
                <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-tint)]/55 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Choose board to capture"
                      value={sourceBoardId}
                      onChange={(e) => setSourceBoardId(e.target.value)}
                      className="folio-input min-w-[180px] flex-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {unlockedBoards.length === 0 ? (
                        <option value="">No unlocked Drawing Boards</option>
                      ) : (
                        unlockedBoards.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      data-testid="occlusion-capture-board-btn"
                      disabled={!sourceBoardId}
                      onClick={() => void handleCaptureBoardForOcclusion(sourceBoardId)}
                      className="folio-btn-secondary folio-press inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-45"
                    >
                      <Palette className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                      <span>Use Canvas Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="folio-btn-secondary folio-press inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Upload Image</span>
                    </button>
                    <button
                      type="button"
                      data-testid="occlusion-add-mask-btn"
                      onClick={handleAddPresetMask}
                      className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                    >
                      <SquarePlus className="h-3.5 w-3.5" />
                      <span>Add Mask Box</span>
                    </button>
                  </div>

                  {/* Drag or click stage to place occlusion masks */}
                  <div
                    ref={stageRef}
                    data-testid="occlusion-canvas-stage"
                    onPointerDown={(e) => {
                      const pt = getNormalizedStagePoint(e);
                      setDragBox({ startX: pt.x, startY: pt.y, endX: pt.x, endY: pt.y });
                    }}
                    onPointerMove={(e) => {
                      if (!dragBox) return;
                      const pt = getNormalizedStagePoint(e);
                      setDragBox((prev) => (prev ? { ...prev, endX: pt.x, endY: pt.y } : null));
                    }}
                    onPointerUp={() => {
                      if (!dragBox) return;
                      const x = Math.min(dragBox.startX, dragBox.endX);
                      const y = Math.min(dragBox.startY, dragBox.endY);
                      const width = Math.abs(dragBox.endX - dragBox.startX);
                      const height = Math.abs(dragBox.endY - dragBox.startY);
                      setDragBox(null);
                      if (width >= 0.04 && height >= 0.04) {
                        setMasks((prev) => [
                          ...prev,
                          {
                            id: createId(),
                            x,
                            y,
                            width,
                            height,
                            label: `Mask ${prev.length + 1}`,
                          },
                        ]);
                      }
                    }}
                    className="relative h-56 w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white"
                  >
                    <img
                      src={
                        occlusionImageUrl ||
                        buildOcclusionFallbackImage(
                          notebookTitleById.get(sourceBoardId || targetNotebookId) ?? 'Diagram',
                        )
                      }
                      alt="Occlusion workspace"
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                    {masks.map((mask, idx) => (
                      <div
                        key={mask.id}
                        style={{
                          left: `${mask.x * 100}%`,
                          top: `${mask.y * 100}%`,
                          width: `${mask.width * 100}%`,
                          height: `${mask.height * 100}%`,
                          backgroundColor: 'rgba(7, 45, 89, 0.84)',
                          borderColor: 'rgba(253, 110, 136, 0.9)',
                        }}
                        className="absolute flex items-center justify-center rounded-md border-2 text-[10px] font-bold text-white"
                      >
                        <span>{mask.label || `Mask ${idx + 1}`}</span>
                        <button
                          type="button"
                          data-testid={`occlusion-mask-remove-${idx}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMasks((prev) => prev.filter((m) => m.id !== mask.id));
                          }}
                          className="ml-1.5 rounded-full bg-white/25 p-0.5 hover:bg-white/40"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                    {dragBox && (
                      <div
                        style={{
                          left: `${Math.min(dragBox.startX, dragBox.endX) * 100}%`,
                          top: `${Math.min(dragBox.startY, dragBox.endY) * 100}%`,
                          width: `${Math.abs(dragBox.endX - dragBox.startX) * 100}%`,
                          height: `${Math.abs(dragBox.endY - dragBox.startY) * 100}%`,
                          backgroundColor: 'rgba(253, 110, 136, 0.25)',
                          borderColor: 'rgba(253, 110, 136, 0.9)',
                        }}
                        className="pointer-events-none absolute rounded-md border-2 border-dashed"
                      />
                    )}
                  </div>

                  <div>
                    <label className="folio-section-label mb-1 block">Reveal Notes (Optional)</label>
                    <input
                      type="text"
                      data-testid="flashcard-back-input"
                      value={backDraft}
                      onChange={(e) => setBackDraft(e.target.value)}
                      placeholder="Key terms or answer summary shown after flipping"
                      className="folio-input w-full rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="folio-section-label mb-1 block">Back (Answer)</label>
                  <textarea
                    rows={4}
                    data-testid="flashcard-back-input"
                    value={backDraft}
                    onChange={(e) => setBackDraft(e.target.value)}
                    placeholder="If a × b = 0, then a = 0 or b = 0."
                    className="folio-input w-full rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  data-testid="flashcard-save-btn"
                  disabled={
                    allNotebooks.length === 0 ||
                    (createKind === 'basic' && (!frontDraft.trim() || !backDraft.trim()))
                  }
                  className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Save Flashcard</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'browse' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--navy-600)]" />
                <input
                  type="text"
                  value={browseQuery}
                  onChange={(e) => setBrowseQuery(e.target.value)}
                  placeholder="Search cards in deck..."
                  className="folio-input w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
                />
              </div>

              {filteredBrowseCards.length === 0 ? (
                <div className="py-10 text-center text-xs font-medium text-[var(--navy-600)]">
                  No cards match your filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredBrowseCards.map((card) => {
                    const isDue = card.dueAt <= nowTs;
                    return (
                      <div
                        key={card.id}
                        data-testid={`flashcard-browse-item-${card.id}`}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[var(--navy-900)]">
                              {card.front}
                            </span>
                            <span className="rounded-full bg-[var(--surface-seal)] px-2 py-0.5 text-[9px] font-bold uppercase text-[var(--navy-900)]">
                              {card.kind === 'image-occlusion' ? 'Occlusion' : 'Basic'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                isDue
                                  ? 'bg-[var(--state-warning-bg)] text-[var(--state-warning)]'
                                  : 'bg-[var(--surface-tint)] text-[var(--navy-600)]'
                              }`}
                            >
                              {isDue ? 'Due Now' : `In ${card.intervalDays}d`}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-[var(--navy-600)]">
                            {card.back}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Delete flashcard"
                          onClick={() => void deleteFlashcard(card.id)}
                          className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--state-danger-bg)] hover:text-[var(--state-danger-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <input
          ref={imgInputRef}
          data-testid="occlusion-upload-input"
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleUploadOcclusionImage(f);
          }}
          className="hidden"
        />
      </div>
    </div>
  );
};
