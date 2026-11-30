import type {
  SlideElement,
  SlideGraphicElement,
  SlideShapeElement,
  SlideTextElement,
} from '../types/notes';
import { createId } from '../utils/id';

export type CanvaGraphicCategory =
  | 'editorial'
  | 'gradients'
  | 'scrapbook'
  | 'lines'
  | 'shapes'
  | 'blobs'
  | 'icons'
  | 'badges'
  | 'frames';

export type CanvaElementCategory = CanvaGraphicCategory | 'templates';

export type CanvaColorToken = 'fill' | 'stroke' | 'accent' | 'none' | (string & {});

export interface CanvaSvgGradient {
  id: string;
  type: 'linear' | 'radial';
  x1?: string;
  y1?: string;
  x2?: string;
  y2?: string;
  cx?: string;
  cy?: string;
  r?: string;
  stops: Array<{
    offset: string;
    color: CanvaColorToken;
    opacity?: number;
  }>;
}

export type CanvaSvgPrimitive =
  | {
      type: 'path';
      d: string;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeDasharray?: string;
      strokeLinecap?: 'round' | 'butt' | 'square';
      strokeLinejoin?: 'round' | 'miter' | 'bevel';
      opacity?: number;
      fillRule?: 'nonzero' | 'evenodd';
    }
  | {
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeDasharray?: string;
      opacity?: number;
    }
  | {
      type: 'ellipse';
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      type: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      ry?: number;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeDasharray?: string;
      opacity?: number;
    }
  | {
      type: 'polygon';
      points: string;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeLinejoin?: 'round' | 'miter' | 'bevel';
      opacity?: number;
    }
  | {
      type: 'polyline';
      points: string;
      fill?: CanvaColorToken;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeLinecap?: 'round' | 'butt' | 'square';
      strokeLinejoin?: 'round' | 'miter' | 'bevel';
      opacity?: number;
    }
  | {
      type: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke?: CanvaColorToken;
      strokeWidth?: number;
      strokeDasharray?: string;
      strokeLinecap?: 'round' | 'butt' | 'square';
      opacity?: number;
    };

export interface CanvaGraphicPreset {
  id: string;
  name: string;
  category: CanvaGraphicCategory;
  keywords: string[];
  viewBox: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultFill: string;
  defaultStroke: string;
  defaultStrokeWidth: number;
  defaultAccent?: string;
  gradients?: CanvaSvgGradient[];
  primitives: CanvaSvgPrimitive[];
}

export interface CanvaCompoundPreset {
  id: string;
  name: string;
  description: string;
  badgeText: string;
  keywords: string[];
  accentColor: string;
  build: (centerX: number, centerY: number, startZ: number, groupId: string) => SlideElement[];
}

export const CANVA_CATEGORY_LABELS: Record<CanvaGraphicCategory, string> = {
  editorial: 'Editorial & Line Art',
  gradients: 'Aurora & Gradients',
  scrapbook: 'Scrapbook & Doodles',
  lines: 'Lines & Arrows',
  shapes: 'Shapes',
  blobs: 'Blobs & Accents',
  icons: 'Icons',
  badges: 'Badges & Stickers',
  frames: 'Frames & Mockups',
};

/**
 * 132 crisp vector presets modeled after Canva's most popular curated aesthetics.
 * All shapes use typed SVG primitives (no raw HTML injection) and support live Fill/Stroke/Accent recoloring.
 */
export const CANVA_GRAPHIC_PRESETS: CanvaGraphicPreset[] = [
  // ===================== LINES & ARROWS (12) =====================
  {
    id: 'line-solid',
    name: 'Solid Line',
    category: 'lines',
    keywords: ['line', 'rule', 'divider', 'horizontal', 'stroke'],
    viewBox: '0 0 100 24',
    defaultWidth: 360,
    defaultHeight: 28,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [{ type: 'line', x1: 4, y1: 12, x2: 96, y2: 12, stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' }],
  },
  {
    id: 'line-dashed',
    name: 'Dashed Line',
    category: 'lines',
    keywords: ['dashed', 'line', 'divider', 'dotted'],
    viewBox: '0 0 100 24',
    defaultWidth: 360,
    defaultHeight: 28,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'line', x1: 4, y1: 12, x2: 96, y2: 12, stroke: 'stroke', strokeWidth: 4, strokeDasharray: '10 7', strokeLinecap: 'round' },
    ],
  },
  {
    id: 'line-dotted',
    name: 'Dotted Line',
    category: 'lines',
    keywords: ['dots', 'dotted', 'line', 'separator'],
    viewBox: '0 0 100 24',
    defaultWidth: 360,
    defaultHeight: 28,
    defaultFill: 'transparent',
    defaultStroke: '#FD6E88',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'line', x1: 6, y1: 12, x2: 94, y2: 12, stroke: 'stroke', strokeWidth: 5, strokeDasharray: '1 11', strokeLinecap: 'round' },
    ],
  },
  {
    id: 'line-double-arrow',
    name: 'Double Arrow',
    category: 'lines',
    keywords: ['arrow', 'double', 'connector', 'bidirectional', 'range'],
    viewBox: '0 0 100 32',
    defaultWidth: 320,
    defaultHeight: 48,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'line', x1: 12, y1: 16, x2: 88, y2: 16, stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
      { type: 'polyline', points: '22,7 8,16 22,25', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '78,7 92,16 78,25', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-thick-arrow',
    name: 'Block Arrow',
    category: 'lines',
    keywords: ['arrow', 'direction', 'next', 'flow', 'pointer'],
    viewBox: '0 0 100 48',
    defaultWidth: 260,
    defaultHeight: 110,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'polygon', points: '6,16 62,16 62,5 95,24 62,43 62,32 6,32', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-curved-up',
    name: 'Curved Arrow Up',
    category: 'lines',
    keywords: ['curved', 'arrow', 'arc', 'annotation', 'callout'],
    viewBox: '0 0 100 64',
    defaultWidth: 220,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#FD6E88',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'path', d: 'M10 50 Q 46 8 88 18', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
      { type: 'polyline', points: '75,9 90,19 76,30', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-curved-down',
    name: 'Curved Arrow Down',
    category: 'lines',
    keywords: ['curved', 'arrow', 'swoosh', 'loop', 'callout'],
    viewBox: '0 0 100 64',
    defaultWidth: 220,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'path', d: 'M10 14 Q 46 56 88 46', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
      { type: 'polyline', points: '76,34 90,45 75,55', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-elbow-connector',
    name: 'Elbow Connector',
    category: 'lines',
    keywords: ['elbow', 'step', 'flowchart', 'diagram', 'connector'],
    viewBox: '0 0 100 64',
    defaultWidth: 220,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'polyline', points: '8,14 50,14 50,50 88,50', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '78,41 90,50 78,59', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-wave-divider',
    name: 'Wave Divider',
    category: 'lines',
    keywords: ['wave', 'divider', 'ribbon', 'wavy', 'separator'],
    viewBox: '0 0 120 28',
    defaultWidth: 380,
    defaultHeight: 44,
    defaultFill: 'transparent',
    defaultStroke: '#2563EB',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'path', d: 'M4 14 Q 19 4 34 14 T 64 14 T 94 14 T 116 14', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'line-zigzag',
    name: 'Zigzag Divider',
    category: 'lines',
    keywords: ['zigzag', 'lightning', 'divider', 'accent'],
    viewBox: '0 0 120 28',
    defaultWidth: 360,
    defaultHeight: 44,
    defaultFill: 'transparent',
    defaultStroke: '#FD6E88',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'polyline', points: '6,20 20,8 34,20 48,8 62,20 76,8 90,20 104,8 114,18', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'line-diamond-divider',
    name: 'Ornament Divider',
    category: 'lines',
    keywords: ['ornament', 'diamond', 'divider', 'editorial', 'header'],
    viewBox: '0 0 120 28',
    defaultWidth: 380,
    defaultHeight: 44,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'line', x1: 6, y1: 14, x2: 48, y2: 14, stroke: 'stroke', strokeWidth: 3, strokeLinecap: 'round' },
      { type: 'polygon', points: '60,4 70,14 60,24 50,14', fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'line', x1: 72, y1: 14, x2: 114, y2: 14, stroke: 'stroke', strokeWidth: 3, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'line-corner-bracket',
    name: 'Corner Brackets',
    category: 'lines',
    keywords: ['bracket', 'frame', 'corners', 'focus', 'highlight'],
    viewBox: '0 0 100 100',
    defaultWidth: 240,
    defaultHeight: 200,
    defaultFill: 'transparent',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 5,
    primitives: [
      { type: 'polyline', points: '8,28 8,8 28,8', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '72,8 92,8 92,28', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '8,72 8,92 28,92', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '72,92 92,92 92,72', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },

  // ===================== GEOMETRIC & ORGANIC SHAPES (16) =====================
  {
    id: 'shape-diamond',
    name: 'Diamond',
    category: 'shapes',
    keywords: ['diamond', 'rhombus', 'geometry', 'flowchart', 'decision'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: '#DBF2FC',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '50,6 94,50 50,94 6,50', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-pentagon',
    name: 'Pentagon',
    category: 'shapes',
    keywords: ['pentagon', 'polygon', 'shape', '5-sides'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: '#FCE7F3',
    defaultStroke: '#BE185D',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '50,7 93,38 77,90 23,90 7,38', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-hexagon',
    name: 'Hexagon',
    category: 'shapes',
    keywords: ['hexagon', 'honeycomb', 'badge', 'polygon', 'cell'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: '#E0F2FE',
    defaultStroke: '#0369A1',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '50,6 89,28 89,72 50,94 11,72 11,28', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-octagon',
    name: 'Octagon',
    category: 'shapes',
    keywords: ['octagon', 'stop', 'polygon', 'badge'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: '#FEE2E2',
    defaultStroke: '#B91C1C',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '32,7 68,7 93,32 93,68 68,93 32,93 7,68 7,32', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-parallelogram',
    name: 'Parallelogram',
    category: 'shapes',
    keywords: ['parallelogram', 'slant', 'banner', 'geometry'],
    viewBox: '0 0 120 72',
    defaultWidth: 260,
    defaultHeight: 150,
    defaultFill: '#EDE9FE',
    defaultStroke: '#5B21B6',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '24,8 112,8 96,64 8,64', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-trapezoid',
    name: 'Trapezoid',
    category: 'shapes',
    keywords: ['trapezoid', 'funnel', 'pyramid', 'stage'],
    viewBox: '0 0 120 72',
    defaultWidth: 260,
    defaultHeight: 150,
    defaultFill: '#FEF3C7',
    defaultStroke: '#B45309',
    defaultStrokeWidth: 3,
    primitives: [{ type: 'polygon', points: '24,8 96,8 112,64 8,64', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' }],
  },
  {
    id: 'shape-heart',
    name: 'Heart',
    category: 'shapes',
    keywords: ['heart', 'love', 'like', 'favorite', 'wellness'],
    viewBox: '0 0 100 100',
    defaultWidth: 180,
    defaultHeight: 180,
    defaultFill: '#FD6E88',
    defaultStroke: '#9F1239',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M50 86 C25 70 10 52 10 33 A20 20 0 0 1 50 26 A20 20 0 0 1 90 33 C90 52 75 70 50 86 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-cloud',
    name: 'Cloud',
    category: 'shapes',
    keywords: ['cloud', 'weather', 'idea', 'sync', 'dream'],
    viewBox: '0 0 120 80',
    defaultWidth: 260,
    defaultHeight: 170,
    defaultFill: '#F0F9FF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M32 64 H90 A16 16 0 0 0 92 32 A22 22 0 0 0 50 22 A18 18 0 0 0 22 36 A14 14 0 0 0 32 64 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-crescent',
    name: 'Crescent Moon',
    category: 'shapes',
    keywords: ['moon', 'crescent', 'night', 'sleep', 'space'],
    viewBox: '0 0 100 100',
    defaultWidth: 180,
    defaultHeight: 180,
    defaultFill: '#FDE68A',
    defaultStroke: '#B45309',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M65 14 A36 36 0 1 0 86 72 A28 28 0 1 1 65 14 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-plus',
    name: 'Plus / Cross',
    category: 'shapes',
    keywords: ['plus', 'cross', 'add', 'medical', 'math'],
    viewBox: '0 0 100 100',
    defaultWidth: 160,
    defaultHeight: 160,
    defaultFill: '#D1FAE5',
    defaultStroke: '#047857',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'polygon',
        points: '38,10 62,10 62,38 90,38 90,62 62,62 62,90 38,90 38,62 10,62 10,38 38,38',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-ring',
    name: 'Ring / Donut',
    category: 'shapes',
    keywords: ['ring', 'donut', 'circle', 'hollow', 'accent'],
    viewBox: '0 0 100 100',
    defaultWidth: 180,
    defaultHeight: 180,
    defaultFill: '#DBF2FC',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M50 8 A42 42 0 1 0 50 92 A42 42 0 1 0 50 8 Z M50 28 A22 22 0 1 1 50 72 A22 22 0 1 1 50 28 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        fillRule: 'evenodd',
      },
    ],
  },
  {
    id: 'shape-starburst',
    name: 'Starburst',
    category: 'shapes',
    keywords: ['burst', 'starburst', 'sale', 'promo', 'spark'],
    viewBox: '0 0 100 100',
    defaultWidth: 190,
    defaultHeight: 190,
    defaultFill: '#FDE047',
    defaultStroke: '#CA8A04',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'polygon',
        points: '50,4 60,24 82,16 74,38 95,49 74,60 82,82 60,74 50,95 40,74 18,82 26,60 5,49 26,38 18,16 40,24',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-seal-badge',
    name: 'Seal Rosette',
    category: 'shapes',
    keywords: ['seal', 'award', 'sticker', 'rosette', 'certificate'],
    viewBox: '0 0 100 100',
    defaultWidth: 190,
    defaultHeight: 190,
    defaultFill: '#FD6E88',
    defaultStroke: '#881337',
    defaultStrokeWidth: 3,
    defaultAccent: '#FFFFFF',
    primitives: [
      {
        type: 'polygon',
        points: '50,5 59,16 73,11 76,25 90,28 85,42 96,50 85,58 90,72 76,75 73,89 59,84 50,95 41,84 27,89 24,75 10,72 15,58 4,50 15,42 10,28 24,25 27,11 41,16',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      { type: 'circle', cx: 50, cy: 50, r: 24, fill: 'none', stroke: 'accent', strokeWidth: 2.5, strokeDasharray: '4 3' },
    ],
  },
  {
    id: 'shape-shield',
    name: 'Shield',
    category: 'shapes',
    keywords: ['shield', 'security', 'trust', 'safe', 'protection'],
    viewBox: '0 0 100 100',
    defaultWidth: 180,
    defaultHeight: 200,
    defaultFill: '#DBEAFE',
    defaultStroke: '#1D4ED8',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M50 8 L86 22 V48 C86 72 68 85 50 93 C32 85 14 72 14 48 V22 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'shape-ribbon-banner',
    name: 'Ribbon Banner',
    category: 'shapes',
    keywords: ['ribbon', 'banner', 'title', 'header', 'flag'],
    viewBox: '0 0 160 64',
    defaultWidth: 340,
    defaultHeight: 110,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    defaultAccent: '#BE185D',
    primitives: [
      { type: 'polygon', points: '6,18 32,18 32,52 6,52 18,35', fill: 'accent', stroke: 'stroke', strokeWidth: 2.5, strokeLinejoin: 'round' },
      { type: 'polygon', points: '154,18 128,18 128,52 154,52 142,35', fill: 'accent', stroke: 'stroke', strokeWidth: 2.5, strokeLinejoin: 'round' },
      { type: 'rect', x: 24, y: 10, width: 112, height: 36, rx: 6, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
    ],
  },
  {
    id: 'shape-bookmark-tag',
    name: 'Bookmark Tag',
    category: 'shapes',
    keywords: ['bookmark', 'tag', 'label', 'ribbon', 'save'],
    viewBox: '0 0 80 100',
    defaultWidth: 140,
    defaultHeight: 190,
    defaultFill: '#FEF3C7',
    defaultStroke: '#B45309',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'polygon', points: '16,8 64,8 64,92 40,74 16,92', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
      { type: 'circle', cx: 40, cy: 24, r: 5, fill: 'stroke', stroke: 'none' },
    ],
  },

  // ===================== ORGANIC BLOBS & ACCENTS (8) =====================
  {
    id: 'blob-soft-a',
    name: 'Organic Blob A',
    category: 'blobs',
    keywords: ['blob', 'organic', 'backdrop', 'abstract', 'stain'],
    viewBox: '0 0 100 100',
    defaultWidth: 260,
    defaultHeight: 240,
    defaultFill: '#DBF2FC',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      {
        type: 'path',
        d: 'M71 17 C85 26 93 43 89 60 C85 77 69 91 50 92 C31 93 13 80 10 61 C7 42 18 22 34 14 C50 6 57 8 71 17 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 2,
      },
    ],
  },
  {
    id: 'blob-soft-b',
    name: 'Organic Blob B',
    category: 'blobs',
    keywords: ['blob', 'organic', 'fluid', 'canva', 'background'],
    viewBox: '0 0 100 100',
    defaultWidth: 260,
    defaultHeight: 240,
    defaultFill: '#FCE7F3',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      {
        type: 'path',
        d: 'M62 11 C79 14 91 29 90 48 C89 67 74 88 54 90 C34 92 12 78 10 57 C8 36 22 25 36 17 C50 9 45 8 62 11 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 2,
      },
    ],
  },
  {
    id: 'blob-brush-highlight',
    name: 'Brush Highlight',
    category: 'blobs',
    keywords: ['brush', 'marker', 'highlighter', 'stroke', 'paint'],
    viewBox: '0 0 160 44',
    defaultWidth: 320,
    defaultHeight: 72,
    defaultFill: '#FEF08A',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      {
        type: 'path',
        d: 'M12 14 Q 80 6 148 12 Q 154 22 144 33 Q 78 39 10 31 Q 4 22 12 14 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 1,
        opacity: 0.9,
      },
    ],
  },
  {
    id: 'blob-dot-grid',
    name: 'Dot Matrix 4×4',
    category: 'blobs',
    keywords: ['dots', 'grid', 'pattern', 'geometric', 'texture'],
    viewBox: '0 0 100 100',
    defaultWidth: 160,
    defaultHeight: 160,
    defaultFill: '#072D59',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      ...[17, 39, 61, 83].flatMap((cy) =>
        [17, 39, 61, 83].map((cx) => ({
          type: 'circle' as const,
          cx,
          cy,
          r: 5.5,
          fill: 'fill' as const,
          stroke: 'none' as const,
        })),
      ),
    ],
  },
  {
    id: 'blob-concentric-rings',
    name: 'Concentric Rings',
    category: 'blobs',
    keywords: ['rings', 'radar', 'pulse', 'circle', 'target'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: 'transparent',
    defaultStroke: '#0F4C81',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 42, fill: 'none', stroke: 'stroke', strokeWidth: 2.5, opacity: 0.45 },
      { type: 'circle', cx: 50, cy: 50, r: 29, fill: 'none', stroke: 'stroke', strokeWidth: 3, opacity: 0.72 },
      { type: 'circle', cx: 50, cy: 50, r: 16, fill: 'none', stroke: 'stroke', strokeWidth: 3.5 },
    ],
  },
  {
    id: 'blob-sparkles',
    name: 'Sparkle Cluster',
    category: 'blobs',
    keywords: ['sparkle', 'magic', 'ai', 'stars', 'shine'],
    viewBox: '0 0 100 100',
    defaultWidth: 170,
    defaultHeight: 170,
    defaultFill: '#F59E0B',
    defaultStroke: '#B45309',
    defaultStrokeWidth: 2,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'path', d: 'M42 12 L48 34 L70 40 L48 46 L42 68 L36 46 L14 40 L36 34 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 2, strokeLinejoin: 'round' },
      { type: 'path', d: 'M76 58 L80 70 L92 74 L80 78 L76 90 L72 78 L60 74 L72 70 Z', fill: 'accent', stroke: 'stroke', strokeWidth: 1.5, strokeLinejoin: 'round' },
      { type: 'circle', cx: 74, cy: 24, r: 4.5, fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'blob-confetti',
    name: 'Confetti Scatter',
    category: 'blobs',
    keywords: ['confetti', 'party', 'celebration', 'accent', 'fun'],
    viewBox: '0 0 100 100',
    defaultWidth: 200,
    defaultHeight: 200,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 2.5,
    defaultAccent: '#F59E0B',
    primitives: [
      { type: 'circle', cx: 22, cy: 26, r: 6, fill: 'fill', stroke: 'none' },
      { type: 'rect', x: 64, y: 16, width: 14, height: 14, rx: 3, fill: 'accent', stroke: 'none' },
      { type: 'polygon', points: '24,78 36,64 44,82', fill: 'accent', stroke: 'none' },
      { type: 'path', d: 'M52 44 Q64 34 74 48', fill: 'none', stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
      { type: 'circle', cx: 80, cy: 76, r: 7, fill: 'fill', stroke: 'none' },
      { type: 'line', x1: 18, y1: 52, x2: 34, y2: 46, stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'blob-arch-pillar',
    name: 'Soft Arch Block',
    category: 'blobs',
    keywords: ['arch', 'door', 'pillar', 'minimal', 'aesthetic'],
    viewBox: '0 0 100 120',
    defaultWidth: 200,
    defaultHeight: 250,
    defaultFill: '#F4EFE6',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      {
        type: 'path',
        d: 'M12 110 V52 A38 38 0 0 1 88 52 V110 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 3,
        strokeLinejoin: 'round',
      },
    ],
  },

  // ===================== ICONS & SYMBOLS (22) =====================
  {
    id: 'icon-check-badge',
    name: 'Check Circle',
    category: 'icons',
    keywords: ['check', 'done', 'success', 'verified', 'yes'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#10B981',
    defaultStroke: '#FFFFFF',
    defaultStrokeWidth: 7,
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 42, fill: 'fill', stroke: 'none' },
      { type: 'polyline', points: '29,51 44,66 72,36', fill: 'none', stroke: 'stroke', strokeWidth: 7, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-cross-badge',
    name: 'Close / X Circle',
    category: 'icons',
    keywords: ['close', 'cancel', 'no', 'wrong', 'error'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#EF4444',
    defaultStroke: '#FFFFFF',
    defaultStrokeWidth: 7,
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 42, fill: 'fill', stroke: 'none' },
      { type: 'line', x1: 33, y1: 33, x2: 67, y2: 67, stroke: 'stroke', strokeWidth: 7, strokeLinecap: 'round' },
      { type: 'line', x1: 67, y1: 33, x2: 33, y2: 67, stroke: 'stroke', strokeWidth: 7, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-lightbulb',
    name: 'Lightbulb Idea',
    category: 'icons',
    keywords: ['idea', 'lightbulb', 'tip', 'brainstorm', 'insight'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#FDE047',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      {
        type: 'path',
        d: 'M50 14 A26 26 0 0 0 32 59 C36 63 38 68 38 72 H62 C62 68 64 63 68 59 A26 26 0 0 0 50 14 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 4,
        strokeLinejoin: 'round',
      },
      { type: 'line', x1: 40, y1: 80, x2: 60, y2: 80, stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
      { type: 'line', x1: 43, y1: 88, x2: 57, y2: 88, stroke: 'stroke', strokeWidth: 4, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-rocket',
    name: 'Rocket Launch',
    category: 'icons',
    keywords: ['rocket', 'launch', 'startup', 'growth', 'fast'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#DBF2FC',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'path', d: 'M50 10 C68 24 72 48 66 68 H34 C28 48 32 24 50 10 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'polygon', points: '34,54 16,72 34,68', fill: 'accent', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
      { type: 'polygon', points: '66,54 84,72 66,68', fill: 'accent', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
      { type: 'circle', cx: 50, cy: 38, r: 8, fill: 'accent', stroke: 'stroke', strokeWidth: 3 },
      { type: 'polygon', points: '42,72 58,72 50,92', fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'icon-target',
    name: 'Target Goal',
    category: 'icons',
    keywords: ['target', 'goal', 'bullseye', 'kpi', 'focus'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#FFFFFF',
    defaultStroke: '#FD6E88',
    defaultStrokeWidth: 6,
    defaultAccent: '#072D59',
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 40, fill: 'fill', stroke: 'stroke', strokeWidth: 6 },
      { type: 'circle', cx: 50, cy: 50, r: 24, fill: 'fill', stroke: 'stroke', strokeWidth: 6 },
      { type: 'circle', cx: 50, cy: 50, r: 9, fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'icon-trophy',
    name: 'Trophy Award',
    category: 'icons',
    keywords: ['trophy', 'winner', 'award', 'prize', 'best'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#FACC15',
    defaultStroke: '#854D0E',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'path', d: 'M30 16 H70 V42 A20 20 0 0 1 30 42 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'path', d: 'M30 22 H16 C16 38 24 44 30 44', fill: 'none', stroke: 'stroke', strokeWidth: 3.5, strokeLinecap: 'round' },
      { type: 'path', d: 'M70 22 H84 C84 38 76 44 70 44', fill: 'none', stroke: 'stroke', strokeWidth: 3.5, strokeLinecap: 'round' },
      { type: 'line', x1: 50, y1: 62, x2: 50, y2: 78, stroke: 'stroke', strokeWidth: 5 },
      { type: 'rect', x: 32, y: 78, width: 36, height: 10, rx: 4, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
    ],
  },
  {
    id: 'icon-flame',
    name: 'Flame Streak',
    category: 'icons',
    keywords: ['flame', 'fire', 'hot', 'streak', 'trending'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#FB923C',
    defaultStroke: '#9A3412',
    defaultStrokeWidth: 3,
    defaultAccent: '#FDE047',
    primitives: [
      { type: 'path', d: 'M52 10 C68 28 80 42 80 60 A30 30 0 1 1 20 60 C20 44 32 34 36 24 C42 32 44 36 46 38 C46 26 48 18 52 10 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
      { type: 'path', d: 'M50 48 C58 56 62 62 62 70 A12 12 0 0 1 38 70 C38 62 44 54 50 48 Z', fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'icon-globe',
    name: 'Globe World',
    category: 'icons',
    keywords: ['globe', 'world', 'web', 'global', 'internet'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#E0F2FE',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 40, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'ellipse', cx: 50, cy: 50, rx: 19, ry: 40, fill: 'none', stroke: 'stroke', strokeWidth: 3 },
      { type: 'line', x1: 12, y1: 50, x2: 88, y2: 50, stroke: 'stroke', strokeWidth: 3 },
      { type: 'path', d: 'M18 32 H82 M18 68 H82', fill: 'none', stroke: 'stroke', strokeWidth: 2.5 },
    ],
  },
  {
    id: 'icon-clock',
    name: 'Clock Time',
    category: 'icons',
    keywords: ['clock', 'time', 'schedule', 'deadline', 'timer'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 40, fill: 'fill', stroke: 'stroke', strokeWidth: 4 },
      { type: 'polyline', points: '50,24 50,52 68,62', fill: 'none', stroke: 'accent', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'circle', cx: 50, cy: 50, r: 4, fill: 'stroke', stroke: 'none' },
    ],
  },
  {
    id: 'icon-calendar',
    name: 'Calendar Date',
    category: 'icons',
    keywords: ['calendar', 'date', 'event', 'plan', 'schedule'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'rect', x: 14, y: 20, width: 72, height: 68, rx: 10, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'rect', x: 14, y: 20, width: 72, height: 22, rx: 8, fill: 'accent', stroke: 'stroke', strokeWidth: 3 },
      { type: 'line', x1: 32, y1: 12, x2: 32, y2: 26, stroke: 'stroke', strokeWidth: 4.5, strokeLinecap: 'round' },
      { type: 'line', x1: 68, y1: 12, x2: 68, y2: 26, stroke: 'stroke', strokeWidth: 4.5, strokeLinecap: 'round' },
      { type: 'rect', x: 28, y: 52, width: 14, height: 14, rx: 3, fill: 'stroke', stroke: 'none', opacity: 0.2 },
      { type: 'rect', x: 52, y: 52, width: 14, height: 14, rx: 3, fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'icon-pin',
    name: 'Location Pin',
    category: 'icons',
    keywords: ['pin', 'map', 'location', 'marker', 'place'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 145,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FFFFFF',
    primitives: [
      { type: 'path', d: 'M50 10 A28 28 0 0 0 22 38 C22 58 50 90 50 90 C50 90 78 58 78 38 A28 28 0 0 0 50 10 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'circle', cx: 50, cy: 38, r: 10, fill: 'accent', stroke: 'stroke', strokeWidth: 3 },
    ],
  },
  {
    id: 'icon-lock',
    name: 'Security Lock',
    category: 'icons',
    keywords: ['lock', 'privacy', 'security', 'vault', 'safe'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#FEF3C7',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'path', d: 'M32 44 V32 A18 18 0 0 1 68 32 V44', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
      { type: 'rect', x: 20, y: 44, width: 60, height: 44, rx: 10, fill: 'fill', stroke: 'stroke', strokeWidth: 4 },
      { type: 'circle', cx: 50, cy: 64, r: 5.5, fill: 'stroke', stroke: 'none' },
    ],
  },
  {
    id: 'icon-user',
    name: 'User Profile',
    category: 'icons',
    keywords: ['user', 'person', 'avatar', 'profile', 'speaker'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#DBF2FC',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'circle', cx: 50, cy: 32, r: 17, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'path', d: 'M18 86 C18 65 32 56 50 56 C68 56 82 65 82 86 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-users',
    name: 'Team / Group',
    category: 'icons',
    keywords: ['team', 'users', 'community', 'people', 'collaboration'],
    viewBox: '0 0 100 100',
    defaultWidth: 160,
    defaultHeight: 140,
    defaultFill: '#E0E7FF',
    defaultStroke: '#1E3A8A',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'circle', cx: 38, cy: 34, r: 13, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'circle', cx: 66, cy: 37, r: 11, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'path', d: 'M14 82 C14 64 25 56 38 56 C51 56 62 64 62 82 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'path', d: 'M58 82 C58 68 65 60 76 60 C84 60 90 68 90 82 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-mail',
    name: 'Mail / Message',
    category: 'icons',
    keywords: ['mail', 'email', 'contact', 'envelope', 'newsletter'],
    viewBox: '0 0 100 80',
    defaultWidth: 160,
    defaultHeight: 125,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'rect', x: 8, y: 12, width: 84, height: 56, rx: 8, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'polyline', points: '10,16 50,46 90,16', fill: 'none', stroke: 'accent', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-link',
    name: 'Link Chain',
    category: 'icons',
    keywords: ['link', 'url', 'chain', 'connect', 'integration'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#0F4C81',
    defaultStrokeWidth: 6,
    primitives: [
      { type: 'path', d: 'M42 60 L28 74 A14 14 0 0 1 8 54 L22 40 A14 14 0 0 1 42 40', fill: 'none', stroke: 'stroke', strokeWidth: 6, strokeLinecap: 'round' },
      { type: 'path', d: 'M58 40 L72 26 A14 14 0 0 1 92 46 L78 60 A14 14 0 0 1 58 60', fill: 'none', stroke: 'stroke', strokeWidth: 6, strokeLinecap: 'round' },
      { type: 'line', x1: 38, y1: 62, x2: 62, y2: 38, stroke: 'stroke', strokeWidth: 6, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-code',
    name: 'Code Brackets',
    category: 'icons',
    keywords: ['code', 'developer', 'api', 'tech', 'programming'],
    viewBox: '0 0 100 80',
    defaultWidth: 170,
    defaultHeight: 135,
    defaultFill: '#F1F5F9',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 5,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'rect', x: 6, y: 8, width: 88, height: 64, rx: 12, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'polyline', points: '34,26 18,40 34,54', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '66,26 82,40 66,54', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'line', x1: 56, y1: 22, x2: 44, y2: 58, stroke: 'accent', strokeWidth: 5, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-book',
    name: 'Open Book',
    category: 'icons',
    keywords: ['book', 'study', 'read', 'notes', 'library'],
    viewBox: '0 0 100 80',
    defaultWidth: 170,
    defaultHeight: 135,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'path', d: 'M50 20 C38 12 20 12 10 18 V66 C20 60 38 60 50 68 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'path', d: 'M50 20 C62 12 80 12 90 18 V66 C80 60 62 60 50 68 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-grad-cap',
    name: 'Graduation Cap',
    category: 'icons',
    keywords: ['school', 'education', 'graduation', 'learn', 'university'],
    viewBox: '0 0 100 80',
    defaultWidth: 170,
    defaultHeight: 135,
    defaultFill: '#072D59',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    defaultAccent: '#F59E0B',
    primitives: [
      { type: 'polygon', points: '50,12 92,32 50,50 8,32', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
      { type: 'path', d: 'M26 42 V60 C26 68 74 68 74 60 V42', fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'line', x1: 84, y1: 35, x2: 84, y2: 64, stroke: 'accent', strokeWidth: 3.5, strokeLinecap: 'round' },
      { type: 'circle', cx: 84, cy: 66, r: 4, fill: 'accent', stroke: 'none' },
    ],
  },
  {
    id: 'icon-trend-up',
    name: 'Growth Trend Up',
    category: 'icons',
    keywords: ['chart', 'growth', 'analytics', 'trend', 'profit'],
    viewBox: '0 0 100 80',
    defaultWidth: 180,
    defaultHeight: 140,
    defaultFill: '#ECFDF5',
    defaultStroke: '#059669',
    defaultStrokeWidth: 5,
    primitives: [
      { type: 'rect', x: 6, y: 6, width: 88, height: 68, rx: 12, fill: 'fill', stroke: 'none' },
      { type: 'polyline', points: '16,56 38,38 54,48 82,20', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '66,20 82,20 82,36', fill: 'none', stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-crown',
    name: 'Crown Pro',
    category: 'icons',
    keywords: ['crown', 'king', 'queen', 'pro', 'premium'],
    viewBox: '0 0 100 80',
    defaultWidth: 160,
    defaultHeight: 125,
    defaultFill: '#FACC15',
    defaultStroke: '#854D0E',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'polygon', points: '12,62 12,24 34,44 50,16 66,44 88,24 88,62', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'rect', x: 12, y: 64, width: 76, height: 10, rx: 4, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
    ],
  },
  {
    id: 'icon-quote-marks',
    name: 'Quote Marks',
    category: 'icons',
    keywords: ['quote', 'testimonial', 'speech', 'citation'],
    viewBox: '0 0 100 80',
    defaultWidth: 140,
    defaultHeight: 110,
    defaultFill: '#FD6E88',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      { type: 'path', d: 'M14 44 C14 26 24 14 40 12 L44 22 C33 25 29 31 29 38 H42 V66 H14 Z', fill: 'fill', stroke: 'none' },
      { type: 'path', d: 'M56 44 C56 26 66 14 82 12 L86 22 C75 25 71 31 71 38 H84 V66 H56 Z', fill: 'fill', stroke: 'none' },
    ],
  },

  // ===================== BADGES & STICKERS (8) =====================
  {
    id: 'badge-award-ribbon',
    name: 'Award Medal',
    category: 'badges',
    keywords: ['award', 'medal', 'ribbon', 'gold', 'achievement'],
    viewBox: '0 0 100 110',
    defaultWidth: 140,
    defaultHeight: 160,
    defaultFill: '#FACC15',
    defaultStroke: '#854D0E',
    defaultStrokeWidth: 3,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'polygon', points: '34,58 24,100 42,88 50,100 50,58', fill: 'accent', stroke: 'stroke', strokeWidth: 2.5, strokeLinejoin: 'round' },
      { type: 'polygon', points: '66,58 76,100 58,88 50,100 50,58', fill: 'accent', stroke: 'stroke', strokeWidth: 2.5, strokeLinejoin: 'round' },
      { type: 'circle', cx: 50, cy: 38, r: 28, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'circle', cx: 50, cy: 38, r: 19, fill: 'none', stroke: 'stroke', strokeWidth: 2, strokeDasharray: '4 3' },
    ],
  },
  {
    id: 'badge-thought-bubble',
    name: 'Thought Cloud',
    category: 'badges',
    keywords: ['thought', 'bubble', 'comic', 'speech', 'idea'],
    viewBox: '0 0 120 100',
    defaultWidth: 220,
    defaultHeight: 180,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'path', d: 'M32 62 H88 A16 16 0 0 0 92 31 A22 22 0 0 0 49 20 A18 18 0 0 0 21 35 A15 15 0 0 0 32 62 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'circle', cx: 28, cy: 76, r: 7, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'circle', cx: 16, cy: 89, r: 4.5, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
    ],
  },
  {
    id: 'badge-lightning',
    name: 'Lightning Bolt',
    category: 'badges',
    keywords: ['bolt', 'lightning', 'flash', 'power', 'fast'],
    viewBox: '0 0 80 100',
    defaultWidth: 130,
    defaultHeight: 160,
    defaultFill: '#FACC15',
    defaultStroke: '#854D0E',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'polygon', points: '48,6 14,54 40,54 32,94 68,42 42,42', fill: 'fill', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'badge-verified-seal',
    name: 'Verified Sticker',
    category: 'badges',
    keywords: ['verified', 'trust', 'badge', 'approved', 'check'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#2563EB',
    defaultStroke: '#1E3A8A',
    defaultStrokeWidth: 2.5,
    defaultAccent: '#FFFFFF',
    primitives: [
      {
        type: 'polygon',
        points: '50,6 61,16 76,12 80,26 94,32 88,46 96,58 84,68 84,82 69,85 59,95 45,89 31,94 23,81 9,78 13,64 5,50 15,38 11,24 26,20 34,9',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 2.5,
        strokeLinejoin: 'round',
      },
      { type: 'polyline', points: '33,51 45,63 68,38', fill: 'none', stroke: 'accent', strokeWidth: 7, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'badge-search-lens',
    name: 'Magnifier Lens',
    category: 'badges',
    keywords: ['search', 'zoom', 'find', 'inspect', 'research'],
    viewBox: '0 0 100 100',
    defaultWidth: 150,
    defaultHeight: 150,
    defaultFill: '#DBF2FC',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 5,
    primitives: [
      { type: 'circle', cx: 42, cy: 42, r: 28, fill: 'fill', stroke: 'stroke', strokeWidth: 5 },
      { type: 'line', x1: 62, y1: 62, x2: 88, y2: 88, stroke: 'stroke', strokeWidth: 8, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'badge-megaphone',
    name: 'Megaphone Callout',
    category: 'badges',
    keywords: ['megaphone', 'announce', 'marketing', 'launch', 'news'],
    viewBox: '0 0 100 84',
    defaultWidth: 170,
    defaultHeight: 145,
    defaultFill: '#FD6E88',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FFFFFF',
    primitives: [
      { type: 'polygon', points: '16,32 40,32 78,12 78,66 40,46 16,46', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
      { type: 'rect', x: 24, y: 46, width: 12, height: 24, rx: 4, fill: 'accent', stroke: 'stroke', strokeWidth: 3 },
      { type: 'path', d: 'M86 28 Q94 39 86 50', fill: 'none', stroke: 'stroke', strokeWidth: 3.5, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'badge-flag',
    name: 'Milestone Flag',
    category: 'badges',
    keywords: ['flag', 'milestone', 'finish', 'goal', 'checkpoint'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 150,
    defaultFill: '#10B981',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 4,
    primitives: [
      { type: 'line', x1: 22, y1: 12, x2: 22, y2: 90, stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
      { type: 'path', d: 'M24 16 C40 10 54 24 80 18 V52 C54 58 40 44 24 50 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3.5, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'badge-corner-tape',
    name: 'Washi Tape',
    category: 'badges',
    keywords: ['tape', 'washi', 'sticker', 'scrapbook', 'note'],
    viewBox: '0 0 140 44',
    defaultWidth: 190,
    defaultHeight: 58,
    defaultFill: '#FDE68A',
    defaultStroke: '#D97706',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'polygon', points: '8,6 132,6 126,22 134,38 6,38 12,22', fill: 'fill', stroke: 'stroke', strokeWidth: 1.5, opacity: 0.85 },
    ],
  },

  // ===================== FRAMES & MOCKUPS (6) =====================
  {
    id: 'frame-browser',
    name: 'Browser Window',
    category: 'frames',
    keywords: ['browser', 'window', 'mockup', 'ui', 'web'],
    viewBox: '0 0 160 110',
    defaultWidth: 420,
    defaultHeight: 290,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    defaultAccent: '#E2E8F0',
    primitives: [
      { type: 'rect', x: 4, y: 4, width: 152, height: 102, rx: 10, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'rect', x: 4, y: 4, width: 152, height: 22, rx: 8, fill: 'accent', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'circle', cx: 16, cy: 15, r: 3.5, fill: '#EF4444', stroke: 'none' },
      { type: 'circle', cx: 27, cy: 15, r: 3.5, fill: '#F59E0B', stroke: 'none' },
      { type: 'circle', cx: 38, cy: 15, r: 3.5, fill: '#10B981', stroke: 'none' },
    ],
  },
  {
    id: 'frame-phone',
    name: 'Phone Mockup',
    category: 'frames',
    keywords: ['phone', 'mobile', 'ios', 'mockup', 'device'],
    viewBox: '0 0 90 160',
    defaultWidth: 210,
    defaultHeight: 370,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 5,
    defaultAccent: '#E2E8F0',
    primitives: [
      { type: 'rect', x: 6, y: 6, width: 78, height: 148, rx: 16, fill: 'fill', stroke: 'stroke', strokeWidth: 5 },
      { type: 'rect', x: 30, y: 12, width: 30, height: 6, rx: 3, fill: 'stroke', stroke: 'none' },
      { type: 'line', x1: 32, y1: 144, x2: 58, y2: 144, stroke: 'accent', strokeWidth: 4, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'frame-laptop',
    name: 'Laptop Mockup',
    category: 'frames',
    keywords: ['laptop', 'macbook', 'screen', 'mockup', 'desktop'],
    viewBox: '0 0 180 120',
    defaultWidth: 440,
    defaultHeight: 290,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#CBD5E1',
    primitives: [
      { type: 'rect', x: 22, y: 10, width: 136, height: 86, rx: 8, fill: 'fill', stroke: 'stroke', strokeWidth: 4 },
      { type: 'polygon', points: '6,98 174,98 164,112 16,112', fill: 'accent', stroke: 'stroke', strokeWidth: 3, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'frame-polaroid',
    name: 'Polaroid Frame',
    category: 'frames',
    keywords: ['polaroid', 'photo', 'frame', 'snapshot', 'gallery'],
    viewBox: '0 0 100 120',
    defaultWidth: 250,
    defaultHeight: 300,
    defaultFill: '#FFFFFF',
    defaultStroke: '#CBD5E1',
    defaultStrokeWidth: 2.5,
    defaultAccent: '#DBF2FC',
    primitives: [
      { type: 'rect', x: 4, y: 4, width: 92, height: 112, rx: 6, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'rect', x: 12, y: 12, width: 76, height: 76, rx: 3, fill: 'accent', stroke: 'stroke', strokeWidth: 1.5 },
    ],
  },
  {
    id: 'frame-arch',
    name: 'Arch Card Frame',
    category: 'frames',
    keywords: ['arch', 'frame', 'window', 'card', 'modern'],
    viewBox: '0 0 100 130',
    defaultWidth: 240,
    defaultHeight: 310,
    defaultFill: '#FFF5F7',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'path', d: 'M8 122 V52 A42 42 0 0 1 92 52 V122 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'path', d: 'M17 113 V54 A33 33 0 0 1 83 54 V113 Z', fill: 'none', stroke: 'accent', strokeWidth: 2, strokeDasharray: '5 4' },
    ],
  },
  {
    id: 'frame-circle-stamp',
    name: 'Circle Stamp Frame',
    category: 'frames',
    keywords: ['stamp', 'circle', 'frame', 'monogram', 'emblem'],
    viewBox: '0 0 100 100',
    defaultWidth: 210,
    defaultHeight: 210,
    defaultFill: '#FFFFFF',
    defaultStroke: '#072D59',
    defaultStrokeWidth: 3.5,
    defaultAccent: '#FD6E88',
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 44, fill: 'fill', stroke: 'stroke', strokeWidth: 3.5 },
      { type: 'circle', cx: 50, cy: 50, r: 35, fill: 'none', stroke: 'accent', strokeWidth: 2.5, strokeDasharray: '6 4' },
    ],
  },
  // ===================== EDITORIAL & LINE ART (18) =====================
  {
    id: 'editorial-4pt-sparkle',
    name: '4-Point Star',
    category: 'editorial',
    keywords: ['sparkle', 'star', 'editorial', 'minimal', 'y2k', 'glint'],
    viewBox: '0 0 100 100',
    defaultWidth: 110,
    defaultHeight: 110,
    defaultFill: '#1E1E1E',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      { type: 'path', d: 'M50 4 C52 38 62 48 96 50 C62 52 52 62 50 96 C48 62 38 52 4 50 C38 48 48 38 50 4 Z', fill: 'fill', stroke: 'none' },
    ],
  },
  {
    id: 'editorial-tall-diamond',
    name: 'Tall Editorial Star',
    category: 'editorial',
    keywords: ['star', 'tall', 'sparkle', 'luxury', 'fashion', 'serif'],
    viewBox: '0 0 80 120',
    defaultWidth: 96,
    defaultHeight: 145,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.75,
    primitives: [
      { type: 'path', d: 'M40 6 C42 46 50 56 74 60 C50 64 42 74 40 114 C38 74 30 64 6 60 C30 56 38 46 40 6 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 1.75, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'editorial-swiss-asterisk',
    name: 'Swiss Asterisk',
    category: 'editorial',
    keywords: ['asterisk', 'swiss', 'brutalist', 'star', 'minimal'],
    viewBox: '0 0 100 100',
    defaultWidth: 110,
    defaultHeight: 110,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 5,
    primitives: [
      { type: 'line', x1: 50, y1: 10, x2: 50, y2: 90, stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
      { type: 'line', x1: 10, y1: 50, x2: 90, y2: 50, stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
      { type: 'line', x1: 22, y1: 22, x2: 78, y2: 78, stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
      { type: 'line', x1: 78, y1: 22, x2: 22, y2: 78, stroke: 'stroke', strokeWidth: 5, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'editorial-sunburst-thin',
    name: 'Monoline Sunburst',
    category: 'editorial',
    keywords: ['sunburst', 'rays', 'radial', 'editorial', 'minimal'],
    viewBox: '0 0 100 100',
    defaultWidth: 160,
    defaultHeight: 160,
    defaultFill: '#F5F2EB',
    defaultStroke: '#2E3F2F',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 16, fill: 'fill', stroke: 'stroke', strokeWidth: 1.5 },
      ...[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const r1 = 23;
        const r2 = deg % 60 === 0 ? 45 : 37;
        return {
          type: 'line' as const,
          x1: Number((50 + Math.cos(rad) * r1).toFixed(1)),
          y1: Number((50 + Math.sin(rad) * r1).toFixed(1)),
          x2: Number((50 + Math.cos(rad) * r2).toFixed(1)),
          y2: Number((50 + Math.sin(rad) * r2).toFixed(1)),
          stroke: 'stroke' as const,
          strokeWidth: 1.5,
          strokeLinecap: 'round' as const,
        };
      }),
    ],
  },
  {
    id: 'editorial-double-frame',
    name: 'Hairline Inset Frame',
    category: 'editorial',
    keywords: ['hairline', 'frame', 'border', 'editorial', 'luxury', 'inset'],
    viewBox: '0 0 160 100',
    defaultWidth: 520,
    defaultHeight: 320,
    defaultFill: 'transparent',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 1.25,
    primitives: [
      { type: 'rect', x: 4, y: 4, width: 152, height: 92, fill: 'none', stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'rect', x: 10, y: 10, width: 140, height: 80, fill: 'none', stroke: 'stroke', strokeWidth: 0.75, opacity: 0.65 },
    ],
  },
  {
    id: 'editorial-arch-monoline',
    name: 'Architectural Arch',
    category: 'editorial',
    keywords: ['arch', 'door', 'editorial', 'monoline', 'boho', 'minimal'],
    viewBox: '0 0 100 130',
    defaultWidth: 220,
    defaultHeight: 285,
    defaultFill: '#EFE6D5',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'path', d: 'M18 122 V56 A32 32 0 0 1 82 56 V122 Z', fill: 'fill', stroke: 'none', opacity: 0.75 },
      { type: 'path', d: 'M12 116 V50 A38 38 0 0 1 88 50 V116 Z', fill: 'none', stroke: 'stroke', strokeWidth: 1.5 },
    ],
  },
  {
    id: 'editorial-half-arcs',
    name: 'Rainbow Hairline Arcs',
    category: 'editorial',
    keywords: ['arcs', 'rainbow', 'concentric', 'boho', 'minimal', 'line'],
    viewBox: '0 0 120 70',
    defaultWidth: 240,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#B68B64',
    defaultStrokeWidth: 1.75,
    primitives: [
      { type: 'path', d: 'M10 62 A50 50 0 0 1 110 62', fill: 'none', stroke: 'stroke', strokeWidth: 1.75, strokeLinecap: 'round' },
      { type: 'path', d: 'M22 62 A38 38 0 0 1 98 62', fill: 'none', stroke: 'stroke', strokeWidth: 1.75, strokeLinecap: 'round', opacity: 0.8 },
      { type: 'path', d: 'M34 62 A26 26 0 0 1 86 62', fill: 'none', stroke: 'stroke', strokeWidth: 1.75, strokeLinecap: 'round', opacity: 0.6 },
    ],
  },
  {
    id: 'editorial-vertical-rule',
    name: 'Editorial Vertical Rule',
    category: 'editorial',
    keywords: ['vertical', 'divider', 'rule', 'hairline', 'column'],
    viewBox: '0 0 24 120',
    defaultWidth: 24,
    defaultHeight: 360,
    defaultFill: '#B68B64',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 1.25,
    primitives: [
      { type: 'line', x1: 12, y1: 12, x2: 12, y2: 108, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'circle', cx: 12, cy: 10, r: 3.5, fill: 'fill', stroke: 'none' },
      { type: 'circle', cx: 12, cy: 110, r: 3.5, fill: 'fill', stroke: 'none' },
    ],
  },
  {
    id: 'editorial-blueprint-grid',
    name: 'Subtle Minimal Grid',
    category: 'editorial',
    keywords: ['grid', 'blueprint', 'paper', 'background', 'subtle', 'minimal'],
    viewBox: '0 0 120 120',
    defaultWidth: 420,
    defaultHeight: 420,
    defaultFill: 'transparent',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 0.75,
    primitives: [
      ...[20, 40, 60, 80, 100].map((pos) => ({
        type: 'line' as const,
        x1: pos,
        y1: 0,
        x2: pos,
        y2: 120,
        stroke: 'stroke' as const,
        strokeWidth: 0.75,
        opacity: 0.25,
      })),
      ...[20, 40, 60, 80, 100].map((pos) => ({
        type: 'line' as const,
        x1: 0,
        y1: pos,
        x2: 120,
        y2: pos,
        stroke: 'stroke' as const,
        strokeWidth: 0.75,
        opacity: 0.25,
      })),
    ],
  },
  {
    id: 'editorial-botanical-sprig',
    name: 'Botanical Leaf Sprig',
    category: 'editorial',
    keywords: ['botanical', 'leaf', 'plant', 'sage', 'organic', 'monoline'],
    viewBox: '0 0 100 140',
    defaultWidth: 170,
    defaultHeight: 240,
    defaultFill: '#D9DDD0',
    defaultStroke: '#2E3F2F',
    defaultStrokeWidth: 1.6,
    primitives: [
      { type: 'path', d: 'M54 128 Q50 75 56 18', fill: 'none', stroke: 'stroke', strokeWidth: 1.6, strokeLinecap: 'round' },
      { type: 'path', d: 'M52 94 C30 92 22 76 28 66 C42 68 52 80 52 94 Z', fill: 'fill', stroke: 'none', opacity: 0.85 },
      { type: 'path', d: 'M48 90 C26 88 18 72 24 62 C38 64 48 76 48 90 Z', fill: 'none', stroke: 'stroke', strokeWidth: 1.5, strokeLinejoin: 'round' },
      { type: 'path', d: 'M54 70 C74 68 82 52 76 42 C62 44 54 56 54 70 Z', fill: 'fill', stroke: 'none', opacity: 0.85 },
      { type: 'path', d: 'M50 66 C70 64 78 48 72 38 C58 40 50 52 50 66 Z', fill: 'none', stroke: 'stroke', strokeWidth: 1.5, strokeLinejoin: 'round' },
      { type: 'path', d: 'M56 38 C46 24 52 12 62 12 C68 22 64 34 56 38 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 1.5, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'editorial-olive-branch',
    name: 'Minimal Olive Branch',
    category: 'editorial',
    keywords: ['olive', 'branch', 'wreath', 'botanical', 'minimal'],
    viewBox: '0 0 140 80',
    defaultWidth: 260,
    defaultHeight: 145,
    defaultFill: '#D9DDD0',
    defaultStroke: '#2E3F2F',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'path', d: 'M12 58 Q68 42 126 24', fill: 'none', stroke: 'stroke', strokeWidth: 1.5, strokeLinecap: 'round' },
      { type: 'ellipse', cx: 38, cy: 36, rx: 14, ry: 7, fill: 'fill', stroke: 'stroke', strokeWidth: 1.4 },
      { type: 'ellipse', cx: 68, cy: 52, rx: 14, ry: 7, fill: 'fill', stroke: 'stroke', strokeWidth: 1.4 },
      { type: 'ellipse', cx: 90, cy: 24, rx: 13, ry: 6.5, fill: 'fill', stroke: 'stroke', strokeWidth: 1.4 },
      { type: 'ellipse', cx: 112, cy: 40, rx: 12, ry: 6, fill: 'fill', stroke: 'stroke', strokeWidth: 1.4 },
    ],
  },
  {
    id: 'editorial-tulip-line',
    name: 'Monoline Flower',
    category: 'editorial',
    keywords: ['flower', 'tulip', 'line art', 'aesthetic', 'duotone'],
    viewBox: '0 0 100 130',
    defaultWidth: 160,
    defaultHeight: 210,
    defaultFill: '#F2DCE0',
    defaultStroke: '#261C1A',
    defaultStrokeWidth: 1.6,
    primitives: [
      { type: 'circle', cx: 56, cy: 40, r: 22, fill: 'fill', stroke: 'none', opacity: 0.85 },
      { type: 'path', d: 'M50 118 V54 C32 54 28 32 34 18 L44 30 L50 16 L56 30 L66 18 C72 32 68 54 50 54', fill: 'none', stroke: 'stroke', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'path', d: 'M50 92 Q68 82 72 68 Q56 72 50 92', fill: 'none', stroke: 'stroke', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'editorial-abstract-curve',
    name: 'Continuous Line Wave',
    category: 'editorial',
    keywords: ['continuous', 'line art', 'abstract', 'fluid', 'minimal'],
    viewBox: '0 0 140 80',
    defaultWidth: 280,
    defaultHeight: 160,
    defaultFill: '#EFE6D5',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'circle', cx: 88, cy: 38, r: 24, fill: 'fill', stroke: 'none', opacity: 0.8 },
      { type: 'path', d: 'M10 52 C28 14 54 68 74 34 C90 8 108 66 130 28', fill: 'none', stroke: 'stroke', strokeWidth: 1.6, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'editorial-venn-duotone',
    name: 'Translucent Venn',
    category: 'editorial',
    keywords: ['venn', 'circles', 'overlap', 'kpi', 'frosted', 'diagram'],
    viewBox: '0 0 160 100',
    defaultWidth: 340,
    defaultHeight: 210,
    defaultFill: '#D9DDD0',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.25,
    defaultAccent: '#E7A1B0',
    primitives: [
      { type: 'circle', cx: 58, cy: 50, r: 38, fill: 'fill', stroke: 'stroke', strokeWidth: 1.25, opacity: 0.72 },
      { type: 'circle', cx: 102, cy: 50, r: 38, fill: 'accent', stroke: 'stroke', strokeWidth: 1.25, opacity: 0.68 },
    ],
  },
  {
    id: 'editorial-crop-marks',
    name: 'Editorial Crop Marks',
    category: 'editorial',
    keywords: ['crop', 'registration', 'swiss', 'magazine', 'print'],
    viewBox: '0 0 140 100',
    defaultWidth: 420,
    defaultHeight: 280,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.25,
    primitives: [
      { type: 'line', x1: 12, y1: 4, x2: 12, y2: 18, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 4, y1: 12, x2: 18, y2: 12, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 128, y1: 4, x2: 128, y2: 18, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 122, y1: 12, x2: 136, y2: 12, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 12, y1: 82, x2: 12, y2: 96, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 4, y1: 88, x2: 18, y2: 88, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 128, y1: 82, x2: 128, y2: 96, stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 122, y1: 88, x2: 136, y2: 88, stroke: 'stroke', strokeWidth: 1.25 },
    ],
  },
  {
    id: 'editorial-brutalist-box',
    name: 'Brutalist Shadow Card',
    category: 'editorial',
    keywords: ['brutalist', 'swiss', 'offset', 'shadow', 'card', 'retro'],
    viewBox: '0 0 140 100',
    defaultWidth: 340,
    defaultHeight: 220,
    defaultFill: '#FAF9F6',
    defaultStroke: '#111111',
    defaultStrokeWidth: 2,
    defaultAccent: '#E03A2F',
    primitives: [
      { type: 'rect', x: 14, y: 14, width: 118, height: 78, rx: 4, fill: 'accent', stroke: 'stroke', strokeWidth: 2 },
      { type: 'rect', x: 6, y: 6, width: 118, height: 78, rx: 4, fill: 'fill', stroke: 'stroke', strokeWidth: 2 },
    ],
  },
  {
    id: 'editorial-checker-strip',
    name: 'Checker Editorial Strip',
    category: 'editorial',
    keywords: ['checker', 'grid', 'y2k', 'swiss', 'strip', 'accent'],
    viewBox: '0 0 160 32',
    defaultWidth: 320,
    defaultHeight: 64,
    defaultFill: '#111111',
    defaultStroke: '#F5F2EB',
    defaultStrokeWidth: 0,
    primitives: [
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((col) =>
        [0, 1].map((row) => ({
          type: 'rect' as const,
          x: col * 16,
          y: row * 16,
          width: 16,
          height: 16,
          fill: (col + row) % 2 === 0 ? ('fill' as const) : ('stroke' as const),
          stroke: 'none' as const,
        })),
      ),
    ],
  },
  {
    id: 'editorial-pill-frame',
    name: 'Minimal Capsule Border',
    category: 'editorial',
    keywords: ['capsule', 'pill', 'tag', 'hairline', 'label'],
    viewBox: '0 0 140 48',
    defaultWidth: 240,
    defaultHeight: 64,
    defaultFill: '#FAF9F6',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 1.5,
    primitives: [
      { type: 'rect', x: 4, y: 4, width: 132, height: 40, rx: 20, fill: 'fill', stroke: 'stroke', strokeWidth: 1.5 },
    ],
  },

  // ===================== AURORA & GRADIENT SHAPES (14) =====================
  {
    id: 'grad-aurora-peach',
    name: 'Aurora Peach Orb',
    category: 'gradients',
    keywords: ['aurora', 'orb', 'gradient', 'peach', 'glow', 'blur'],
    viewBox: '0 0 100 100',
    defaultWidth: 320,
    defaultHeight: 320,
    defaultFill: '#FBBF9A',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#E879A9',
    gradients: [
      {
        id: 'orb',
        type: 'radial',
        cx: '45%',
        cy: '45%',
        r: '52%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.95 },
          { offset: '55%', color: 'accent', opacity: 0.65 },
          { offset: '100%', color: 'accent', opacity: 0 },
        ],
      },
    ],
    primitives: [{ type: 'circle', cx: 50, cy: 50, r: 48, fill: 'grad:orb', stroke: 'none' }],
  },
  {
    id: 'grad-sky-violet',
    name: 'Sky-Lilac Mesh Blob',
    category: 'gradients',
    keywords: ['gradient', 'mesh', 'blob', 'lilac', 'sky', 'aesthetic'],
    viewBox: '0 0 100 100',
    defaultWidth: 300,
    defaultHeight: 280,
    defaultFill: '#93C5FD',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#C4B5FD',
    gradients: [
      {
        id: 'mesh',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.9 },
          { offset: '100%', color: 'accent', opacity: 0.9 },
        ],
      },
    ],
    primitives: [
      { type: 'path', d: 'M71 17 C85 26 93 43 89 60 C85 77 69 91 50 92 C31 93 13 80 10 61 C7 42 18 22 34 14 C50 6 57 8 71 17 Z', fill: 'grad:mesh', stroke: 'none' },
    ],
  },
  {
    id: 'grad-sage-mist',
    name: 'Eucalyptus Aura Orb',
    category: 'gradients',
    keywords: ['sage', 'aura', 'green', 'calm', 'wellness', 'gradient'],
    viewBox: '0 0 100 100',
    defaultWidth: 300,
    defaultHeight: 300,
    defaultFill: '#A7F3D0',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#3D6B66',
    gradients: [
      {
        id: 'sage',
        type: 'radial',
        cx: '50%',
        cy: '50%',
        r: '50%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.85 },
          { offset: '70%', color: 'accent', opacity: 0.35 },
          { offset: '100%', color: 'accent', opacity: 0 },
        ],
      },
    ],
    primitives: [{ type: 'circle', cx: 50, cy: 50, r: 48, fill: 'grad:sage', stroke: 'none' }],
  },
  {
    id: 'grad-terracotta-sun',
    name: 'Warm Sunset Disc',
    category: 'gradients',
    keywords: ['sun', 'terracotta', 'desert', 'circle', 'gradient', 'warm'],
    viewBox: '0 0 100 100',
    defaultWidth: 220,
    defaultHeight: 220,
    defaultFill: '#FDBA74',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#D95838',
    gradients: [
      {
        id: 'sun',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '0%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 1 },
          { offset: '100%', color: 'accent', opacity: 1 },
        ],
      },
    ],
    primitives: [{ type: 'circle', cx: 50, cy: 50, r: 42, fill: 'grad:sun', stroke: 'none' }],
  },
  {
    id: 'grad-emerald-orb',
    name: 'Mint Aurora Sphere',
    category: 'gradients',
    keywords: ['mint', 'teal', 'sphere', 'glow', 'tech', 'gradient'],
    viewBox: '0 0 100 100',
    defaultWidth: 240,
    defaultHeight: 240,
    defaultFill: '#6EE7B7',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#0EA5E9',
    gradients: [
      {
        id: 'mint',
        type: 'radial',
        cx: '38%',
        cy: '38%',
        r: '55%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.9 },
          { offset: '65%', color: 'accent', opacity: 0.45 },
          { offset: '100%', color: 'accent', opacity: 0 },
        ],
      },
    ],
    primitives: [{ type: 'circle', cx: 50, cy: 50, r: 48, fill: 'grad:mint', stroke: 'none' }],
  },
  {
    id: 'grad-sunrise-pill',
    name: 'Gradient Pill Tag',
    category: 'gradients',
    keywords: ['pill', 'gradient', 'button', 'badge', 'modern'],
    viewBox: '0 0 160 56',
    defaultWidth: 260,
    defaultHeight: 80,
    defaultFill: '#F472B6',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#FB923C',
    gradients: [
      {
        id: 'pill',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '0%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 1 },
          { offset: '100%', color: 'accent', opacity: 1 },
        ],
      },
    ],
    primitives: [{ type: 'rect', x: 4, y: 4, width: 152, height: 48, rx: 24, fill: 'grad:pill', stroke: 'none' }],
  },
  {
    id: 'grad-iridescent-arch',
    name: 'Gradient Arch Card',
    category: 'gradients',
    keywords: ['arch', 'gradient', 'pastel', 'modern', 'window'],
    viewBox: '0 0 100 130',
    defaultWidth: 230,
    defaultHeight: 295,
    defaultFill: '#FDE68A',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 1,
    defaultAccent: '#FBCFE8',
    gradients: [
      {
        id: 'arch',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.9 },
          { offset: '100%', color: 'accent', opacity: 0.9 },
        ],
      },
    ],
    primitives: [{ type: 'path', d: 'M8 122 V52 A42 42 0 0 1 92 52 V122 Z', fill: 'grad:arch', stroke: 'stroke', strokeWidth: 1 }],
  },
  {
    id: 'grad-4pt-glow',
    name: 'Gradient 4-Pt Star',
    category: 'gradients',
    keywords: ['star', 'sparkle', 'gradient', 'y2k', 'chrome'],
    viewBox: '0 0 100 100',
    defaultWidth: 140,
    defaultHeight: 140,
    defaultFill: '#DCE84B',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#B8A9F5',
    gradients: [
      {
        id: 'star',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 1 },
          { offset: '100%', color: 'accent', opacity: 1 },
        ],
      },
    ],
    primitives: [
      { type: 'path', d: 'M50 4 C52 38 62 48 96 50 C62 52 52 62 50 96 C48 62 38 52 4 50 C38 48 48 38 50 4 Z', fill: 'grad:star', stroke: 'none' },
    ],
  },
  {
    id: 'grad-soft-wave',
    name: 'Aurora Horizon Wave',
    category: 'gradients',
    keywords: ['wave', 'horizon', 'footer', 'backdrop', 'gradient'],
    viewBox: '0 0 200 80',
    defaultWidth: 640,
    defaultHeight: 220,
    defaultFill: '#DBEAFE',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#F5D0FE',
    gradients: [
      {
        id: 'wave',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '0%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.9 },
          { offset: '100%', color: 'accent', opacity: 0.9 },
        ],
      },
    ],
    primitives: [{ type: 'path', d: 'M0 44 Q50 10 100 38 T200 26 V80 H0 Z', fill: 'grad:wave', stroke: 'none' }],
  },
  {
    id: 'grad-stipple-ribbon',
    name: 'Gradient S-Curve Sweep',
    category: 'gradients',
    keywords: ['ribbon', 'curve', 'flow', 'gradient', 'abstract'],
    viewBox: '0 0 180 90',
    defaultWidth: 420,
    defaultHeight: 200,
    defaultFill: '#FDA4AF',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#818CF8',
    gradients: [
      {
        id: 'sweep',
        type: 'linear',
        x1: '0%',
        y1: '20%',
        x2: '100%',
        y2: '80%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.95 },
          { offset: '100%', color: 'accent', opacity: 0.95 },
        ],
      },
    ],
    primitives: [
      { type: 'path', d: 'M12 68 C45 14 115 82 168 22', fill: 'none', stroke: 'grad:sweep', strokeWidth: 22, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'grad-frosted-glass',
    name: 'Glassmorphism Card',
    category: 'gradients',
    keywords: ['glass', 'frosted', 'bento', 'card', 'ui', 'gradient'],
    viewBox: '0 0 160 110',
    defaultWidth: 380,
    defaultHeight: 250,
    defaultFill: '#FFFFFF',
    defaultStroke: '#FFFFFF',
    defaultStrokeWidth: 1.5,
    defaultAccent: '#E0F2FE',
    gradients: [
      {
        id: 'glass',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.72 },
          { offset: '100%', color: 'accent', opacity: 0.36 },
        ],
      },
    ],
    primitives: [{ type: 'rect', x: 3, y: 3, width: 154, height: 104, rx: 18, fill: 'grad:glass', stroke: 'stroke', strokeWidth: 1.5 }],
  },
  {
    id: 'grad-midnight-cyan',
    name: 'Dark Neon Cyan Orb',
    category: 'gradients',
    keywords: ['dark', 'neon', 'cyan', 'keynote', 'glow', 'tech'],
    viewBox: '0 0 100 100',
    defaultWidth: 320,
    defaultHeight: 320,
    defaultFill: '#38BDF8',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#6366F1',
    gradients: [
      {
        id: 'cyan',
        type: 'radial',
        cx: '50%',
        cy: '50%',
        r: '50%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.85 },
          { offset: '55%', color: 'accent', opacity: 0.45 },
          { offset: '100%', color: 'accent', opacity: 0 },
        ],
      },
    ],
    primitives: [{ type: 'circle', cx: 50, cy: 50, r: 48, fill: 'grad:cyan', stroke: 'none' }],
  },
  {
    id: 'grad-duo-rings',
    name: 'Gradient Halo Rings',
    category: 'gradients',
    keywords: ['rings', 'halo', 'gradient', 'abstract', 'modern'],
    viewBox: '0 0 120 100',
    defaultWidth: 260,
    defaultHeight: 215,
    defaultFill: '#F472B6',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#60A5FA',
    gradients: [
      {
        id: 'halo',
        type: 'linear',
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '100%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.85 },
          { offset: '100%', color: 'accent', opacity: 0.85 },
        ],
      },
    ],
    primitives: [
      { type: 'circle', cx: 44, cy: 50, r: 30, fill: 'none', stroke: 'grad:halo', strokeWidth: 5 },
      { type: 'circle', cx: 76, cy: 50, r: 30, fill: 'none', stroke: 'grad:halo', strokeWidth: 5, opacity: 0.7 },
    ],
  },
  {
    id: 'grad-acid-lime-blob',
    name: 'Lime-Lilac Pop Blob',
    category: 'gradients',
    keywords: ['lime', 'lilac', 'y2k', 'genz', 'gradient', 'blob'],
    viewBox: '0 0 100 100',
    defaultWidth: 260,
    defaultHeight: 240,
    defaultFill: '#DCE84B',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    defaultAccent: '#B8A9F5',
    gradients: [
      {
        id: 'pop',
        type: 'linear',
        x1: '15%',
        y1: '10%',
        x2: '90%',
        y2: '90%',
        stops: [
          { offset: '0%', color: 'fill', opacity: 0.95 },
          { offset: '100%', color: 'accent', opacity: 0.95 },
        ],
      },
    ],
    primitives: [
      { type: 'path', d: 'M62 11 C79 14 91 29 90 48 C89 67 74 88 54 90 C34 92 12 78 10 57 C8 36 22 25 36 17 C50 9 45 8 62 11 Z', fill: 'grad:pop', stroke: 'none' },
    ],
  },

  // ===================== SCRAPBOOK & HAND-DRAWN DOODLES (16) =====================
  {
    id: 'scrap-tape-angled',
    name: 'Masking Tape Strip',
    category: 'scrapbook',
    keywords: ['tape', 'masking', 'scrapbook', 'collage', 'craft', 'kraft'],
    viewBox: '0 0 140 50',
    defaultWidth: 190,
    defaultHeight: 68,
    defaultFill: '#DFD2B5',
    defaultStroke: '#B8A782',
    defaultStrokeWidth: 1,
    primitives: [
      { type: 'polygon', points: '10,8 128,6 124,18 132,30 124,42 8,44 14,32 6,20', fill: 'fill', stroke: 'stroke', strokeWidth: 1, opacity: 0.82 },
    ],
  },
  {
    id: 'scrap-tape-cross',
    name: 'Crossed Tape Corners',
    category: 'scrapbook',
    keywords: ['tape', 'crossed', 'scrapbook', 'photo', 'sticker'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#DFD2B5',
    defaultStroke: '#B8A782',
    defaultStrokeWidth: 1,
    primitives: [
      { type: 'polygon', points: '12,28 72,8 82,28 22,48', fill: 'fill', stroke: 'stroke', strokeWidth: 1, opacity: 0.82 },
      { type: 'polygon', points: '28,82 8,22 28,12 48,72', fill: 'fill', stroke: 'stroke', strokeWidth: 1, opacity: 0.78 },
    ],
  },
  {
    id: 'scrap-torn-kraft',
    name: 'Torn Kraft Paper',
    category: 'scrapbook',
    keywords: ['torn', 'ripped', 'kraft', 'paper', 'scrapbook', 'banner'],
    viewBox: '0 0 200 70',
    defaultWidth: 540,
    defaultHeight: 160,
    defaultFill: '#EFE6D5',
    defaultStroke: '#C8B99E',
    defaultStrokeWidth: 1.25,
    primitives: [
      {
        type: 'polygon',
        points: '4,12 28,8 52,14 78,7 104,13 130,8 158,14 182,7 196,12 192,36 196,58 172,63 144,57 118,64 92,58 64,63 36,57 12,62 6,36',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 1.25,
        strokeLinejoin: 'round',
      },
    ],
  },
  {
    id: 'scrap-lined-note',
    name: 'Ripped Notebook Scrap',
    category: 'scrapbook',
    keywords: ['notebook', 'lined', 'memo', 'paper', 'scrapbook', 'school'],
    viewBox: '0 0 140 160',
    defaultWidth: 280,
    defaultHeight: 320,
    defaultFill: '#FAF8F2',
    defaultStroke: '#D6CEBE',
    defaultStrokeWidth: 1.5,
    defaultAccent: '#E7A1B0',
    primitives: [
      { type: 'polygon', points: '8,14 34,8 62,15 92,9 124,14 134,150 10,152', fill: 'fill', stroke: 'stroke', strokeWidth: 1.5, strokeLinejoin: 'round' },
      { type: 'line', x1: 30, y1: 14, x2: 30, y2: 150, stroke: 'accent', strokeWidth: 1.25, opacity: 0.7 },
      ...[42, 62, 82, 102, 122, 140].map((y) => ({
        type: 'line' as const,
        x1: 12,
        y1: y,
        x2: 132,
        y2: y,
        stroke: '#CBD5E1' as const,
        strokeWidth: 1,
        opacity: 0.8,
      })),
    ],
  },
  {
    id: 'scrap-polaroid-taped',
    name: 'Taped Polaroid Cutout',
    category: 'scrapbook',
    keywords: ['polaroid', 'tape', 'scrapbook', 'photo', 'frame'],
    viewBox: '0 0 120 145',
    defaultWidth: 240,
    defaultHeight: 290,
    defaultFill: '#FAF9F6',
    defaultStroke: '#C8C3B8',
    defaultStrokeWidth: 1.5,
    defaultAccent: '#DFD2B5',
    primitives: [
      { type: 'rect', x: 10, y: 18, width: 100, height: 120, rx: 3, fill: 'fill', stroke: 'stroke', strokeWidth: 1.5 },
      { type: 'rect', x: 19, y: 27, width: 82, height: 82, rx: 1, fill: '#E5E2DC', stroke: 'stroke', strokeWidth: 1 },
      { type: 'polygon', points: '38,8 82,6 80,24 40,26', fill: 'accent', stroke: '#B8A782', strokeWidth: 1, opacity: 0.86 },
    ],
  },
  {
    id: 'scrap-vintage-ticket',
    name: 'Vintage Ticket Stub',
    category: 'scrapbook',
    keywords: ['ticket', 'voucher', 'pass', 'retro', 'scrapbook', 'badge'],
    viewBox: '0 0 160 76',
    defaultWidth: 280,
    defaultHeight: 132,
    defaultFill: '#EFE6D5',
    defaultStroke: '#2A241E',
    defaultStrokeWidth: 1.5,
    primitives: [
      {
        type: 'path',
        d: 'M14 8 H146 V26 A12 12 0 0 0 146 50 V68 H14 V50 A12 12 0 0 0 14 26 Z',
        fill: 'fill',
        stroke: 'stroke',
        strokeWidth: 1.5,
        strokeLinejoin: 'round',
      },
      { type: 'line', x1: 112, y1: 12, x2: 112, y2: 64, stroke: 'stroke', strokeWidth: 1.25, strokeDasharray: '4 4' },
    ],
  },
  {
    id: 'scrap-paperclip',
    name: 'Monoline Paperclip',
    category: 'scrapbook',
    keywords: ['paperclip', 'attach', 'office', 'scrapbook', 'minimal'],
    viewBox: '0 0 60 120',
    defaultWidth: 68,
    defaultHeight: 136,
    defaultFill: 'transparent',
    defaultStroke: '#3A3A3A',
    defaultStrokeWidth: 3,
    primitives: [
      { type: 'path', d: 'M20 84 V32 A12 12 0 0 1 44 32 V88 A16 16 0 0 1 12 88 V38', fill: 'none', stroke: 'stroke', strokeWidth: 3, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'scrap-marker-underline',
    name: 'Marker Highlighter Stroke',
    category: 'scrapbook',
    keywords: ['highlight', 'marker', 'underline', 'brush', 'emphasis'],
    viewBox: '0 0 180 28',
    defaultWidth: 320,
    defaultHeight: 42,
    defaultFill: '#F2DF46',
    defaultStroke: 'transparent',
    defaultStrokeWidth: 0,
    primitives: [
      { type: 'path', d: 'M8 17 Q90 6 172 14 Q175 21 168 24 Q90 19 10 24 Q5 20 8 17 Z', fill: 'fill', stroke: 'none', opacity: 0.85 },
    ],
  },
  {
    id: 'scrap-double-swoosh',
    name: 'Hand-Drawn Underline',
    category: 'scrapbook',
    keywords: ['underline', 'swoosh', 'doodle', 'handdrawn', 'sketch'],
    viewBox: '0 0 180 34',
    defaultWidth: 280,
    defaultHeight: 50,
    defaultFill: 'transparent',
    defaultStroke: '#D95838',
    defaultStrokeWidth: 3.5,
    primitives: [
      { type: 'path', d: 'M8 14 Q90 4 172 13', fill: 'none', stroke: 'stroke', strokeWidth: 3.5, strokeLinecap: 'round' },
      { type: 'path', d: 'M28 24 Q95 16 154 22', fill: 'none', stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'scrap-looped-arrow',
    name: 'Hand-Drawn Loop Arrow',
    category: 'scrapbook',
    keywords: ['arrow', 'loop', 'doodle', 'sketch', 'callout', 'handdrawn'],
    viewBox: '0 0 120 90',
    defaultWidth: 190,
    defaultHeight: 140,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.75,
    primitives: [
      { type: 'path', d: 'M12 72 C28 66 56 44 48 26 C42 14 26 24 34 38 C46 54 84 48 104 28', fill: 'none', stroke: 'stroke', strokeWidth: 2.75, strokeLinecap: 'round' },
      { type: 'polyline', points: '91,25 106,27 101,42', fill: 'none', stroke: 'stroke', strokeWidth: 2.75, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'scrap-circle-focus',
    name: 'Hand-Drawn Circle Highlight',
    category: 'scrapbook',
    keywords: ['circle', 'highlight', 'doodle', 'sketch', 'loop', 'handdrawn'],
    viewBox: '0 0 140 80',
    defaultWidth: 240,
    defaultHeight: 130,
    defaultFill: 'transparent',
    defaultStroke: '#D95838',
    defaultStrokeWidth: 2.75,
    primitives: [
      { type: 'path', d: 'M26 22 C60 6 124 14 126 42 C128 68 58 76 18 56 C4 48 12 22 46 16', fill: 'none', stroke: 'stroke', strokeWidth: 2.75, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'scrap-heart-doodle',
    name: 'Sketch Heart Doodle',
    category: 'scrapbook',
    keywords: ['heart', 'doodle', 'sketch', 'cute', 'handdrawn'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: 'transparent',
    defaultStroke: '#D95838',
    defaultStrokeWidth: 3.25,
    primitives: [
      { type: 'path', d: 'M51 83 C26 66 13 48 16 32 C19 19 36 16 49 30 C59 15 80 17 84 32 C88 49 69 68 48 82', fill: 'none', stroke: 'stroke', strokeWidth: 3.25, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'scrap-star-doodle',
    name: 'Hand-Drawn Sparkle Trio',
    category: 'scrapbook',
    keywords: ['sparkle', 'doodle', 'sketch', 'stars', 'handdrawn'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.5,
    primitives: [
      { type: 'path', d: 'M42 18 L42 64 M20 41 L64 41 M28 27 L56 55 M56 27 L28 55', stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'path', d: 'M78 58 L78 82 M66 70 L90 70', stroke: 'stroke', strokeWidth: 2.25, strokeLinecap: 'round' },
      { type: 'circle', cx: 74, cy: 24, r: 3.5, fill: 'stroke', stroke: 'none' },
    ],
  },
  {
    id: 'scrap-stamp-edge',
    name: 'Postage Stamp Frame',
    category: 'scrapbook',
    keywords: ['stamp', 'postage', 'vintage', 'scrapbook', 'frame'],
    viewBox: '0 0 110 130',
    defaultWidth: 220,
    defaultHeight: 260,
    defaultFill: '#FAF9F6',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 1.75,
    defaultAccent: '#EFE6D5',
    primitives: [
      { type: 'rect', x: 8, y: 8, width: 94, height: 114, rx: 2, fill: 'fill', stroke: 'stroke', strokeWidth: 2.2, strokeDasharray: '4 4' },
      { type: 'rect', x: 18, y: 18, width: 74, height: 94, rx: 1, fill: 'accent', stroke: 'stroke', strokeWidth: 1 },
    ],
  },
  {
    id: 'scrap-pinned-card',
    name: 'Memo Scrap + Pin',
    category: 'scrapbook',
    keywords: ['memo', 'pin', 'note', 'scrapbook', 'card'],
    viewBox: '0 0 120 120',
    defaultWidth: 220,
    defaultHeight: 220,
    defaultFill: '#FAF7F0',
    defaultStroke: '#C8B99E',
    defaultStrokeWidth: 1.5,
    defaultAccent: '#D95838',
    primitives: [
      { type: 'rect', x: 14, y: 20, width: 92, height: 88, rx: 4, fill: 'fill', stroke: 'stroke', strokeWidth: 1.5 },
      { type: 'circle', cx: 60, cy: 20, r: 8, fill: 'accent', stroke: '#1E1E1E', strokeWidth: 1.25 },
      { type: 'circle', cx: 58, cy: 18, r: 2.5, fill: '#FFFFFF', stroke: 'none', opacity: 0.7 },
    ],
  },
  {
    id: 'scrap-bracket-doodle',
    name: 'Editorial Curly Brace',
    category: 'scrapbook',
    keywords: ['brace', 'bracket', 'annotation', 'sketch', 'note'],
    viewBox: '0 0 40 120',
    defaultWidth: 54,
    defaultHeight: 165,
    defaultFill: 'transparent',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.5,
    primitives: [
      { type: 'path', d: 'M28 10 Q16 10 16 28 V48 Q16 60 6 60 Q16 60 16 72 V92 Q16 110 28 110', fill: 'none', stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },

  // ===================== REFINED MONOLINE ICONS & BENTO FRAMES (12) =====================
  {
    id: 'icon-spark-ai',
    name: 'AI Sparkle Minimal',
    category: 'icons',
    keywords: ['ai', 'magic', 'spark', 'minimal', 'icon'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: '#B8A9F5',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2,
    primitives: [
      { type: 'path', d: 'M46 12 C48 34 54 40 76 42 C54 44 48 50 46 72 C44 50 38 44 16 42 C38 40 44 34 46 12 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 2, strokeLinejoin: 'round' },
      { type: 'path', d: 'M76 58 C77 66 80 69 88 70 C80 71 77 74 76 82 C75 74 72 71 64 70 C72 69 75 66 76 58 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 1.75, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-sliders',
    name: 'Controls / Sliders',
    category: 'icons',
    keywords: ['sliders', 'settings', 'controls', 'filter', 'minimal'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: '#FAF9F6',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.5,
    primitives: [
      { type: 'line', x1: 16, y1: 28, x2: 84, y2: 28, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'circle', cx: 36, cy: 28, r: 8, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'line', x1: 16, y1: 52, x2: 84, y2: 52, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'circle', cx: 64, cy: 52, r: 8, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'line', x1: 16, y1: 76, x2: 84, y2: 76, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'circle', cx: 44, cy: 76, r: 8, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
    ],
  },
  {
    id: 'icon-layers',
    name: 'Layers Stack',
    category: 'icons',
    keywords: ['layers', 'architecture', 'stack', 'design', 'minimal'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#E0F2FE',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    primitives: [
      { type: 'polygon', points: '50,14 88,32 50,50 12,32', fill: 'fill', stroke: 'stroke', strokeWidth: 2.25, strokeLinejoin: 'round' },
      { type: 'polyline', points: '12,50 50,68 88,50', fill: 'none', stroke: 'stroke', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round' },
      { type: 'polyline', points: '12,68 50,86 88,68', fill: 'none', stroke: 'stroke', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-camera',
    name: 'Minimal Camera',
    category: 'icons',
    keywords: ['camera', 'photo', 'portfolio', 'media', 'minimal'],
    viewBox: '0 0 100 84',
    defaultWidth: 140,
    defaultHeight: 118,
    defaultFill: '#FAF9F6',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    primitives: [
      { type: 'path', d: 'M14 26 H28 L35 14 H65 L72 26 H86 A8 8 0 0 1 94 34 V70 A8 8 0 0 1 86 78 H14 A8 8 0 0 1 6 70 V34 A8 8 0 0 1 14 26 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 2.25, strokeLinejoin: 'round' },
      { type: 'circle', cx: 50, cy: 52, r: 16, fill: 'none', stroke: 'stroke', strokeWidth: 2.25 },
    ],
  },
  {
    id: 'icon-headphones',
    name: 'Audio Headphones',
    category: 'icons',
    keywords: ['audio', 'podcast', 'music', 'headphones', 'study'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#F2DCE0',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.5,
    primitives: [
      { type: 'path', d: 'M18 58 V50 A32 32 0 0 1 82 50 V58', fill: 'none', stroke: 'stroke', strokeWidth: 3, strokeLinecap: 'round' },
      { type: 'rect', x: 12, y: 54, width: 16, height: 28, rx: 7, fill: 'fill', stroke: 'stroke', strokeWidth: 2.25 },
      { type: 'rect', x: 72, y: 54, width: 16, height: 28, rx: 7, fill: 'fill', stroke: 'stroke', strokeWidth: 2.25 },
    ],
  },
  {
    id: 'icon-mic',
    name: 'Podcast Mic',
    category: 'icons',
    keywords: ['mic', 'podcast', 'voice', 'speak', 'presentation'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: '#EFE6D5',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.5,
    primitives: [
      { type: 'rect', x: 38, y: 14, width: 24, height: 42, rx: 12, fill: 'fill', stroke: 'stroke', strokeWidth: 2.5 },
      { type: 'path', d: 'M24 46 A26 26 0 0 0 76 46', fill: 'none', stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'line', x1: 50, y1: 72, x2: 50, y2: 88, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'line', x1: 34, y1: 88, x2: 66, y2: 88, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-bell',
    name: 'Notification Bell',
    category: 'icons',
    keywords: ['bell', 'alert', 'reminder', 'minimal', 'icon'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: '#FEF08A',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    primitives: [
      { type: 'path', d: 'M22 68 H78 L71 54 V40 A21 21 0 0 0 29 40 V54 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 2.25, strokeLinejoin: 'round' },
      { type: 'path', d: 'M42 74 A8 8 0 0 0 58 74', fill: 'none', stroke: 'stroke', strokeWidth: 2.25, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'icon-compass',
    name: 'Compass Explore',
    category: 'icons',
    keywords: ['compass', 'direction', 'strategy', 'roadmap', 'explore'],
    viewBox: '0 0 100 100',
    defaultWidth: 130,
    defaultHeight: 130,
    defaultFill: '#FAF9F6',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    defaultAccent: '#D95838',
    primitives: [
      { type: 'circle', cx: 50, cy: 50, r: 38, fill: 'fill', stroke: 'stroke', strokeWidth: 2.25 },
      { type: 'polygon', points: '64,36 54,54 36,64 46,46', fill: 'accent', stroke: 'stroke', strokeWidth: 1.75, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-hourglass',
    name: 'Hourglass Focus',
    category: 'icons',
    keywords: ['hourglass', 'time', 'timeline', 'history', 'focus'],
    viewBox: '0 0 100 100',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFill: '#EFE6D5',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    primitives: [
      { type: 'line', x1: 26, y1: 14, x2: 74, y2: 14, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'line', x1: 26, y1: 86, x2: 74, y2: 86, stroke: 'stroke', strokeWidth: 2.5, strokeLinecap: 'round' },
      { type: 'path', d: 'M30 16 V32 L50 50 L30 68 V84 H70 V68 L50 50 L70 32 V16 Z', fill: 'fill', stroke: 'stroke', strokeWidth: 2.25, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'icon-bookmark-outline',
    name: 'Minimal Bookmark',
    category: 'icons',
    keywords: ['bookmark', 'save', 'reading', 'literature', 'minimal'],
    viewBox: '0 0 80 100',
    defaultWidth: 100,
    defaultHeight: 125,
    defaultFill: '#F5F2EB',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 2.25,
    primitives: [
      { type: 'polygon', points: '18,12 62,12 62,88 40,70 18,88', fill: 'fill', stroke: 'stroke', strokeWidth: 2.25, strokeLinejoin: 'round' },
    ],
  },
  {
    id: 'frame-tablet',
    name: 'Tablet Mockup',
    category: 'frames',
    keywords: ['tablet', 'ipad', 'device', 'mockup', 'ui'],
    viewBox: '0 0 140 180',
    defaultWidth: 280,
    defaultHeight: 360,
    defaultFill: '#FAF9F6',
    defaultStroke: '#1E1E1E',
    defaultStrokeWidth: 3,
    defaultAccent: '#E5E7EB',
    primitives: [
      { type: 'rect', x: 6, y: 6, width: 128, height: 168, rx: 14, fill: 'fill', stroke: 'stroke', strokeWidth: 3 },
      { type: 'rect', x: 14, y: 18, width: 112, height: 140, rx: 4, fill: 'accent', stroke: 'stroke', strokeWidth: 1 },
      { type: 'circle', cx: 70, cy: 12, r: 2, fill: 'stroke', stroke: 'none' },
    ],
  },
  {
    id: 'frame-bento-3col',
    name: 'Hairline 3-Col Bento Frame',
    category: 'frames',
    keywords: ['bento', 'grid', 'columns', 'hairline', 'table', 'card'],
    viewBox: '0 0 180 90',
    defaultWidth: 680,
    defaultHeight: 320,
    defaultFill: 'transparent',
    defaultStroke: '#8C8477',
    defaultStrokeWidth: 1.25,
    primitives: [
      { type: 'rect', x: 4, y: 4, width: 172, height: 82, rx: 10, fill: 'fill', stroke: 'stroke', strokeWidth: 1.25 },
      { type: 'line', x1: 61, y1: 4, x2: 61, y2: 86, stroke: 'stroke', strokeWidth: 1 },
      { type: 'line', x1: 119, y1: 4, x2: 119, y2: 86, stroke: 'stroke', strokeWidth: 1 },
    ],
  },
];

export const CANVA_GRAPHIC_PRESET_MAP = new Map<string, CanvaGraphicPreset>(
  CANVA_GRAPHIC_PRESETS.map((p) => [p.id, p]),
);

function makeShape(
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  groupId: string,
  opts: Partial<SlideShapeElement>,
): SlideShapeElement {
  return {
    id: createId(),
    kind: 'shape',
    shape: 'rounded-rect',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    zIndex,
    groupId,
    fillColor: '#FFFFFF',
    strokeColor: '#CBD5E1',
    strokeWidth: 2,
    cornerRadius: 16,
    ...opts,
  };
}

function makeText(
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  groupId: string,
  text: string,
  opts: Partial<SlideTextElement> = {},
): SlideTextElement {
  return {
    id: createId(),
    kind: 'text',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    zIndex,
    groupId,
    text,
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    fontSize: 22,
    bold: false,
    italic: false,
    color: '#072D59',
    align: 'left',
    lineHeight: 1.35,
    padding: 8,
    ...opts,
  };
}

/**
 * 12 multi-element Canva templates (grouped editable stickers, cards, callouts, badges).
 */
export const CANVA_COMPOUND_PRESETS: CanvaCompoundPreset[] = [
  {
    id: 'sticky-note',
    name: 'Sticky Note',
    description: 'Editable yellow post-it + top tape',
    badgeText: 'NOTE',
    keywords: ['sticky', 'note', 'postit', 'reminder', 'callout'],
    accentColor: '#FEF08A',
    build: (cx, cy, z, g) => [
      makeShape(cx - 160, cy - 150, 320, 300, z, g, {
        fillColor: '#FEF08A',
        strokeColor: '#EAB308',
        strokeWidth: 2,
        cornerRadius: 12,
        shadow: true,
      }),
      makeShape(cx - 56, cy - 168, 112, 32, z + 1, g, {
        shape: 'rect',
        fillColor: '#FDE68A',
        strokeColor: '#D97706',
        strokeWidth: 1,
        cornerRadius: 4,
      }),
      makeText(cx - 138, cy - 110, 276, 220, z + 2, g, 'Key Idea\n• Double-click to edit sticky note', {
        fontSize: 24,
        bold: true,
        color: '#713F12',
      }),
    ],
  },
  {
    id: 'kpi-card',
    name: 'KPI Stat Card',
    description: 'Metric number + caption card',
    badgeText: '94%',
    keywords: ['kpi', 'stat', 'metric', 'number', 'dashboard', 'card'],
    accentColor: '#DBF2FC',
    build: (cx, cy, z, g) => [
      makeShape(cx - 170, cy - 105, 340, 210, z, g, {
        fillColor: '#FFFFFF',
        strokeColor: '#072D59',
        strokeWidth: 2,
        cornerRadius: 20,
        shadow: true,
      }),
      makeText(cx - 145, cy - 82, 290, 95, z + 1, g, '94%', {
        fontSize: 64,
        bold: true,
        color: '#FD6E88',
      }),
      makeText(cx - 145, cy + 18, 290, 68, z + 2, g, 'Weekly retention across active learners', {
        fontSize: 20,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'step-pill-badge',
    name: 'Numbered Step',
    description: 'Circle 01 badge + title block',
    badgeText: '01',
    keywords: ['step', 'number', 'process', 'timeline', 'roadmap'],
    accentColor: '#FD6E88',
    build: (cx, cy, z, g) => [
      makeShape(cx - 210, cy - 60, 420, 120, z, g, {
        fillColor: '#F8FBFE',
        strokeColor: '#CBD5E1',
        strokeWidth: 2,
        cornerRadius: 24,
      }),
      makeShape(cx - 190, cy - 38, 76, 76, z + 1, g, {
        shape: 'circle',
        fillColor: '#FD6E88',
        strokeColor: '#072D59',
        strokeWidth: 2,
      }),
      makeText(cx - 190, cy - 26, 76, 52, z + 2, g, '01', {
        fontSize: 28,
        bold: true,
        color: '#FFFFFF',
        align: 'center',
      }),
      makeText(cx - 100, cy - 42, 290, 88, z + 3, g, 'Step Title\nDescribe this milestone concisely.', {
        fontSize: 21,
        bold: true,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'pro-tip-callout',
    name: 'Pro Tip Callout',
    description: 'Accent bar + tip banner card',
    badgeText: 'TIP',
    keywords: ['tip', 'callout', 'info', 'alert', 'notice'],
    accentColor: '#E0F2FE',
    build: (cx, cy, z, g) => [
      makeShape(cx - 230, cy - 80, 460, 160, z, g, {
        fillColor: '#F0F9FF',
        strokeColor: '#7DD3FC',
        strokeWidth: 2,
        cornerRadius: 16,
      }),
      makeShape(cx - 230, cy - 80, 16, 160, z + 1, g, {
        shape: 'rect',
        fillColor: '#0284C7',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 6,
      }),
      makeText(cx - 198, cy - 64, 410, 42, z + 2, g, 'PRO TIP', {
        fontSize: 18,
        bold: true,
        color: '#0369A1',
      }),
      makeText(cx - 198, cy - 26, 410, 90, z + 3, g, 'Press Ctrl+G to group Canva elements cleanly before saving.', {
        fontSize: 22,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'highlight-pill',
    name: 'Highlight Pill Tag',
    description: 'Crimson spotlight pill label',
    badgeText: 'NEW',
    keywords: ['pill', 'new', 'tag', 'badge', 'label'],
    accentColor: '#FD6E88',
    build: (cx, cy, z, g) => [
      makeShape(cx - 110, cy - 32, 220, 64, z, g, {
        shape: 'pill',
        fillColor: '#FD6E88',
        strokeColor: '#072D59',
        strokeWidth: 2,
      }),
      makeText(cx - 98, cy - 22, 196, 44, z + 1, g, 'NEW FEATURE', {
        fontSize: 22,
        bold: true,
        color: '#FFFFFF',
        align: 'center',
      }),
    ],
  },
  {
    id: 'vs-comparison',
    name: 'VS Comparison',
    description: 'Divider lines + VS circle badge',
    badgeText: 'VS',
    keywords: ['vs', 'compare', 'versus', 'contrast', 'battle'],
    accentColor: '#072D59',
    build: (cx, cy, z, g) => [
      makeShape(cx - 200, cy - 4, 155, 8, z, g, {
        shape: 'divider',
        fillColor: '#072D59',
        strokeColor: '#072D59',
        strokeWidth: 4,
      }),
      makeShape(cx + 45, cy - 4, 155, 8, z + 1, g, {
        shape: 'divider',
        fillColor: '#072D59',
        strokeColor: '#072D59',
        strokeWidth: 4,
      }),
      makeShape(cx - 42, cy - 42, 84, 84, z + 2, g, {
        shape: 'circle',
        fillColor: '#072D59',
        strokeColor: '#FD6E88',
        strokeWidth: 4,
      }),
      makeText(cx - 38, cy - 25, 76, 50, z + 3, g, 'VS', {
        fontSize: 28,
        bold: true,
        color: '#FFFFFF',
        align: 'center',
      }),
    ],
  },
  {
    id: 'rating-stars',
    name: '5-Star Rating',
    description: 'Five golden stars + score text',
    badgeText: '★★★★★',
    keywords: ['rating', 'stars', 'review', 'feedback', '5'],
    accentColor: '#FACC15',
    build: (cx, cy, z, g) => [
      ...[0, 1, 2, 3, 4].map((idx) =>
        makeShape(cx - 155 + idx * 62, cy - 48, 52, 52, z + idx, g, {
          shape: 'star',
          fillColor: '#FACC15',
          strokeColor: '#CA8A04',
          strokeWidth: 2,
        }),
      ),
      makeText(cx - 140, cy + 12, 280, 44, z + 5, g, '5.0 / 5.0 Student Rating', {
        fontSize: 22,
        bold: true,
        color: '#072D59',
        align: 'center',
      }),
    ],
  },
  {
    id: 'progress-bar',
    name: 'Progress Bar 75%',
    description: 'Track + filled progress + % label',
    badgeText: '75%',
    keywords: ['progress', 'bar', 'loading', 'completion', 'meter'],
    accentColor: '#10B981',
    build: (cx, cy, z, g) => [
      makeShape(cx - 210, cy - 20, 420, 36, z, g, {
        shape: 'pill',
        fillColor: '#E2E8F0',
        strokeColor: '#CBD5E1',
        strokeWidth: 1,
      }),
      makeShape(cx - 210, cy - 20, 315, 36, z + 1, g, {
        shape: 'pill',
        fillColor: '#10B981',
        strokeColor: 'transparent',
        strokeWidth: 0,
      }),
      makeText(cx - 210, cy - 58, 420, 36, z + 2, g, 'Goal Completion — 75%', {
        fontSize: 20,
        bold: true,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'feature-card',
    name: 'Feature Card',
    description: 'Icon circle + heading + body',
    badgeText: 'CARD',
    keywords: ['feature', 'card', 'grid', 'product', 'overview'],
    accentColor: '#EDE9FE',
    build: (cx, cy, z, g) => [
      makeShape(cx - 165, cy - 140, 330, 280, z, g, {
        fillColor: '#FFFFFF',
        strokeColor: '#CBD5E1',
        strokeWidth: 2,
        cornerRadius: 20,
        shadow: true,
      }),
      makeShape(cx - 135, cy - 114, 62, 62, z + 1, g, {
        shape: 'circle',
        fillColor: '#EDE9FE',
        strokeColor: '#7C3AED',
        strokeWidth: 2,
      }),
      makeText(cx - 135, cy - 40, 270, 155, z + 2, g, 'Feature Title\nClear benefit statement that fits cleanly on two lines.', {
        fontSize: 22,
        bold: true,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'checklist-card',
    name: 'Checklist Card',
    description: 'Action items card ready to edit',
    badgeText: 'LIST',
    keywords: ['checklist', 'todo', 'tasks', 'agenda', 'items'],
    accentColor: '#ECFDF5',
    build: (cx, cy, z, g) => [
      makeShape(cx - 180, cy - 135, 360, 270, z, g, {
        fillColor: '#FFFFFF',
        strokeColor: '#10B981',
        strokeWidth: 2,
        cornerRadius: 18,
        shadow: true,
      }),
      makeText(cx - 156, cy - 115, 312, 46, z + 1, g, 'ACTION CHECKLIST', {
        fontSize: 18,
        bold: true,
        color: '#047857',
      }),
      makeText(cx - 156, cy - 62, 312, 175, z + 2, g, '✓ Finalize slide outline\n✓ Add data charts & stickers\n✓ Practice presenter notes', {
        fontSize: 22,
        color: '#072D59',
      }),
    ],
  },
  {
    id: 'timeline-node',
    name: 'Timeline Milestone',
    description: 'Connector line + node + label',
    badgeText: 'Q1',
    keywords: ['timeline', 'milestone', 'roadmap', 'date', 'history'],
    accentColor: '#0F4C81',
    build: (cx, cy, z, g) => [
      makeShape(cx - 210, cy - 4, 420, 8, z, g, {
        shape: 'line',
        fillColor: '#072D59',
        strokeColor: '#072D59',
        strokeWidth: 4,
      }),
      makeShape(cx - 22, cy - 22, 44, 44, z + 1, g, {
        shape: 'circle',
        fillColor: '#FD6E88',
        strokeColor: '#FFFFFF',
        strokeWidth: 4,
      }),
      makeText(cx - 140, cy + 30, 280, 74, z + 2, g, 'Q1 2026\nLaunch Milestone', {
        fontSize: 22,
        bold: true,
        color: '#072D59',
        align: 'center',
      }),
    ],
  },
  {
    id: 'quote-callout-card',
    name: 'Quote Spotlight',
    description: 'Tinted quote card + attribution',
    badgeText: '“ ”',
    keywords: ['quote', 'citation', 'testimonial', 'pullquote', 'editorial'],
    accentColor: '#FFF1F3',
    build: (cx, cy, z, g) => [
      makeShape(cx - 240, cy - 110, 480, 220, z, g, {
        fillColor: '#FFF5F7',
        strokeColor: '#FDA4AF',
        strokeWidth: 2,
        cornerRadius: 20,
      }),
      makeText(cx - 214, cy - 88, 428, 130, z + 1, g, '“Simplicity is about subtracting the obvious and adding the meaningful.”', {
        fontSize: 26,
        italic: true,
        bold: true,
        color: '#072D59',
      }),
      makeText(cx - 214, cy + 48, 428, 42, z + 2, g, '— John Maeda', {
        fontSize: 18,
        bold: true,
        color: '#BE185D',
      }),
    ],
  },
  {
    id: 'editorial-bento-3col',
    name: '3-Col Hairline Bento',
    description: 'Minimalist 3-pillar card with hairlines',
    badgeText: '01|02|03',
    keywords: ['bento', 'editorial', 'pillars', 'columns', 'minimal'],
    accentColor: '#F5F2EB',
    build: (cx, cy, z, g) => [
      makeShape(cx - 330, cy - 120, 660, 240, z, g, {
        fillColor: '#FAF9F6',
        strokeColor: '#C8C3B8',
        strokeWidth: 1,
        cornerRadius: 18,
      }),
      makeShape(cx - 110, cy - 95, 2, 190, z + 1, g, {
        shape: 'rect',
        fillColor: '#C8C3B8',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
      makeShape(cx + 110, cy - 95, 2, 190, z + 2, g, {
        shape: 'rect',
        fillColor: '#C8C3B8',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
      makeText(cx - 306, cy - 95, 180, 190, z + 3, g, '01\nClarity\nClean spatial hierarchy with high breathing room.', {
        fontSize: 19,
        color: '#1E1E1E',
      }),
      makeText(cx - 86, cy - 95, 180, 190, z + 4, g, '02\nBalance\n60% canvas neutral + 30% ink + 10% warm accent.', {
        fontSize: 19,
        color: '#1E1E1E',
      }),
      makeText(cx + 134, cy - 95, 180, 190, z + 5, g, '03\nContrast\nHigh-tracking serif titles paired with crisp body copy.', {
        fontSize: 19,
        color: '#1E1E1E',
      }),
    ],
  },
  {
    id: 'bubble-kpi-duo',
    name: 'Overlapping KPI Circles',
    description: 'Translucent bubble metrics (150K + 10%)',
    badgeText: '150K',
    keywords: ['kpi', 'bubble', 'circles', 'market', 'metric', 'overlap'],
    accentColor: '#D9DDD0',
    build: (cx, cy, z, g) => [
      makeShape(cx - 190, cy - 110, 220, 220, z, g, {
        shape: 'circle',
        fillColor: '#E8ECE3',
        strokeColor: '#3D6B66',
        strokeWidth: 1,
      }),
      makeShape(cx + 10, cy - 85, 170, 170, z + 1, g, {
        shape: 'circle',
        fillColor: '#F5ECE9',
        strokeColor: '#C96442',
        strokeWidth: 1,
      }),
      makeText(cx - 170, cy - 42, 180, 96, z + 2, g, '150K\nACTIVE READERS', {
        fontSize: 32,
        bold: true,
        color: '#1E1E1E',
        align: 'center',
      }),
      makeText(cx + 25, cy - 34, 140, 82, z + 3, g, '+42%\nGROWTH', {
        fontSize: 28,
        bold: true,
        color: '#C96442',
        align: 'center',
      }),
    ],
  },
  {
    id: 'editorial-about-block',
    name: 'Editorial Magazine Block',
    description: 'Wide-tracked serif header + hairline',
    badgeText: 'ABOUT',
    keywords: ['editorial', 'about', 'serif', 'magazine', 'minimal'],
    accentColor: '#EFE6D5',
    build: (cx, cy, z, g) => [
      makeText(cx - 240, cy - 100, 480, 48, z, g, 'A B O U T   U S', {
        fontFamily: 'Georgia, serif',
        fontSize: 30,
        color: '#1E1E1E',
        letterSpacing: 0.16,
      }),
      makeShape(cx - 240, cy - 42, 90, 2, z + 1, g, {
        shape: 'rect',
        fillColor: '#B68B64',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
      makeText(cx - 240, cy - 22, 480, 128, z + 2, g, 'Crafted with deliberate whitespace, tactile warm neutrals, and structured Swiss alignment so every idea lands effortlessly.', {
        fontSize: 21,
        color: '#3A3A3A',
        lineHeight: 1.55,
      }),
    ],
  },
  {
    id: 'scrapbook-polaroid-collage',
    name: 'Scrapbook Polaroid Card',
    description: 'Rotated frame + caption + tape accent',
    badgeText: 'SNAP',
    keywords: ['scrapbook', 'polaroid', 'collage', 'tape', 'frame'],
    accentColor: '#EFE6D5',
    build: (cx, cy, z, g) => [
      makeShape(cx - 135, cy - 155, 270, 310, z, g, {
        fillColor: '#FAF9F6',
        strokeColor: '#C8C3B8',
        strokeWidth: 1.5,
        cornerRadius: 4,
        rotation: -3,
        shadow: true,
      }),
      makeShape(cx - 110, cy - 130, 220, 210, z + 1, g, {
        fillColor: '#E5E2DC',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 2,
        rotation: -3,
      }),
      makeShape(cx - 50, cy - 170, 100, 28, z + 2, g, {
        shape: 'rect',
        fillColor: '#DFD2B5',
        strokeColor: '#B8A782',
        strokeWidth: 1,
        cornerRadius: 2,
        rotation: 6,
      }),
      makeText(cx - 110, cy + 92, 220, 42, z + 3, g, 'FIELD NOTES · 04', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 15,
        bold: true,
        color: '#3A3A3A',
        align: 'center',
        rotation: -3,
        letterSpacing: 0.14,
      }),
    ],
  },
  {
    id: 'brutalist-offset-box',
    name: 'Swiss Offset Feature',
    description: 'Crisp black border + offset shadow',
    badgeText: 'SWISS',
    keywords: ['brutalist', 'swiss', 'offset', 'retro', 'bold'],
    accentColor: '#E03A2F',
    build: (cx, cy, z, g) => [
      makeShape(cx - 190, cy - 90, 380, 180, z, g, {
        fillColor: '#E03A2F',
        strokeColor: '#111111',
        strokeWidth: 2,
        cornerRadius: 6,
      }),
      makeShape(cx - 200, cy - 100, 380, 180, z + 1, g, {
        fillColor: '#FAF9F6',
        strokeColor: '#111111',
        strokeWidth: 2,
        cornerRadius: 6,
      }),
      makeText(cx - 180, cy - 80, 340, 140, z + 2, g, 'BOLD STATEMENT\nPair high-contrast framing with short, punchy editorial copy.', {
        fontSize: 22,
        bold: true,
        color: '#111111',
      }),
    ],
  },
  {
    id: 'corner-metadata-header',
    name: 'Corner Vol. Metadata',
    description: 'Micro tracked deck header strip',
    badgeText: 'VOL.02',
    keywords: ['header', 'metadata', 'volume', 'editorial', 'folio'],
    accentColor: '#F5F2EB',
    build: (cx, cy, z, g) => [
      makeText(cx - 260, cy - 28, 250, 36, z, g, 'FOLIO STUDIO · DECK 02', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 14,
        bold: true,
        color: '#3A3A3A',
        letterSpacing: 0.18,
      }),
      makeText(cx + 10, cy - 28, 250, 36, z + 1, g, 'AUTUMN EDITION · 2026', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 14,
        color: '#6E6E6A',
        align: 'right',
        letterSpacing: 0.18,
      }),
      makeShape(cx - 260, cy + 12, 520, 1, z + 2, g, {
        shape: 'rect',
        fillColor: '#C8C3B8',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
    ],
  },
  {
    id: 'pill-tag-trio',
    name: 'Capsule Tag Strip',
    description: '3 hairline rounded category tags',
    badgeText: 'TAGS',
    keywords: ['tags', 'pills', 'agenda', 'chips', 'minimal'],
    accentColor: '#FAF9F6',
    build: (cx, cy, z, g) => [
      makeShape(cx - 245, cy - 22, 150, 44, z, g, {
        shape: 'pill',
        fillColor: '#FAF9F6',
        strokeColor: '#1E1E1E',
        strokeWidth: 1.5,
      }),
      makeText(cx - 245, cy - 13, 150, 28, z + 1, g, 'RESEARCH', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 14,
        bold: true,
        color: '#1E1E1E',
        align: 'center',
        letterSpacing: 0.14,
      }),
      makeShape(cx - 75, cy - 22, 150, 44, z + 2, g, {
        shape: 'pill',
        fillColor: '#1E1E1E',
        strokeColor: '#1E1E1E',
        strokeWidth: 1.5,
      }),
      makeText(cx - 75, cy - 13, 150, 28, z + 3, g, 'STRATEGY', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 14,
        bold: true,
        color: '#FAF9F6',
        align: 'center',
        letterSpacing: 0.14,
      }),
      makeShape(cx + 95, cy - 22, 150, 44, z + 4, g, {
        shape: 'pill',
        fillColor: '#FAF9F6',
        strokeColor: '#1E1E1E',
        strokeWidth: 1.5,
      }),
      makeText(cx + 95, cy - 13, 150, 28, z + 5, g, 'DESIGN', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 14,
        bold: true,
        color: '#1E1E1E',
        align: 'center',
        letterSpacing: 0.14,
      }),
    ],
  },
  {
    id: 'dual-stat-bar',
    name: 'Split Stat Highlight',
    description: 'High-contrast numeral + hairline note',
    badgeText: '3.4×',
    keywords: ['stat', 'metric', 'contrast', 'minimal', 'kpi'],
    accentColor: '#D95838',
    build: (cx, cy, z, g) => [
      makeText(cx - 210, cy - 60, 170, 96, z, g, '3.4×', {
        fontSize: 64,
        bold: true,
        color: '#D95838',
        letterSpacing: -0.03,
      }),
      makeShape(cx - 30, cy - 45, 1, 86, z + 1, g, {
        shape: 'rect',
        fillColor: '#C8C3B8',
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
      makeText(cx - 10, cy - 48, 220, 90, z + 2, g, 'FASTER RECALL\nMeasured across visual study decks compared to dense slides.', {
        fontSize: 18,
        color: '#1E1E1E',
        lineHeight: 1.45,
      }),
    ],
  },
];

export const CANVA_COMPOUND_PRESET_MAP = new Map<string, CanvaCompoundPreset>(
  CANVA_COMPOUND_PRESETS.map((p) => [p.id, p]),
);

export function resolvePrimitiveColor(
  token: CanvaColorToken | undefined,
  colors: { fillColor: string; strokeColor: string; accentColor?: string },
  gradScopeId?: string,
): string {
  if (!token || token === 'none') return 'none';
  if (token.startsWith('grad:')) {
    const gradId = token.slice(5);
    return gradScopeId ? `url(#${gradScopeId}-${gradId})` : colors.fillColor || '#DBF2FC';
  }
  if (token === 'fill') return colors.fillColor || 'transparent';
  if (token === 'stroke') return colors.strokeColor || 'transparent';
  if (token === 'accent') return colors.accentColor || colors.strokeColor || '#FD6E88';
  return token;
}

export function createSlideGraphicElement(
  preset: CanvaGraphicPreset,
  slideW: number,
  slideH: number,
  zIndex: number,
): SlideGraphicElement {
  const width = Math.min(slideW - 80, preset.defaultWidth);
  const height = Math.min(slideH - 80, preset.defaultHeight);
  return {
    id: createId(),
    kind: 'graphic',
    presetId: preset.id,
    label: preset.name,
    viewBox: preset.viewBox,
    x: Math.round((slideW - width) / 2),
    y: Math.round((slideH - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    zIndex,
    fillColor: preset.defaultFill,
    strokeColor: preset.defaultStroke,
    strokeWidth: preset.defaultStrokeWidth,
    accentColor: preset.defaultAccent,
  };
}

export function createCompoundCanvaElements(
  preset: CanvaCompoundPreset,
  slideW: number,
  slideH: number,
  startZ: number,
): SlideElement[] {
  const groupId = createId();
  const cx = Math.round(slideW / 2);
  const cy = Math.round(slideH / 2);
  return preset.build(cx, cy, startZ, groupId);
}

function escapeAttr(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderPrimitiveSvgString(
  p: CanvaSvgPrimitive,
  colors: { fillColor: string; strokeColor: string; accentColor?: string; strokeWidth: number },
  presetDefaultStrokeWidth: number,
  gradScopeId?: string,
): string {
  const fill = 'fill' in p ? resolvePrimitiveColor(p.fill, colors, gradScopeId) : 'none';
  const stroke = resolvePrimitiveColor(p.stroke, colors, gradScopeId);
  const swScale =
    presetDefaultStrokeWidth > 0 && colors.strokeWidth >= 0
      ? colors.strokeWidth / presetDefaultStrokeWidth
      : 1;
  const sw =
    p.strokeWidth !== undefined
      ? Math.max(0, Number((p.strokeWidth * swScale).toFixed(2)))
      : colors.strokeWidth;
  const common = [
    p.opacity !== undefined ? `opacity="${p.opacity}"` : '',
    stroke !== 'none' && stroke !== 'transparent' ? `stroke="${escapeAttr(stroke)}" stroke-width="${sw}"` : 'stroke="none"',
  ]
    .filter(Boolean)
    .join(' ');

  if (p.type === 'path') {
    const extra = [
      p.strokeLinecap ? `stroke-linecap="${p.strokeLinecap}"` : '',
      p.strokeLinejoin ? `stroke-linejoin="${p.strokeLinejoin}"` : '',
      p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : '',
      p.fillRule ? `fill-rule="${p.fillRule}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<path d="${escapeAttr(p.d)}" fill="${escapeAttr(fill)}" ${common} ${extra}/>`;
  }
  if (p.type === 'circle') {
    const extra = p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : '';
    return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${escapeAttr(fill)}" ${common} ${extra}/>`;
  }
  if (p.type === 'ellipse') {
    return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" fill="${escapeAttr(fill)}" ${common}/>`;
  }
  if (p.type === 'rect') {
    const extra = [
      p.rx !== undefined ? `rx="${p.rx}"` : '',
      p.ry !== undefined ? `ry="${p.ry}"` : '',
      p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" fill="${escapeAttr(fill)}" ${common} ${extra}/>`;
  }
  if (p.type === 'polygon') {
    const extra = p.strokeLinejoin ? `stroke-linejoin="${p.strokeLinejoin}"` : '';
    return `<polygon points="${escapeAttr(p.points)}" fill="${escapeAttr(fill)}" ${common} ${extra}/>`;
  }
  if (p.type === 'polyline') {
    const extra = [
      p.strokeLinecap ? `stroke-linecap="${p.strokeLinecap}"` : '',
      p.strokeLinejoin ? `stroke-linejoin="${p.strokeLinejoin}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return `<polyline points="${escapeAttr(p.points)}" fill="${escapeAttr(fill)}" ${common} ${extra}/>`;
  }
  const extra = [
    p.strokeLinecap ? `stroke-linecap="${p.strokeLinecap}"` : '',
    p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" ${common} ${extra}/>`;
}

function renderDefsSvgString(
  gradients: CanvaSvgGradient[] | undefined,
  colors: { fillColor: string; strokeColor: string; accentColor?: string },
  gradScopeId: string,
): string {
  if (!gradients || gradients.length === 0) return '';
  const body = gradients
    .map((g) => {
      const id = `${gradScopeId}-${g.id}`;
      const stops = g.stops
        .map(
          (st) =>
            `<stop offset="${escapeAttr(st.offset)}" stop-color="${escapeAttr(
              resolvePrimitiveColor(st.color, colors),
            )}"${st.opacity !== undefined ? ` stop-opacity="${st.opacity}"` : ''}/>`,
        )
        .join('');
      if (g.type === 'radial') {
        return `<radialGradient id="${escapeAttr(id)}" cx="${escapeAttr(g.cx ?? '50%')}" cy="${escapeAttr(
          g.cy ?? '50%',
        )}" r="${escapeAttr(g.r ?? '50%')}">${stops}</radialGradient>`;
      }
      return `<linearGradient id="${escapeAttr(id)}" x1="${escapeAttr(g.x1 ?? '0%')}" y1="${escapeAttr(
        g.y1 ?? '0%',
      )}" x2="${escapeAttr(g.x2 ?? '100%')}" y2="${escapeAttr(g.y2 ?? '100%')}">${stops}</linearGradient>`;
    })
    .join('');
  return `<defs>${body}</defs>`;
}

/**
 * Serializes a SlideGraphicElement to a standalone SVG document string for PDF/PNG canvas export.
 */
export function buildGraphicSvgMarkup(el: SlideGraphicElement): string {
  const preset = CANVA_GRAPHIC_PRESET_MAP.get(el.presetId);
  if (!preset) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="12" fill="${escapeAttr(el.fillColor)}" stroke="${escapeAttr(el.strokeColor)}" stroke-width="${el.strokeWidth}"/></svg>`;
  }
  const scopeId = `svg-${el.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'item'}`;
  const defs = renderDefsSvgString(preset.gradients, el, scopeId);
  const inner = preset.primitives
    .map((p) => renderPrimitiveSvgString(p, el, preset.defaultStrokeWidth, scopeId))
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeAttr(el.viewBox || preset.viewBox)}" width="${Math.max(1, Math.round(el.width))}" height="${Math.max(1, Math.round(el.height))}" preserveAspectRatio="none">${defs}${inner}</svg>`;
}

export function buildGraphicSvgDataUrl(el: SlideGraphicElement): string {
  const svg = buildGraphicSvgMarkup(el);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function searchCanvaCatalog(
  query: string,
  category: 'all' | CanvaElementCategory = 'all',
): {
  graphics: CanvaGraphicPreset[];
  compounds: CanvaCompoundPreset[];
} {
  const clean = query.trim().toLowerCase();
  const matchesQuery = (name: string, keywords: string[], cat: string) => {
    if (!clean) return true;
    return (
      name.toLowerCase().includes(clean) ||
      cat.toLowerCase().includes(clean) ||
      keywords.some((k) => k.toLowerCase().includes(clean))
    );
  };

  const graphics = CANVA_GRAPHIC_PRESETS.filter((p) => {
    if (category !== 'all' && p.category !== category) return false;
    return matchesQuery(p.name, p.keywords, p.category);
  });

  const compounds = CANVA_COMPOUND_PRESETS.filter((p) => {
    if (category !== 'all' && category !== 'templates') return false;
    return matchesQuery(p.name, [...p.keywords, p.description], 'templates');
  });

  return { graphics, compounds };
}
