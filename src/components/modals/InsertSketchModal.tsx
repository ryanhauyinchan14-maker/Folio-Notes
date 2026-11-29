import React, { useEffect, useMemo, useState } from 'react';
import { Check, Layers, Loader2, Palette, Presentation, X } from 'lucide-react';
import { capturePageSnapshot } from '../../ai/pageSnapshot';
import { db } from '../../db/database';
import { repository } from '../../db/repository';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook, Page } from '../../types/notes';

interface InsertSketchModalProps {
  open: boolean;
  onInsert: (payload: {
    dataUrl: string;
    width: number;
    height: number;
    label: string;
  }) => void;
  onClose: () => void;
}

function buildFallbackSketchDataUrl(title: string, pageLabel: string, w: number, h: number): string {
  const safeTitle = title.replace(/[<>&"']/g, '');
  const safePage = pageLabel.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" rx="24" fill="#F8FBFE" stroke="#CBD5E1" stroke-width="6"/><text x="48" y="88" font-family="Inter, sans-serif" font-size="36" font-weight="700" fill="#072D59">${safeTitle}</text><text x="48" y="136" font-family="Inter, sans-serif" font-size="22" font-weight="500" fill="#475569">${safePage}</text></svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    const encoded = window.btoa(unescape(encodeURIComponent(svg)));
    return `data:image/svg+xml;base64,${encoded}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const InsertSketchModal: React.FC<InsertSketchModalProps> = ({
  open,
  onInsert,
  onClose,
}) => {
  const storeNotebooks = useAppStore((s) => s.notebooks);
  const [boards, setBoards] = useState<Notebook[]>([]);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>('');
  const [pages, setPages] = useState<Page[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<string>('');
  const [loadingPages, setLoadingPages] = useState(false);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const filterBoards = (items: Notebook[]) =>
      items
        .filter(
          (nb) =>
            !nb.isLocked &&
            (nb.mode === undefined || nb.mode === 'notebook' || nb.mode === 'whiteboard'),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt);

    const initial = filterBoards(storeNotebooks);
    setBoards(initial);
    setSelectedNotebookId((prev) =>
      initial.some((b) => b.id === prev) ? prev : initial[0]?.id ?? '',
    );

    void db.notebooks
      .toArray()
      .then((all) => {
        const next = filterBoards(all);
        setBoards(next);
        setSelectedNotebookId((prev) =>
          next.some((b) => b.id === prev) ? prev : next[0]?.id ?? '',
        );
      })
      .catch(() => {
        // Keep store fallback
      });
  }, [open, storeNotebooks]);

  useEffect(() => {
    if (!open || !selectedNotebookId) {
      setPages([]);
      setSelectedPageId('');
      return;
    }
    let cancelled = false;
    setLoadingPages(true);
    void repository
      .getNotebookWithPages(selectedNotebookId)
      .then((res) => {
        if (cancelled) return;
        const loaded = res?.pages ?? [];
        setPages(loaded);
        setSelectedPageId(loaded[0]?.id ?? '');
      })
      .finally(() => {
        if (!cancelled) setLoadingPages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedNotebookId]);

  const selectedNotebook = useMemo(
    () => boards.find((b) => b.id === selectedNotebookId) ?? null,
    [boards, selectedNotebookId],
  );
  const selectedPageIndex = useMemo(
    () =>
      Math.max(
        0,
        pages.findIndex((p) => p.id === selectedPageId),
      ),
    [pages, selectedPageId],
  );
  const selectedPage = pages[selectedPageIndex] ?? pages[0] ?? null;

  if (!open) return null;

  const handleConfirm = async () => {
    if (!selectedNotebook || !selectedPage || capturing) return;
    setCapturing(true);
    const isWb = selectedNotebook.mode === 'whiteboard';
    const pageNum = selectedPageIndex + 1;
    const label = `${selectedNotebook.title} — ${isWb ? 'Board' : `Page ${pageNum}`}`;

    let dataUrl: string | null = null;
    let width = selectedPage.paper.width || 800;
    let height = selectedPage.paper.height || 1000;

    try {
      const snap = await capturePageSnapshot(selectedPage, pageNum, {
        scale: 1.5,
        isWhiteboard: isWb,
        resolvePdfBytes: (assetId) => repository.getPdfAssetData(assetId),
      });
      if (snap?.dataUrl && snap.dataUrl !== 'data:,') {
        dataUrl = snap.dataUrl;
        width = snap.width || width;
        height = snap.height || height;
      }
    } catch {
      // Fall back cleanly in headless / mocked canvas environments
    }

    if (!dataUrl) {
      dataUrl =
        selectedPage.thumbnailDataUrl ||
        buildFallbackSketchDataUrl(
          selectedNotebook.title,
          isWb ? 'Infinite Board' : `Page ${pageNum}`,
          Math.min(1000, Math.max(480, Math.round(width))),
          Math.min(1000, Math.max(360, Math.round(height))),
        );
    }

    setCapturing(false);
    onInsert({ dataUrl, width, height, label });
    onClose();
  };

  return (
    <div
      className="folio-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Insert Canvas Sketch"
        data-testid="insert-sketch-modal"
        onClick={(e) => e.stopPropagation()}
        className="folio-modal-card flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] text-[var(--navy-900)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-[var(--crimson-500)]">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">Insert Canvas Sketch</h2>
              <p className="text-[11px] font-medium text-[var(--navy-600)]">
                Capture any unlocked Drawing Board or Infinite Board page cleanly into your studio item.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Insert Canvas Sketch modal"
            onClick={onClose}
            className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {boards.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-bold text-[var(--navy-900)]">
              No unlocked Drawing Boards or Infinite Boards found
            </p>
            <p className="mt-1 text-xs text-[var(--navy-600)]">
              Create a Drawing Board on your shelf first (Vault-locked notebooks remain private until unlocked).
            </p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-[240px_1fr]">
            {/* Board List */}
            <div className="space-y-1.5">
              <div className="folio-section-label">Drawing &amp; Infinite Boards</div>
              <div className="custom-scrollbar max-h-72 space-y-1 overflow-y-auto pr-1">
                {boards.map((nb) => {
                  const selected = nb.id === selectedNotebookId;
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      data-testid={`insert-sketch-board-${nb.id}`}
                      onClick={() => setSelectedNotebookId(nb.id)}
                      className={`folio-press flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                        selected
                          ? 'folio-glass-active border-transparent'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
                      }`}
                    >
                      {nb.mode === 'whiteboard' ? (
                        <Presentation
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'text-white' : 'text-[var(--crimson-500)]'
                          }`}
                        />
                      ) : (
                        <Palette
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'text-white' : 'text-[var(--navy-700)]'
                          }`}
                        />
                      )}
                      <span className="min-w-0 flex-1 truncate">{nb.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Page Selector + Live Thumbnail Preview */}
            <div className="flex min-h-0 flex-col space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="folio-section-label inline-flex items-center gap-1">
                  <Layers className="h-3 w-3 text-[var(--crimson-500)]" />
                  Select Page ({pages.length})
                </span>
                {loadingPages && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--navy-600)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Loading…
                  </span>
                )}
              </div>

              {pages.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pages.map((pg, idx) => {
                    const active = pg.id === selectedPage?.id;
                    return (
                      <button
                        key={pg.id}
                        type="button"
                        data-testid={`insert-sketch-page-${idx + 1}`}
                        onClick={() => setSelectedPageId(pg.id)}
                        className={`folio-press rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          active ? 'folio-glass-active' : 'folio-btn-secondary'
                        }`}
                      >
                        {selectedNotebook?.mode === 'whiteboard' ? 'Board' : `Page ${idx + 1}`}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-1 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-tint)]/60 p-4">
                {selectedPage?.thumbnailDataUrl ? (
                  <img
                    src={selectedPage.thumbnailDataUrl}
                    alt={`${selectedNotebook?.title ?? 'Sketch'} preview`}
                    className="max-h-52 w-auto rounded-xl border border-[var(--border-subtle)] bg-white object-contain shadow-sm"
                  />
                ) : (
                  <div className="text-center text-xs font-medium text-[var(--navy-600)]">
                    {selectedPage
                      ? `${selectedNotebook?.title} (${Math.round(selectedPage.paper.width)}×${Math.round(selectedPage.paper.height)}) ready to render`
                      : 'Choose a board page to preview'}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="folio-btn-secondary folio-press rounded-xl px-4 py-1.5 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedPage || capturing}
            data-testid="insert-sketch-confirm-btn"
            onClick={() => void handleConfirm()}
            className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-45"
          >
            {capturing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Capturing…</span>
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Insert Sketch</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
