import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Sliders } from 'lucide-react';
import {
  HIGHLIGHTER_THICKNESS_PRESETS,
  PEN_THICKNESS_PRESETS,
} from '../../constants/covers';
import { useAppStore } from '../../store/useAppStore';
import { getCssFallbackZoomFactor } from '../../utils/uiZoom';
import { DraggableRangeSlider } from '../common/DraggableRangeSlider';

interface ProcreateSideSlidersProps {
  side?: 'left' | 'right';
}

export const ProcreateSideSliders: React.FC<ProcreateSideSlidersProps> = ({
  side = 'left',
}) => {
  const activeTool = useAppStore((s) => s.activeTool);
  const inkColor = useAppStore((s) => s.inkColor);
  const penSize = useAppStore((s) => s.penSize);
  const highlighterSize = useAppStore((s) => s.highlighterSize);
  const brushOpacity = useAppStore((s) => s.brushOpacity);
  const setActiveSize = useAppStore((s) => s.setActiveSize);
  const setBrushOpacity = useAppStore((s) => s.setBrushOpacity);

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false,
  );
  const [thicknessSliderOpen, setThicknessSliderOpen] = useState(false);
  const [thicknessPopoverPos, setThicknessPopoverPos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const thicknessPillRef = useRef<HTMLDivElement | null>(null);
  const thicknessPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setThicknessSliderOpen(false);
  }, [activeTool, collapsed]);

  useEffect(() => {
    if (!thicknessSliderOpen) {
      setThicknessPopoverPos(null);
      return;
    }

    const updatePosition = () => {
      const el = thicknessPillRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const zoomFactor = Math.max(0.25, getCssFallbackZoomFactor());
      const POPOVER_W = 224;
      const POPOVER_H = 124;
      const viewportW = (window.innerWidth || 1280) / zoomFactor;
      const viewportH = (window.innerHeight || 800) / zoomFactor;
      const left =
        side === 'right'
          ? Math.max(12, Math.round(rect.left / zoomFactor - POPOVER_W - 10))
          : Math.min(viewportW - POPOVER_W - 12, Math.round(rect.right / zoomFactor + 10));
      const centerY = (rect.top + rect.height / 2) / zoomFactor;
      const top = Math.max(
        12,
        Math.min(viewportH - POPOVER_H - 12, Math.round(centerY - POPOVER_H / 2)),
      );
      setThicknessPopoverPos({ left, top });
    };

    updatePosition();

    const handleOutside = (ev: Event) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (thicknessPillRef.current?.contains(target)) return;
      if (thicknessPopoverRef.current?.contains(target)) return;
      setThicknessSliderOpen(false);
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        setThicknessSliderOpen(false);
      }
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('pointerdown', handleOutside, true);
    window.addEventListener('mousedown', handleOutside, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('pointerdown', handleOutside, true);
      window.removeEventListener('mousedown', handleOutside, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [side, thicknessSliderOpen]);

  if (activeTool !== 'pen' && activeTool !== 'highlighter') {
    return null;
  }

  const isHighlighter = activeTool === 'highlighter';
  const currentSize = isHighlighter ? highlighterSize : penSize;
  const maxSize = isHighlighter ? 48 : 36;
  const minSize = isHighlighter ? 6 : 1;
  const thicknessPresets = isHighlighter
    ? HIGHLIGHTER_THICKNESS_PRESETS
    : PEN_THICKNESS_PRESETS;
  const matchesPreset = thicknessPresets.some((p) => Math.abs(currentSize - p) < 0.25);
  const sliderMin = isHighlighter ? 6 : 1;
  const sliderMax = isHighlighter ? 48 : 15;
  const sliderStep = isHighlighter ? 1 : 0.5;
  const formattedSize = Number.isInteger(currentSize)
    ? String(currentSize)
    : String(Number(currentSize.toFixed(1)));
  const previewDotPx = isHighlighter
    ? Math.max(6, Math.min(16, currentSize * 0.34))
    : Math.max(2, Math.min(15, currentSize));

  if (collapsed) {
    return (
      <button
        type="button"
        data-testid="procreate-side-sliders-toggle"
        title="Expand Brush Size & Opacity Side Sliders"
        aria-label="Expand brush sliders"
        onClick={() => setCollapsed(false)}
        className={`folio-glass-island folio-press pointer-events-auto flex h-10 w-8 items-center justify-center text-[var(--navy-800)] hover:bg-[var(--surface-tint)] ${
          side === 'right' ? 'rounded-l-xl' : 'rounded-r-xl'
        }`}
      >
        <Sliders className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      data-testid="procreate-side-sliders"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="folio-glass-island pointer-events-auto flex flex-col items-center gap-2.5 rounded-2xl px-2 py-2.5 text-[var(--navy-900)]"
    >
      <button
        type="button"
        title="Collapse Side Sliders"
        aria-label="Collapse brush sliders"
        onClick={() => setCollapsed(true)}
        className="folio-press rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
      >
        {side === 'right' ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronLeft className="h-3.5 w-3.5" />
        )}
      </button>

      <div className="flex flex-col items-center gap-1">
        <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
          Size
        </span>
        <div className="flex h-24 w-6 items-center justify-center">
          <input
            type="range"
            aria-label="Quick brush size slider"
            min={minSize}
            max={maxSize}
            step={isHighlighter ? 1 : 0.5}
            value={Math.max(minSize, Math.min(maxSize, currentSize))}
            onChange={(e) => setActiveSize(Number(e.target.value))}
            className="h-1.5 w-20 -rotate-90 cursor-pointer accent-[var(--crimson-500)]"
          />
        </div>
        <span className="folio-mono text-[10px] font-bold tabular-nums">{currentSize}</span>

        {/* Stroke Thickness Presets + Precision Slider Trigger */}
        <div
          ref={thicknessPillRef}
          data-testid="thickness-presets-pill"
          className="mt-0.5 flex flex-col items-center gap-0.5 rounded-xl border border-[#072D59]/12 bg-white/90 px-0.5 py-1"
        >
          {thicknessPresets.map((preset) => {
            const selected = Math.abs(currentSize - preset) < 0.25;
            const dotPx = isHighlighter
              ? Math.max(8, Math.min(16, preset * 0.48))
              : Math.max(4, Math.min(13, preset * 1.45));
            return (
              <button
                key={preset}
                type="button"
                title={`Thickness ${preset}px`}
                aria-label={`Thickness ${preset}px`}
                onClick={() => setActiveSize(preset)}
                className={`flex h-6 w-6 items-center justify-center rounded-full transition duration-150 ${
                  selected ? 'bg-[#DBF2FC] ring-1 ring-[#072D59]' : 'hover:bg-[#DBF2FC]/45'
                }`}
              >
                <span
                  className="rounded-full"
                  style={{
                    width: `${dotPx}px`,
                    height: `${dotPx}px`,
                    backgroundColor: inkColor,
                  }}
                />
              </button>
            );
          })}
          <div className="my-0.5 h-px w-4 bg-[#072D59]/12" />
          <button
            type="button"
            data-testid="thickness-slider-trigger"
            aria-label="Custom thickness slider"
            aria-expanded={thicknessSliderOpen}
            title={`Precision thickness (${formattedSize} px)`}
            onClick={() => setThicknessSliderOpen((prev) => !prev)}
            className={`inline-flex h-5 w-6 items-center justify-center rounded-md transition duration-150 ${
              !matchesPreset || thicknessSliderOpen
                ? 'bg-[#DBF2FC] text-[#072D59] ring-1 ring-[#072D59]/40'
                : 'text-[#072D59]/70 hover:bg-[#DBF2FC]/55 hover:text-[#072D59]'
            }`}
          >
            {side === 'right' ? (
              <ChevronLeft
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  thicknessSliderOpen ? 'rotate-180' : ''
                }`}
              />
            ) : (
              <ChevronRight
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  thicknessSliderOpen ? 'rotate-180' : ''
                }`}
              />
            )}
          </button>
        </div>

        {thicknessSliderOpen &&
          thicknessPopoverPos &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={thicknessPopoverRef}
              data-testid="thickness-slider-popover"
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: `${thicknessPopoverPos.left}px`,
                top: `${thicknessPopoverPos.top}px`,
              }}
              className="folio-popover fixed z-50 w-56 space-y-2.5 rounded-2xl p-3 text-[var(--navy-900)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5.5 w-5.5 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                    <span
                      className="rounded-full"
                      style={{
                        width: `${previewDotPx}px`,
                        height: `${previewDotPx}px`,
                        backgroundColor: inkColor,
                        opacity: isHighlighter ? 0.5 : 1,
                      }}
                    />
                  </span>
                  <span className="text-xs font-bold text-[var(--navy-900)]">
                    Thickness
                  </span>
                </div>
                <span
                  data-testid="thickness-slider-value"
                  className="folio-mono rounded-full bg-[var(--surface-canvas)] px-2 py-0.5 text-[11px] font-bold text-[var(--navy-900)] ring-1 ring-[var(--border-subtle)] tabular-nums"
                >
                  {formattedSize} px
                </span>
              </div>

              <DraggableRangeSlider
                testId="thickness-precision-slider"
                ariaLabel="Precision thickness"
                min={sliderMin}
                max={sliderMax}
                step={sliderStep}
                value={Math.max(sliderMin, Math.min(sliderMax, currentSize))}
                onChange={(val) => setActiveSize(val)}
                onCommit={(val) => setActiveSize(val)}
                className="w-full"
              />

              <div className="flex items-center justify-between text-[10px] font-medium text-[var(--navy-600)] tabular-nums">
                <span>{sliderMin} px</span>
                <span>{sliderMax} px</span>
              </div>
            </div>,
            document.body,
          )}
      </div>

      <div className="h-px w-5 bg-[var(--border-subtle)]" />

      <div className="flex flex-col items-center gap-1">
        <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
          Alpha
        </span>
        <div className="flex h-24 w-6 items-center justify-center">
          <input
            type="range"
            aria-label="Quick brush opacity slider"
            min={10}
            max={100}
            step={5}
            value={Math.round(brushOpacity * 100)}
            onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
            className="h-1.5 w-20 -rotate-90 cursor-pointer accent-[var(--navy-800)]"
          />
        </div>
        <span className="folio-mono text-[10px] font-bold tabular-nums">
          {Math.round(brushOpacity * 100)}%
        </span>
      </div>
    </div>
  );
};
