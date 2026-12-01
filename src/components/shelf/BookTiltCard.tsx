import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, MoreVertical } from 'lucide-react';
import type { Notebook } from '../../types/notes';
import { getTagColorStyle } from '../../utils/studioTags';
import { CoverPreview } from './CoverPreview';

// Share a single prefers-reduced-motion MediaQueryList across all shelf cards
const reducedMotionListeners = new Set<(val: boolean) => void>();
let sharedReducedMotion: boolean | null = null;
let sharedMqInitialized = false;

function getSharedReducedMotion(): boolean {
  if (sharedReducedMotion !== null) return sharedReducedMotion;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    sharedReducedMotion = mq.matches;
    if (!sharedMqInitialized) {
      sharedMqInitialized = true;
      mq.addEventListener?.('change', () => {
        sharedReducedMotion = mq.matches;
        reducedMotionListeners.forEach((cb) => cb(mq.matches));
      });
    }
    return sharedReducedMotion;
  }
  sharedReducedMotion = false;
  return false;
}

interface BookTiltCardProps {
  notebook: Notebook;
  index: number;
  relativeUpdatedLabel: string;
  matchExcerpt?: string | null;
  menuOpen: boolean;
  opening?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onOpen: (notebook: Notebook) => void;
  onToggleMenu: (notebookId: string) => void;
  onToggleSelect?: (notebookId: string, shiftKey: boolean) => void;
  onSelectTag?: (tag: string) => void;
  menuNode?: React.ReactNode;
}

const BookTiltCardInner: React.FC<BookTiltCardProps> = ({
  notebook,
  index,
  relativeUpdatedLabel,
  matchExcerpt,
  menuOpen,
  opening = false,
  selectionMode = false,
  selected = false,
  onOpen,
  onToggleMenu,
  onToggleSelect,
  onSelectTag,
  menuNode,
}) => {
  const [reducedMotion, setReducedMotion] = useState(getSharedReducedMotion);

  const tiltVisualRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pressingRef = useRef(false);
  const lastTiltRef = useRef({ rx: 0, ry: 0, mx: 50, my: 35, active: false });

  useEffect(() => {
    reducedMotionListeners.add(setReducedMotion);
    return () => {
      reducedMotionListeners.delete(setReducedMotion);
    };
  }, []);

  const writeVisualTransform = useCallback(
    (rx: number, ry: number, mx: number, my: number, active: boolean, pressed: boolean) => {
      const visualEl = tiltVisualRef.current;
      if (visualEl) {
        if (pressed) {
          visualEl.style.transform =
            'rotateX(0deg) rotateY(0deg) translateY(-1px) scale(0.985)';
          visualEl.style.transition = 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';
        } else if (active) {
          visualEl.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px) scale(1)`;
          visualEl.style.transition = 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1)';
        } else {
          visualEl.style.transform = 'rotateX(0deg) rotateY(0deg) translateY(0px) scale(1)';
          visualEl.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        }
      }

      const sheenEl = sheenRef.current;
      if (sheenEl) {
        const showSheen = active && !pressed;
        sheenEl.style.opacity = showSheen ? '1' : '0';
        if (showSheen) {
          sheenEl.style.background = `radial-gradient(circle at ${mx}% ${my}%, rgba(255, 255, 255, 0.42) 0%, rgba(219, 242, 252, 0.14) 34%, transparent 66%)`;
        }
      }
    },
    [],
  );

  const resetVisualTilt = useCallback(() => {
    if (rafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pressingRef.current = false;
    lastTiltRef.current = { rx: 0, ry: 0, mx: 50, my: 35, active: false };
    writeVisualTransform(0, 0, 50, 35, false, false);
  }, [writeVisualTransform]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Guardrail #3: Pause 3D tilt cleanly while the popover menu is open, in selection mode, or reduced motion is requested
  useEffect(() => {
    if (menuOpen || selectionMode || reducedMotion) {
      resetVisualTilt();
    }
  }, [menuOpen, selectionMode, reducedMotion, resetVisualTilt]);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (
      menuOpen ||
      selectionMode ||
      reducedMotion ||
      e.pointerType === 'touch' ||
      pressingRef.current ||
      e.buttons !== 0
    ) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = Number(((px - 0.5) * 14).toFixed(2));
    const rx = Number(((0.5 - py) * 14).toFixed(2));
    const mx = Math.round(px * 100);
    const my = Math.round(py * 100);

    lastTiltRef.current = { rx, ry, mx, my, active: true };
    if (rafRef.current === null && typeof window !== 'undefined') {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (menuOpen || selectionMode || reducedMotion || pressingRef.current) return;
        const t = lastTiltRef.current;
        writeVisualTransform(t.rx, t.ry, t.mx, t.my, t.active, false);
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (selectionMode || e.button !== 0 || reducedMotion) return;
    if (rafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pressingRef.current = true;
    const t = lastTiltRef.current;
    writeVisualTransform(t.rx, t.ry, t.mx, t.my, t.active, true);
  };

  const handlePointerUpOrCancel = () => {
    if (!pressingRef.current) return;
    pressingRef.current = false;
    if (menuOpen || selectionMode || reducedMotion) {
      resetVisualTilt();
      return;
    }
    const t = lastTiltRef.current;
    writeVisualTransform(t.rx, t.ry, t.mx, t.my, t.active, false);
  };

  const handlePointerLeave = () => {
    resetVisualTilt();
  };

  return (
    <div
      data-testid={`book-tilt-card-${notebook.id}`}
      data-menu-open={menuOpen ? 'true' : 'false'}
      data-selected={selected ? 'true' : 'false'}
      style={{ animationDelay: `${Math.min(index * 28, 220)}ms` }}
      className={`folio-card-enter group relative flex flex-col ${
        menuOpen ? 'z-40' : 'z-0 hover:z-10'
      }`}
    >
      {/* Stationary outer wrapper keeps cover button & top-right selection checkbox as clean sibling controls */}
      <div
        className={`relative aspect-[3/4] w-full rounded-2xl transition-all duration-150 ${
          selectionMode && selected
            ? 'ring-[2.5px] ring-[var(--crimson-500)] ring-offset-2 ring-offset-[var(--surface-canvas)]'
            : ''
        }`}
      >
        <button
          type="button"
          draggable={false}
          data-testid={`book-card-open-surface-${notebook.id}`}
          aria-label={
            selectionMode
              ? `${selected ? 'Deselect' : 'Select'} ${notebook.title}`
              : `${notebook.isLocked ? 'Unlock' : 'Open'} ${notebook.title}`
          }
          aria-pressed={selectionMode ? selected : undefined}
          aria-busy={opening ? 'true' : undefined}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onPointerLeave={handlePointerLeave}
          onClick={(e) => {
            if (selectionMode) {
              onToggleSelect?.(notebook.id, e.shiftKey);
            } else {
              onOpen(notebook);
            }
          }}
          style={{ perspective: '920px' }}
          className="relative block h-full w-full cursor-pointer touch-manipulation select-none rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-[var(--crimson-500)]"
        >
          <div
            ref={tiltVisualRef}
            data-testid={`book-card-visual-${notebook.id}`}
            className={`pointer-events-none relative h-full w-full transition-transform duration-150 ${
              opening ? 'opacity-80' : ''
            } ${selectionMode && selected ? 'scale-[0.95]' : ''}`}
            style={{
              transform: 'rotateX(0deg) rotateY(0deg) translateY(0px) scale(1)',
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <CoverPreview
              cover={notebook.cover}
              title={notebook.title}
              mode={notebook.mode}
              locked={Boolean(notebook.isLocked)}
              pinned={Boolean(notebook.pinned)}
              selectionMode={selectionMode}
              className="h-full w-full"
            />
            <div
              ref={sheenRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-25 rounded-2xl transition-opacity duration-200"
              style={{ opacity: 0 }}
            />
          </div>
        </button>

        {selectionMode && (
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            data-testid={`notebook-select-checkbox-${notebook.id}`}
            aria-label={`${selected ? 'Deselect' : 'Select'} ${notebook.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(notebook.id, e.shiftKey);
            }}
            className={`folio-press absolute right-2 top-2 z-30 flex h-6 w-6 items-center justify-center rounded-lg border-2 shadow-sm transition-all duration-150 ${
              selected
                ? 'scale-105 border-[var(--crimson-500)] bg-[var(--crimson-500)] text-white shadow-md'
                : 'border-[var(--navy-900)]/45 bg-white/92 text-transparent backdrop-blur-sm hover:scale-105 hover:border-[var(--crimson-500)]'
            }`}
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </button>
        )}
      </div>

      {/* Metadata Row — entire title + subtitle region is clickable */}
      <div className="mt-2.5 flex items-start justify-between gap-1 px-0.5">
        <button
          type="button"
          draggable={false}
          data-testid={`book-card-meta-open-${notebook.id}`}
          onClick={(e) => {
            if (selectionMode) {
              onToggleSelect?.(notebook.id, e.shiftKey);
            } else {
              onOpen(notebook);
            }
          }}
          className="group/meta min-w-0 flex-1 cursor-pointer touch-manipulation select-none rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[var(--crimson-500)]"
        >
          <div className="block w-full truncate text-sm font-bold text-[var(--navy-900)] transition duration-150 group-hover/meta:text-[var(--crimson-500)]">
            {notebook.title}
          </div>
          <div className="text-[11px] font-medium text-[var(--navy-600)] tabular-nums">
            {notebook.mode === 'whiteboard'
              ? 'Infinite Board'
              : notebook.mode === 'slides'
                ? `${notebook.pageOrder.length} slide${notebook.pageOrder.length === 1 ? '' : 's'}`
                : notebook.mode === 'notes'
                  ? 'Doc'
                  : `${notebook.pageOrder.length} page${notebook.pageOrder.length === 1 ? '' : 's'}`}{' '}
            · {relativeUpdatedLabel}
          </div>
        </button>

        {!selectionMode && (
          <button
            type="button"
            aria-label={`Notebook options for ${notebook.title}`}
            aria-expanded={menuOpen}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu(notebook.id);
            }}
            className="folio-press rounded-lg p-1 text-[var(--navy-600)] opacity-85 hover:bg-[var(--surface-elevated)] hover:text-[var(--navy-900)] group-hover:opacity-100"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Color-Coded Tags & Search Match Excerpt */}
      {notebook.tags && notebook.tags.length > 0 && (
        <div
          data-testid={`card-tags-${notebook.id}`}
          className="mt-1.5 flex flex-wrap items-center gap-1 px-0.5"
        >
          {notebook.tags.slice(0, 2).map((tag) => (
            <button
              key={tag}
              type="button"
              data-testid={`card-tag-pill-${notebook.id}-${tag}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag?.(tag);
              }}
              style={getTagColorStyle(tag)}
              className="folio-press inline-flex max-w-[116px] items-center truncate rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight"
              title={`Filter by #${tag}`}
            >
              #{tag}
            </button>
          ))}
          {notebook.tags.length > 2 && (
            <span className="rounded-full bg-[var(--surface-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--navy-600)]">
              +{notebook.tags.length - 2}
            </span>
          )}
        </div>
      )}

      {matchExcerpt && (
        <div
          data-testid={`card-search-excerpt-${notebook.id}`}
          className="mt-1.5 truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-glass)] px-2 py-1 text-[10px] font-medium text-[var(--navy-700)]"
          title={matchExcerpt}
        >
          <span className="font-semibold text-[var(--crimson-500)]">Match:</span>{' '}
          {matchExcerpt}
        </div>
      )}

      {/* Menu Popover renders OUTSIDE transformed cover layer so it sits cleanly above neighbors */}
      {!selectionMode && menuNode}
    </div>
  );
};

export const BookTiltCard = React.memo(BookTiltCardInner);
