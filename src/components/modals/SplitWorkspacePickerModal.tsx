import React, { useEffect, useMemo, useState } from 'react';
import {
  Columns2,
  FileText,
  Link2,
  Lock,
  Palette,
  Presentation,
  Search,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { repository } from '../../db/repository';
import { useAppStore } from '../../store/useAppStore';
import { getWorkspaceCategory, type Notebook, type NotebookMode, type WorkspaceCategory } from '../../types/notes';
import { getTagColorStyle } from '../../utils/studioTags';
import { unlockMasterKeyWithPassword } from '../../utils/vaultCrypto';

interface SplitWorkspacePickerModalProps {
  open: boolean;
  onClose: () => void;
}

const MODE_LABELS: Record<NotebookMode, string> = {
  notebook: 'Drawing Board',
  whiteboard: 'Infinite Board',
  notes: 'Notes Doc',
  slides: 'Slides Deck',
};

export const SplitWorkspacePickerModal: React.FC<SplitWorkspacePickerModalProps> = ({
  open,
  onClose,
}) => {
  const activeNotebook = useAppStore((s) => s.activeNotebook);
  const splitPane = useAppStore((s) => s.splitPane);
  const storeNotebooks = useAppStore((s) => s.notebooks);
  const openSplitNotebook = useAppStore((s) => s.openSplitNotebook);
  const openOrCreateCompanionSplit = useAppStore((s) => s.openOrCreateCompanionSplit);

  const [allNotebooks, setAllNotebooks] = useState<Notebook[]>(storeNotebooks);
  const [backlinks, setBacklinks] = useState<Notebook[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | WorkspaceCategory>('all');
  const [unlockTarget, setUnlockTarget] = useState<Notebook | null>(null);
  const [password, setPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setFilter('all');
    setUnlockTarget(null);
    setPassword('');
    setUnlockError(null);
    setBusy(false);
    setAllNotebooks(storeNotebooks);
    setBacklinks([]);
    if (activeNotebook) {
      void repository
        .getIncomingBacklinks(activeNotebook.id)
        .then(setBacklinks)
        .catch(() => setBacklinks([]));
    }
    void db.notebooks
      .toArray()
      .then((items) => {
        if (items.length > 0) {
          setAllNotebooks(items.sort((a, b) => b.updatedAt - a.updatedAt));
        }
      })
      .catch(() => {
        // Keep store notebooks fallback
      });
  }, [open, storeNotebooks]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNotebooks.filter((nb) => {
      if (activeNotebook && nb.id === activeNotebook.id) return false;
      if (filter !== 'all' && getWorkspaceCategory(nb.mode) !== filter) return false;
      if (!q) return true;
      const matchesTitle = nb.title.toLowerCase().includes(q);
      const matchesTag = (nb.tags ?? []).some((t) => t.toLowerCase().includes(q));
      const matchesContent =
        !nb.isLocked && Boolean(nb.searchSnippet?.toLowerCase().includes(q));
      return matchesTitle || matchesTag || matchesContent;
    });
  }, [allNotebooks, activeNotebook, filter, query]);

  if (!open || !activeNotebook) return null;

  const handleSelectExisting = async (nb: Notebook) => {
    if (busy) return;
    if (nb.isLocked) {
      setUnlockTarget(nb);
      setPassword('');
      setUnlockError(null);
      return;
    }
    setBusy(true);
    try {
      await openSplitNotebook(nb.id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockAndSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockTarget || !password || busy) return;
    setBusy(true);
    setUnlockError(null);
    try {
      const masterKey = await unlockMasterKeyWithPassword(password, false);
      await openSplitNotebook(unlockTarget.id, masterKey);
      onClose();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect Vault password.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCompanion = async (mode: NotebookMode) => {
    if (busy) return;
    setBusy(true);
    try {
      await openOrCreateCompanionSplit(mode);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="folio-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Open in Split View"
        data-testid="split-workspace-picker-modal"
        onClick={(e) => e.stopPropagation()}
        className="folio-modal-card flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] text-[var(--navy-900)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-[var(--crimson-500)]">
              <Columns2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight">
                {splitPane ? 'Switch Split View Companion' : 'Open Side-by-Side Split View'}
              </h2>
              <p className="text-[11px] font-medium text-[var(--navy-600)]">
                Pair any Drawing Board, Notes Doc, or Slides Deck beside &ldquo;{activeNotebook.title}&rdquo;.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Split View picker"
            onClick={onClose}
            className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1-Click Create Companion Strip */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-tint)]/55 px-5 py-3">
          <div className="folio-section-label mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[var(--crimson-500)]" />
            <span>New Companion Beside Active Workspace</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              disabled={busy}
              data-testid="split-create-companion-notes"
              onClick={() => void handleCreateCompanion('notes')}
              className="folio-btn-secondary folio-press flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold"
            >
              <FileText className="h-4 w-4 shrink-0 text-[var(--crimson-500)]" />
              <span className="truncate">Companion Doc</span>
            </button>
            <button
              type="button"
              disabled={busy}
              data-testid="split-create-companion-slides"
              onClick={() => void handleCreateCompanion('slides')}
              className="folio-btn-secondary folio-press flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold"
            >
              <Presentation className="h-4 w-4 shrink-0 text-[var(--crimson-500)]" />
              <span className="truncate">Companion Slides</span>
            </button>
            <button
              type="button"
              disabled={busy}
              data-testid="split-create-companion-notebook"
              onClick={() => void handleCreateCompanion('notebook')}
              className="folio-btn-secondary folio-press flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold"
            >
              <Palette className="h-4 w-4 shrink-0 text-[var(--navy-700)]" />
              <span className="truncate">Drawing Board</span>
            </button>
            <button
              type="button"
              disabled={busy}
              data-testid="split-create-companion-whiteboard"
              onClick={() => void handleCreateCompanion('whiteboard')}
              className="folio-btn-secondary folio-press flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold"
            >
              <Palette className="h-4 w-4 shrink-0 text-[var(--crimson-500)]" />
              <span className="truncate">Infinite Board</span>
            </button>
          </div>
        </div>

        {/* Vault Unlock Inline Prompt if user picked a locked item */}
        {unlockTarget ? (
          <form onSubmit={handleUnlockAndSplit} className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--navy-900)]">
              <Lock className="h-4 w-4 text-[var(--state-warning)]" />
              <span>Unlock &ldquo;{unlockTarget.title}&rdquo; to open in Split View</span>
            </div>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Vault password..."
              className="folio-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
            {unlockError && (
              <p className="text-xs font-semibold text-[var(--state-danger-text)]">{unlockError}</p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="folio-btn-secondary folio-press rounded-xl px-3.5 py-1.5 text-xs font-semibold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy || !password}
                className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-50"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>Unlock & Open Split</span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Search & Mode Filter */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--navy-600)]" />
                <input
                  type="text"
                  autoFocus
                  data-testid="split-picker-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search canvases, docs, slides, or tags..."
                  className="folio-input w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <div className="folio-segmented-track inline-flex rounded-full p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'drawing', label: 'Canvases' },
                    { id: 'notes', label: 'Docs' },
                    { id: 'slides', label: 'Slides' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`folio-press rounded-full px-2.5 py-1 ${
                      filter === tab.id ? 'folio-glass-active' : 'text-[var(--navy-600)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Candidate List */}
            <div className="custom-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto px-5 py-3">
              {backlinks.length > 0 && !query.trim() && (
                <div
                  data-testid="split-picker-backlinks"
                  className="mb-2.5 rounded-xl border border-[var(--crimson-500)]/25 bg-[var(--surface-tint)]/65 p-2.5"
                >
                  <div className="folio-section-label mb-1.5 flex items-center gap-1.5">
                    <Link2 className="h-3 w-3 text-[var(--crimson-500)]" />
                    <span>Linked References ({backlinks.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {backlinks.map((refNb) => (
                      <button
                        key={refNb.id}
                        type="button"
                        data-testid={`split-backlink-chip-${refNb.id}`}
                        onClick={() => void handleSelectExisting(refNb)}
                        className="folio-btn-secondary folio-press inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Link2 className="h-3 w-3 text-[var(--crimson-500)]" />
                        <span>{refNb.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {candidates.length === 0 ? (
                <div className="py-10 text-center text-xs font-medium text-[var(--navy-600)]">
                  No other studio items match &ldquo;{query.trim()}&rdquo;. Create a companion above!
                </div>
              ) : (
                candidates.map((nb) => {
                  const mode = nb.mode ?? 'notebook';
                  const isCurrentSplit = splitPane?.notebook.id === nb.id;
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      disabled={busy}
                      data-testid={`split-picker-item-${nb.id}`}
                      onClick={() => void handleSelectExisting(nb)}
                      className={`folio-press flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition ${
                        isCurrentSplit
                          ? 'border-[var(--crimson-500)]/55 bg-[var(--surface-tint)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-tint)] text-[var(--navy-900)]">
                          {nb.isLocked ? (
                            <Lock className="h-4 w-4 text-[var(--state-warning)]" />
                          ) : mode === 'notes' ? (
                            <FileText className="h-4 w-4 text-[var(--crimson-500)]" />
                          ) : mode === 'slides' ? (
                            <Presentation className="h-4 w-4 text-[var(--crimson-500)]" />
                          ) : (
                            <Palette className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold">{nb.title}</span>
                            <span className="shrink-0 rounded-full bg-[var(--surface-seal)] px-2 py-0.5 text-[10px] font-bold text-[var(--navy-900)]">
                              {MODE_LABELS[mode]}
                            </span>
                            {isCurrentSplit && (
                              <span className="shrink-0 rounded-full bg-[var(--crimson-500)] px-2 py-0.5 text-[9px] font-bold text-white">
                                Active Split
                              </span>
                            )}
                          </div>
                          {nb.tags && nb.tags.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {nb.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  style={getTagColorStyle(tag)}
                                  className="rounded-full border px-1.5 py-0.5 text-[9px] font-semibold"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--crimson-500)]">
                        {nb.isLocked ? 'Unlock' : 'Open'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
