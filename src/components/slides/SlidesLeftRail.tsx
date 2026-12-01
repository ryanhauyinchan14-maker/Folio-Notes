import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCssFallbackZoomFactor } from '../../utils/uiZoom';
import {
  ArrowLeft,
  BarChart3,
  Bookmark,
  ChevronRight,
  Clock,
  ImagePlus,
  LayoutTemplate,
  LineChart,
  PaintBucket,
  Palette,
  PenTool,
  PieChart,
  Plus,
  Search,
  Shapes,
  Sparkles,
  Star,
  Table as TableIcon,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  CANVA_CATEGORY_LABELS,
  CANVA_COMPOUND_PRESET_MAP,
  CANVA_GRAPHIC_PRESET_MAP,
  searchCanvaCatalog,
  type CanvaCompoundPreset,
  type CanvaElementCategory,
  type CanvaGraphicCategory,
} from '../../slides/canvaElementsCatalog';
import {
  PRESENTATION_TEMPLATE_DECK_MAP,
  PRESENTATION_TEMPLATE_DECKS,
  searchPresentationTemplates,
  type PresentationTemplateCategory,
  type PresentationTemplateDeck,
  type PresentationThemePalette,
} from '../../slides/presentationTemplates';
import {
  deleteSavedCustomElement,
  loadFavoriteElementIds,
  loadRecentElementIds,
  loadSavedCustomElements,
  recordRecentElementId,
  toggleFavoriteElementId,
  type SavedSlideElementRecord,
} from '../../slides/savedSlideElements';
import {
  SLIDE_BACKGROUND_GRADIENTS,
  SLIDE_BACKGROUND_SOLIDS,
  SLIDE_LAYOUT_OPTIONS,
  SLIDE_SHAPE_CATALOG,
  type SlideLayoutId,
} from '../../slides/slideLayouts';
import type { SlideBackground, SlideChartKind, SlideData, SlideElement, SlideShapeKind } from '../../types/notes';
import { ensureCuratedPreviewFontsLoaded } from '../../utils/uiFonts';
import { GraphicElementSvg } from './SlideElementNode';
import { SlideElementsThumbnail, SlideMiniPreview } from './SlideMiniPreview';

const COMPOUND_PREVIEW_CACHE = new Map<string, SlideElement[]>();

function getCompoundPreviewElements(preset: CanvaCompoundPreset): SlideElement[] {
  let cached = COMPOUND_PREVIEW_CACHE.get(preset.id);
  if (!cached) {
    cached = preset.build(400, 300, 1, `preview-${preset.id}`);
    COMPOUND_PREVIEW_CACHE.set(preset.id, cached);
  }
  return cached;
}

export type SlidesRailTab = 'layouts' | 'elements' | 'text' | 'uploads' | 'backgrounds' | 'draw';

const SLIDES_RAIL_WIDTH_KEY = 'folio_slides_rail_width_v1';
const SLIDES_RAIL_DEFAULT_WIDTH = 288;
const SLIDES_RAIL_MIN_WIDTH = 240;
const SLIDES_RAIL_MAX_WIDTH = 620;

function clampSlidesRailWidth(rawWidth: number): number {
  const vwCap =
    typeof window !== 'undefined' && window.innerWidth > 500
      ? Math.max(SLIDES_RAIL_MIN_WIDTH, Math.round(window.innerWidth * 0.52))
      : SLIDES_RAIL_MAX_WIDTH;
  const maxW = Math.min(SLIDES_RAIL_MAX_WIDTH, vwCap);
  return Math.max(SLIDES_RAIL_MIN_WIDTH, Math.min(maxW, Math.round(rawWidth)));
}

type ElementsFilterCategory = 'all' | 'saved' | 'charts' | CanvaElementCategory;
type DesignSubTab = 'templates' | 'styles';

const ELEMENT_FILTER_PILLS: Array<{ id: ElementsFilterCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved & ★' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'gradients', label: 'Gradients' },
  { id: 'scrapbook', label: 'Scrapbook' },
  { id: 'templates', label: 'Stickers' },
  { id: 'lines', label: 'Lines' },
  { id: 'shapes', label: 'Shapes' },
  { id: 'blobs', label: 'Blobs' },
  { id: 'icons', label: 'Icons' },
  { id: 'badges', label: 'Badges' },
  { id: 'frames', label: 'Frames' },
  { id: 'charts', label: 'Charts' },
];

const DESIGN_CATEGORY_PILLS: Array<{ id: 'all' | PresentationTemplateCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'pitch', label: 'Pitch' },
  { id: 'aesthetic', label: 'Aesthetic' },
  { id: 'education', label: 'Study' },
  { id: 'business', label: 'Business' },
  { id: 'creative', label: 'Creative' },
  { id: 'data', label: 'Data' },
  { id: 'dark', label: 'Dark' },
];

const GRAPHIC_CATEGORIES_ORDER: CanvaGraphicCategory[] = [
  'editorial',
  'gradients',
  'scrapbook',
  'lines',
  'shapes',
  'blobs',
  'icons',
  'badges',
  'frames',
];

interface SlidesLeftRailProps {
  activeTab: SlidesRailTab;
  onChangeTab: (tab: SlidesRailTab) => void;
  slideWidth?: number;
  slideHeight?: number;
  drawMode: boolean;
  drawColor: string;
  drawSize: number;
  onToggleDrawMode: (enabled: boolean) => void;
  onChangeDrawColor: (color: string) => void;
  onChangeDrawSize: (size: number) => void;
  onClearInk: () => void;
  onApplyLayout: (layoutId: SlideLayoutId) => void;
  onApplyTemplateSlide?: (slideData: SlideData, insertAsNew?: boolean) => void;
  onApplyFullDeckTemplate?: (deck: PresentationTemplateDeck) => void;
  onApplyStylePalette?: (palette: PresentationThemePalette, applyAll?: boolean) => void;
  onAddShape: (shape: SlideShapeKind) => void;
  onAddGraphic?: (presetId: string) => void;
  onAddCompoundPreset?: (presetId: string) => void;
  onInsertSavedElement?: (record: SavedSlideElementRecord) => void;
  savedElementsVersion?: number;
  onAddTable?: () => void;
  onAddChart?: (chartKind: SlideChartKind) => void;
  onAddText: (variant: 'heading' | 'subheading' | 'body' | 'badge') => void;
  onTriggerUploadImage: () => void;
  onOpenInsertSketch?: () => void;
  onChangeBackground: (bg: SlideBackground, applyAll?: boolean) => void;
  onTriggerBackgroundImage: () => void;
}

const RAIL_TABS: Array<{ id: SlidesRailTab; label: string; icon: React.ReactNode }> = [
  { id: 'layouts', label: 'Design', icon: <LayoutTemplate className="h-4 w-4" /> },
  { id: 'elements', label: 'Elements', icon: <Shapes className="h-4 w-4" /> },
  { id: 'text', label: 'Text', icon: <Type className="h-4 w-4" /> },
  { id: 'uploads', label: 'Uploads', icon: <ImagePlus className="h-4 w-4" /> },
  { id: 'backgrounds', label: 'Bg', icon: <PaintBucket className="h-4 w-4" /> },
  { id: 'draw', label: 'Draw', icon: <PenTool className="h-4 w-4" /> },
];

const ShapePreviewIcon: React.FC<{ shape: SlideShapeKind }> = ({ shape }) => (
  <svg viewBox="0 0 28 28" className="mb-1.5 h-6 w-6 text-[var(--navy-900)]" aria-hidden="true">
    {shape === 'rect' && (
      <rect x="3" y="5" width="22" height="18" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="2" />
    )}
    {shape === 'rounded-rect' && (
      <rect x="3" y="5" width="22" height="18" rx="5" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="2" />
    )}
    {shape === 'circle' && (
      <circle cx="14" cy="14" r="10" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="2" />
    )}
    {shape === 'triangle' && (
      <polygon points="14,4 25,24 3,24" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    )}
    {shape === 'arrow' && (
      <polygon points="3,10 17,10 17,5 26,14 17,23 17,18 3,18" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    )}
    {shape === 'line' && (
      <line x1="3" y1="21" x2="25" y2="7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    )}
    {shape === 'star' && (
      <polygon points="14,3 17,10 25,10 19,15 21,23 14,18 7,23 9,15 3,10 11,10" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    )}
    {shape === 'pill' && (
      <rect x="3" y="8" width="22" height="12" rx="6" fill="var(--crimson-500)" stroke="currentColor" strokeWidth="1.8" />
    )}
    {shape === 'speech-bubble' && (
      <path d="M5 5 H23 Q25 5 25 7 V18 Q25 20 23 20 H11 L6 25 L7 20 H5 Q3 20 3 18 V7 Q3 5 5 5 Z" fill="var(--surface-seal)" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    )}
    {shape === 'divider' && (
      <line x1="3" y1="14" x2="25" y2="14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    )}
  </svg>
);

export const SlidesLeftRail: React.FC<SlidesLeftRailProps> = ({
  activeTab,
  onChangeTab,
  slideWidth = 1920,
  slideHeight = 1080,
  drawMode,
  drawColor,
  drawSize,
  onToggleDrawMode,
  onChangeDrawColor,
  onChangeDrawSize,
  onClearInk,
  onApplyLayout,
  onApplyTemplateSlide,
  onApplyFullDeckTemplate,
  onApplyStylePalette,
  onAddShape,
  onAddGraphic,
  onAddCompoundPreset,
  onInsertSavedElement,
  savedElementsVersion = 0,
  onAddTable,
  onAddChart,
  onAddText,
  onTriggerUploadImage,
  onOpenInsertSketch,
  onChangeBackground,
  onTriggerBackgroundImage,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerWidth, setDrawerWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return SLIDES_RAIL_DEFAULT_WIDTH;
    try {
      const saved = window.localStorage.getItem(SLIDES_RAIL_WIDTH_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed > 0) return clampSlidesRailWidth(parsed);
      }
    } catch {
      // Ignore storage access failures
    }
    return SLIDES_RAIL_DEFAULT_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [customBgHex, setCustomBgHex] = useState('#FFFFFF');
  const [designSubTab, setDesignSubTab] = useState<DesignSubTab>('templates');

  useEffect(() => {
    if (designSubTab === 'styles') {
      ensureCuratedPreviewFontsLoaded();
    }
  }, [designSubTab]);
  const [templateQuery, setTemplateQuery] = useState('');
  const [templateCategory, setTemplateCategory] = useState<'all' | PresentationTemplateCategory>('all');
  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null);
  const [elementQuery, setElementQuery] = useState('');
  const [elementCategory, setElementCategory] = useState<ElementsFilterCategory>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteElementIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentElementIds());
  const [savedRecords, setSavedRecords] = useState<SavedSlideElementRecord[]>(() =>
    loadSavedCustomElements(),
  );

  const filteredDecks = useMemo(
    () => searchPresentationTemplates(templateQuery, templateCategory),
    [templateCategory, templateQuery],
  );
  const expandedDeck = useMemo(
    () => (expandedDeckId ? PRESENTATION_TEMPLATE_DECK_MAP.get(expandedDeckId) ?? null : null),
    [expandedDeckId],
  );
  const topPopularCovers = useMemo(
    () =>
      PRESENTATION_TEMPLATE_DECKS.slice(0, 4).map((deck) => ({
        deck,
        coverSlide: deck.slides[0].build(slideWidth, slideHeight),
      })),
    [slideHeight, slideWidth],
  );

  useEffect(() => {
    setSavedRecords(loadSavedCustomElements());
  }, [savedElementsVersion]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const catalogCategoryFilter =
    elementCategory === 'saved' || elementCategory === 'charts' ? 'all' : elementCategory;

  const { graphics: filteredGraphics, compounds: filteredCompounds } = useMemo(
    () => searchCanvaCatalog(elementQuery, catalogCategoryFilter),
    [catalogCategoryFilter, elementQuery],
  );

  const groupedGraphics = useMemo(() => {
    const map = new Map<CanvaGraphicCategory, typeof filteredGraphics>();
    for (const cat of GRAPHIC_CATEGORIES_ORDER) {
      map.set(cat, []);
    }
    for (const g of filteredGraphics) {
      map.get(g.category)?.push(g);
    }
    return map;
  }, [filteredGraphics]);

  const filteredClassicShapes = useMemo(() => {
    const q = elementQuery.trim().toLowerCase();
    return SLIDE_SHAPE_CATALOG.filter(
      (item) =>
        !q || item.label.toLowerCase().includes(q) || item.shape.toLowerCase().includes(q),
    );
  }, [elementQuery]);

  const filteredSavedRecords = useMemo(() => {
    const q = elementQuery.trim().toLowerCase();
    return savedRecords.filter((rec) => !q || rec.name.toLowerCase().includes(q));
  }, [elementQuery, savedRecords]);

  const handleToggleFavorite = (presetId: string) => {
    setFavoriteIds(toggleFavoriteElementId(presetId));
  };

  const handlePickGraphic = (presetId: string) => {
    setRecentIds(recordRecentElementId(presetId));
    onAddGraphic?.(presetId);
  };

  const handlePickCompound = (presetId: string) => {
    setRecentIds(recordRecentElementId(presetId));
    onAddCompoundPreset?.(presetId);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedRecords(deleteSavedCustomElement(id));
  };

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const commitDrawerWidth = useCallback((nextWidth: number) => {
    const clamped = clampSlidesRailWidth(nextWidth);
    setDrawerWidth(clamped);
    try {
      window.localStorage.setItem(SLIDES_RAIL_WIDTH_KEY, String(clamped));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const resetDrawerWidth = useCallback(() => {
    commitDrawerWidth(SLIDES_RAIL_DEFAULT_WIDTH);
  }, [commitDrawerWidth]);

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      dragCleanupRef.current?.();

      const startX = e.clientX;
      const startWidth = drawerWidth;
      const zoomFactor = getCssFallbackZoomFactor();
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      setIsResizing(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        const deltaX = (moveEvent.clientX - startX) / zoomFactor;
        commitDrawerWidth(startWidth + deltaX);
      };

      const finishDrag = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        setIsResizing(false);
        dragCleanupRef.current = null;
      };

      dragCleanupRef.current = finishDrag;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
    },
    [commitDrawerWidth, drawerWidth],
  );

  const handleResizeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitDrawerWidth(drawerWidth + 24);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitDrawerWidth(drawerWidth - 24);
      } else if (e.key === 'Home') {
        e.preventDefault();
        resetDrawerWidth();
      }
    },
    [commitDrawerWidth, drawerWidth, resetDrawerWidth],
  );

  const handleSelectTab = (tab: SlidesRailTab) => {
    if (activeTab === tab && drawerOpen) {
      setDrawerOpen(false);
    } else {
      onChangeTab(tab);
      setDrawerOpen(true);
    }
    if (tab === 'draw') {
      onToggleDrawMode(true);
    } else if (drawMode) {
      onToggleDrawMode(false);
    }
  };

  return (
    <div
      data-testid="slides-left-rail"
      className="folio-glassy-gradient-rail z-20 flex h-full shrink-0 border-r border-[var(--border-subtle)]"
    >
      {/* Vertical Icon Rail */}
      <nav aria-label="Slide Studio Tools" className="folio-slides-nav-strip flex w-16 flex-col items-center gap-1.5 border-r border-[var(--border-subtle)] py-3">
        {RAIL_TABS.map((tab) => {
          const active = activeTab === tab.id && drawerOpen;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`slides-rail-tab-${tab.id}`}
              aria-pressed={active}
              onClick={() => handleSelectTab(tab.id)}
              className={`folio-press flex w-13 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold ${
                active
                  ? 'folio-glass-active'
                  : 'text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Expandable Tool Drawer with Draggable Outward Resize Handle */}
      {drawerOpen && (
        <div
          data-testid="slides-rail-drawer"
          style={{ width: `${drawerWidth}px` }}
          className="relative flex h-full shrink-0"
        >
          <div className="custom-scrollbar w-full overflow-y-auto p-3">
          {activeTab === 'layouts' && (
            <div className="space-y-3">
              {/* Sub-Tabs: Templates | Styles */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1">
                <button
                  type="button"
                  data-testid="slides-design-subtab-templates"
                  onClick={() => setDesignSubTab('templates')}
                  className={`folio-press rounded-lg py-1.5 text-[11px] font-bold ${
                    designSubTab === 'templates'
                      ? 'folio-glass-active'
                      : 'text-[var(--navy-600)] hover:text-[var(--navy-900)]'
                  }`}
                >
                  Templates ({PRESENTATION_TEMPLATE_DECKS.length})
                </button>
                <button
                  type="button"
                  data-testid="slides-design-subtab-styles"
                  onClick={() => setDesignSubTab('styles')}
                  className={`folio-press flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold ${
                    designSubTab === 'styles'
                      ? 'folio-glass-active'
                      : 'text-[var(--navy-600)] hover:text-[var(--navy-900)]'
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-[var(--crimson-500)]" />
                  <span>Styles</span>
                </button>
              </div>

              {designSubTab === 'templates' ? (
                expandedDeck ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-testid="slides-template-back-btn"
                        onClick={() => setExpandedDeckId(null)}
                        className="folio-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>All Decks</span>
                      </button>
                      <span className="truncate text-[10px] font-bold uppercase tracking-wide text-[var(--navy-600)]">
                        7 Slides
                      </span>
                    </div>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5">
                      <div className="text-xs font-extrabold text-[var(--navy-900)]">
                        {expandedDeck.name}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--navy-600)]">
                        {expandedDeck.tagline}
                      </div>
                      {onApplyFullDeckTemplate && (
                        <button
                          type="button"
                          data-testid="slides-apply-all-template-btn"
                          onClick={() => onApplyFullDeckTemplate(expandedDeck)}
                          className="folio-btn-crimson mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-bold"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Apply All 7 Slides</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
                      {expandedDeck.slides.map((spec, sIdx) => {
                        const builtSlide = spec.build(slideWidth, slideHeight);
                        return (
                          <div key={spec.id} className="group relative">
                            <button
                              type="button"
                              data-testid={`slides-template-slide-${expandedDeck.id}-${sIdx}`}
                              title={`Apply ${spec.name} to current slide`}
                              onClick={() => onApplyTemplateSlide?.(builtSlide, false)}
                              className="folio-press flex w-full flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 text-left hover:border-[var(--crimson-500)]"
                            >
                              <SlideMiniPreview
                                slideData={builtSlide}
                                slideWidth={slideWidth}
                                slideHeight={slideHeight}
                                thumbWidth={112}
                                thumbHeight={63}
                              />
                              <span className="mt-1 line-clamp-1 text-[10px] font-bold text-[var(--navy-900)]">
                                {sIdx + 1}. {spec.name}
                              </span>
                            </button>
                            {onApplyTemplateSlide && (
                              <button
                                type="button"
                                title="Insert as new slide"
                                aria-label={`Insert ${spec.name} as new slide`}
                                data-testid={`slides-template-insert-new-${expandedDeck.id}-${sIdx}`}
                                onClick={() => onApplyTemplateSlide(builtSlide, true)}
                                className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-900)] opacity-85 shadow-sm hover:border-[var(--crimson-500)] hover:text-[var(--crimson-500)] group-hover:opacity-100"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Search Presentations */}
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--navy-600)]" />
                      <input
                        type="text"
                        data-testid="slides-templates-search"
                        aria-label="Search presentation templates"
                        placeholder="Search 24 decks (pitch, minimal…)"
                        value={templateQuery}
                        onChange={(e) => setTemplateQuery(e.target.value)}
                        className="folio-input h-8 w-full rounded-xl pl-8 pr-7 text-xs font-medium"
                      />
                      {templateQuery && (
                        <button
                          type="button"
                          aria-label="Clear templates search"
                          onClick={() => setTemplateQuery('')}
                          className="absolute right-2 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Popularity & Category Filter Chips */}
                    <div className="flex flex-wrap gap-1">
                      {DESIGN_CATEGORY_PILLS.map((pill) => {
                        const active = templateCategory === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            data-testid={`slides-templates-filter-${pill.id}`}
                            onClick={() => setTemplateCategory(pill.id)}
                            className={`folio-press rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              active
                                ? 'folio-glass-active'
                                : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-600)] hover:text-[var(--navy-900)]'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="folio-section-label">
                      Presentation Decks ({filteredDecks.length} · 7 slides each)
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
                      {filteredDecks.map((deck) => {
                        const coverSlide = deck.slides[0].build(slideWidth, slideHeight);
                        return (
                          <button
                            key={deck.id}
                            type="button"
                            data-testid={`slides-template-deck-${deck.id}`}
                            onClick={() => setExpandedDeckId(deck.id)}
                            className="folio-press flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 text-left hover:border-[var(--crimson-500)]"
                          >
                            <SlideMiniPreview
                              slideData={coverSlide}
                              slideWidth={slideWidth}
                              slideHeight={slideHeight}
                              thumbWidth={112}
                              thumbHeight={63}
                            />
                            <span className="mt-1 line-clamp-1 text-[10px] font-bold text-[var(--navy-900)]">
                              {deck.name}
                            </span>
                            <span className="line-clamp-1 text-[9px] text-[var(--navy-600)]">
                              {deck.tagline}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Quick Classic Layouts preserved cleanly below */}
                    <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                      <div className="folio-section-label">Quick Wireframe Layouts</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SLIDE_LAYOUT_OPTIONS.map((layout) => (
                          <button
                            key={layout.id}
                            type="button"
                            data-testid={`slides-layout-${layout.id}`}
                            onClick={() => onApplyLayout(layout.id)}
                            className="folio-press rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-1.5 text-left hover:border-[var(--crimson-500)]"
                          >
                            <div className="truncate text-[10px] font-bold text-[var(--navy-900)]">
                              {layout.name}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div data-testid="slides-styles-tab" className="space-y-2">
                  <div className="folio-section-label">
                    1-Click Color &amp; Font Styles
                  </div>
                  <p className="text-[10px] text-[var(--navy-600)]">
                    Recolor existing slides while preserving all your text and elements.
                  </p>
                  {PRESENTATION_TEMPLATE_DECKS.map((deck) => (
                    <div
                      key={`style-${deck.id}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-bold text-[var(--navy-900)]">
                            {deck.palette.name}
                          </div>
                          <div className="truncate text-[9px] text-[var(--navy-600)]">
                            <span style={{ fontFamily: deck.palette.displayFont }}>
                              {deck.palette.displayFont.split(',')[0]}
                            </span>{' '}
                            +{' '}
                            <span style={{ fontFamily: deck.palette.bodyFont }}>
                              {deck.palette.bodyFont.split(',')[0]}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {[
                            deck.palette.bg.color || '#FAF9F6',
                            deck.palette.surface,
                            deck.palette.ink,
                            deck.palette.accent,
                          ].map((hex, cIdx) => (
                            <span
                              key={cIdx}
                              className="h-4 w-4 rounded-full border border-[var(--border-subtle)]"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`slides-apply-style-${deck.id}`}
                          onClick={() => onApplyStylePalette?.(deck.palette, false)}
                          className="folio-btn-secondary folio-press flex-1 rounded-lg py-1 text-[10px] font-bold"
                        >
                          Apply Slide
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyStylePalette?.(deck.palette, true)}
                          className="folio-press rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-tint)] px-2 py-1 text-[10px] font-bold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                        >
                          All Slides
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'elements' && (
            <div className="space-y-3">
              {/* Search Canva Elements */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--navy-600)]" />
                <input
                  type="text"
                  data-testid="slides-elements-search"
                  aria-label="Search Canva elements"
                  placeholder="Search 150+ Canva elements…"
                  value={elementQuery}
                  onChange={(e) => setElementQuery(e.target.value)}
                  className="folio-input h-8 w-full rounded-xl pl-8 pr-7 text-xs font-medium"
                />
                {elementQuery && (
                  <button
                    type="button"
                    aria-label="Clear elements search"
                    onClick={() => setElementQuery('')}
                    className="absolute right-2 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Category Filter Chips */}
              <div className="flex flex-wrap gap-1">
                {ELEMENT_FILTER_PILLS.map((pill) => {
                  const active = elementCategory === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      data-testid={`slides-elements-filter-${pill.id}`}
                      onClick={() => setElementCategory(pill.id)}
                      className={`folio-press rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'folio-glass-active'
                          : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-600)] hover:text-[var(--navy-900)]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* My Saved Elements (user-saved custom elements & groups) */}
              {(elementCategory === 'saved' ||
                (elementCategory === 'all' && filteredSavedRecords.length > 0)) && (
                <div data-testid="slides-saved-elements-section" className="space-y-1.5">
                  <div className="folio-section-label flex items-center gap-1">
                    <Bookmark className="h-3 w-3 text-[var(--crimson-500)]" />
                    <span>My Saved Elements ({filteredSavedRecords.length})</span>
                  </div>
                  {filteredSavedRecords.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-[11px] text-[var(--navy-600)]">
                      Select any element on a slide and click <strong>Save</strong> in the top bar
                      to pin custom elements here.
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5">
                      {filteredSavedRecords.map((rec) => (
                        <div key={rec.id} className="group relative">
                          <button
                            type="button"
                            data-testid={`slides-saved-element-${rec.id}`}
                            onClick={() => onInsertSavedElement?.(rec)}
                            className="folio-press flex w-full flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 text-left hover:border-[var(--crimson-500)]"
                          >
                            <SlideElementsThumbnail
                              elements={rec.elements}
                              thumbWidth={104}
                              thumbHeight={54}
                              padding={5}
                              testId={`slides-saved-preview-${rec.id}`}
                              className="mx-auto"
                            />
                            <span className="mt-1 line-clamp-1 w-full pr-4 text-[10px] font-bold text-[var(--navy-900)]">
                              {rec.name}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--navy-600)]">
                              {rec.elements.length > 1
                                ? `Group (${rec.elements.length})`
                                : rec.previewKind}
                            </span>
                          </button>
                          <button
                            type="button"
                            title="Remove saved element"
                            aria-label={`Delete ${rec.name}`}
                            data-testid={`slides-delete-saved-${rec.id}`}
                            onClick={() => handleDeleteSaved(rec.id)}
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-md text-[var(--navy-600)] opacity-75 hover:bg-[var(--state-danger-bg)] hover:text-[var(--state-danger-text)] group-hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Starred / Pinned Favorites */}
              {(elementCategory === 'all' || elementCategory === 'saved') &&
                favoriteIds.length > 0 && (
                  <div data-testid="slides-favorite-elements-section" className="space-y-1.5">
                    <div className="folio-section-label flex items-center gap-1">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                      <span>Favorites</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {favoriteIds.map((id) => {
                        const graphic = CANVA_GRAPHIC_PRESET_MAP.get(id);
                        if (graphic) {
                          return (
                            <div key={`fav-${id}`} className="group relative">
                              <button
                                type="button"
                                title={graphic.name}
                                onClick={() => handlePickGraphic(graphic.id)}
                                className="folio-press flex w-full flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 hover:border-[var(--crimson-500)]"
                              >
                                <div className="h-7 w-7">
                                  <GraphicElementSvg
                                    presetId={graphic.id}
                                    viewBox={graphic.viewBox}
                                    fillColor={graphic.defaultFill}
                                    strokeColor={graphic.defaultStroke}
                                    strokeWidth={graphic.defaultStrokeWidth}
                                    accentColor={graphic.defaultAccent}
                                    preserveAspectRatio="xMidYMid meet"
                                  />
                                </div>
                                <span className="mt-1 line-clamp-1 w-full text-center text-[9px] font-semibold text-[var(--navy-900)]">
                                  {graphic.name}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Unstar ${graphic.name}`}
                                onClick={() => handleToggleFavorite(graphic.id)}
                                className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--surface-elevated)] text-amber-500"
                              >
                                <Star className="h-2.5 w-2.5 fill-amber-400" />
                              </button>
                            </div>
                          );
                        }
                        const compound = CANVA_COMPOUND_PRESET_MAP.get(id);
                        if (compound) {
                          return (
                            <div key={`fav-${id}`} className="group relative">
                              <button
                                type="button"
                                title={compound.name}
                                onClick={() => handlePickCompound(compound.id)}
                                className="folio-press flex w-full flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 hover:border-[var(--crimson-500)]"
                              >
                                <SlideElementsThumbnail
                                  elements={getCompoundPreviewElements(compound)}
                                  thumbWidth={64}
                                  thumbHeight={38}
                                  padding={4}
                                />
                                <span className="mt-1 line-clamp-1 w-full text-center text-[9px] font-semibold text-[var(--navy-900)]">
                                  {compound.name}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Unstar ${compound.name}`}
                                onClick={() => handleToggleFavorite(compound.id)}
                                className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--surface-elevated)] text-amber-500"
                              >
                                <Star className="h-2.5 w-2.5 fill-amber-400" />
                              </button>
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  </div>
                )}

              {/* Recently Used Strip */}
              {elementCategory === 'all' && !elementQuery.trim() && recentIds.length > 0 && (
                <div data-testid="slides-recent-elements-section" className="space-y-1.5">
                  <div className="folio-section-label flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[var(--navy-600)]" />
                    <span>Recently Used</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {recentIds.slice(0, 8).map((id) => {
                      const graphic = CANVA_GRAPHIC_PRESET_MAP.get(id);
                      if (graphic) {
                        return (
                          <button
                            key={`recent-${id}`}
                            type="button"
                            title={graphic.name}
                            onClick={() => handlePickGraphic(graphic.id)}
                            className="folio-press flex h-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 hover:border-[var(--crimson-500)]"
                          >
                            <GraphicElementSvg
                              presetId={graphic.id}
                              viewBox={graphic.viewBox}
                              fillColor={graphic.defaultFill}
                              strokeColor={graphic.defaultStroke}
                              strokeWidth={graphic.defaultStrokeWidth}
                              accentColor={graphic.defaultAccent}
                              preserveAspectRatio="xMidYMid meet"
                            />
                          </button>
                        );
                      }
                      const compound = CANVA_COMPOUND_PRESET_MAP.get(id);
                      if (compound) {
                        return (
                          <button
                            key={`recent-${id}`}
                            type="button"
                            title={compound.name}
                            onClick={() => handlePickCompound(compound.id)}
                            className="folio-press flex h-11 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1 hover:border-[var(--crimson-500)]"
                          >
                            <SlideElementsThumbnail
                              elements={getCompoundPreviewElements(compound)}
                              thumbWidth={50}
                              thumbHeight={32}
                              padding={3}
                            />
                          </button>
                        );
                      }
                      return null;
                    })}
                  </div>
                </div>
              )}

              {/* Tables & Charts */}
              {(elementCategory === 'all' || elementCategory === 'charts') &&
                (onAddTable || onAddChart) && (
                  <div className="space-y-2">
                    <div className="folio-section-label">Tables &amp; Charts</div>
                    <div className="grid grid-cols-2 gap-2">
                      {onAddTable && (
                        <button
                          type="button"
                          data-testid="slides-add-table-btn"
                          onClick={onAddTable}
                          className="folio-press flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2.5 text-[11px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                        >
                          <TableIcon className="mb-1 h-4 w-4 text-[var(--crimson-500)]" />
                          <span>Table 3×3</span>
                        </button>
                      )}
                      {onAddChart && (
                        <>
                          <button
                            type="button"
                            data-testid="slides-add-chart-bar-btn"
                            onClick={() => onAddChart('bar')}
                            className="folio-press flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2.5 text-[11px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                          >
                            <BarChart3 className="mb-1 h-4 w-4 text-[var(--navy-900)]" />
                            <span>Bar Chart</span>
                          </button>
                          <button
                            type="button"
                            data-testid="slides-add-chart-line-btn"
                            onClick={() => onAddChart('line')}
                            className="folio-press flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2.5 text-[11px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                          >
                            <LineChart className="mb-1 h-4 w-4 text-[var(--crimson-500)]" />
                            <span>Line Chart</span>
                          </button>
                          <button
                            type="button"
                            data-testid="slides-add-chart-pie-btn"
                            onClick={() => onAddChart('pie')}
                            className="folio-press flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2.5 text-[11px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                          >
                            <PieChart className="mb-1 h-4 w-4 text-[var(--navy-900)]" />
                            <span>Pie Chart</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

              {/* Insert Canvas Sketch */}
              {elementCategory === 'all' && onOpenInsertSketch && (
                <button
                  type="button"
                  data-testid="slides-elements-insert-sketch-btn"
                  onClick={onOpenInsertSketch}
                  className="folio-btn-secondary folio-press flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                  <span>Insert Canvas Sketch</span>
                </button>
              )}

              {/* Popular Presentation Templates Quick Carousel inside Elements (Canva-style) */}
              {elementCategory === 'all' && !elementQuery.trim() && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="folio-section-label">Top Slide Decks</span>
                    <button
                      type="button"
                      data-testid="slides-elements-see-all-templates"
                      onClick={() => {
                        setDesignSubTab('templates');
                        setExpandedDeckId(null);
                        onChangeTab('layouts');
                      }}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--crimson-500)] hover:underline"
                    >
                      <span>See all 24</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5">
                    {topPopularCovers.map(({ deck, coverSlide }) => (
                      <button
                        key={`el-tpl-${deck.id}`}
                        type="button"
                        onClick={() => {
                          setDesignSubTab('templates');
                          setExpandedDeckId(deck.id);
                          onChangeTab('layouts');
                        }}
                        className="folio-press flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1 text-left hover:border-[var(--crimson-500)]"
                      >
                        <SlideMiniPreview
                          slideData={coverSlide}
                          slideWidth={slideWidth}
                          slideHeight={slideHeight}
                          thumbWidth={112}
                          thumbHeight={63}
                        />
                        <span className="mt-1 line-clamp-1 px-0.5 text-[9px] font-bold text-[var(--navy-900)]">
                          {deck.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Canva Compound Stickers & Editable Templates */}
              {(elementCategory === 'all' || elementCategory === 'templates') &&
                filteredCompounds.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="folio-section-label">
                      Canva Stickers &amp; Cards ({filteredCompounds.length})
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5">
                      {filteredCompounds.map((preset) => {
                        const starred = favoriteSet.has(preset.id);
                        return (
                          <div key={preset.id} className="group relative">
                            <button
                              type="button"
                              data-testid={`canva-compound-${preset.id}`}
                              onClick={() => handlePickCompound(preset.id)}
                              className="folio-press flex w-full flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 text-left hover:border-[var(--crimson-500)]"
                            >
                              <SlideElementsThumbnail
                                elements={getCompoundPreviewElements(preset)}
                                thumbWidth={108}
                                thumbHeight={60}
                                padding={5}
                                testId={`canva-compound-preview-${preset.id}`}
                                className="mx-auto"
                              />
                              <span className="mt-1 line-clamp-1 w-full pr-4 text-[10px] font-bold text-[var(--navy-900)]">
                                {preset.name}
                              </span>
                              <span className="line-clamp-1 text-[9px] text-[var(--navy-600)]">
                                {preset.description}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={starred ? `Unstar ${preset.name}` : `Star ${preset.name}`}
                              data-testid={`canva-fav-toggle-${preset.id}`}
                              onClick={() => handleToggleFavorite(preset.id)}
                              className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full ${
                                starred
                                  ? 'text-amber-500 opacity-100'
                                  : 'text-[var(--navy-600)] opacity-55 hover:opacity-100'
                              }`}
                            >
                              <Star className={`h-3 w-3 ${starred ? 'fill-amber-400' : ''}`} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Classic Native Shapes */}
              {(elementCategory === 'all' || elementCategory === 'shapes') &&
                filteredClassicShapes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="folio-section-label">Classic Shapes</div>
                    <div className="grid grid-cols-2 gap-2">
                      {filteredClassicShapes.map((item) => (
                        <button
                          key={item.shape}
                          type="button"
                          data-testid={`slides-add-shape-${item.shape}`}
                          onClick={() => onAddShape(item.shape)}
                          className="folio-press flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2.5 text-[11px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                        >
                          <ShapePreviewIcon shape={item.shape} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {/* Canva Vector Catalog Grids */}
              {elementCategory !== 'saved' &&
                elementCategory !== 'charts' &&
                elementCategory !== 'templates' &&
                GRAPHIC_CATEGORIES_ORDER.map((cat) => {
                  const items = groupedGraphics.get(cat) ?? [];
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="folio-section-label">
                        {CANVA_CATEGORY_LABELS[cat]} ({items.length})
                      </div>
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1.5">
                        {items.map((preset) => {
                          const starred = favoriteSet.has(preset.id);
                          return (
                            <div key={preset.id} className="group relative">
                              <button
                                type="button"
                                data-testid={`canva-graphic-${preset.id}`}
                                title={preset.name}
                                onClick={() => handlePickGraphic(preset.id)}
                                className="folio-press flex w-full flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-1 py-2 hover:border-[var(--crimson-500)]"
                              >
                                <div className="h-7 w-7">
                                  <GraphicElementSvg
                                    presetId={preset.id}
                                    viewBox={preset.viewBox}
                                    fillColor={preset.defaultFill}
                                    strokeColor={preset.defaultStroke}
                                    strokeWidth={preset.defaultStrokeWidth}
                                    accentColor={preset.defaultAccent}
                                    preserveAspectRatio="xMidYMid meet"
                                  />
                                </div>
                                <span className="mt-1 line-clamp-1 w-full text-center text-[9px] font-semibold text-[var(--navy-900)]">
                                  {preset.name}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={starred ? `Unstar ${preset.name}` : `Star ${preset.name}`}
                                data-testid={`canva-fav-toggle-${preset.id}`}
                                onClick={() => handleToggleFavorite(preset.id)}
                                className={`absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--surface-elevated)] ${
                                  starred
                                    ? 'text-amber-500 opacity-100'
                                    : 'text-[var(--navy-600)] opacity-45 group-hover:opacity-100'
                                }`}
                              >
                                <Star className={`h-2.5 w-2.5 ${starred ? 'fill-amber-400' : ''}`} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {activeTab === 'text' && (
            <div className="space-y-2.5">
              <div className="folio-section-label">Click to Add Textbox</div>
              <button
                type="button"
                data-testid="slides-add-text-heading"
                onClick={() => onAddText('heading')}
                className="folio-press block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-left text-lg font-extrabold hover:border-[var(--crimson-500)]"
              >
                Add a Heading
              </button>
              <button
                type="button"
                data-testid="slides-add-text-subheading"
                onClick={() => onAddText('subheading')}
                className="folio-press block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-left text-sm font-bold text-[var(--navy-800)] hover:border-[var(--crimson-500)]"
              >
                Add a Subheading
              </button>
              <button
                type="button"
                data-testid="slides-add-text-body"
                onClick={() => onAddText('body')}
                className="folio-press block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-left text-xs font-medium text-[var(--navy-600)] hover:border-[var(--crimson-500)]"
              >
                Add body text paragraph
              </button>
              <button
                type="button"
                data-testid="slides-add-text-badge"
                onClick={() => onAddText('badge')}
                className="folio-press block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-left hover:border-[var(--crimson-500)]"
              >
                <span className="inline-block rounded-full bg-[var(--crimson-500)] px-3 py-1 text-[11px] font-bold text-white">
                  CALLOUT BADGE
                </span>
              </button>
            </div>
          )}

          {activeTab === 'uploads' && (
            <div className="space-y-3">
              <div className="folio-section-label">Media Uploads</div>
              <button
                type="button"
                data-testid="slides-upload-image-btn"
                onClick={onTriggerUploadImage}
                className="folio-btn-crimson flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold"
              >
                <ImagePlus className="h-4 w-4" />
                Upload Image to Slide
              </button>
              {onOpenInsertSketch && (
                <button
                  type="button"
                  data-testid="slides-insert-sketch-btn"
                  onClick={onOpenInsertSketch}
                  className="folio-btn-secondary folio-press flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <Palette className="h-4 w-4 text-[var(--crimson-500)]" />
                  <span>Insert Canvas Sketch</span>
                </button>
              )}
              <p className="text-[11px] leading-relaxed text-[var(--navy-600)]">
                Tip: You can also paste images from your clipboard (`Ctrl+V`) or drag files straight onto any slide.
              </p>
            </div>
          )}

          {activeTab === 'backgrounds' && (
            <div className="space-y-3">
              <div className="folio-section-label">Solid Colors</div>
              <div className="grid grid-cols-4 gap-2">
                {SLIDE_BACKGROUND_SOLIDS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Background color ${hex}`}
                    data-testid={`slides-bg-solid-${hex}`}
                    onClick={() => {
                      setCustomBgHex(hex);
                      onChangeBackground({ kind: 'solid', color: hex });
                    }}
                    style={{ backgroundColor: hex }}
                    className="h-9 rounded-xl border border-[var(--border-strong)] shadow-2xs"
                  />
                ))}
              </div>

              <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2 text-xs font-semibold">
                <span>Custom Color</span>
                <input
                  type="color"
                  value={customBgHex}
                  onChange={(e) => {
                    setCustomBgHex(e.target.value);
                    onChangeBackground({ kind: 'solid', color: e.target.value });
                  }}
                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>

              <div className="folio-section-label pt-1">Gradients</div>
              <div className="grid grid-cols-2 gap-2">
                {SLIDE_BACKGROUND_GRADIENTS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => onChangeBackground({ kind: 'gradient', gradient: g.gradient })}
                    style={{ background: g.gradient }}
                    className="h-12 rounded-xl border border-[var(--border-subtle)] p-1.5 text-left text-[10px] font-bold text-white drop-shadow"
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onTriggerBackgroundImage}
                className="folio-btn-secondary w-full rounded-xl px-3 py-2 text-xs font-semibold"
              >
                Upload Background Image
              </button>
            </div>
          )}

          {activeTab === 'draw' && (
            <div className="space-y-3">
              <div className="folio-section-label">Slide Ink Overlay</div>
              <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-bold">
                <span>Draw Mode Active</span>
                <input
                  type="checkbox"
                  checked={drawMode}
                  onChange={(e) => onToggleDrawMode(e.target.checked)}
                  className="h-4 w-4 accent-[var(--crimson-500)]"
                />
              </label>
              <label className="flex items-center justify-between text-xs font-semibold">
                <span>Ink Color</span>
                <input
                  type="color"
                  value={drawColor}
                  onChange={(e) => onChangeDrawColor(e.target.value)}
                  className="h-7 w-10 rounded"
                />
              </label>
              <label className="block text-xs font-semibold">
                Stroke Width ({drawSize}px)
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={drawSize}
                  onChange={(e) => onChangeDrawSize(Number(e.target.value))}
                  className="folio-range mt-1 w-full"
                />
              </label>
              <button
                type="button"
                onClick={onClearInk}
                className="folio-btn-secondary w-full rounded-xl px-3 py-2 text-xs font-semibold text-[var(--state-danger-text)]"
              >
                Clear Slide Ink
              </button>
            </div>
          )}
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize studio sidebar"
            aria-valuemin={SLIDES_RAIL_MIN_WIDTH}
            aria-valuemax={SLIDES_RAIL_MAX_WIDTH}
            aria-valuenow={drawerWidth}
            tabIndex={0}
            title="Drag right/left to resize drawer (double-click to reset)"
            data-testid="slides-rail-resize-handle"
            onPointerDown={handleResizePointerDown}
            onDoubleClick={resetDrawerWidth}
            onKeyDown={handleResizeKeyDown}
            className="group/resize absolute inset-y-0 -right-1.5 z-30 flex w-3 cursor-col-resize touch-none select-none items-center justify-center focus-visible:outline-2 focus-visible:outline-[var(--crimson-500)]"
          >
            <div
              className={`h-10 w-1 rounded-full transition-colors ${
                isResizing
                  ? 'bg-[var(--crimson-500)]'
                  : 'bg-[var(--border-strong)] opacity-55 group-hover/resize:bg-[var(--crimson-500)] group-hover/resize:opacity-100'
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
};
