import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Monitor,
  Radio,
  RotateCcw,
  X,
} from 'lucide-react';
import type { Page } from '../../types/notes';
import { getCssFallbackZoomFactor } from '../../utils/uiZoom';
import { SlideElementNode } from './SlideElementNode';
import { resolveSlideBgStyle } from './SlideStageCanvas';

interface SlidePresentModeProps {
  open: boolean;
  pages: Page[];
  startIndex: number;
  onClose: () => void;
}

export const SlidePresentMode: React.FC<SlidePresentModeProps> = ({
  open,
  pages,
  startIndex,
  onClose,
}) => {
  const [index, setIndex] = useState(startIndex);
  const [revealStep, setRevealStep] = useState(0);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [notesOverlay, setNotesOverlay] = useState(false);
  const [presenterView, setPresenterView] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [stageScale, setStageScale] = useState(0.7);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    setIndex(Math.max(0, Math.min(pages.length - 1, startIndex)));
    setRevealStep(0);
    setElapsedSec(0);
    if (typeof document !== 'undefined' && document.fullscreenEnabled) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => {
      window.clearInterval(timer);
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [open, pages.length, startIndex]);

  const activeSlide = pages[index] ?? pages[0] ?? null;
  const nextSlide = pages[index + 1] ?? null;
  const slideW = activeSlide?.paper.width ?? 1920;
  const slideH = activeSlide?.paper.height ?? 1080;

  const sortedElements = useMemo(
    () => [...(activeSlide?.slideData?.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex),
    [activeSlide?.slideData?.elements],
  );
  const animatedIds = useMemo(
    () =>
      sortedElements
        .filter((el) => el.animation && el.animation !== 'none')
        .sort((a, b) => (a.animationOrder ?? a.zIndex) - (b.animationOrder ?? b.zIndex))
        .map((el) => el.id),
    [sortedElements],
  );
  const animatedIndexMap = useMemo(
    () => new Map(animatedIds.map((id, idx) => [id, idx])),
    [animatedIds],
  );

  const stepForward = useCallback(() => {
    if (revealStep < animatedIds.length) {
      setRevealStep((r) => r + 1);
      return;
    }
    if (index < pages.length - 1) {
      setIndex((i) => i + 1);
      setRevealStep(0);
    }
  }, [animatedIds.length, index, pages.length, revealStep]);

  const stepBackward = useCallback(() => {
    if (revealStep > 0) {
      setRevealStep((r) => r - 1);
      return;
    }
    if (index > 0) {
      setIndex((i) => i - 1);
      setRevealStep(0);
    }
  }, [index, revealStep]);

  useEffect(() => {
    if (!open) return;
    const recompute = () => {
      const zoomFactor = getCssFallbackZoomFactor();
      const sideReserve = presenterView ? 380 : 48;
      const vw = Math.max(280, (window.innerWidth || 1280) / zoomFactor - sideReserve);
      const vh = Math.max(200, (window.innerHeight || 720) / zoomFactor - 84);
      setStageScale(Math.min(vw / slideW, vh / slideH));
    };
    recompute();
    window.addEventListener('resize', recompute);
    return () => window.removeEventListener('resize', recompute);
  }, [open, slideW, slideH, presenterView]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === ' ' ||
        e.key === 'Enter' ||
        e.key === 'PageDown'
      ) {
        e.preventDefault();
        stepForward();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepBackward();
      } else if (e.key.toLowerCase() === 'l') {
        setLaserEnabled((l) => !l);
      } else if (e.key.toLowerCase() === 'n') {
        setNotesOverlay((n) => !n);
      } else if (e.key.toLowerCase() === 'p') {
        setPresenterView((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, stepForward, stepBackward]);

  if (!open || !activeSlide) return null;

  const slideData = activeSlide.slideData;
  const bg = slideData?.background ?? { kind: 'solid' as const, color: '#FFFFFF' };
  const transition = slideData?.transition ?? 'fade';
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div
      data-testid="slides-present-mode"
      data-folio-font-area="slides"
      onMouseMove={(e) => {
        if (laserEnabled) setLaserPos({ x: e.clientX, y: e.clientY });
      }}
      className="folio-slides-theme fixed inset-0 z-50 flex items-center justify-center gap-5 bg-[#0A0A0A] p-4 select-none"
    >
      <div
        key={activeSlide.id}
        data-transition={transition}
        style={{
          width: `${Math.round(slideW * stageScale)}px`,
          height: `${Math.round(slideH * stageScale)}px`,
        }}
        className="relative shrink-0 overflow-hidden rounded-lg shadow-2xl transition-all duration-300"
      >
        <div
          style={{
            width: `${slideW}px`,
            height: `${slideH}px`,
            transform: `scale(${stageScale})`,
            transformOrigin: 'top left',
            ...resolveSlideBgStyle(bg),
          }}
          className="relative"
        >
          {sortedElements.map((el) => {
            const animKind = el.animation && el.animation !== 'none' ? el.animation : 'none';
            const animIdx = animatedIndexMap.get(el.id);
            const isRevealed = animIdx === undefined || animIdx < revealStep;
            const hiddenTransform =
              animKind === 'slide-up'
                ? 'translateY(32px)'
                : animKind === 'pop'
                  ? 'scale(0.84)'
                  : '';
            const baseRot = el.rotation ? `rotate(${el.rotation}deg)` : '';
            const combinedTransform = [baseRot, !isRevealed ? hiddenTransform : '']
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={el.id}
                data-testid={`present-element-${el.id}`}
                data-animation-revealed={isRevealed ? 'true' : 'false'}
                style={{
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  transform: combinedTransform || undefined,
                  opacity: isRevealed ? el.opacity : 0,
                  zIndex: el.zIndex,
                }}
                className="absolute transition-all duration-300"
              >
                <SlideElementNode element={el} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Side Presenter Console HUD (Next Slide, Live Timer, Animation Step & Notes) */}
      {presenterView && (
        <aside
          data-testid="slides-presenter-console"
          className="folio-glass-island flex h-[min(78vh,680px)] w-80 shrink-0 flex-col gap-3 rounded-2xl p-4 text-xs text-[var(--navy-900)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
            <div className="flex items-center gap-1.5 font-extrabold">
              <Clock className="h-4 w-4 text-[var(--crimson-500)]" />
              <span className="font-mono text-sm tabular-nums" data-testid="presenter-timer">
                {mm}:{ss}
              </span>
            </div>
            <button
              type="button"
              data-testid="presenter-reset-timer-btn"
              onClick={() => setElapsedSec(0)}
              className="folio-btn-secondary folio-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          {animatedIds.length > 0 && (
            <div className="rounded-xl bg-[var(--surface-tint)] px-3 py-1.5 text-[11px] font-bold">
              Entrance Builds: Step {revealStep} / {animatedIds.length}
            </div>
          )}

          <div>
            <div className="folio-section-label mb-1.5">Next Slide</div>
            <div
              data-testid="presenter-next-slide-preview"
              className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2"
            >
              {nextSlide ? (
                <div
                  className="relative mx-auto overflow-hidden rounded border border-[var(--border-subtle)]"
                  style={{
                    width: 260,
                    height: Math.round(260 * (nextSlide.paper.height / Math.max(1, nextSlide.paper.width))),
                    ...resolveSlideBgStyle(
                      nextSlide.slideData?.background ?? { kind: 'solid', color: '#FFFFFF' },
                    ),
                  }}
                >
                  <div
                    style={{
                      width: `${nextSlide.paper.width}px`,
                      height: `${nextSlide.paper.height}px`,
                      transform: `scale(${260 / Math.max(1, nextSlide.paper.width)})`,
                      transformOrigin: 'top left',
                    }}
                    className="relative"
                  >
                    {[...(nextSlide.slideData?.elements ?? [])]
                      .sort((a, b) => a.zIndex - b.zIndex)
                      .map((el) => (
                        <div
                          key={el.id}
                          style={{
                            left: `${el.x}px`,
                            top: `${el.y}px`,
                            width: `${el.width}px`,
                            height: `${el.height}px`,
                            opacity: el.opacity,
                            zIndex: el.zIndex,
                          }}
                          className="absolute"
                        >
                          <SlideElementNode element={el} />
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-[11px] font-semibold text-[var(--navy-600)]">
                  End of presentation
                </div>
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="folio-section-label mb-1.5">Speaker Notes</div>
            <div className="custom-scrollbar flex-1 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 p-3 text-xs leading-relaxed">
              {slideData?.speakerNotes || 'No speaker notes for this slide.'}
            </div>
          </div>
        </aside>
      )}

      {notesOverlay && !presenterView && (
        <div className="folio-glass-island fixed bottom-20 left-1/2 z-50 max-w-xl -translate-x-1/2 rounded-2xl px-4 py-3 text-xs text-[var(--navy-900)]">
          <div className="mb-1 flex items-center justify-between gap-4 font-bold">
            <span>Speaker Notes</span>
            <span className="font-mono text-[var(--navy-600)]">{mm}:{ss}</span>
          </div>
          <p className="whitespace-pre-wrap">
            {slideData?.speakerNotes || 'No speaker notes for this slide.'}
          </p>
        </div>
      )}

      {laserEnabled && laserPos && (
        <div
          style={{ left: laserPos.x - 7, top: laserPos.y - 7 }}
          className="pointer-events-none fixed z-[60] h-3.5 w-3.5 rounded-full bg-[#8FEE90] shadow-[0_0_16px_4px_rgba(143,238,144,0.85)]"
        />
      )}

      {/* Presenter Floating Bar */}
      <div className="folio-glass-island fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold text-[var(--navy-900)]">
        <button
          type="button"
          data-testid="present-prev-btn"
          aria-label="Previous slide"
          disabled={index === 0 && revealStep === 0}
          onClick={stepBackward}
          className="rounded-full p-1.5 hover:bg-[var(--surface-tint)] disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span data-testid="present-slide-counter" className="px-2 tabular-nums">
          {index + 1} / {pages.length}
        </span>
        <button
          type="button"
          data-testid="present-next-btn"
          aria-label="Next slide"
          disabled={index === pages.length - 1 && revealStep >= animatedIds.length}
          onClick={stepForward}
          className="rounded-full p-1.5 hover:bg-[var(--surface-tint)] disabled:opacity-35"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="h-4 w-px bg-[var(--border-subtle)]" />
        <button
          type="button"
          title="Presenter Console (P)"
          data-testid="present-toggle-presenter-view"
          onClick={() => setPresenterView((p) => !p)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
            presenterView ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
          }`}
        >
          <Monitor className="h-3.5 w-3.5" />
          <span>Presenter</span>
        </button>
        <button
          type="button"
          title="Laser Pointer (L)"
          onClick={() => setLaserEnabled((l) => !l)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
            laserEnabled ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span>Laser</span>
        </button>
        <button
          type="button"
          title="Speaker Notes (N)"
          onClick={() => setNotesOverlay((n) => !n)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
            notesOverlay ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Notes</span>
        </button>
        <button
          type="button"
          data-testid="present-exit-btn"
          aria-label="Exit Present Mode"
          onClick={onClose}
          className="folio-btn-crimson inline-flex items-center gap-1 rounded-full px-3 py-1"
        >
          <X className="h-3.5 w-3.5" />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
};
