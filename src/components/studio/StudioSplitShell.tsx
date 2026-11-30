import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, FileText, Palette, Presentation, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook, NotebookMode } from '../../types/notes';
import { NotebookEditor } from '../editor/NotebookEditor';

const NotesEditor = lazy(() =>
  import('../notes/NotesEditor').then((m) => ({ default: m.NotesEditor })),
);
const SlidesEditor = lazy(() =>
  import('../slides/SlidesEditor').then((m) => ({ default: m.SlidesEditor })),
);

const MODE_LABELS: Record<NotebookMode, string> = {
  notebook: 'Drawing Board',
  whiteboard: 'Infinite Board',
  notes: 'Notes Doc',
  slides: 'Slides',
};

function ModeIcon({ mode }: { mode: NotebookMode | undefined }) {
  if (mode === 'notes') {
    return <FileText className="h-3.5 w-3.5 text-[var(--crimson-500)]" />;
  }
  if (mode === 'slides') {
    return <Presentation className="h-3.5 w-3.5 text-[var(--crimson-500)]" />;
  }
  return <Palette className="h-3.5 w-3.5 text-[var(--navy-700)]" />;
}

interface StudioPaneDescriptor {
  side: 'left' | 'right';
  isFocused: boolean;
  paneRole: 'primary' | 'split';
  notebook: Notebook;
  pageCount: number;
}

export const StudioSplitShell: React.FC = () => {
  const activeNotebook = useAppStore((s) => s.activeNotebook);
  const pages = useAppStore((s) => s.pages);
  const splitPane = useAppStore((s) => s.splitPane);
  const activePaneSide = useAppStore((s) => s.activePaneSide);
  const focusSplitPane = useAppStore((s) => s.focusSplitPane);
  const swapSplitPanes = useAppStore((s) => s.swapSplitPanes);
  const closeSplitPane = useAppStore((s) => s.closeSplitPane);

  const [splitRatio, setSplitRatio] = useState(50);
  const [draggingDivider, setDraggingDivider] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!draggingDivider) return;
    const handlePointerMove = (e: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(25, Math.min(75, Math.round(pct * 10) / 10)));
    };
    const handlePointerUp = () => setDraggingDivider(false);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [draggingDivider]);

  if (!activeNotebook || !splitPane) return null;

  const makePaneDescriptor = (side: 'left' | 'right'): StudioPaneDescriptor => {
    const isFocused = activePaneSide === side;
    return isFocused
      ? {
          side,
          isFocused: true,
          paneRole: 'primary',
          notebook: activeNotebook,
          pageCount: pages.length,
        }
      : {
          side,
          isFocused: false,
          paneRole: 'split',
          notebook: splitPane.notebook,
          pageCount: splitPane.pages.length,
        };
  };

  const leftPane = makePaneDescriptor('left');
  const rightPane = makePaneDescriptor('right');

  const renderPane = (pane: StudioPaneDescriptor, style?: React.CSSProperties) => {
    const mode = pane.notebook.mode ?? 'notebook';
    return (
      <div
        key={pane.notebook.id}
        style={style}
        data-testid={`studio-split-pane-${pane.side}`}
        data-focused={pane.isFocused ? 'true' : 'false'}
        data-notebook-id={pane.notebook.id}
        onPointerDownCapture={(e) => {
          const activeEl = document.activeElement;
          if (
            activeEl instanceof HTMLElement &&
            activeEl !== document.body &&
            !e.currentTarget.contains(activeEl)
          ) {
            activeEl.blur();
          }
          if (useAppStore.getState().activePaneSide !== pane.side) {
            focusSplitPane(pane.side);
          }
        }}
        className={`flex min-w-0 flex-col overflow-hidden ${
          pane.side === 'left' ? 'shrink-0 grow-0' : 'flex-1'
        }`}
      >
        {/* Compact Cross-Mode Pane Control Strip */}
        <div
          data-testid={`studio-split-bar-${pane.side}`}
          className={`flex h-9 shrink-0 items-center justify-between gap-2 border-b px-3 text-xs ${
            pane.isFocused
              ? 'border-[var(--crimson-500)]/45 bg-[var(--surface-elevated)] text-[var(--navy-900)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-glass)] text-[var(--navy-600)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                pane.isFocused ? 'bg-[var(--crimson-500)]' : 'bg-[var(--navy-400)]'
              }`}
            />
            <ModeIcon mode={mode} />
            <span className="truncate font-bold text-[var(--navy-900)]">{pane.notebook.title}</span>
            <span className="hidden shrink-0 rounded-full bg-[var(--surface-seal)] px-2 py-0.5 text-[10px] font-bold text-[var(--navy-900)] sm:inline-flex">
              {MODE_LABELS[mode]}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {pane.isFocused && (
              <span className="hidden rounded-full bg-[var(--surface-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--crimson-500)] md:inline-flex">
                Focused
              </span>
            )}
            <button
              type="button"
              data-testid={`studio-split-swap-${pane.side}`}
              title="Swap left and right workspaces"
              aria-label="Swap left and right panes"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                swapSplitPanes();
              }}
              className="folio-press inline-flex h-6 w-6 items-center justify-center rounded-lg text-[var(--navy-700)] hover:bg-[var(--surface-tint)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid={`studio-split-close-${pane.side}`}
              title="Close split pane"
              aria-label={`Close ${pane.notebook.title}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                void closeSplitPane(pane.side);
              }}
              className="folio-press inline-flex h-6 w-6 items-center justify-center rounded-lg text-[var(--navy-700)] hover:bg-[var(--state-danger-bg)] hover:text-[var(--state-danger-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Pane Workspace Content */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {mode === 'notes' ? (
            <Suspense fallback={<div className="h-full w-full bg-[var(--surface-canvas)]" />}>
              <NotesEditor paneRole={pane.paneRole} />
            </Suspense>
          ) : mode === 'slides' ? (
            <Suspense fallback={<div className="h-full w-full bg-[var(--surface-canvas)]" />}>
              <SlidesEditor paneRole={pane.paneRole} />
            </Suspense>
          ) : (
            <NotebookEditor embeddedSplitSide={pane.side} />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="studio-split-shell"
      className={`flex h-screen w-screen flex-col overflow-hidden bg-[var(--surface-canvas)] ${
        draggingDivider ? 'select-none' : ''
      }`}
    >
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        {renderPane(leftPane, { flexBasis: `${splitRatio}%`, width: `${splitRatio}%` })}

        {/* Resizable Split Divider (25% - 75%, double-click resets 50/50) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize split workspaces"
          data-testid="studio-split-divider"
          title="Drag to resize · Double-click to reset 50/50"
          onPointerDown={(e) => {
            e.preventDefault();
            setDraggingDivider(true);
          }}
          onDoubleClick={() => setSplitRatio(50)}
          className={`group relative z-20 flex w-2 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--border-subtle)] bg-[var(--surface-glass)] transition-colors hover:bg-[var(--surface-tint)] ${
            draggingDivider ? 'bg-[var(--surface-tint)]' : ''
          }`}
        >
          <div className="h-10 w-1 rounded-full bg-[var(--navy-400)]/55 transition-colors group-hover:bg-[var(--crimson-500)]" />
        </div>

        {renderPane(rightPane)}
      </div>
    </div>
  );
};
