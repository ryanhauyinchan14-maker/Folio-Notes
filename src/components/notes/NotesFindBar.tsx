import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Replace,
  Search,
  X,
} from 'lucide-react';

interface NotesFindBarProps {
  open: boolean;
  replaceExpanded: boolean;
  query: string;
  caseSensitive: boolean;
  matchCount: number;
  activeIndex: number;
  focusSignal: number;
  onQueryChange: (query: string) => void;
  onToggleCaseSensitive: () => void;
  onToggleReplace: () => void;
  onNext: () => void;
  onPrev: () => void;
  onReplaceOne: (replacement: string) => void;
  onReplaceAll: (replacement: string) => void;
  onClose: () => void;
}

export const NotesFindBar: React.FC<NotesFindBarProps> = ({
  open,
  replaceExpanded,
  query,
  caseSensitive,
  matchCount,
  activeIndex,
  focusSignal,
  onQueryChange,
  onToggleCaseSensitive,
  onToggleReplace,
  onNext,
  onPrev,
  onReplaceOne,
  onReplaceAll,
  onClose,
}) => {
  const [replaceText, setReplaceText] = useState('');
  const findInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const input = findInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [open, focusSignal]);

  if (!open) return null;

  const hasQuery = query.length > 0;
  const countLabel = !hasQuery
    ? ''
    : matchCount > 0
      ? `${activeIndex + 1} / ${matchCount}`
      : '0 / 0';

  return (
    <div
      data-testid="notes-find-bar"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="folio-glass-island pointer-events-auto absolute right-5 top-14 z-30 flex w-[352px] max-w-[calc(100%-24px)] flex-col gap-1.5 rounded-2xl p-2 text-[var(--navy-900)] shadow-lg"
    >
      {/* Row 1: Find */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          data-testid="notes-find-replace-toggle"
          title="Toggle Replace (Ctrl+H)"
          aria-label="Toggle Replace"
          aria-expanded={replaceExpanded}
          onClick={onToggleReplace}
          className="folio-press inline-flex h-7 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
        >
          {replaceExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="relative flex min-w-0 flex-1 items-center">
          <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--navy-600)]" />
          <input
            ref={findInputRef}
            type="text"
            data-testid="notes-find-input"
            aria-label="Find in document"
            placeholder="Find in document…"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'F3') {
                e.preventDefault();
                e.stopPropagation();
                if (e.shiftKey) onPrev();
                else onNext();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }
            }}
            className="folio-input h-7 w-full rounded-xl pl-7 pr-14 text-xs font-medium"
          />
          {countLabel && (
            <span
              data-testid="notes-find-count"
              className={`pointer-events-none absolute right-2 text-[11px] font-bold tabular-nums ${
                matchCount === 0
                  ? 'text-[var(--crimson-600)]'
                  : 'text-[var(--navy-600)]'
              }`}
            >
              {countLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="notes-find-case-btn"
          title="Match Case"
          aria-label="Match Case"
          aria-pressed={caseSensitive}
          onClick={onToggleCaseSensitive}
          className={`folio-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
            caseSensitive
              ? 'folio-glass-active'
              : 'text-[var(--navy-700)] hover:bg-[var(--surface-tint)]'
          }`}
        >
          Aa
        </button>

        <button
          type="button"
          data-testid="notes-find-prev-btn"
          disabled={matchCount === 0}
          title="Previous Match (Shift+Enter)"
          aria-label="Previous Match"
          onClick={onPrev}
          className="folio-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--navy-700)] hover:bg-[var(--surface-tint)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="notes-find-next-btn"
          disabled={matchCount === 0}
          title="Next Match (Enter)"
          aria-label="Next Match"
          onClick={onNext}
          className="folio-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--navy-700)] hover:bg-[var(--surface-tint)] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="notes-find-close-btn"
          title="Close (Esc)"
          aria-label="Close Find Bar"
          onClick={onClose}
          className="folio-press inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Row 2: Replace (expanded via chevron or Ctrl+H) */}
      {replaceExpanded && (
        <div
          data-testid="notes-replace-row"
          className="flex items-center gap-1 pl-7"
        >
          <div className="relative flex min-w-0 flex-1 items-center">
            <Replace className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--navy-600)]" />
            <input
              type="text"
              data-testid="notes-replace-input"
              aria-label="Replace with"
              placeholder="Replace with…"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (matchCount > 0) onReplaceOne(replaceText);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  onClose();
                }
              }}
              className="folio-input h-7 w-full rounded-xl pl-7 pr-2 text-xs font-medium"
            />
          </div>

          <button
            type="button"
            data-testid="notes-replace-one-btn"
            disabled={matchCount === 0}
            onClick={() => onReplaceOne(replaceText)}
            className="folio-press h-7 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 text-[11px] font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            Replace
          </button>

          <button
            type="button"
            data-testid="notes-replace-all-btn"
            disabled={matchCount === 0}
            onClick={() => onReplaceAll(replaceText)}
            className="folio-press h-7 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 text-[11px] font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            All
          </button>
        </div>
      )}
    </div>
  );
};
