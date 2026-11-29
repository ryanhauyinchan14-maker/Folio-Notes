import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Link2, Palette, Presentation } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook, NotebookMode } from '../../types/notes';

interface WikiLinkPopupProps {
  open: boolean;
  query: string;
  position: { left: number; top: number };
  editor: Editor | null;
  wikiRange: { from: number; to: number } | null;
  currentNotebookId?: string | null;
  onClose: () => void;
}

const MODE_LABELS: Record<NotebookMode, string> = {
  notebook: 'Drawing Board',
  whiteboard: 'Infinite Board',
  notes: 'Notes Doc',
  slides: 'Slides',
};

export const WikiLinkPopup: React.FC<WikiLinkPopupProps> = ({
  open,
  query,
  position,
  editor,
  wikiRange,
  currentNotebookId,
  onClose,
}) => {
  const storeNotebooks = useAppStore((s) => s.notebooks);
  const [allNotebooks, setAllNotebooks] = useState<Notebook[]>(storeNotebooks);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setAllNotebooks(storeNotebooks);
    void db.notebooks
      .toArray()
      .then((items) => {
        if (items.length > 0) {
          setAllNotebooks(items.sort((a, b) => b.updatedAt - a.updatedAt));
        }
      })
      .catch(() => {
        // Keep store fallback
      });
  }, [open, storeNotebooks]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNotebooks
      .filter((nb) => {
        if (nb.isLocked) return false;
        if (currentNotebookId && nb.id === currentNotebookId) return false;
        if (!q) return true;
        return (
          nb.title.toLowerCase().includes(q) ||
          (nb.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
          MODE_LABELS[nb.mode ?? 'notebook'].toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [allNotebooks, currentNotebookId, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const insertWikiLink = (nb: Notebook) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (wikiRange) {
      chain.deleteRange(wikiRange);
    }
    chain
      .insertContent([
        {
          type: 'wikiLink',
          attrs: {
            targetId: nb.id,
            title: nb.title,
            mode: nb.mode ?? 'notebook',
          },
        },
        { type: 'text', text: ' ' },
      ])
      .run();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (candidates.length > 0 ? (prev + 1) % candidates.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          candidates.length > 0 ? (prev - 1 + candidates.length) % candidates.length : 0,
        );
      } else if (e.key === 'Enter' && candidates.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        insertWikiLink(candidates[Math.min(selectedIndex, candidates.length - 1)]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  if (!open) return null;

  return (
    <div
      data-testid="wiki-link-popup"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      className="folio-popover fixed z-50 max-h-72 w-72 overflow-y-auto rounded-2xl p-1.5"
    >
      <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
        <Link2 className="h-3 w-3 text-[var(--crimson-500)]" />
        <span>Link Studio Item</span>
      </div>

      {candidates.length === 0 ? (
        <div className="px-3 py-3 text-center text-[11px] font-medium text-[var(--navy-600)]">
          No unlocked items match &ldquo;{query.trim()}&rdquo;.
        </div>
      ) : (
        candidates.map((nb, idx) => {
          const mode = nb.mode ?? 'notebook';
          return (
            <button
              key={nb.id}
              type="button"
              data-testid={`wiki-link-option-${nb.id}`}
              onMouseDown={(e) => {
                e.preventDefault();
                insertWikiLink(nb);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs ${
                idx === selectedIndex
                  ? 'bg-[var(--surface-tint)] text-[var(--navy-900)]'
                  : 'text-[var(--navy-900)] hover:bg-[var(--surface-tint)]/70'
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)] ring-1 ring-[var(--border-subtle)]">
                {mode === 'notes' ? (
                  <FileText className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                ) : mode === 'slides' ? (
                  <Presentation className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                ) : (
                  <Palette className="h-3.5 w-3.5 text-[var(--navy-900)]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{nb.title}</span>
                <span className="block truncate text-[10px] text-[var(--navy-600)]">
                  {MODE_LABELS[mode]}
                </span>
              </span>
            </button>
          );
        })
      )}
    </div>
  );
};
