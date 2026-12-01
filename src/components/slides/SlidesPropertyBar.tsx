import React, { useMemo } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowUp,
  Bold,
  BookmarkPlus,
  Check,
  Columns,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Italic,
  Lock,
  Plus,
  Rows,
  Sparkles,
  Trash2,
  Underline,
  Ungroup,
  Unlock,
} from 'lucide-react';
import {
  COMMON_SYSTEM_FONT_NAMES,
  ensureCuratedPreviewFontsLoaded,
  INTERFACE_FONT_PRESETS,
} from '../../utils/uiFonts';
import { FontSelectDropdown, type FontSelectOption } from '../common/FontSelectDropdown';
import type { SlideAlignAxis } from '../../slides/slideAlignment';
import type {
  SlideAnimationKind,
  SlideChartKind,
  SlideElement,
  SlideTransition,
} from '../../types/notes';

interface SlidesPropertyBarProps {
  selectedElement: SlideElement | null;
  selectedCount: number;
  hasGroupedSelection?: boolean;
  transition: SlideTransition;
  onChangeTransition: (t: SlideTransition) => void;
  onOpenResize: () => void;
  onUpdateElement: (patch: Partial<SlideElement>) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDuplicateSelected: () => void;
  onToggleLock: () => void;
  onDeleteSelected: () => void;
  onAlignSelected?: (axis: SlideAlignAxis) => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  onSaveSelectedToLibrary?: () => void;
  savedFeedback?: boolean;
}

const SLIDE_FONTS = [
  'Plus Jakarta Sans, sans-serif',
  'Inter, system-ui, sans-serif',
  'Georgia, serif',
  'JetBrains Mono, monospace',
];

const SLIDE_SYSTEM_FONT_NAMES = [
  'Arial',
  'Times New Roman',
  'Verdana',
  'Trebuchet MS',
  'Calibri',
  'Consolas',
  'Courier New',
].filter((n) => COMMON_SYSTEM_FONT_NAMES.includes(n));

export const SlidesPropertyBar: React.FC<SlidesPropertyBarProps> = ({
  selectedElement,
  selectedCount,
  hasGroupedSelection = false,
  transition,
  onChangeTransition,
  onOpenResize,
  onUpdateElement,
  onBringForward,
  onSendBackward,
  onDuplicateSelected,
  onToggleLock,
  onDeleteSelected,
  onAlignSelected,
  onGroupSelected,
  onUngroupSelected,
  onSaveSelectedToLibrary,
  savedFeedback = false,
}) => {
  const currentSlideFont =
    selectedElement?.kind === 'text' ? selectedElement.fontFamily : '';

  const slideFontOptions = useMemo<FontSelectOption[]>(() => {
    const seenNames = new Set<string>();
    const opts: FontSelectOption[] = [];

    const pushOpt = (value: string, label: string, fontFamily: string, group?: string) => {
      const key = label.trim().toLowerCase();
      if (!key || seenNames.has(key)) return;
      seenNames.add(key);
      opts.push({ value, label, fontFamily, group });
    };

    for (const f of SLIDE_FONTS) {
      const cleanLabel = f.split(',')[0].replace(/["']/g, '').trim();
      pushOpt(f, cleanLabel, f, 'Slide Fonts');
    }
    for (const preset of INTERFACE_FONT_PRESETS) {
      if (preset.id === 'folio-default' || preset.id === 'system-ui') continue;
      pushOpt(preset.sansStack, preset.name, preset.previewStack, 'Curated Fonts');
    }
    for (const sysName of SLIDE_SYSTEM_FONT_NAMES) {
      const tail =
        sysName === 'Times New Roman'
          ? 'serif'
          : sysName === 'Consolas' || sysName === 'Courier New'
            ? 'monospace'
            : 'sans-serif';
      const stack = `"${sysName}", ${tail}`;
      pushOpt(stack, sysName, stack, 'System Fonts');
    }

    if (currentSlideFont && !opts.some((o) => o.value === currentSlideFont)) {
      const label = currentSlideFont.split(',')[0].replace(/["']/g, '').trim() || currentSlideFont;
      opts.unshift({
        value: currentSlideFont,
        label,
        fontFamily: currentSlideFont,
      });
    }

    return opts;
  }, [currentSlideFont]);

  if (!selectedElement && selectedCount === 0) {
    return null;
  }

  return (
    <div
      data-testid="slides-property-bar"
      className="folio-glassy-gradient-ribbon flex min-h-[44px] flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs"
    >
      {!selectedElement ? (
        <>
          <span className="font-semibold text-[var(--navy-600)]">
            {selectedCount > 1
              ? `${selectedCount} elements selected`
              : 'Click an element to edit properties, or choose slide options:'}
          </span>
          <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--navy-900)]">
            <span>Transition</span>
            <select
              aria-label="Slide transition"
              value={transition}
              onChange={(e) => onChangeTransition(e.target.value as SlideTransition)}
              className="folio-input h-7 rounded-lg px-2 text-xs font-semibold"
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="slide">Slide</option>
              <option value="zoom">Zoom</option>
            </select>
          </label>
          <button
            type="button"
            onClick={onOpenResize}
            className="folio-btn-secondary folio-press rounded-lg px-2.5 py-1 text-xs font-semibold"
          >
            Custom Size…
          </button>
        </>
      ) : (
        <>
          {selectedElement.kind === 'text' && (
            <>
              <FontSelectDropdown
                testId="slides-font-select"
                ariaLabel="Text font family"
                value={selectedElement.fontFamily}
                options={slideFontOptions}
                searchable
                onOpen={ensureCuratedPreviewFontsLoaded}
                onChange={(val) => onUpdateElement({ fontFamily: val })}
                triggerClassName="folio-input h-7 max-w-[155px] rounded-lg px-2 text-xs font-semibold"
              />
              <input
                type="number"
                aria-label="Font size"
                min={10}
                max={200}
                value={selectedElement.fontSize}
                onChange={(e) =>
                  onUpdateElement({ fontSize: Math.max(10, Number(e.target.value) || 24) })
                }
                className="folio-input h-7 w-14 rounded-lg px-1.5 text-xs font-bold"
              />
              <button
                type="button"
                aria-label="Bold"
                onClick={() => onUpdateElement({ bold: !selectedElement.bold })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.bold ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Italic"
                onClick={() => onUpdateElement({ italic: !selectedElement.italic })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.italic ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Underline"
                onClick={() => onUpdateElement({ underline: !selectedElement.underline })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.underline ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Align Left"
                onClick={() => onUpdateElement({ align: 'left' })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.align === 'left'
                    ? 'folio-glass-active'
                    : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Align Center"
                onClick={() => onUpdateElement({ align: 'center' })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.align === 'center'
                    ? 'folio-glass-active'
                    : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Align Right"
                onClick={() => onUpdateElement({ align: 'right' })}
                className={`h-7 w-7 rounded-lg flex items-center justify-center ${
                  selectedElement.align === 'right'
                    ? 'folio-glass-active'
                    : 'hover:bg-[var(--surface-tint)]'
                }`}
              >
                <AlignRight className="h-3.5 w-3.5" />
              </button>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Text</span>
                <input
                  type="color"
                  aria-label="Text color"
                  value={selectedElement.color}
                  onChange={(e) => onUpdateElement({ color: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>
            </>
          )}

          {selectedElement.kind === 'shape' && (
            <>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Fill</span>
                <input
                  type="color"
                  aria-label="Shape fill color"
                  value={
                    selectedElement.fillColor === 'transparent'
                      ? '#DBF2FC'
                      : selectedElement.fillColor
                  }
                  onChange={(e) => onUpdateElement({ fillColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded"
                />
              </label>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Border</span>
                <input
                  type="color"
                  aria-label="Shape stroke color"
                  value={
                    selectedElement.strokeColor === 'transparent'
                      ? '#072D59'
                      : selectedElement.strokeColor
                  }
                  onChange={(e) => onUpdateElement({ strokeColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded"
                />
              </label>
                <label className="inline-flex items-center gap-1 font-semibold">
                  <span>Radius</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={selectedElement.cornerRadius}
                    onChange={(e) =>
                      onUpdateElement({ cornerRadius: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="folio-input h-7 w-14 rounded-lg px-1.5 text-xs font-bold"
                  />
                </label>
              </>
            )}

          {selectedElement.kind === 'graphic' && (
            <>
              <span className="rounded-lg bg-[var(--surface-tint)] px-2 py-1 text-[11px] font-bold text-[var(--navy-900)]">
                {selectedElement.label}
              </span>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Fill</span>
                <input
                  type="color"
                  aria-label="Graphic fill color"
                  value={
                    selectedElement.fillColor === 'transparent' || selectedElement.fillColor === 'none'
                      ? '#DBF2FC'
                      : selectedElement.fillColor
                  }
                  onChange={(e) => onUpdateElement({ fillColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded"
                />
              </label>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Stroke</span>
                <input
                  type="color"
                  aria-label="Graphic stroke color"
                  value={
                    selectedElement.strokeColor === 'transparent' ||
                    selectedElement.strokeColor === 'none'
                      ? '#072D59'
                      : selectedElement.strokeColor
                  }
                  onChange={(e) => onUpdateElement({ strokeColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded"
                />
              </label>
              {selectedElement.accentColor !== undefined && (
                <label className="inline-flex items-center gap-1 font-semibold">
                  <span>Accent</span>
                  <input
                    type="color"
                    aria-label="Graphic accent color"
                    value={selectedElement.accentColor || '#FD6E88'}
                    onChange={(e) => onUpdateElement({ accentColor: e.target.value })}
                    className="h-6 w-7 cursor-pointer rounded"
                  />
                </label>
              )}
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Stroke</span>
                <input
                  type="number"
                  aria-label="Graphic stroke width"
                  min={0}
                  max={20}
                  value={selectedElement.strokeWidth}
                  onChange={(e) =>
                    onUpdateElement({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="folio-input h-7 w-13 rounded-lg px-1.5 text-xs font-bold"
                />
              </label>
              <button
                type="button"
                aria-label="Graphic shadow"
                onClick={() => onUpdateElement({ shadow: !selectedElement.shadow })}
                className={`h-7 rounded-lg px-2 font-semibold ${
                  selectedElement.shadow ? 'folio-glass-active' : 'folio-btn-secondary'
                }`}
              >
                Shadow
              </button>
            </>
          )}

          {selectedElement.kind === 'image' && (
            <>
              <button
                type="button"
                aria-label="Flip Horizontal"
                onClick={() => onUpdateElement({ flipX: !selectedElement.flipX })}
                className="folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 hover:bg-[var(--surface-tint)]"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Flip Vertical"
                onClick={() => onUpdateElement({ flipY: !selectedElement.flipY })}
                className="folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 hover:bg-[var(--surface-tint)]"
              >
                <FlipVertical2 className="h-3.5 w-3.5" />
              </button>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span>Radius</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={selectedElement.borderRadius}
                  onChange={(e) =>
                    onUpdateElement({ borderRadius: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="folio-input h-7 w-14 rounded-lg px-1.5 text-xs font-bold"
                />
              </label>
            </>
          )}

          {selectedElement.kind === 'table' && (
            <>
              <button
                type="button"
                data-testid="slides-table-add-row"
                onClick={() => {
                  const cols = selectedElement.rows[0]?.length ?? 2;
                  onUpdateElement({
                    rows: [
                      ...selectedElement.rows,
                      Array.from({ length: cols }, (_, c) => `Cell ${selectedElement.rows.length}.${c + 1}`),
                    ],
                  });
                }}
                className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 font-semibold"
              >
                <Rows className="h-3 w-3 text-[var(--crimson-500)]" />
                <span>+ Row</span>
              </button>
              <button
                type="button"
                data-testid="slides-table-add-col"
                onClick={() => {
                  onUpdateElement({
                    rows: selectedElement.rows.map((row, r) => [
                      ...row,
                      r === 0 ? `Header ${row.length + 1}` : `Cell ${r}.${row.length + 1}`,
                    ]),
                  });
                }}
                className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 font-semibold"
              >
                <Columns className="h-3 w-3 text-[var(--crimson-500)]" />
                <span>+ Col</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateElement({ headerRow: !selectedElement.headerRow })}
                className={`h-7 rounded-lg px-2 font-semibold ${
                  selectedElement.headerRow
                    ? 'folio-glass-active'
                    : 'folio-btn-secondary'
                }`}
              >
                Header Row
              </button>
            </>
          )}

          {selectedElement.kind === 'chart' && (
            <>
              <select
                aria-label="Chart Type"
                data-testid="slides-chart-kind-select"
                value={selectedElement.chartKind}
                onChange={(e) => onUpdateElement({ chartKind: e.target.value as SlideChartKind })}
                className="folio-input h-7 rounded-lg px-2 text-xs font-bold"
              >
                <option value="bar">Bar Chart</option>
                <option value="line">Line Chart</option>
                <option value="pie">Pie Chart</option>
              </select>
              <input
                type="text"
                aria-label="Chart title"
                data-testid="slides-chart-title-input"
                value={selectedElement.title}
                onChange={(e) => onUpdateElement({ title: e.target.value })}
                className="folio-input h-7 w-40 rounded-lg px-2 text-xs font-semibold"
              />
              <button
                type="button"
                data-testid="slides-chart-add-point"
                onClick={() =>
                  onUpdateElement({
                    data: [
                      ...selectedElement.data,
                      {
                        label: `S${selectedElement.data.length + 1}`,
                        value: Math.round(30 + (selectedElement.data.length * 13) % 60),
                      },
                    ],
                  })
                }
                className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 font-semibold"
              >
                <Plus className="h-3 w-3 text-[var(--crimson-500)]" />
                <span>Point</span>
              </button>
            </>
          )}

          <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

          <label className="inline-flex items-center gap-1 font-semibold">
            <Sparkles className="h-3 w-3 text-[var(--crimson-500)]" />
            <span>Anim</span>
            <select
              aria-label="Entrance Animation"
              data-testid="slides-animation-select"
              value={selectedElement.animation ?? 'none'}
              onChange={(e) =>
                onUpdateElement({ animation: e.target.value as SlideAnimationKind })
              }
              className="folio-input h-7 rounded-lg px-2 text-xs font-semibold"
            >
              <option value="none">None</option>
              <option value="fade">Fade In</option>
              <option value="slide-up">Slide Up</option>
              <option value="pop">Pop In</option>
            </select>
          </label>

          <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

          <label className="inline-flex items-center gap-1 font-semibold">
            <span>Rot</span>
            <input
              type="number"
              aria-label="Rotation degrees"
              value={Math.round(selectedElement.rotation)}
              onChange={(e) => onUpdateElement({ rotation: Number(e.target.value) || 0 })}
              className="folio-input h-7 w-14 rounded-lg px-1.5 text-xs font-bold"
            />
          </label>
          <label className="inline-flex items-center gap-1 font-semibold">
            <span>Opacity</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={selectedElement.opacity}
              onChange={(e) => onUpdateElement({ opacity: Number(e.target.value) })}
              className="w-16 accent-[var(--crimson-500)]"
            />
          </label>
        </>
      )}

      {selectedCount > 0 && (
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {onAlignSelected && (
            <div className="mr-1 flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5">
              <button
                type="button"
                title="Align Left"
                data-testid="slides-align-left"
                onClick={() => onAlignSelected('left')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignStartVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align Center Horizontally"
                data-testid="slides-align-center-x"
                onClick={() => onAlignSelected('center-x')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignCenterVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align Right"
                data-testid="slides-align-right"
                onClick={() => onAlignSelected('right')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignEndVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align Top"
                data-testid="slides-align-top"
                onClick={() => onAlignSelected('top')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignStartHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align Middle Vertically"
                data-testid="slides-align-center-y"
                onClick={() => onAlignSelected('center-y')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignCenterHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Align Bottom"
                data-testid="slides-align-bottom"
                onClick={() => onAlignSelected('bottom')}
                className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
              >
                <AlignEndHorizontal className="h-3.5 w-3.5" />
              </button>
              {selectedCount >= 3 && (
                <>
                  <button
                    type="button"
                    title="Distribute Horizontally"
                    data-testid="slides-align-distribute-h"
                    onClick={() => onAlignSelected('distribute-h')}
                    className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
                  >
                    <AlignHorizontalDistributeCenter className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                  </button>
                  <button
                    type="button"
                    title="Distribute Vertically"
                    data-testid="slides-align-distribute-v"
                    onClick={() => onAlignSelected('distribute-v')}
                    className="folio-press flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--surface-tint)]"
                  >
                    <AlignVerticalDistributeCenter className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                  </button>
                </>
              )}
            </div>
          )}

          {selectedCount >= 2 && onGroupSelected && (
            <button
              type="button"
              title="Group Elements (Ctrl+G)"
              data-testid="slides-group-btn"
              onClick={onGroupSelected}
              className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 font-semibold"
            >
              <Group className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
              <span>Group</span>
            </button>
          )}
          {hasGroupedSelection && onUngroupSelected && (
            <button
              type="button"
              title="Ungroup Elements (Ctrl+Shift+G)"
              data-testid="slides-ungroup-btn"
              onClick={onUngroupSelected}
              className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2 font-semibold"
            >
              <Ungroup className="h-3.5 w-3.5 text-[var(--navy-900)]" />
              <span>Ungroup</span>
            </button>
          )}

          {onSaveSelectedToLibrary && (
            <button
              type="button"
              title="Save Selected to My Saved Elements"
              data-testid="slides-save-element-btn"
              onClick={onSaveSelectedToLibrary}
              className={`folio-press inline-flex h-7 items-center gap-1 rounded-lg px-2.5 font-bold ${
                savedFeedback ? 'folio-glass-active' : 'folio-btn-secondary'
              }`}
            >
              {savedFeedback ? (
                <Check className="h-3.5 w-3.5 text-[var(--state-success)]" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
              )}
              <span>{savedFeedback ? 'Saved!' : 'Save'}</span>
            </button>
          )}

          <button
            type="button"
            title="Bring Forward"
            aria-label="Bring Forward"
            onClick={onBringForward}
            className="folio-press h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--surface-tint)]"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Send Backward"
            aria-label="Send Backward"
            onClick={onSendBackward}
            className="folio-press h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--surface-tint)]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Duplicate (Ctrl+D)"
            aria-label="Duplicate Element"
            onClick={onDuplicateSelected}
            className="folio-press h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--surface-tint)]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          {selectedElement && (
            <button
              type="button"
              title={selectedElement.locked ? 'Unlock' : 'Lock'}
              aria-label={selectedElement.locked ? 'Unlock Element' : 'Lock Element'}
              onClick={onToggleLock}
              className="folio-press h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--surface-tint)]"
            >
              {selectedElement.locked ? (
                <Lock className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            title="Delete (Del)"
            aria-label="Delete Selected"
            data-testid="slides-delete-selected-btn"
            onClick={onDeleteSelected}
            className="folio-press h-7 w-7 rounded-lg flex items-center justify-center text-[var(--state-danger-text)] hover:bg-[var(--state-danger-bg)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
