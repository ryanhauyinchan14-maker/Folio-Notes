import type {
  SlideBackground,
  SlideChartElement,
  SlideData,
  SlideElement,
  SlideGraphicElement,
  SlideShapeElement,
  SlideTableElement,
  SlideTextElement,
} from '../types/notes';
import { createId } from '../utils/id';
import {
  CANVA_GRAPHIC_PRESET_MAP,
  createSlideGraphicElement,
} from './canvaElementsCatalog';

export type PresentationTemplateCategory =
  | 'popular'
  | 'pitch'
  | 'aesthetic'
  | 'education'
  | 'business'
  | 'creative'
  | 'data'
  | 'dark';

export type PresentationArchetype = 'editorial' | 'aurora' | 'scrapbook' | 'swiss';

export interface PresentationThemePalette {
  id: string;
  name: string;
  bg: SlideBackground;
  surface: string;
  surfaceAlt: string;
  ink: string;
  mutedInk: string;
  accent: string;
  accentText: string;
  hairline: string;
  displayFont: string;
  bodyFont: string;
  displayTracking: number;
  uppercaseHeadings: boolean;
  cornerRadius: number;
  cardBorderWidth: number;
  archetype: PresentationArchetype;
  isDark?: boolean;
}

export interface PresentationTemplateSlideSpec {
  id: string;
  name: string;
  build: (slideW: number, slideH: number) => SlideData;
}

export interface PresentationTemplateDeck {
  id: string;
  name: string;
  tagline: string;
  category: PresentationTemplateCategory;
  tags: string[];
  popularityRank: number;
  palette: PresentationThemePalette;
  slides: PresentationTemplateSlideSpec[];
}

export interface PresentationDeckTopicCopy {
  deckCode: string;
  coverTitle: string;
  coverSub: string;
  aboutHeading: string;
  aboutBody: string;
  pillars: [
    { num: string; title: string; body: string },
    { num: string; title: string; body: string },
    { num: string; title: string; body: string },
  ];
  kpiPrimary: { value: string; label: string };
  kpiSecondary: { value: string; label: string };
  chartTitle: string;
  chartData: Array<{ label: string; value: number }>;
  tableRows: string[][];
  compareLeftTitle: string;
  compareLeftItems: string;
  compareRightTitle: string;
  compareRightItems: string;
  quote: string;
  quoteAuthor: string;
  closingNote: string;
}

interface ScaleCtx {
  w: number;
  h: number;
  sx: (px: number) => number;
  sy: (px: number) => number;
}

function makeScale(w: number, h: number): ScaleCtx {
  return {
    w,
    h,
    sx: (px: number) => Math.round((px / 1920) * w),
    sy: (px: number) => Math.round((px / 1080) * h),
  };
}

function makeTextEl(
  s: ScaleCtx,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  text: string,
  opts: Partial<SlideTextElement> = {},
): SlideTextElement {
  const fontScale = Math.min(s.w / 1920, s.h / 1080);
  return {
    id: createId(),
    kind: 'text',
    x: s.sx(x),
    y: s.sy(y),
    width: Math.max(24, s.sx(width)),
    height: Math.max(20, s.sy(height)),
    rotation: 0,
    opacity: 1,
    zIndex,
    text,
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    fontSize: Math.max(11, Math.round((opts.fontSize ?? 24) * fontScale)),
    bold: false,
    italic: false,
    color: '#1E1E1E',
    align: 'left',
    lineHeight: 1.4,
    padding: Math.max(2, Math.round(6 * fontScale)),
    ...opts,
    ...(opts.fontSize ? { fontSize: Math.max(11, Math.round(opts.fontSize * fontScale)) } : {}),
  };
}

function makeShapeEl(
  s: ScaleCtx,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  opts: Partial<SlideShapeElement> = {},
): SlideShapeElement {
  return {
    id: createId(),
    kind: 'shape',
    shape: 'rounded-rect',
    x: s.sx(x),
    y: s.sy(y),
    width: Math.max(1, s.sx(width)),
    height: Math.max(1, s.sy(height)),
    rotation: 0,
    opacity: 1,
    zIndex,
    fillColor: '#FAF9F6',
    strokeColor: '#C8C3B8',
    strokeWidth: 1,
    cornerRadius: 16,
    ...opts,
  };
}

function makeGraphicEl(
  s: ScaleCtx,
  presetId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  overrides: Partial<SlideGraphicElement> = {},
): SlideGraphicElement | null {
  const preset = CANVA_GRAPHIC_PRESET_MAP.get(presetId);
  if (!preset) return null;
  const base = createSlideGraphicElement(preset, s.w, s.h, zIndex);
  return {
    ...base,
    x: s.sx(x),
    y: s.sy(y),
    width: Math.max(16, s.sx(width)),
    height: Math.max(16, s.sy(height)),
    ...overrides,
  };
}

function makeHairline(
  s: ScaleCtx,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  color: string,
): SlideShapeElement {
  return makeShapeEl(s, x, y, width, height, zIndex, {
    shape: 'rect',
    fillColor: color,
    strokeColor: 'transparent',
    strokeWidth: 0,
    cornerRadius: 0,
  });
}

function makeHeaderChrome(
  s: ScaleCtx,
  palette: PresentationThemePalette,
  sectionLabel: string,
  pageStr: string,
  zStart = 1,
): SlideElement[] {
  return [
    makeTextEl(s, 140, 56, 700, 34, zStart, sectionLabel, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 15,
      bold: true,
      color: palette.mutedInk,
      letterSpacing: 0.2,
      uppercase: true,
    }),
    makeTextEl(s, 1520, 56, 260, 34, zStart + 1, pageStr, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 15,
      color: palette.mutedInk,
      align: 'right',
      letterSpacing: 0.2,
    }),
    makeHairline(s, 140, 102, 1640, 2, zStart + 2, palette.hairline),
  ];
}

function buildCoverSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [];

  // Shared corner metadata
  elements.push(
    makeTextEl(s, 140, 72, 680, 36, 5, copy.deckCode, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 15,
      bold: true,
      color: palette.mutedInk,
      letterSpacing: 0.22,
      uppercase: true,
    }),
    makeTextEl(s, 1420, 72, 360, 36, 6, 'FOLIO STUDIO · 2026', {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 15,
      color: palette.mutedInk,
      align: 'right',
      letterSpacing: 0.2,
    }),
  );

  if (palette.archetype === 'editorial') {
    const frame = makeGraphicEl(s, 'editorial-double-frame', 96, 46, 1728, 988, 1, {
      strokeColor: palette.hairline,
      strokeWidth: 1.25,
    });
    const botanical = makeGraphicEl(s, 'editorial-botanical-sprig', 1420, 440, 240, 350, 2, {
      fillColor: palette.surfaceAlt,
      strokeColor: palette.accent,
      strokeWidth: 1.5,
      opacity: 0.9,
    });
    const sparkle = makeGraphicEl(s, 'editorial-4pt-sparkle', 200, 220, 68, 68, 3, {
      fillColor: palette.accent,
    });
    if (frame) elements.push(frame);
    if (botanical) elements.push(botanical);
    if (sparkle) elements.push(sparkle);

    const arch = makeShapeEl(s, 180, 290, 480, 560, 2, {
      shape: 'rounded-rect',
      fillColor: palette.surface,
      strokeColor: palette.hairline,
      strokeWidth: 1,
      cornerRadius: 240,
    });
    elements.push(
      arch,
      makeTextEl(s, 740, 340, 960, 230, 7, copy.coverTitle, {
        fontFamily: palette.displayFont,
        fontSize: 82,
        bold: true,
        color: palette.ink,
        lineHeight: 1.12,
        letterSpacing: palette.displayTracking,
        uppercase: palette.uppercaseHeadings,
      }),
      makeHairline(s, 740, 600, 140, 2, 8, palette.accent),
      makeTextEl(s, 740, 634, 860, 150, 9, copy.coverSub, {
        fontFamily: palette.bodyFont,
        fontSize: 27,
        color: palette.mutedInk,
        lineHeight: 1.55,
      }),
    );
  } else if (palette.archetype === 'aurora') {
    const orb1 = makeGraphicEl(s, 'grad-aurora-peach', 1120, -40, 780, 780, 1, {
      fillColor: palette.accent,
      accentColor: palette.surfaceAlt,
      opacity: 0.78,
    });
    const orb2 = makeGraphicEl(s, 'grad-sky-violet', -120, 560, 620, 580, 1, {
      fillColor: palette.surfaceAlt,
      accentColor: palette.accent,
      opacity: 0.55,
    });
    const glowStar = makeGraphicEl(s, 'grad-4pt-glow', 1520, 210, 120, 120, 3, {
      fillColor: palette.accent,
      accentColor: palette.ink,
    });
    if (orb1) elements.push(orb1);
    if (orb2) elements.push(orb2);
    if (glowStar) elements.push(glowStar);

    elements.push(
      makeShapeEl(s, 140, 270, 250, 48, 6, {
        shape: 'pill',
        fillColor: palette.surface,
        strokeColor: palette.hairline,
        strokeWidth: 1,
      }),
      makeTextEl(s, 140, 276, 250, 38, 7, 'KEYNOTE DECK', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 15,
        bold: true,
        color: palette.accent,
        align: 'center',
        letterSpacing: 0.16,
      }),
      makeTextEl(s, 140, 345, 1180, 260, 8, copy.coverTitle, {
        fontFamily: palette.displayFont,
        fontSize: 92,
        bold: true,
        color: palette.ink,
        lineHeight: 1.08,
        letterSpacing: palette.displayTracking,
      }),
      makeTextEl(s, 140, 640, 960, 140, 9, copy.coverSub, {
        fontFamily: palette.bodyFont,
        fontSize: 28,
        color: palette.mutedInk,
        lineHeight: 1.5,
      }),
    );
  } else if (palette.archetype === 'scrapbook') {
    const torn = makeGraphicEl(s, 'scrap-torn-kraft', 0, 780, 1920, 220, 1, {
      fillColor: palette.surfaceAlt,
      strokeColor: palette.hairline,
      strokeWidth: 1.25,
    });
    const polaroid = makeGraphicEl(s, 'scrap-polaroid-taped', 1240, 200, 460, 560, 2, {
      fillColor: palette.surface,
      strokeColor: palette.hairline,
      accentColor: '#DFD2B5',
      rotation: 4,
    });
    const doodleArrow = makeGraphicEl(s, 'scrap-looped-arrow', 980, 560, 230, 170, 4, {
      strokeColor: palette.accent,
      strokeWidth: 3,
    });
    const underline = makeGraphicEl(s, 'scrap-double-swoosh', 140, 575, 520, 56, 4, {
      strokeColor: palette.accent,
    });
    if (torn) elements.push(torn);
    if (polaroid) elements.push(polaroid);
    if (doodleArrow) elements.push(doodleArrow);
    if (underline) elements.push(underline);

    elements.push(
      makeTextEl(s, 140, 290, 980, 270, 7, copy.coverTitle, {
        fontFamily: palette.displayFont,
        fontSize: 86,
        bold: true,
        color: palette.ink,
        lineHeight: 1.1,
        letterSpacing: palette.displayTracking,
      }),
      makeTextEl(s, 140, 650, 820, 130, 8, copy.coverSub, {
        fontFamily: palette.bodyFont,
        fontSize: 26,
        color: palette.mutedInk,
        lineHeight: 1.5,
      }),
    );
  } else {
    // Swiss / Bold brutalist / dark keynote
    const asterisk = makeGraphicEl(s, 'editorial-swiss-asterisk', 1580, 170, 140, 140, 2, {
      strokeColor: palette.accent,
      strokeWidth: 6,
    });
    const checker = makeGraphicEl(s, 'editorial-checker-strip', 140, 860, 320, 56, 2, {
      fillColor: palette.ink,
      strokeColor: palette.surface,
    });
    if (asterisk) elements.push(asterisk);
    if (checker) elements.push(checker);

    elements.push(
      makeHairline(s, 140, 160, 1640, 2, 3, palette.hairline),
      makeTextEl(s, 140, 260, 1340, 280, 7, copy.coverTitle, {
        fontFamily: palette.displayFont,
        fontSize: 96,
        bold: true,
        color: palette.ink,
        lineHeight: 1.04,
        letterSpacing: palette.displayTracking,
        uppercase: palette.uppercaseHeadings,
      }),
      makeShapeEl(s, 140, 580, 110, 8, 8, {
        shape: 'rect',
        fillColor: palette.accent,
        strokeColor: 'transparent',
        strokeWidth: 0,
        cornerRadius: 0,
      }),
      makeTextEl(s, 140, 630, 980, 150, 9, copy.coverSub, {
        fontFamily: palette.bodyFont,
        fontSize: 27,
        color: palette.mutedInk,
        lineHeight: 1.5,
      }),
    );
  }

  return {
    background: { ...palette.bg },
    speakerNotes: `${copy.coverTitle} — ${copy.coverSub}`,
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildAsymmetricAboutSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · OVERVIEW`, '02 / 07', 1),
    makeTextEl(s, 140, 190, 680, 180, 5, copy.aboutHeading, {
      fontFamily: palette.displayFont,
      fontSize: 60,
      bold: true,
      color: palette.ink,
      lineHeight: 1.12,
      letterSpacing: palette.displayTracking,
      uppercase: palette.uppercaseHeadings,
    }),
    makeTextEl(s, 140, 400, 640, 260, 6, copy.aboutBody, {
      fontFamily: palette.bodyFont,
      fontSize: 25,
      color: palette.mutedInk,
      lineHeight: 1.58,
    }),
    makeHairline(s, 860, 190, 2, 740, 7, palette.hairline),
  ];

  copy.pillars.forEach((pillar, idx) => {
    const rowY = 200 + idx * 245;
    elements.push(
      makeTextEl(s, 930, rowY, 100, 60, 8 + idx * 3, pillar.num, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 32,
        bold: true,
        color: palette.accent,
      }),
      makeTextEl(s, 1050, rowY, 720, 48, 9 + idx * 3, pillar.title, {
        fontFamily: palette.displayFont,
        fontSize: 30,
        bold: true,
        color: palette.ink,
      }),
      makeTextEl(s, 1050, rowY + 56, 720, 120, 10 + idx * 3, pillar.body, {
        fontFamily: palette.bodyFont,
        fontSize: 22,
        color: palette.mutedInk,
        lineHeight: 1.5,
      }),
    );
    if (idx < 2) {
      elements.push(makeHairline(s, 930, rowY + 205, 840, 1, 20 + idx, palette.hairline));
    }
  });

  const accentGraphic = makeGraphicEl(
    s,
    palette.archetype === 'scrapbook' ? 'scrap-star-doodle' : 'editorial-half-arcs',
    140,
    740,
    220,
    130,
    25,
    {
      strokeColor: palette.accent,
      strokeWidth: 1.75,
    },
  );
  if (accentGraphic) elements.push(accentGraphic);

  return {
    background: { ...palette.bg },
    speakerNotes: `Walk through the 3 core pillars: ${copy.pillars.map((p) => p.title).join(', ')}.`,
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildBentoThreeColSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · KEY PILLARS`, '03 / 07', 1),
    makeTextEl(s, 140, 155, 1180, 95, 5, 'Core Architecture', {
      fontFamily: palette.displayFont,
      fontSize: 56,
      bold: true,
      color: palette.ink,
      letterSpacing: palette.displayTracking,
      uppercase: palette.uppercaseHeadings,
    }),
  ];

  // Outer Bento frame when minimal/editorial, or individual breathing cards
  copy.pillars.forEach((p, idx) => {
    const colX = 140 + idx * 560;
    elements.push(
      makeShapeEl(s, colX, 300, 520, 620, 6 + idx * 4, {
        fillColor: idx === 1 && palette.archetype === 'swiss' ? palette.surfaceAlt : palette.surface,
        strokeColor: palette.hairline,
        strokeWidth: palette.cardBorderWidth,
        cornerRadius: palette.cornerRadius,
      }),
      makeTextEl(s, colX + 44, 345, 140, 64, 7 + idx * 4, p.num, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 40,
        bold: true,
        color: palette.accent,
      }),
      makeHairline(s, colX + 44, 435, 432, 1, 8 + idx * 4, palette.hairline),
      makeTextEl(s, colX + 44, 475, 432, 95, 9 + idx * 4, p.title, {
        fontFamily: palette.displayFont,
        fontSize: 32,
        bold: true,
        color: palette.ink,
      }),
      makeTextEl(s, colX + 44, 585, 432, 260, 10 + idx * 4, p.body, {
        fontFamily: palette.bodyFont,
        fontSize: 23,
        color: palette.mutedInk,
        lineHeight: 1.55,
      }),
    );
  });

  return {
    background: { ...palette.bg },
    speakerNotes: 'Compare the three structured columns.',
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildOverlappingKpiSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · TRACTION & METRICS`, '04 / 07', 1),
    makeTextEl(s, 140, 165, 920, 110, 5, 'Measurable Impact', {
      fontFamily: palette.displayFont,
      fontSize: 58,
      bold: true,
      color: palette.ink,
      letterSpacing: palette.displayTracking,
      uppercase: palette.uppercaseHeadings,
    }),
    // Overlapping translucent circles
    makeShapeEl(s, 180, 320, 560, 560, 6, {
      shape: 'circle',
      fillColor: palette.surface,
      strokeColor: palette.hairline,
      strokeWidth: 1.5,
      opacity: 0.92,
    }),
    makeShapeEl(s, 610, 390, 440, 440, 7, {
      shape: 'circle',
      fillColor: palette.surfaceAlt,
      strokeColor: palette.accent,
      strokeWidth: 1.5,
      opacity: 0.9,
    }),
    makeTextEl(s, 230, 500, 460, 150, 10, copy.kpiPrimary.value, {
      fontFamily: palette.displayFont,
      fontSize: 108,
      bold: true,
      color: palette.ink,
      align: 'center',
      letterSpacing: -0.03,
    }),
    makeTextEl(s, 250, 648, 420, 90, 11, copy.kpiPrimary.label, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 18,
      bold: true,
      color: palette.mutedInk,
      align: 'center',
      letterSpacing: 0.14,
      uppercase: true,
    }),
    makeTextEl(s, 650, 535, 360, 125, 12, copy.kpiSecondary.value, {
      fontFamily: palette.displayFont,
      fontSize: 82,
      bold: true,
      color: palette.accent,
      align: 'center',
      letterSpacing: -0.03,
    }),
    makeTextEl(s, 660, 652, 340, 80, 13, copy.kpiSecondary.label, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 17,
      bold: true,
      color: palette.ink,
      align: 'center',
      letterSpacing: 0.12,
      uppercase: true,
    }),
    // Right analytical narrative column
    makeShapeEl(s, 1170, 340, 610, 520, 14, {
      fillColor: palette.surface,
      strokeColor: palette.hairline,
      strokeWidth: palette.cardBorderWidth,
      cornerRadius: palette.cornerRadius,
    }),
    makeTextEl(s, 1220, 395, 510, 60, 15, 'WHY THESE NUMBERS MATTER', {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 16,
      bold: true,
      color: palette.accent,
      letterSpacing: 0.18,
    }),
    makeTextEl(s, 1220, 470, 510, 340, 16, `${copy.aboutBody}\n\n• Consistent execution across cycles\n• Clear focus on durable quality`, {
      fontFamily: palette.bodyFont,
      fontSize: 24,
      color: palette.ink,
      lineHeight: 1.55,
    }),
  ];

  return {
    background: { ...palette.bg },
    speakerNotes: `Highlight ${copy.kpiPrimary.value} (${copy.kpiPrimary.label}) and ${copy.kpiSecondary.value}.`,
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildDataChartOrTableSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const chartColors = [palette.accent, palette.ink, palette.mutedInk, palette.hairline];
  const chart: SlideChartElement = {
    id: createId(),
    kind: 'chart',
    chartKind: palette.archetype === 'aurora' ? 'line' : 'bar',
    x: s.sx(140),
    y: s.sy(310),
    width: s.sx(860),
    height: s.sy(600),
    rotation: 0,
    opacity: 1,
    zIndex: 10,
    title: copy.chartTitle,
    data: copy.chartData.map((d, i) => ({
      ...d,
      color: chartColors[i % chartColors.length],
    })),
    showValues: true,
    showLegend: false,
  };

  const table: SlideTableElement = {
    id: createId(),
    kind: 'table',
    x: s.sx(1060),
    y: s.sy(310),
    width: s.sx(720),
    height: s.sy(600),
    rotation: 0,
    opacity: 1,
    zIndex: 11,
    rows: copy.tableRows,
    headerRow: true,
    headerBgColor: palette.ink,
    headerTextColor: palette.bg.color || '#FFFFFF',
    cellBgColor: palette.surface,
    cellTextColor: palette.ink,
    borderColor: palette.hairline,
    fontSize: Math.max(12, Math.round(20 * Math.min(w / 1920, h / 1080))),
  };

  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · DATA BREAKDOWN`, '05 / 07', 1),
    makeTextEl(s, 140, 155, 1300, 95, 5, copy.chartTitle, {
      fontFamily: palette.displayFont,
      fontSize: 54,
      bold: true,
      color: palette.ink,
      letterSpacing: palette.displayTracking,
      uppercase: palette.uppercaseHeadings,
    }),
    chart,
    table,
  ];

  return {
    background: { ...palette.bg },
    speakerNotes: 'Both chart and data table are live and editable on click.',
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildComparisonSplitSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · COMPARISON`, '06 / 07', 1),
    makeTextEl(s, 140, 155, 1300, 95, 5, 'Strategic Contrast', {
      fontFamily: palette.displayFont,
      fontSize: 56,
      bold: true,
      color: palette.ink,
      letterSpacing: palette.displayTracking,
      uppercase: palette.uppercaseHeadings,
    }),
    makeShapeEl(s, 140, 300, 780, 620, 6, {
      fillColor: palette.surface,
      strokeColor: palette.hairline,
      strokeWidth: palette.cardBorderWidth,
      cornerRadius: palette.cornerRadius,
    }),
    makeShapeEl(s, 1000, 300, 780, 620, 7, {
      fillColor: palette.surfaceAlt,
      strokeColor: palette.accent,
      strokeWidth: palette.cardBorderWidth,
      cornerRadius: palette.cornerRadius,
    }),
    makeTextEl(s, 190, 350, 680, 56, 8, copy.compareLeftTitle, {
      fontFamily: palette.displayFont,
      fontSize: 34,
      bold: true,
      color: palette.mutedInk,
    }),
    makeHairline(s, 190, 425, 680, 1, 9, palette.hairline),
    makeTextEl(s, 190, 465, 680, 390, 10, copy.compareLeftItems, {
      fontFamily: palette.bodyFont,
      fontSize: 25,
      color: palette.ink,
      lineHeight: 1.65,
    }),
    makeTextEl(s, 1050, 350, 680, 56, 11, copy.compareRightTitle, {
      fontFamily: palette.displayFont,
      fontSize: 34,
      bold: true,
      color: palette.accent,
    }),
    makeHairline(s, 1050, 425, 680, 1, 12, palette.accent),
    makeTextEl(s, 1050, 465, 680, 390, 13, copy.compareRightItems, {
      fontFamily: palette.bodyFont,
      fontSize: 25,
      color: palette.ink,
      lineHeight: 1.65,
    }),
  ];

  return {
    background: { ...palette.bg },
    speakerNotes: `Compare ${copy.compareLeftTitle} vs ${copy.compareRightTitle}.`,
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function buildQuoteClosingSlide(
  w: number,
  h: number,
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): SlideData {
  const s = makeScale(w, h);
  const elements: SlideElement[] = [
    ...makeHeaderChrome(s, palette, `${copy.deckCode} · CLOSING`, '07 / 07', 1),
  ];

  const deco = makeGraphicEl(
    s,
    palette.archetype === 'scrapbook'
      ? 'scrap-heart-doodle'
      : palette.archetype === 'aurora'
        ? 'grad-emerald-orb'
        : 'editorial-tall-diamond',
    1440,
    580,
    240,
    300,
    2,
    {
      fillColor: palette.accent,
      strokeColor: palette.accent,
      accentColor: palette.surfaceAlt,
      opacity: 0.78,
    },
  );
  if (deco) elements.push(deco);

  elements.push(
    makeTextEl(s, 220, 290, 1380, 290, 6, `“${copy.quote}”`, {
      fontFamily: 'Georgia, serif',
      fontSize: 54,
      italic: true,
      bold: false,
      color: palette.ink,
      lineHeight: 1.32,
    }),
    makeHairline(s, 220, 630, 180, 2, 7, palette.accent),
    makeTextEl(s, 220, 665, 920, 56, 8, copy.quoteAuthor, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 20,
      bold: true,
      color: palette.accent,
      letterSpacing: 0.16,
      uppercase: true,
    }),
    makeTextEl(s, 220, 810, 1080, 64, 9, copy.closingNote, {
      fontFamily: palette.bodyFont,
      fontSize: 22,
      color: palette.mutedInk,
    }),
  );

  return {
    background: { ...palette.bg },
    speakerNotes: 'Pause cleanly on closing quote for questions.',
    transition: 'fade',
    elements,
    inkStrokes: [],
  };
}

function createDeckSlides(
  palette: PresentationThemePalette,
  copy: PresentationDeckTopicCopy,
): PresentationTemplateSlideSpec[] {
  return [
    { id: 'cover', name: 'Cover Hero', build: (w, h) => buildCoverSlide(w, h, palette, copy) },
    {
      id: 'about',
      name: '40/60 Overview',
      build: (w, h) => buildAsymmetricAboutSlide(w, h, palette, copy),
    },
    {
      id: 'bento',
      name: '3-Col Bento',
      build: (w, h) => buildBentoThreeColSlide(w, h, palette, copy),
    },
    {
      id: 'kpi',
      name: 'Bubble Metrics',
      build: (w, h) => buildOverlappingKpiSlide(w, h, palette, copy),
    },
    {
      id: 'data',
      name: 'Chart & Table',
      build: (w, h) => buildDataChartOrTableSlide(w, h, palette, copy),
    },
    {
      id: 'compare',
      name: 'Split Contrast',
      build: (w, h) => buildComparisonSplitSlide(w, h, palette, copy),
    },
    {
      id: 'closing',
      name: 'Editorial Quote',
      build: (w, h) => buildQuoteClosingSlide(w, h, palette, copy),
    },
  ];
}

const DEFAULT_COPY = (overrides: Partial<PresentationDeckTopicCopy>): PresentationDeckTopicCopy => ({
  deckCode: 'STUDIO DECK',
  coverTitle: 'Design With Deliberate Clarity',
  coverSub: 'Balanced typography, warm neutrals, and structured breathing room for standout ideas.',
  aboutHeading: 'Why Whitespace Converts Attention',
  aboutBody:
    'Great decks remove visual noise so your headline, key number, and story land within three seconds.',
  pillars: [
    { num: '01', title: '60% Canvas Space', body: 'Open alabaster, kraft, or obsidian ground lets core metrics stand out without clutter.' },
    { num: '02', title: '2-Font Contrast', body: 'Pair expressive serif or condensed display headers with clean, high-legibility body copy.' },
    { num: '03', title: '10% Accent Pop', body: 'Use one deliberate focal color exclusively on metrics, arrows, and callouts.' },
  ],
  kpiPrimary: { value: '150K', label: 'Monthly Reach' },
  kpiSecondary: { value: '+42%', label: 'Retention Lift' },
  chartTitle: 'Quarterly Momentum',
  chartData: [
    { label: 'Q1', value: 44 },
    { label: 'Q2', value: 62 },
    { label: 'Q3', value: 78 },
    { label: 'Q4', value: 96 },
  ],
  tableRows: [
    ['Stage', 'Target', 'Status'],
    ['Discovery', '94%', 'Complete'],
    ['Rollout', '100%', 'Active'],
  ],
  compareLeftTitle: 'Before Refinement',
  compareLeftItems: '• Crowded bullets competing equally\n• Harsh default primary colors\n• Zero visual rhythm across slides',
  compareRightTitle: 'Canva-Crafted Studio',
  compareRightItems: '• 45–60% calm negative space\n• Cohesive 3-tone neutral palette\n• Every shape & font stays editable',
  quote: 'Simplicity is subtracting the obvious and adding the meaningful.',
  quoteAuthor: 'John Maeda · Design Principle',
  closingNote: 'Thank you — open for live edits, presenter notes, and one-click PPTX export.',
  ...overrides,
});

const DECK_CONFIGS: Array<{
  id: string;
  name: string;
  tagline: string;
  category: PresentationTemplateCategory;
  tags: string[];
  popularityRank: number;
  palette: PresentationThemePalette;
  copy: Partial<PresentationDeckTopicCopy>;
}> = [
  {
    id: 'minimalist-beige-editorial',
    name: 'Minimalist Beige Editorial',
    tagline: 'Alabaster cream, tracked serif & botanical art',
    category: 'popular',
    tags: ['minimal', 'beige', 'aesthetic', 'editorial', 'brand'],
    popularityRank: 1,
    palette: {
      id: 'beige-editorial',
      name: 'Alabaster & Camel',
      bg: { kind: 'solid', color: '#F5F2EB' },
      surface: '#FAF8F4',
      surfaceAlt: '#EFE6D5',
      ink: '#1E1E1E',
      mutedInk: '#5C554B',
      accent: '#B68B64',
      accentText: '#FAF8F4',
      hairline: '#D4CCC0',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: 0.04,
      uppercaseHeadings: false,
      cornerRadius: 4,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'BRAND PROPOSAL · VOL 01',
      coverTitle: 'Minimalist Brand Direction',
      coverSub: 'Warm alabaster surfaces, refined serif proportions, and calm editorial hierarchy.',
    },
  },
  {
    id: 'modern-startup-pitch',
    name: 'Modern Startup Pitch',
    tagline: 'Cobalt + gallery white Bento deck',
    category: 'pitch',
    tags: ['pitch', 'startup', 'vc', 'saas', 'business'],
    popularityRank: 2,
    palette: {
      id: 'startup-cobalt',
      name: 'Cobalt & Gallery',
      bg: { kind: 'solid', color: '#FAF9F6' },
      surface: '#FFFFFF',
      surfaceAlt: '#EEF3FD',
      ink: '#141824',
      mutedInk: '#4B5568',
      accent: '#1B45B4',
      accentText: '#FFFFFF',
      hairline: '#D9E1F2',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.03,
      uppercaseHeadings: false,
      cornerRadius: 20,
      cardBorderWidth: 1.5,
      archetype: 'aurora',
    },
    copy: {
      deckCode: 'SERIES A PITCH DECK',
      coverTitle: 'Scaling Faster Knowledge',
      coverSub: 'Product traction, unit economics, and category expansion across global teams.',
      kpiPrimary: { value: '$4.2M', label: 'ARR Run Rate' },
      kpiSecondary: { value: '138%', label: 'Net Retention' },
    },
  },
  {
    id: 'aesthetic-pastel-study',
    name: 'Aesthetic Pastel Study',
    tagline: 'Soft lilac mesh, calm cards & clear notes',
    category: 'aesthetic',
    tags: ['pastel', 'aesthetic', 'study', 'school', 'lilac'],
    popularityRank: 3,
    palette: {
      id: 'pastel-lilac',
      name: 'Lilac & Blush',
      bg: { kind: 'gradient', color: '#FAF7F5', gradient: 'linear-gradient(135deg, #FAF7F5 0%, #F1ECFE 55%, #FCEBF1 100%)' },
      surface: '#FFFFFF',
      surfaceAlt: '#F3EEFE',
      ink: '#2A2633',
      mutedInk: '#5F586E',
      accent: '#7C5CFA',
      accentText: '#FFFFFF',
      hairline: '#DDD4F6',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 22,
      cardBorderWidth: 1.25,
      archetype: 'aurora',
    },
    copy: {
      deckCode: 'STUDY NOTES · CHAPTER 04',
      coverTitle: 'Visual Synthesis & Recall',
      coverSub: 'Structured diagrams, memory anchors, and calm pastel flashcards built for deep focus.',
    },
  },
  {
    id: 'dark-silicon-keynote',
    name: 'Dark Silicon Keynote',
    tagline: 'Obsidian ground, electric lime & micro mono',
    category: 'dark',
    tags: ['dark', 'keynote', 'tech', 'neon', 'modern'],
    popularityRank: 4,
    palette: {
      id: 'silicon-dark',
      name: 'Obsidian & Lime',
      bg: { kind: 'solid', color: '#111111' },
      surface: '#1A1C1E',
      surfaceAlt: '#242724',
      ink: '#F5F2EB',
      mutedInk: '#A3A8AE',
      accent: '#DCE84B',
      accentText: '#111111',
      hairline: '#303438',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.03,
      uppercaseHeadings: false,
      cornerRadius: 16,
      cardBorderWidth: 1,
      archetype: 'swiss',
      isDark: true,
    },
    copy: {
      deckCode: 'PRODUCT KEYNOTE · V3',
      coverTitle: 'Next-Gen Workflow Engine',
      coverSub: 'Built for sub-second speed, native precision, and dark studio focus.',
      kpiPrimary: { value: '12ms', label: 'Sync Latency' },
      kpiSecondary: { value: '99.9%', label: 'Uptime SLA' },
    },
  },
  {
    id: 'scrapbook-paper-zine',
    name: 'Scrapbook Paper Zine',
    tagline: 'Torn kraft paper, polaroids & hand doodles',
    category: 'creative',
    tags: ['scrapbook', 'collage', 'kraft', 'paper', 'cute', 'polaroid'],
    popularityRank: 5,
    palette: {
      id: 'kraft-zine',
      name: 'Kraft & Terracotta',
      bg: { kind: 'solid', color: '#EFE6D5' },
      surface: '#FAF7F0',
      surfaceAlt: '#E6D8C0',
      ink: '#2A241E',
      mutedInk: '#635648',
      accent: '#D95838',
      accentText: '#FAF7F0',
      hairline: '#CBBBA0',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: -0.01,
      uppercaseHeadings: false,
      cornerRadius: 8,
      cardBorderWidth: 1.5,
      archetype: 'scrapbook',
    },
    copy: {
      deckCode: 'CREATIVE JOURNAL · 08',
      coverTitle: 'Tactile Visual Stories',
      coverSub: 'Polaroid snapshots, masking tape highlights, and warm zine collage layouts.',
    },
  },
  {
    id: 'organic-sage-terracotta',
    name: 'Organic Sage & Terracotta',
    tagline: 'Botanical eucalyptus greens & clay accents',
    category: 'aesthetic',
    tags: ['sage', 'botanical', 'organic', 'nature', 'wellness'],
    popularityRank: 6,
    palette: {
      id: 'sage-clay',
      name: 'Sage & Clay',
      bg: { kind: 'solid', color: '#D9DDD0' },
      surface: '#EFF1EA',
      surfaceAlt: '#E9DFD7',
      ink: '#222B23',
      mutedInk: '#4F5A4F',
      accent: '#C96442',
      accentText: '#FFFFFF',
      hairline: '#B6BDB0',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: 0.03,
      uppercaseHeadings: false,
      cornerRadius: 18,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'STUDIO SUSTAINABILITY',
      coverTitle: 'Calm Botanical Craft',
      coverSub: 'Earthy sage surfaces paired with arched frames and hand-tuned monoline art.',
    },
  },
  {
    id: 'aurora-glass-modern',
    name: 'Aurora Glass Modern',
    tagline: 'Soft peach-violet glow & translucent UI',
    category: 'popular',
    tags: ['aurora', 'gradient', 'glass', 'modern', 'ai'],
    popularityRank: 7,
    palette: {
      id: 'aurora-glass',
      name: 'Aurora Horizon',
      bg: { kind: 'gradient', color: '#F5F7FF', gradient: 'linear-gradient(135deg, #FFF3EE 0%, #EFF5FF 50%, #F5EEFF 100%)' },
      surface: '#FFFFFF',
      surfaceAlt: '#F0EEFF',
      ink: '#181A24',
      mutedInk: '#52576E',
      accent: '#6D5EF8',
      accentText: '#FFFFFF',
      hairline: '#DCE0F2',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 24,
      cardBorderWidth: 1,
      archetype: 'aurora',
    },
    copy: {
      deckCode: 'AI DESIGN LABS',
      coverTitle: 'Ambient Studio Interfaces',
      coverSub: 'Luminous radial gradients with crisp geometric readability.',
    },
  },
  {
    id: 'oxblood-luxury-editorial',
    name: 'Oxblood Luxury Editorial',
    tagline: 'Deep burgundy wine canvas & champagne ink',
    category: 'creative',
    tags: ['luxury', 'dark', 'burgundy', 'fashion', 'editorial'],
    popularityRank: 8,
    palette: {
      id: 'oxblood-luxe',
      name: 'Oxblood & Champagne',
      bg: { kind: 'solid', color: '#5E111B' },
      surface: '#6F1824',
      surfaceAlt: '#4C0D15',
      ink: '#F6EFE6',
      mutedInk: '#E3CFC7',
      accent: '#E2C290',
      accentText: '#2A080C',
      hairline: '#8B3842',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: 0.05,
      uppercaseHeadings: false,
      cornerRadius: 4,
      cardBorderWidth: 1,
      archetype: 'editorial',
      isDark: true,
    },
    copy: {
      deckCode: 'AUTUMN LOOKBOOK',
      coverTitle: 'Editorial Heritage',
      coverSub: 'Rich matte burgundy surfaces balanced by thin champagne hairlines.',
    },
  },
  {
    id: 'corporate-executive-strategy',
    name: 'Executive Strategy Brief',
    tagline: 'Deep navy structure with brass accents',
    category: 'business',
    tags: ['corporate', 'business', 'executive', 'consulting', 'strategy'],
    popularityRank: 9,
    palette: {
      id: 'exec-navy-brass',
      name: 'Navy & Brass',
      bg: { kind: 'solid', color: '#F7F8FA' },
      surface: '#FFFFFF',
      surfaceAlt: '#EDF1F7',
      ink: '#0F2440',
      mutedInk: '#4A5B73',
      accent: '#B88933',
      accentText: '#FFFFFF',
      hairline: '#D4DCE8',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 12,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'ANNUAL BOARD BRIEFING',
      coverTitle: '2026 Strategic Roadmap',
      coverSub: 'Clear executive KPIs, disciplined operating tables, and quarterly targets.',
    },
  },
  {
    id: 'bold-swiss-brutalist',
    name: 'Bold Swiss Brutalist',
    tagline: 'High-contrast vermilion red & sharp frames',
    category: 'creative',
    tags: ['swiss', 'brutalist', 'bold', 'red', 'poster'],
    popularityRank: 10,
    palette: {
      id: 'swiss-vermilion',
      name: 'Swiss Vermilion',
      bg: { kind: 'solid', color: '#F4F1EA' },
      surface: '#FAF9F6',
      surfaceAlt: '#FCEAE7',
      ink: '#111111',
      mutedInk: '#404040',
      accent: '#E03A2F',
      accentText: '#FAF9F6',
      hairline: '#111111',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'JetBrains Mono, monospace',
      displayTracking: -0.03,
      uppercaseHeadings: true,
      cornerRadius: 2,
      cardBorderWidth: 2,
      archetype: 'swiss',
    },
    copy: {
      deckCode: 'ISSUE NO. 04 · ZURICH',
      coverTitle: 'Form Follows Clarity',
      coverSub: 'Grid discipline meets bold vermilion highlights and crisp tabular type.',
    },
  },
  {
    id: 'forest-studio-portfolio',
    name: 'Forest Studio Portfolio',
    tagline: 'Deep pine green & warm parchment serif',
    category: 'dark',
    tags: ['forest', 'green', 'portfolio', 'dark', 'editorial'],
    popularityRank: 11,
    palette: {
      id: 'forest-parchment',
      name: 'Pine & Parchment',
      bg: { kind: 'solid', color: '#2E3F2F' },
      surface: '#384B39',
      surfaceAlt: '#243325',
      ink: '#F4F0E6',
      mutedInk: '#C8D0C4',
      accent: '#D8B57C',
      accentText: '#1F2A20',
      hairline: '#556956',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: 0.03,
      uppercaseHeadings: false,
      cornerRadius: 8,
      cardBorderWidth: 1,
      archetype: 'editorial',
      isDark: true,
    },
    copy: {
      deckCode: 'SELECTED WORKS · 2026',
      coverTitle: 'Crafted Visual Systems',
      coverSub: 'Identity design, architectural storytelling, and print-inspired digital decks.',
    },
  },
  {
    id: 'data-quarterly-analytics',
    name: 'Data & Quarterly Analytics',
    tagline: 'Clean slate dashboard with sky blue KPIs',
    category: 'data',
    tags: ['data', 'analytics', 'charts', 'report', 'kpi'],
    popularityRank: 12,
    palette: {
      id: 'data-sky-slate',
      name: 'Slate & Sky',
      bg: { kind: 'solid', color: '#F8FAFC' },
      surface: '#FFFFFF',
      surfaceAlt: '#E0F2FE',
      ink: '#0F172A',
      mutedInk: '#475569',
      accent: '#0284C7',
      accentText: '#FFFFFF',
      hairline: '#CBD5E1',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 16,
      cardBorderWidth: 1,
      archetype: 'aurora',
    },
    copy: {
      deckCode: 'Q3 PERFORMANCE REPORT',
      coverTitle: 'Telemetry & Growth Insights',
      coverSub: 'Live bar metrics, cohort tables, and executive summary benchmarks.',
      kpiPrimary: { value: '2.8M', label: 'Events Processed' },
      kpiSecondary: { value: '-31%', label: 'Drop-Off Rate' },
    },
  },
  {
    id: 'clean-academic-lecture',
    name: 'Academic & Science Lecture',
    tagline: 'Eucalyptus teal & gallery off-white clarity',
    category: 'education',
    tags: ['school', 'science', 'lecture', 'academic', 'biology'],
    popularityRank: 13,
    palette: {
      id: 'academic-eucalyptus',
      name: 'Gallery & Eucalyptus',
      bg: { kind: 'solid', color: '#FAF9F6' },
      surface: '#FFFFFF',
      surfaceAlt: '#E6EFEF',
      ink: '#1E293B',
      mutedInk: '#475569',
      accent: '#3D6B66',
      accentText: '#FFFFFF',
      hairline: '#CBD5E1',
      displayFont: 'Georgia, serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: 0.01,
      uppercaseHeadings: false,
      cornerRadius: 14,
      cardBorderWidth: 1.25,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'LECTURE 07 · SEMINAR',
      coverTitle: 'Structured Scientific Inquiry',
      coverSub: 'Hypothesis framing, experimental benchmarks, and clear visual takeaways.',
    },
  },
  {
    id: 'retro-y2k-pop-gradient',
    name: 'Retro Y2K Pop Mesh',
    tagline: 'Lilac, acid lime & playful 4-point sparkles',
    category: 'creative',
    tags: ['y2k', 'retro', 'pop', 'colorful', 'genz'],
    popularityRank: 14,
    palette: {
      id: 'y2k-pop-mesh',
      name: 'Y2K Lilac & Rose',
      bg: { kind: 'gradient', color: '#F6F0FF', gradient: 'linear-gradient(135deg, #EFE9FE 0%, #E7F7D4 55%, #FCE4EC 100%)' },
      surface: '#FFFFFF',
      surfaceAlt: '#EBF8CE',
      ink: '#1B1726',
      mutedInk: '#4E4663',
      accent: '#E13D77',
      accentText: '#FFFFFF',
      hairline: '#1B1726',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: -0.03,
      uppercaseHeadings: true,
      cornerRadius: 24,
      cardBorderWidth: 2,
      archetype: 'swiss',
    },
    copy: {
      deckCode: 'CREATOR CAMPAIGN · 2026',
      coverTitle: 'Playful Pop Aesthetics',
      coverSub: 'Acid pastel blends, chunky borders, and high-energy visual badges.',
    },
  },
  {
    id: 'product-launch-ui-demo',
    name: 'Product Launch Midnight',
    tagline: 'Midnight slate with crisp cyan focal accents',
    category: 'pitch',
    tags: ['product', 'launch', 'software', 'dark', 'demo'],
    popularityRank: 15,
    palette: {
      id: 'midnight-cyan',
      name: 'Midnight & Cyan',
      bg: { kind: 'gradient', color: '#0F172A', gradient: 'linear-gradient(135deg, #0B1120 0%, #162038 100%)' },
      surface: '#1A243B',
      surfaceAlt: '#132B3E',
      ink: '#F8FAFC',
      mutedInk: '#94A3B8',
      accent: '#38BDF8',
      accentText: '#0B1120',
      hairline: '#334155',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 18,
      cardBorderWidth: 1,
      archetype: 'aurora',
      isDark: true,
    },
    copy: {
      deckCode: 'RELEASE BRIEF · 2.6',
      coverTitle: 'Built for Real Flow',
      coverSub: 'Showcase features, latency benchmarks, and rollout timelines cleanly.',
    },
  },
  {
    id: 'marketing-social-campaign',
    name: 'Marketing & Social Pulse',
    tagline: 'Warm blush ground & energetic rose accents',
    category: 'business',
    tags: ['marketing', 'social', 'instagram', 'campaign', 'brand'],
    popularityRank: 16,
    palette: {
      id: 'rose-campaign',
      name: 'Blush & Crimson',
      bg: { kind: 'solid', color: '#FFF8F6' },
      surface: '#FFFFFF',
      surfaceAlt: '#FCEAEF',
      ink: '#23191B',
      mutedInk: '#634E53',
      accent: '#D9385A',
      accentText: '#FFFFFF',
      hairline: '#F0D5DC',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 20,
      cardBorderWidth: 1.25,
      archetype: 'aurora',
    },
    copy: {
      deckCode: 'Q4 CAMPAIGN PLAYBOOK',
      coverTitle: 'Audience Growth Engine',
      coverSub: 'Creative hooks, funnel metrics, and channel cadence on one cohesive canvas.',
    },
  },
  {
    id: 'soft-minimalist-monochrome',
    name: 'Soft Gallery Monochrome',
    tagline: 'Pure museum whitespace & refined grayscale',
    category: 'popular',
    tags: ['monochrome', 'white', 'gallery', 'clean', 'architecture'],
    popularityRank: 17,
    palette: {
      id: 'gallery-mono',
      name: 'Stone Monochrome',
      bg: { kind: 'solid', color: '#F7F7F5' },
      surface: '#FFFFFF',
      surfaceAlt: '#ECECE8',
      ink: '#191919',
      mutedInk: '#6E6E6A',
      accent: '#3F3F3C',
      accentText: '#FFFFFF',
      hairline: '#D8D8D2',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 0,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'ARCHITECTURAL BRIEF',
      coverTitle: 'Quiet Structural Balance',
      coverSub: 'Strip away decorative noise to emphasize proportion, rhythm, and contrast.',
    },
  },
  {
    id: 'wellness-calm-brand',
    name: 'Wellness & Calm Studio',
    tagline: 'Warm oat paper, rose clay & soft curves',
    category: 'aesthetic',
    tags: ['wellness', 'spa', 'calm', 'health', 'oat'],
    popularityRank: 18,
    palette: {
      id: 'oat-rose-clay',
      name: 'Oat & Rose Clay',
      bg: { kind: 'solid', color: '#F6EFEA' },
      surface: '#FCF9F6',
      surfaceAlt: '#F0DFD8',
      ink: '#3A2E28',
      mutedInk: '#736058',
      accent: '#B87262',
      accentText: '#FFFFFF',
      hairline: '#DFCFC7',
      displayFont: 'Georgia, serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: 0.04,
      uppercaseHeadings: false,
      cornerRadius: 24,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'MINDFUL LIVING',
      coverTitle: 'Restorative Rhythm',
      coverSub: 'Warm oat neutrals and soft organic geometry crafted for wellness brands.',
    },
  },
  {
    id: 'project-proposal-roadmap',
    name: 'Project Proposal & Scope',
    tagline: 'Crisp studio grid, deliverables & timeline',
    category: 'business',
    tags: ['proposal', 'roadmap', 'project', 'client', 'agency'],
    popularityRank: 19,
    palette: {
      id: 'studio-indigo-grid',
      name: 'Cloud & Indigo',
      bg: { kind: 'solid', color: '#F5F7FA' },
      surface: '#FFFFFF',
      surfaceAlt: '#E8EEFF',
      ink: '#172554',
      mutedInk: '#475569',
      accent: '#2563EB',
      accentText: '#FFFFFF',
      hairline: '#CBD5E1',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 16,
      cardBorderWidth: 1.25,
      archetype: 'swiss',
    },
    copy: {
      deckCode: 'CLIENT SCOPE · SOW',
      coverTitle: 'Project Delivery Plan',
      coverSub: 'Phased milestones, clear ownership tables, and transparent outcomes.',
    },
  },
  {
    id: 'vibrant-classroom-study',
    name: 'Vibrant Classroom Fun',
    tagline: 'Warm buttercream, marigold & friendly doodles',
    category: 'education',
    tags: ['classroom', 'teacher', 'students', 'study', 'yellow'],
    popularityRank: 20,
    palette: {
      id: 'buttercream-amber',
      name: 'Buttercream & Amber',
      bg: { kind: 'solid', color: '#FFFDF5' },
      surface: '#FFFFFF',
      surfaceAlt: '#FEF3C7',
      ink: '#1F2937',
      mutedInk: '#4B5563',
      accent: '#D97706',
      accentText: '#FFFFFF',
      hairline: '#F3E3B3',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: -0.01,
      uppercaseHeadings: false,
      cornerRadius: 20,
      cardBorderWidth: 1.5,
      archetype: 'scrapbook',
    },
    copy: {
      deckCode: 'UNIT 03 · WORKSHOP',
      coverTitle: 'Interactive Study Guide',
      coverSub: 'Playful highlights, clear step cards, and visual check-ins for learners.',
    },
  },
  {
    id: 'history-timeline-story',
    name: 'History & Documentary',
    tagline: 'Archival parchment, sienna ink & serif type',
    category: 'education',
    tags: ['history', 'timeline', 'documentary', 'parchment', 'museum'],
    popularityRank: 21,
    palette: {
      id: 'archival-sienna',
      name: 'Parchment & Sienna',
      bg: { kind: 'solid', color: '#F2EAD8' },
      surface: '#FAF5EB',
      surfaceAlt: '#E6D9C2',
      ink: '#2C2218',
      mutedInk: '#64523E',
      accent: '#9A4A2E',
      accentText: '#FAF5EB',
      hairline: '#CBBCA2',
      displayFont: 'Georgia, serif',
      bodyFont: 'Georgia, serif',
      displayTracking: 0.02,
      uppercaseHeadings: false,
      cornerRadius: 4,
      cardBorderWidth: 1.25,
      archetype: 'scrapbook',
    },
    copy: {
      deckCode: 'ARCHIVE CHRONICLE · 1920–2026',
      coverTitle: 'Turning Points in Craft',
      coverSub: 'Chronological milestones framed on archival parchment.',
    },
  },
  {
    id: 'developer-tech-talk',
    name: 'Developer Systems Talk',
    tagline: 'Charcoal slate, emerald accents & monospace tags',
    category: 'data',
    tags: ['developer', 'engineering', 'code', 'architecture', 'dark'],
    popularityRank: 22,
    palette: {
      id: 'charcoal-emerald',
      name: 'Charcoal & Emerald',
      bg: { kind: 'solid', color: '#181A1F' },
      surface: '#21242B',
      surfaceAlt: '#1B2E29',
      ink: '#ECEFF4',
      mutedInk: '#9BA3B0',
      accent: '#34D399',
      accentText: '#0F172A',
      hairline: '#323741',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'JetBrains Mono, monospace',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 12,
      cardBorderWidth: 1,
      archetype: 'swiss',
      isDark: true,
    },
    copy: {
      deckCode: 'ENG ARCHITECTURE RFC',
      coverTitle: 'Local-First Sync Design',
      coverSub: 'Deterministic storage, zero-latency reads, and crisp system diagrams.',
      kpiPrimary: { value: '0ms', label: 'Local Read' },
      kpiSecondary: { value: '100%', label: 'Offline Ready' },
    },
  },
  {
    id: 'workshop-icebreaker-board',
    name: 'Workshop & Team Sprint',
    tagline: 'Warm cream cards, coral tape & activity blocks',
    category: 'business',
    tags: ['workshop', 'sprint', 'team', 'brainstorm', 'retro'],
    popularityRank: 23,
    palette: {
      id: 'sprint-coral',
      name: 'Cream & Coral',
      bg: { kind: 'solid', color: '#F9F6EE' },
      surface: '#FFFFFF',
      surfaceAlt: '#FFEAE3',
      ink: '#1D242B',
      mutedInk: '#52606D',
      accent: '#F05D43',
      accentText: '#FFFFFF',
      hairline: '#E2DCCE',
      displayFont: 'Plus Jakarta Sans, sans-serif',
      bodyFont: 'Plus Jakarta Sans, sans-serif',
      displayTracking: -0.02,
      uppercaseHeadings: false,
      cornerRadius: 18,
      cardBorderWidth: 1.25,
      archetype: 'scrapbook',
    },
    copy: {
      deckCode: 'DESIGN SPRINT · DAY 01',
      coverTitle: 'Team Alignment Session',
      coverSub: 'Rapid ideation prompts, sticky-note syntheses, and voting frames.',
    },
  },
  {
    id: 'literature-book-analysis',
    name: 'Literature & Essay Folio',
    tagline: 'Ivory linen, crimson ink & classic quote frames',
    category: 'education',
    tags: ['book', 'literature', 'english', 'essay', 'classic'],
    popularityRank: 24,
    palette: {
      id: 'ivory-crimson',
      name: 'Ivory & Crimson Ink',
      bg: { kind: 'solid', color: '#F8F4EC' },
      surface: '#FCF9F3',
      surfaceAlt: '#F4E3E3',
      ink: '#261C1A',
      mutedInk: '#614E4B',
      accent: '#9E2A2B',
      accentText: '#FCF9F3',
      hairline: '#D9CFC4',
      displayFont: 'Georgia, serif',
      bodyFont: 'Georgia, serif',
      displayTracking: 0.03,
      uppercaseHeadings: false,
      cornerRadius: 4,
      cardBorderWidth: 1,
      archetype: 'editorial',
    },
    copy: {
      deckCode: 'LITERARY SEMINAR',
      coverTitle: 'Themes & Symbolism Study',
      coverSub: 'Close reading passages, character contrasts, and structured motif analysis.',
    },
  },
];

export const PRESENTATION_TEMPLATE_DECKS: PresentationTemplateDeck[] = DECK_CONFIGS.map(
  (cfg) => ({
    id: cfg.id,
    name: cfg.name,
    tagline: cfg.tagline,
    category: cfg.category,
    tags: cfg.tags,
    popularityRank: cfg.popularityRank,
    palette: cfg.palette,
    slides: createDeckSlides(cfg.palette, DEFAULT_COPY(cfg.copy)),
  }),
).sort((a, b) => a.popularityRank - b.popularityRank);

export const PRESENTATION_TEMPLATE_DECK_MAP = new Map<string, PresentationTemplateDeck>(
  PRESENTATION_TEMPLATE_DECKS.map((d) => [d.id, d]),
);

export function searchPresentationTemplates(
  query: string,
  category: 'all' | PresentationTemplateCategory = 'all',
): PresentationTemplateDeck[] {
  const clean = query.trim().toLowerCase();
  return PRESENTATION_TEMPLATE_DECKS.filter((deck) => {
    if (category !== 'all' && deck.category !== category) return false;
    if (!clean) return true;
    return (
      deck.name.toLowerCase().includes(clean) ||
      deck.tagline.toLowerCase().includes(clean) ||
      deck.category.toLowerCase().includes(clean) ||
      deck.tags.some((t) => t.toLowerCase().includes(clean))
    );
  });
}

/**
 * Restyles an existing slide using a chosen Canva-inspired color palette and font pairing
 * while preserving all text, layouts, tables, charts, and images intact.
 */
export function applyThemePaletteToSlideData(
  slideData: SlideData,
  palette: PresentationThemePalette,
): SlideData {
  const nextElements = slideData.elements.map((el) => {
    if (el.kind === 'text') {
      const isHeading = el.fontSize >= 32 || el.bold;
      return {
        ...el,
        fontFamily: isHeading ? palette.displayFont : palette.bodyFont,
        color: isHeading ? palette.ink : palette.mutedInk,
      };
    }
    if (el.kind === 'shape') {
      const isDivider = el.shape === 'line' || el.shape === 'divider' || el.height <= 4 || el.width <= 4;
      if (isDivider) {
        return {
          ...el,
          fillColor: palette.hairline,
          strokeColor: palette.hairline,
        };
      }
      return {
        ...el,
        fillColor: el.shape === 'pill' ? palette.accent : palette.surface,
        strokeColor: palette.hairline,
      };
    }
    if (el.kind === 'graphic') {
      return {
        ...el,
        fillColor:
          el.fillColor !== 'transparent' && el.fillColor !== 'none'
            ? palette.surfaceAlt
            : el.fillColor,
        strokeColor:
          el.strokeColor !== 'transparent' && el.strokeColor !== 'none'
            ? palette.ink
            : el.strokeColor,
        accentColor: el.accentColor !== undefined ? palette.accent : undefined,
      };
    }
    if (el.kind === 'table') {
      return {
        ...el,
        headerBgColor: palette.ink,
        headerTextColor: palette.bg.color || '#FFFFFF',
        cellBgColor: palette.surface,
        cellTextColor: palette.ink,
        borderColor: palette.hairline,
      };
    }
    return el;
  });

  return {
    ...slideData,
    background: { ...palette.bg },
    elements: nextElements,
  };
}
