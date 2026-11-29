import React from 'react';
import { Columns2, Link2, ListTree } from 'lucide-react';
import type { NoteOutlineItem } from '../../notes/noteExport';
import type { Notebook } from '../../types/notes';

interface NotesOutlineSidebarProps {
  open: boolean;
  items: NoteOutlineItem[];
  incomingBacklinks?: Notebook[];
  onSelectHeading: (index: number) => void;
  onOpenBacklink?: (notebookId: string) => void;
  onSplitBacklink?: (notebookId: string) => void;
}

export const NotesOutlineSidebar: React.FC<NotesOutlineSidebarProps> = ({
  open,
  items,
  incomingBacklinks = [],
  onSelectHeading,
  onOpenBacklink,
  onSplitBacklink,
}) => {
  if (!open) return null;

  return (
    <aside
      data-testid="notes-outline-sidebar"
      aria-label="Document Outline"
      className="hidden w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-md lg:flex"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5 text-xs font-bold text-[var(--navy-900)]">
        <ListTree className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
        <span>Document Outline</span>
      </div>

      <div className="custom-scrollbar flex-1 space-y-1 overflow-y-auto p-2.5">
        {items.length === 0 ? (
          <p className="px-2 py-3 text-[11px] leading-relaxed text-[var(--navy-600)]">
            Add Headings (H1–H3) via the toolbar or <code className="rounded bg-[var(--surface-seal)] px-1">/h1</code> to build a live table of contents.
          </p>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`notes-outline-item-${item.index}`}
              onClick={() => onSelectHeading(item.index)}
              style={{ paddingLeft: `${(item.level - 1) * 12 + 8}px` }}
              className="folio-press block w-full truncate rounded-lg py-1.5 pr-2 text-left text-xs font-medium text-[var(--navy-900)]/85 hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
            >
              {item.text}
            </button>
          ))
        )}

        {/* Cross-Mode Incoming Backlinks */}
        <div
          data-testid="notes-backlinks-section"
          className="mt-4 border-t border-[var(--border-subtle)] pt-3"
        >
          <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
            <Link2 className="h-3 w-3 text-[var(--crimson-500)]" />
            <span>Backlinks ({incomingBacklinks.length})</span>
          </div>
          {incomingBacklinks.length === 0 ? (
            <p className="px-1 text-[11px] leading-relaxed text-[var(--navy-600)]">
              Type <code className="rounded bg-[var(--surface-seal)] px-1">[[</code> in any Doc to connect studio items.
            </p>
          ) : (
            <div className="space-y-1">
              {incomingBacklinks.map((nb) => (
                <div
                  key={nb.id}
                  data-testid={`backlink-item-${nb.id}`}
                  className="flex items-center justify-between gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 px-2 py-1"
                >
                  <button
                    type="button"
                    onClick={() => onOpenBacklink?.(nb.id)}
                    className="folio-press min-w-0 flex-1 truncate text-left text-[11px] font-semibold text-[var(--navy-900)] hover:text-[var(--crimson-500)]"
                    title={`Open ${nb.title}`}
                  >
                    {nb.title}
                  </button>
                  {onSplitBacklink && (
                    <button
                      type="button"
                      data-testid={`backlink-split-${nb.id}`}
                      onClick={() => onSplitBacklink(nb.id)}
                      title={`Open ${nb.title} side-by-side`}
                      className="folio-press shrink-0 rounded p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--crimson-500)]"
                    >
                      <Columns2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
