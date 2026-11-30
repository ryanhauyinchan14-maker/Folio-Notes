import React from 'react';
import type { SlideBackground, SlideData, SlideElement } from '../../types/notes';
import { SlideElementNode } from './SlideElementNode';

interface SlideMiniPreviewProps {
  slideData: SlideData;
  slideWidth?: number;
  slideHeight?: number;
  thumbWidth?: number;
  thumbHeight?: number;
  className?: string;
}

interface SlideElementsThumbnailProps {
  elements: SlideElement[];
  thumbWidth?: number;
  thumbHeight?: number;
  padding?: number;
  testId?: string;
  className?: string;
}

function resolveBgStyle(bg: SlideBackground): React.CSSProperties {
  if (bg.kind === 'gradient' && bg.gradient) {
    return { background: bg.gradient };
  }
  if (bg.kind === 'image' && bg.imageDataUrl) {
    return {
      backgroundImage: `url(${bg.imageDataUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return { backgroundColor: bg.color || '#FFFFFF' };
}

export const SlideMiniPreview: React.FC<SlideMiniPreviewProps> = React.memo(
  ({
    slideData,
    slideWidth = 1920,
    slideHeight = 1080,
    thumbWidth = 116,
    thumbHeight = 65,
    className = '',
  }) => {
    const scale = Math.min(thumbWidth / Math.max(1, slideWidth), thumbHeight / Math.max(1, slideHeight));

    return (
      <div
        style={{ width: `${thumbWidth}px`, height: `${thumbHeight}px` }}
        className={`relative overflow-hidden rounded-lg border border-[var(--border-subtle)] ${className}`}
      >
        <div
          style={{
            width: `${slideWidth}px`,
            height: `${slideHeight}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            ...resolveBgStyle(slideData.background),
          }}
          className="pointer-events-none relative"
        >
          {[...slideData.elements]
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((el) => (
              <div
                key={el.id}
                style={{
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  opacity: el.opacity ?? 1,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  zIndex: el.zIndex,
                }}
                className="absolute"
              >
                <SlideElementNode element={el} />
              </div>
            ))}
        </div>
      </div>
    );
  },
);

SlideMiniPreview.displayName = 'SlideMiniPreview';

export const SlideElementsThumbnail: React.FC<SlideElementsThumbnailProps> = React.memo(
  ({
    elements,
    thumbWidth = 112,
    thumbHeight = 64,
    padding = 6,
    testId,
    className = '',
  }) => {
    if (elements.length === 0) {
      return (
        <div
          data-testid={testId}
          style={{ width: `${thumbWidth}px`, height: `${thumbHeight}px`, backgroundColor: '#FAF9F6' }}
          className={`relative shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] ${className}`}
        />
      );
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of elements) {
      if (el.x < minX) minX = el.x;
      if (el.y < minY) minY = el.y;
      if (el.x + el.width > maxX) maxX = el.x + el.width;
      if (el.y + el.height > maxY) maxY = el.y + el.height;
    }
    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const innerW = Math.max(8, thumbWidth - padding * 2);
    const innerH = Math.max(8, thumbHeight - padding * 2);
    const scale = Math.min(innerW / contentW, innerH / contentH, 1);
    const scaledW = contentW * scale;
    const scaledH = contentH * scale;
    const offsetLeft = (thumbWidth - scaledW) / 2;
    const offsetTop = (thumbHeight - scaledH) / 2;

    return (
      <div
        data-testid={testId}
        style={{ width: `${thumbWidth}px`, height: `${thumbHeight}px`, backgroundColor: '#FAF9F6' }}
        className={`relative shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] ${className}`}
      >
        <div
          style={{
            left: `${offsetLeft}px`,
            top: `${offsetTop}px`,
            width: `${contentW}px`,
            height: `${contentH}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
          className="pointer-events-none absolute"
        >
          {[...elements]
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((el) => (
              <div
                key={el.id}
                style={{
                  left: `${el.x - minX}px`,
                  top: `${el.y - minY}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  opacity: el.opacity ?? 1,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  zIndex: el.zIndex,
                }}
                className="absolute"
              >
                <SlideElementNode element={el} />
              </div>
            ))}
        </div>
      </div>
    );
  },
);

SlideElementsThumbnail.displayName = 'SlideElementsThumbnail';
