import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Columns2,
  Download,
  GraduationCap,
  Maximize2,
  Play,
  Presentation,
  Redo2,
  Settings,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { exportSlidesAsPptx } from '../../slides/pptxExport';
import {
  CANVA_COMPOUND_PRESET_MAP,
  CANVA_GRAPHIC_PRESET_MAP,
  createCompoundCanvaElements,
  createSlideGraphicElement,
} from '../../slides/canvaElementsCatalog';
import {
  instantiateSavedCustomElements,
  saveCustomElementPreset,
  type SavedSlideElementRecord,
} from '../../slides/savedSlideElements';
import {
  applyThemePaletteToSlideData,
  type PresentationTemplateDeck,
  type PresentationThemePalette,
} from '../../slides/presentationTemplates';
import {
  alignOrDistributeSlideElements,
  expandSlideSelectionWithGroups,
  groupSlideElements,
  ungroupSlideElements,
  type SlideAlignAxis,
} from '../../slides/slideAlignment';
import { exportSlidesAsPdf, exportSlidesAsPngZip } from '../../slides/slideExport';
import {
  createSlideChartElement,
  createSlideImageElement,
  createSlideLayout,
  createSlideShapeElement,
  createSlideTableElement,
  createSlideTextElement,
  type SlideLayoutId,
} from '../../slides/slideLayouts';
import { useAppStore } from '../../store/useAppStore';
import { generateFlashcardsFromSlides } from '../../study/flashcardsEngine';
import type {
  SlideBackground,
  SlideChartKind,
  SlideData,
  SlideElement,
  SlideShapeKind,
} from '../../types/notes';
import {
  buildFolioNotebookExport,
  sanitizeExportFilename,
  triggerBlobDownload,
} from '../../utils/exportNotebook';
import { createId } from '../../utils/id';
import { isSupportedImageFile, processUploadedImage } from '../../utils/imageImport';
import { resolveDeskBackdropProps } from '../../utils/settings';
import {
  blurAiPanelOnOutsidePointerDown,
  blurExternalActiveElement,
  canPassThroughUndoFromTarget,
} from '../../utils/shortcuts';
import { UpdateHeaderButton } from '../common/UpdatePill';
import { FlashcardsStudioModal } from '../modals/FlashcardsStudioModal';
import { InsertSketchModal } from '../modals/InsertSketchModal';
import { SettingsModal } from '../modals/SettingsModal';
import { SplitWorkspacePickerModal } from '../modals/SplitWorkspacePickerModal';
import { NotesAiPanel } from '../notes/NotesAiPanel';
import { SlideFilmstrip } from './SlideFilmstrip';
import { SlidePresentMode } from './SlidePresentMode';
import { SlideSizeModal } from './SlideSizeModal';
import { SlidesLeftRail, type SlidesRailTab } from './SlidesLeftRail';
import { SlidesPropertyBar } from './SlidesPropertyBar';
import { SlideStageCanvas } from './SlideStageCanvas';

const EMPTY_SLIDE_DATA: SlideData = {
  background: { kind: 'solid', color: '#FFFFFF' },
  speakerNotes: '',
  transition: 'fade',
  elements: [],
  inkStrokes: [],
};

interface SlidesEditorProps {
  paneRole?: 'primary' | 'split';
}

export const SlidesEditor: React.FC<SlidesEditorProps> = ({ paneRole = 'primary' }) => {
  const storeActiveNotebook = useAppStore((s) => s.activeNotebook);
  const storePages = useAppStore((s) => s.pages);
  const storeActivePageId = useAppStore((s) => s.activePageId);
  const splitPane = useAppStore((s) => s.splitPane);
  const activeNotebook =
    paneRole === 'split' ? splitPane?.notebook ?? null : storeActiveNotebook;
  const pages = useMemo(
    () => (paneRole === 'split' ? splitPane?.pages ?? [] : storePages),
    [paneRole, splitPane?.pages, storePages],
  );
  const activePageId =
    paneRole === 'split' ? splitPane?.activePageId ?? null : storeActivePageId;
  const hasSplitPane = Boolean(splitPane);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const deskBackdrop = useAppStore((s) => s.deskBackdrop);
  const deskCustomColor = useAppStore((s) => s.deskCustomColor);
  const closeNotebook = useAppStore((s) => s.closeNotebook);
  const updateNotebookMeta = useAppStore((s) => s.updateNotebookMeta);
  const storeSetActivePageId = useAppStore((s) => s.setActivePageId);
  const setSplitPaneActivePageId = useAppStore((s) => s.setSplitPaneActivePageId);
  const setActivePageId =
    paneRole === 'split' ? setSplitPaneActivePageId : storeSetActivePageId;
  const saveSlidePageData = useAppStore((s) => s.saveSlidePageData);
  const addSlidePage = useAppStore((s) => s.addSlidePage);
  const duplicatePage = useAppStore((s) => s.duplicatePage);
  const deletePage = useAppStore((s) => s.deletePage);
  const reorderPages = useAppStore((s) => s.reorderPages);
  const resizeActiveSlideDeck = useAppStore((s) => s.resizeActiveSlideDeck);
  const createFlashcards = useAppStore((s) => s.createFlashcards);

  const activeIndex = useMemo(() => {
    const idx = pages.findIndex((p) => p.id === activePageId);
    return idx >= 0 ? idx : 0;
  }, [pages, activePageId]);
  const activeSlide = pages[activeIndex] ?? pages[0] ?? null;
  const slideW = activeSlide?.paper.width ?? 1920;
  const slideH = activeSlide?.paper.height ?? 1080;
  const currentSlideData = activeSlide?.slideData ?? EMPTY_SLIDE_DATA;

  const [railTab, setRailTab] = useState<SlidesRailTab>('layouts');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeNotebook?.title ?? '');
  const [sizeModalOpen, setSizeModalOpen] = useState(false);
  const [presentOpen, setPresentOpen] = useState(false);
  const [speakerNotesOpen, setSpeakerNotesOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [sketchModalOpen, setSketchModalOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [drawColor, setDrawColor] = useState('#FD6E88');
  const [drawSize, setDrawSize] = useState(6);
  const [savedElementsVersion, setSavedElementsVersion] = useState(0);
  const [elementSavedToast, setElementSavedToast] = useState(false);
  const [copiedElements, setCopiedElements] = useState<SlideElement[]>([]);

  const [undoHistory, setUndoHistory] = useState<Array<{ pageId: string; data: SlideData }>>([]);
  const [redoHistory, setRedoHistory] = useState<Array<{ pageId: string; data: SlideData }>>([]);
  const pendingHistoryBaselineRef = useRef<{ pageId: string; data: SlideData } | null>(null);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const uploadImgInputRef = useRef<HTMLInputElement | null>(null);
  const uploadBgInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledPasteAtRef = useRef(0);
  const pasteFallbackTimerRef = useRef<number | null>(null);

  const isThisPaneFocused = useCallback((): boolean => {
    if (paneRole !== 'primary') return false;
    const storeState = useAppStore.getState();
    if (
      storeState.splitPane &&
      activeNotebook &&
      storeState.activeNotebook?.id !== activeNotebook.id
    ) {
      return false;
    }
    return true;
  }, [activeNotebook, paneRole]);

  useEffect(() => {
    setSelectedIds([]);
    setEditingTextId(null);
    pendingHistoryBaselineRef.current = null;
  }, [activeSlide?.id]);

  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [exportOpen]);

  const applySlideDataChange = useCallback(
    (nextData: SlideData, commitHistory = true) => {
      if (!activeSlide) return;
      if (!commitHistory) {
        if (
          !pendingHistoryBaselineRef.current ||
          pendingHistoryBaselineRef.current.pageId !== activeSlide.id
        ) {
          pendingHistoryBaselineRef.current = {
            pageId: activeSlide.id,
            data: structuredClone(currentSlideData),
          };
        }
        saveSlidePageData(activeSlide.id, nextData);
        return;
      }

      const baseline =
        pendingHistoryBaselineRef.current?.pageId === activeSlide.id
          ? pendingHistoryBaselineRef.current.data
          : structuredClone(currentSlideData);
      pendingHistoryBaselineRef.current = null;

      if (JSON.stringify(baseline) !== JSON.stringify(nextData)) {
        setUndoHistory((prev) => [
          ...prev.slice(-24),
          { pageId: activeSlide.id, data: baseline },
        ]);
        setRedoHistory([]);
      }
      saveSlidePageData(activeSlide.id, nextData);
    },
    [activeSlide, currentSlideData, saveSlidePageData],
  );

  const handleUndo = useCallback(() => {
    const last = undoHistory[undoHistory.length - 1];
    if (!last) return;
    pendingHistoryBaselineRef.current = null;
    setEditingTextId(null);
    const targetPage = pages.find((p) => p.id === last.pageId);
    if (targetPage?.slideData) {
      setRedoHistory((prev) => [
        ...prev,
        { pageId: last.pageId, data: structuredClone(targetPage.slideData!) },
      ]);
    }
    setUndoHistory((prev) => prev.slice(0, -1));
    saveSlidePageData(last.pageId, last.data);
  }, [pages, saveSlidePageData, undoHistory]);

  const handleRedo = useCallback(() => {
    const next = redoHistory[redoHistory.length - 1];
    if (!next) return;
    pendingHistoryBaselineRef.current = null;
    setEditingTextId(null);
    const targetPage = pages.find((p) => p.id === next.pageId);
    if (targetPage?.slideData) {
      setUndoHistory((prev) => [
        ...prev,
        { pageId: next.pageId, data: structuredClone(targetPage.slideData!) },
      ]);
    }
    setRedoHistory((prev) => prev.slice(0, -1));
    saveSlidePageData(next.pageId, next.data);
  }, [pages, redoHistory, saveSlidePageData]);

  const deleteSelectedElements = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.filter((el) => !idSet.has(el.id) || el.locked),
      },
      true,
    );
    setSelectedIds([]);
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const duplicateSelectedElements = useCallback(() => {
    if (selectedIds.length === 0) return;
    const maxZ = currentSlideData.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const clones = currentSlideData.elements
      .filter((el) => selectedIds.includes(el.id))
      .map((el, i) => ({
        ...structuredClone(el),
        id: createId(),
        x: el.x + 28,
        y: el.y + 28,
        zIndex: maxZ + i + 1,
      }));
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, ...clones] },
      true,
    );
    setSelectedIds(clones.map((c) => c.id));
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const copySelectedElements = useCallback(() => {
    if (selectedIds.length === 0) return;
    const picked = currentSlideData.elements
      .filter((el) => selectedIds.includes(el.id))
      .map((el) => structuredClone(el));
    if (picked.length > 0) {
      setCopiedElements(picked);
    }
  }, [currentSlideData.elements, selectedIds]);

  const pasteCopiedElements = useCallback(() => {
    if (copiedElements.length === 0) return;
    const maxZ = currentSlideData.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const groupMap = new Map<string, string>();
    const clones = copiedElements.map((el, idx) => {
      let nextGroupId: string | undefined = undefined;
      if (el.groupId) {
        if (!groupMap.has(el.groupId)) {
          groupMap.set(el.groupId, createId());
        }
        nextGroupId = groupMap.get(el.groupId);
      }
      return {
        ...structuredClone(el),
        id: createId(),
        x: el.x + 28,
        y: el.y + 28,
        zIndex: maxZ + idx + 1,
        groupId: nextGroupId,
      };
    });
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, ...clones] },
      true,
    );
    setSelectedIds(clones.map((c) => c.id));
  }, [applySlideDataChange, copiedElements, currentSlideData]);

  const handleExpandFullWidth = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.map((el) =>
          idSet.has(el.id) && !el.locked ? { ...el, x: 0, width: slideW } : el,
        ),
      },
      true,
    );
  }, [applySlideDataChange, currentSlideData, selectedIds, slideW]);

  const handleSetFullSlide = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.map((el) =>
          idSet.has(el.id) && !el.locked
            ? { ...el, x: 0, y: 0, width: slideW, height: slideH }
            : el,
        ),
      },
      true,
    );
  }, [applySlideDataChange, currentSlideData, selectedIds, slideH, slideW]);

  const handleBringForwardSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.map((el) =>
          idSet.has(el.id) ? { ...el, zIndex: el.zIndex + 1 } : el,
        ),
      },
      true,
    );
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const handleSendBackwardSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.map((el) =>
          idSet.has(el.id) ? { ...el, zIndex: Math.max(1, el.zIndex - 1) } : el,
        ),
      },
      true,
    );
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const handleToggleLockSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const anyUnlocked = currentSlideData.elements.some((el) => idSet.has(el.id) && !el.locked);
    applySlideDataChange(
      {
        ...currentSlideData,
        elements: currentSlideData.elements.map((el) =>
          idSet.has(el.id) ? { ...el, locked: anyUnlocked } : el,
        ),
      },
      true,
    );
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const handleSelectAll = useCallback(() => {
    setSelectedIds(currentSlideData.elements.map((el) => el.id));
  }, [currentSlideData.elements]);

  const handleGroupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const nextEls = groupSlideElements(currentSlideData.elements, selectedIds);
    applySlideDataChange({ ...currentSlideData, elements: nextEls }, true);
    setSelectedIds(expandSlideSelectionWithGroups(nextEls, selectedIds));
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const handleUngroupSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const nextEls = ungroupSlideElements(currentSlideData.elements, selectedIds);
    applySlideDataChange({ ...currentSlideData, elements: nextEls }, true);
  }, [applySlideDataChange, currentSlideData, selectedIds]);

  const handleAlignSelected = useCallback(
    (axis: SlideAlignAxis) => {
      if (selectedIds.length === 0) return;
      const nextEls = alignOrDistributeSlideElements(
        currentSlideData.elements,
        selectedIds,
        axis,
        slideW,
        slideH,
      );
      applySlideDataChange({ ...currentSlideData, elements: nextEls }, true);
    },
    [applySlideDataChange, currentSlideData, selectedIds, slideH, slideW],
  );

  const handleInsertImageBlobs = useCallback(
    async (blobs: Blob[]) => {
      if (blobs.length === 0) return;
      const decoded: Array<{ dataUrl: string; naturalWidth: number; naturalHeight: number }> = [];
      for (const blob of blobs) {
        try {
          decoded.push(await processUploadedImage(blob));
        } catch {
          // Ignore invalid/corrupt pasted image blobs
        }
      }
      if (decoded.length === 0) return;

      const storeState = useAppStore.getState();
      const targetPages = paneRole === 'split' ? (storeState.splitPane?.pages ?? []) : storeState.pages;
      const targetPageId =
        paneRole === 'split' ? storeState.splitPane?.activePageId : storeState.activePageId;
      const freshSlide =
        targetPages.find((p) => p.id === targetPageId) ?? targetPages[0] ?? activeSlide;
      const freshSlideData = freshSlide?.slideData ?? currentSlideData;
      const targetW = freshSlide?.paper.width ?? slideW;
      const targetH = freshSlide?.paper.height ?? slideH;

      let z = freshSlideData.elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1;
      const added: SlideElement[] = decoded.map((img, i) => {
        const base = createSlideImageElement(img, targetW, targetH, z++);
        if (i === 0) return base;
        return {
          ...base,
          x: Math.max(0, Math.min(targetW - base.width, base.x + i * 28)),
          y: Math.max(0, Math.min(targetH - base.height, base.y + i * 28)),
        };
      });

      if (freshSlide) {
        const nextData: SlideData = {
          ...freshSlideData,
          elements: [...freshSlideData.elements, ...added],
        };
        if (freshSlide.id === activeSlide?.id) {
          applySlideDataChange(nextData, true);
        } else {
          saveSlidePageData(freshSlide.id, nextData);
        }
        setSelectedIds(added.map((a) => a.id));
      }
    },
    [activeSlide, applySlideDataChange, currentSlideData, paneRole, saveSlidePageData, slideH, slideW],
  );

  const handleUploadSlideImages = useCallback(
    async (files: File[]) => {
      const supported = files.filter(isSupportedImageFile);
      await handleInsertImageBlobs(supported);
    },
    [handleInsertImageBlobs],
  );

  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.closest('[role="dialog"]')) return true;
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isThisPaneFocused()) return;
      if (presentOpen || sizeModalOpen || settingsOpen || sketchModalOpen || flashcardsOpen) return;

      const mod = e.ctrlKey || e.metaKey;
      const isUndoOrRedoKey =
        (mod && !e.altKey && e.key.toLowerCase() === 'z') ||
        (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'y');
      if (
        isEditableTarget(e.target) &&
        !(isUndoOrRedoKey && canPassThroughUndoFromTarget(e.target))
      ) {
        return;
      }

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'g' && e.shiftKey) {
        e.preventDefault();
        handleUngroupSelected();
      } else if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleGroupSelected();
      } else if (mod && e.key.toLowerCase() === 'c' && selectedIds.length > 0) {
        e.preventDefault();
        copySelectedElements();
      } else if (mod && e.key.toLowerCase() === 'v' && !e.altKey) {
        // Do NOT call preventDefault() so the native paste event still delivers external clipboard images.
        if (copiedElements.length > 0) {
          if (pasteFallbackTimerRef.current !== null) {
            window.clearTimeout(pasteFallbackTimerRef.current);
          }
          pasteFallbackTimerRef.current = window.setTimeout(() => {
            pasteFallbackTimerRef.current = null;
            if (performance.now() - lastHandledPasteAtRef.current < 80) return;
            lastHandledPasteAtRef.current = performance.now();
            pasteCopiedElements();
          }, 24);
        }
      } else if (mod && e.key.toLowerCase() === 'a' && currentSlideData.elements.length > 0) {
        e.preventDefault();
        handleSelectAll();
      } else if (mod && e.key.toLowerCase() === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        duplicateSelectedElements();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        deleteSelectedElements();
      } else if (e.key === 'F5') {
        e.preventDefault();
        setPresentOpen(true);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !isThisPaneFocused()) return;
      if (presentOpen || sizeModalOpen || settingsOpen || sketchModalOpen || flashcardsOpen) return;
      if (isEditableTarget(e.target)) return;

      const items = Array.from(e.clipboardData?.items ?? []);
      const imageBlobs: Blob[] = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) imageBlobs.push(blob);
        }
      }
      if (imageBlobs.length === 0 && e.clipboardData?.files) {
        for (const f of Array.from(e.clipboardData.files)) {
          if (f.type.startsWith('image/')) imageBlobs.push(f);
        }
      }

      if (imageBlobs.length > 0) {
        lastHandledPasteAtRef.current = performance.now();
        e.preventDefault();
        void handleInsertImageBlobs(imageBlobs);
        return;
      }

      if (copiedElements.length > 0) {
        lastHandledPasteAtRef.current = performance.now();
        e.preventDefault();
        pasteCopiedElements();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      if (pasteFallbackTimerRef.current !== null) {
        window.clearTimeout(pasteFallbackTimerRef.current);
        pasteFallbackTimerRef.current = null;
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    copiedElements.length,
    copySelectedElements,
    currentSlideData.elements.length,
    deleteSelectedElements,
    duplicateSelectedElements,
    flashcardsOpen,
    handleGroupSelected,
    handleInsertImageBlobs,
    handleRedo,
    handleSelectAll,
    handleUndo,
    handleUngroupSelected,
    isThisPaneFocused,
    pasteCopiedElements,
    presentOpen,
    selectedIds.length,
    settingsOpen,
    sizeModalOpen,
    sketchModalOpen,
  ]);

  const singleSelected =
    selectedIds.length === 1
      ? currentSlideData.elements.find((e) => e.id === selectedIds[0]) ?? null
      : null;
  const hasGroupedSelection = selectedIds.some((id) =>
    Boolean(currentSlideData.elements.find((e) => e.id === id)?.groupId),
  );

  const nextZ = () => currentSlideData.elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1;

  const handleAddTable = () => {
    const created = createSlideTableElement(3, 3, slideW, slideH, nextZ());
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, created] },
      true,
    );
    setSelectedIds([created.id]);
  };

  const handleAddChart = (chartKind: SlideChartKind) => {
    const created = createSlideChartElement(chartKind, slideW, slideH, nextZ());
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, created] },
      true,
    );
    setSelectedIds([created.id]);
  };

  const handleAddText = (variant: 'heading' | 'subheading' | 'body' | 'badge') => {
    const base = createSlideTextElement(variant, slideW, slideH, nextZ());
    const step = (currentSlideData.elements.length % 5) * 32;
    const created = {
      ...base,
      x: Math.min(slideW - base.width - 24, base.x + step),
      y: Math.min(slideH - base.height - 24, base.y + Math.round(slideH * 0.28) + step),
    };
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, created] },
      true,
    );
    setSelectedIds([created.id]);
    setEditingTextId(created.id);
  };

  const handleAddShape = (shape: SlideShapeKind) => {
    const base = createSlideShapeElement(shape, slideW, slideH, nextZ());
    const idxOffset = (currentSlideData.elements.length % 4) * 44;
    const created = {
      ...base,
      x: Math.min(slideW - base.width - 40, Math.round(slideW * 0.56) + idxOffset),
      y: Math.min(slideH - base.height - 40, Math.round(slideH * 0.32) + idxOffset),
    };
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, created] },
      true,
    );
    setSelectedIds([created.id]);
  };

  const handleAddGraphic = (presetId: string) => {
    const preset = CANVA_GRAPHIC_PRESET_MAP.get(presetId);
    if (!preset) return;
    const base = createSlideGraphicElement(preset, slideW, slideH, nextZ());
    const idxOffset = (currentSlideData.elements.length % 4) * 32;
    const created = {
      ...base,
      x: Math.min(slideW - base.width - 24, base.x + idxOffset),
      y: Math.min(slideH - base.height - 24, base.y + idxOffset),
    };
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, created] },
      true,
    );
    setSelectedIds([created.id]);
  };

  const handleAddCompoundPreset = (presetId: string) => {
    const preset = CANVA_COMPOUND_PRESET_MAP.get(presetId);
    if (!preset) return;
    const created = createCompoundCanvaElements(preset, slideW, slideH, nextZ());
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, ...created] },
      true,
    );
    setSelectedIds(created.map((el) => el.id));
  };

  const handleInsertSavedElement = (record: SavedSlideElementRecord) => {
    const created = instantiateSavedCustomElements(record, slideW, slideH, nextZ());
    if (created.length === 0) return;
    applySlideDataChange(
      { ...currentSlideData, elements: [...currentSlideData.elements, ...created] },
      true,
    );
    setSelectedIds(created.map((el) => el.id));
  };

  const handleSaveSelectedToLibrary = () => {
    if (selectedIds.length === 0) return;
    const selectedSet = new Set(selectedIds);
    const chosen = currentSlideData.elements.filter((el) => selectedSet.has(el.id));
    if (chosen.length === 0) return;
    let derivedName = `Saved Group (${chosen.length})`;
    if (chosen.length === 1) {
      const only = chosen[0];
      if (only.kind === 'graphic') derivedName = only.label || 'Custom Graphic';
      else if (only.kind === 'text') derivedName = only.text.trim().slice(0, 24) || 'Saved Text';
      else if (only.kind === 'shape') derivedName = `Saved ${only.shape}`;
      else if (only.kind === 'chart') derivedName = only.title || 'Saved Chart';
      else derivedName = `Saved ${only.kind}`;
    }
    saveCustomElementPreset(derivedName, chosen);
    setSavedElementsVersion((v) => v + 1);
    setElementSavedToast(true);
    window.setTimeout(() => setElementSavedToast(false), 1500);
  };

  const handleApplyLayout = (layoutId: SlideLayoutId) => {
    const layout = createSlideLayout(layoutId, slideW, slideH);
    applySlideDataChange(
      {
        ...currentSlideData,
        background: layout.background,
        elements: layout.elements,
      },
      true,
    );
    setSelectedIds([]);
  };

  const handleApplyTemplateSlide = async (slideData: SlideData, insertAsNew = false) => {
    if (insertAsNew) {
      await addSlidePage(structuredClone(slideData), activeSlide?.id, activeNotebook?.id);
      setSelectedIds([]);
      return;
    }
    applySlideDataChange(structuredClone(slideData), true);
    setSelectedIds([]);
  };

  const handleApplyFullDeckTemplate = async (deck: PresentationTemplateDeck) => {
    if (!activeSlide || deck.slides.length === 0) return;
    const firstSlideId = activeSlide.id;
    applySlideDataChange(deck.slides[0].build(slideW, slideH), true);
    let afterId = firstSlideId;
    for (let i = 1; i < deck.slides.length; i += 1) {
      const created = await addSlidePage(
        deck.slides[i].build(slideW, slideH),
        afterId,
        activeNotebook?.id,
      );
      if (created) afterId = created.id;
    }
    setActivePageId(firstSlideId);
    setSelectedIds([]);
  };

  const handleApplyStylePalette = (palette: PresentationThemePalette, applyAll = false) => {
    if (!applyAll) {
      applySlideDataChange(applyThemePaletteToSlideData(currentSlideData, palette), true);
      return;
    }
    for (const p of pages) {
      if (!p.slideData) continue;
      saveSlidePageData(p.id, applyThemePaletteToSlideData(p.slideData, palette));
    }
  };

  const handleUploadBackgroundImage = async (file: File) => {
    if (!isSupportedImageFile(file)) return;
    const processed = await processUploadedImage(file);
    applySlideDataChange(
      {
        ...currentSlideData,
        background: { kind: 'image', imageDataUrl: processed.dataUrl },
      },
      true,
    );
  };

  const handleMoveSlide = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= pages.length) return;
    const order = pages.map((p) => p.id);
    const [moved] = order.splice(idx, 1);
    order.splice(targetIdx, 0, moved);
    void reorderPages(order, activeNotebook?.id);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    if (!activeNotebook) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== activeNotebook.title) {
      void updateNotebookMeta(activeNotebook.id, { title: trimmed });
    }
  };

  const handleExportPdf = async () => {
    setExportOpen(false);
    const bytes = await exportSlidesAsPdf(activeNotebook?.title ?? 'Presentation', pages);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerBlobDownload(
      new Blob([ab], { type: 'application/pdf' }),
      `${sanitizeExportFilename(activeNotebook?.title ?? 'Presentation')}.pdf`,
    );
  };

  const handleExportPngZip = async () => {
    setExportOpen(false);
    await exportSlidesAsPngZip(activeNotebook?.title ?? 'Presentation', pages);
  };

  const handleExportFolio = () => {
    setExportOpen(false);
    if (!activeNotebook) return;
    const archive = buildFolioNotebookExport(activeNotebook, pages);
    triggerBlobDownload(
      new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' }),
      `${sanitizeExportFilename(activeNotebook.title)}.folio.json`,
    );
  };

  const slideDeckPlainText = pages
    .map((p, i) => {
      const texts = (p.slideData?.elements ?? [])
        .filter((el) => el.kind === 'text')
        .map((el) => (el.kind === 'text' ? el.text : ''))
        .join('\n');
      return `Slide ${i + 1}:\n${texts}`;
    })
    .join('\n\n');

  const deskAppearance = resolveDeskBackdropProps(deskBackdrop, deskCustomColor);

  return (
    <div
      data-testid="slides-editor-shell"
      data-folio-font-area="slides"
      style={deskAppearance.style}
      onPointerDownCapture={(e) => blurAiPanelOnOutsidePointerDown(e.target)}
      onMouseDownCapture={(e) => blurAiPanelOnOutsidePointerDown(e.target)}
      className={`folio-slides-theme flex h-full flex-col overflow-hidden text-[var(--navy-900)] ${deskAppearance.className}`}
    >
      {/* Top Canva-Style Floating Glass Header */}
      <header className="folio-glassy-gradient-bar z-30 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="slides-back-to-shelf-btn"
            onClick={() => void closeNotebook()}
            className="folio-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold hover:bg-[var(--surface-tint)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Shelf</span>
          </button>
          <div className="h-4 w-px bg-[var(--border-subtle)]" />
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                else if (e.key === 'Escape') setEditingTitle(false);
              }}
              className="folio-input h-7 w-44 rounded-xl px-2 text-xs font-bold"
            />
          ) : (
            <button
              type="button"
              data-testid="slides-inline-title"
              onClick={() => {
                setTitleDraft(activeNotebook?.title ?? '');
                setEditingTitle(true);
              }}
              className="folio-press folio-display-heading max-w-[180px] truncate rounded-xl px-2 py-1 text-xs font-bold hover:bg-[var(--surface-tint)] sm:text-sm"
            >
              {activeNotebook?.title ?? 'Untitled Presentation'}
            </button>
          )}
          <span
            data-testid="editor-mode-badge"
            className="hidden items-center gap-1 px-1 text-[11px] font-medium text-[var(--navy-600)] sm:inline-flex"
          >
            <Presentation className="h-3 w-3 text-[var(--crimson-500)]" />
            Slides
          </span>
          <button
            type="button"
            data-testid="slides-custom-size-btn"
            onClick={() => setSizeModalOpen(true)}
            className="folio-btn-secondary folio-press inline-flex h-7 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold"
          >
            <Maximize2 className="h-3 w-3 text-[var(--crimson-500)]" />
            <span className="folio-mono">
              {activeNotebook?.slideSizePreset ?? '16:9'} · {slideW}×{slideH}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Undo"
            disabled={undoHistory.length === 0}
            onClick={handleUndo}
            className="folio-press hidden h-8 w-8 items-center justify-center rounded-xl hover:bg-[var(--surface-tint)] disabled:opacity-35 sm:inline-flex"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={redoHistory.length === 0}
            onClick={handleRedo}
            className="folio-press hidden h-8 w-8 items-center justify-center rounded-xl hover:bg-[var(--surface-tint)] disabled:opacity-35 sm:inline-flex"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <span className="hidden items-center gap-1 px-1.5 text-[11px] font-medium text-[var(--navy-600)] md:inline-flex">
            {saveStatus === 'saving' ? (
              'Saving…'
            ) : (
              <>
                <Check className="h-3 w-3 text-[var(--state-success)]" />
                Saved
              </>
            )}
          </span>
          {paneRole !== 'split' && <UpdateHeaderButton />}
          <button
            type="button"
            data-testid="slides-split-view-btn"
            title="Open Side-by-Side Split View"
            aria-pressed={hasSplitPane}
            onClick={() => setSplitPickerOpen(true)}
            className={`folio-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
              hasSplitPane
                ? 'folio-glass-active'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
            <span className="hidden sm:inline">Split</span>
          </button>
          <button
            type="button"
            data-testid="slides-toggle-ai-btn"
            onClick={() => setAiOpen((o) => !o)}
            className={`folio-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
              aiOpen
                ? 'folio-glass-active'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
            <span className="hidden sm:inline">AI</span>
          </button>
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              data-testid="slides-export-btn"
              onClick={() => setExportOpen((o) => !o)}
              className="folio-btn-secondary folio-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {exportOpen && (
              <div className="folio-popover absolute right-0 top-full z-40 mt-2 w-48 rounded-2xl p-1.5 text-xs font-semibold">
                <button
                  type="button"
                  data-testid="slides-export-pptx"
                  onClick={() => {
                    if (!activeNotebook) return;
                    setExportOpen(false);
                    void exportSlidesAsPptx(activeNotebook.title, pages);
                  }}
                  className="folio-press block w-full rounded-xl px-3 py-2 text-left font-bold text-[var(--crimson-500)] hover:bg-[var(--surface-tint)]"
                >
                  PowerPoint (.pptx)
                </button>
                <button
                  type="button"
                  data-testid="slides-export-pdf"
                  onClick={() => void handleExportPdf()}
                  className="folio-press block w-full rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-tint)]"
                >
                  PDF Presentation (.pdf)
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPngZip()}
                  className="folio-press block w-full rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-tint)]"
                >
                  PNG Slide Pack (.zip)
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={handleExportFolio}
                  className="folio-press block w-full rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-tint)]"
                >
                  Folio Backup (.folio.json)
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  data-testid="slides-generate-flashcards-btn"
                  onClick={() => {
                    if (!activeNotebook) return;
                    setExportOpen(false);
                    const cards = generateFlashcardsFromSlides(activeNotebook.id, pages);
                    void (cards.length > 0 ? createFlashcards(cards) : Promise.resolve([])).then(
                      () => setFlashcardsOpen(true),
                    );
                  }}
                  className="folio-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--crimson-500)] hover:bg-[var(--surface-tint)]"
                >
                  <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                  <span>Generate Flashcards</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            data-testid="slides-present-btn"
            onClick={() => setPresentOpen(true)}
            className="folio-btn-crimson inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Present</span>
          </button>
          <button
            type="button"
            aria-label="Open Settings"
            onClick={() => setSettingsOpen(true)}
            className="folio-press inline-flex h-8 w-8 items-center justify-center rounded-xl text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Contextual Properties Ribbon */}
      <SlidesPropertyBar
        selectedElement={singleSelected}
        selectedCount={selectedIds.length}
        hasGroupedSelection={hasGroupedSelection}
        transition={currentSlideData.transition}
        onChangeTransition={(t) =>
          applySlideDataChange({ ...currentSlideData, transition: t }, true)
        }
        onOpenResize={() => setSizeModalOpen(true)}
        onUpdateElement={(patch) => {
          if (!singleSelected) return;
          applySlideDataChange(
            {
              ...currentSlideData,
              elements: currentSlideData.elements.map((el) =>
                el.id === singleSelected.id ? ({ ...el, ...patch } as SlideElement) : el,
              ),
            },
            true,
          );
        }}
        onBringForward={() => {
          if (!singleSelected) return;
          applySlideDataChange(
            {
              ...currentSlideData,
              elements: currentSlideData.elements.map((el) =>
                el.id === singleSelected.id ? { ...el, zIndex: el.zIndex + 1 } : el,
              ),
            },
            true,
          );
        }}
        onSendBackward={() => {
          if (!singleSelected) return;
          applySlideDataChange(
            {
              ...currentSlideData,
              elements: currentSlideData.elements.map((el) =>
                el.id === singleSelected.id
                  ? { ...el, zIndex: Math.max(1, el.zIndex - 1) }
                  : el,
              ),
            },
            true,
          );
        }}
        onDuplicateSelected={duplicateSelectedElements}
        onToggleLock={() => {
          if (!singleSelected) return;
          applySlideDataChange(
            {
              ...currentSlideData,
              elements: currentSlideData.elements.map((el) =>
                el.id === singleSelected.id ? { ...el, locked: !el.locked } : el,
              ),
            },
            true,
          );
        }}
        onDeleteSelected={deleteSelectedElements}
        onAlignSelected={handleAlignSelected}
        onGroupSelected={handleGroupSelected}
        onUngroupSelected={handleUngroupSelected}
        onSaveSelectedToLibrary={handleSaveSelectedToLibrary}
        savedFeedback={elementSavedToast}
      />

      {/* Main Studio Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SlidesLeftRail
          activeTab={railTab}
          onChangeTab={setRailTab}
          slideWidth={slideW}
          slideHeight={slideH}
          drawMode={drawMode}
          drawColor={drawColor}
          drawSize={drawSize}
          onToggleDrawMode={setDrawMode}
          onChangeDrawColor={setDrawColor}
          onChangeDrawSize={setDrawSize}
          onClearInk={() =>
            applySlideDataChange({ ...currentSlideData, inkStrokes: [] }, true)
          }
          onApplyLayout={handleApplyLayout}
          onApplyTemplateSlide={(sd, asNew) => void handleApplyTemplateSlide(sd, asNew)}
          onApplyFullDeckTemplate={(deck) => void handleApplyFullDeckTemplate(deck)}
          onApplyStylePalette={handleApplyStylePalette}
          onAddShape={handleAddShape}
          onAddGraphic={handleAddGraphic}
          onAddCompoundPreset={handleAddCompoundPreset}
          onInsertSavedElement={handleInsertSavedElement}
          savedElementsVersion={savedElementsVersion}
          onAddTable={handleAddTable}
          onAddChart={handleAddChart}
          onAddText={handleAddText}
          onTriggerUploadImage={() => uploadImgInputRef.current?.click()}
          onOpenInsertSketch={() => setSketchModalOpen(true)}
          onChangeBackground={(bg: SlideBackground) =>
            applySlideDataChange({ ...currentSlideData, background: bg }, true)
          }
          onTriggerBackgroundImage={() => uploadBgInputRef.current?.click()}
        />

        <div
          onPointerDownCapture={(e) => blurExternalActiveElement(e.currentTarget)}
          onMouseDownCapture={(e) => blurExternalActiveElement(e.currentTarget)}
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
        >
          <SlideStageCanvas
            slideWidth={slideW}
            slideHeight={slideH}
            slideData={currentSlideData}
            selectedIds={selectedIds}
            editingTextId={editingTextId}
            drawMode={drawMode}
            drawColor={drawColor}
            drawSize={drawSize}
            canPaste={copiedElements.length > 0}
            hasGroupedSelection={hasGroupedSelection}
            onSelectIds={setSelectedIds}
            onStartEditText={setEditingTextId}
            onChangeSlideData={applySlideDataChange}
            onCopySelected={copySelectedElements}
            onPasteClipboard={pasteCopiedElements}
            onDuplicateSelected={duplicateSelectedElements}
            onDeleteSelected={deleteSelectedElements}
            onExpandFullWidth={handleExpandFullWidth}
            onSetFullSlide={handleSetFullSlide}
            onBringForward={handleBringForwardSelected}
            onSendBackward={handleSendBackwardSelected}
            onGroupSelected={handleGroupSelected}
            onUngroupSelected={handleUngroupSelected}
            onSaveSelectedToLibrary={handleSaveSelectedToLibrary}
            onToggleLock={handleToggleLockSelected}
            onAddTextBox={() => handleAddText('body')}
            onSelectAll={handleSelectAll}
            onDropImageFiles={(files) => void handleUploadSlideImages(files)}
          />

          <SlideFilmstrip
            pages={pages}
            activePageId={activeSlide?.id ?? null}
            speakerNotesOpen={speakerNotesOpen}
            speakerNotes={currentSlideData.speakerNotes}
            onToggleSpeakerNotes={() => setSpeakerNotesOpen((o) => !o)}
            onChangeSpeakerNotes={(notes) =>
              applySlideDataChange({ ...currentSlideData, speakerNotes: notes }, false)
            }
            onSelectSlide={setActivePageId}
            onAddSlide={() =>
              void addSlidePage(
                {
                  ...createSlideLayout('bullets', slideW, slideH),
                  speakerNotes: '',
                  transition: currentSlideData.transition,
                  inkStrokes: [],
                },
                activeSlide?.id,
                activeNotebook?.id,
              )
            }
            onDuplicateSlide={(id) => void duplicatePage(id)}
            onMoveSlide={handleMoveSlide}
            onDeleteSlide={(id) => void deletePage(id)}
          />
        </div>

        <NotesAiPanel
          open={aiOpen}
          documentText={slideDeckPlainText}
          getSelectedText={() =>
            singleSelected?.kind === 'text' ? singleSelected.text : ''
          }
          onInsertAtCursor={(text) => {
            const box = createSlideTextElement('body', slideW, slideH, nextZ());
            box.text = text;
            applySlideDataChange(
              { ...currentSlideData, elements: [...currentSlideData.elements, box] },
              true,
            );
            setSelectedIds([box.id]);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setAiOpen(false)}
        />
      </div>

      <SlideSizeModal
        open={sizeModalOpen}
        currentPreset={activeNotebook?.slideSizePreset ?? '16:9'}
        currentWidth={slideW}
        currentHeight={slideH}
        onApply={(params) =>
          void resizeActiveSlideDeck({ ...params, notebookId: activeNotebook?.id })
        }
        onClose={() => setSizeModalOpen(false)}
      />

      <SlidePresentMode
        open={presentOpen}
        pages={pages}
        startIndex={activeIndex}
        onClose={() => setPresentOpen(false)}
      />

      <input
        ref={uploadImgInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length > 0) void handleUploadSlideImages(files);
        }}
        className="hidden"
      />
      <input
        ref={uploadBgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadBackgroundImage(f);
        }}
        className="hidden"
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <SplitWorkspacePickerModal
        open={splitPickerOpen}
        onClose={() => setSplitPickerOpen(false)}
      />

      <InsertSketchModal
        open={sketchModalOpen}
        onInsert={({ dataUrl, width, height }) => {
          const el = createSlideImageElement(
            { dataUrl, naturalWidth: width, naturalHeight: height },
            slideW,
            slideH,
            nextZ(),
          );
          applySlideDataChange(
            { ...currentSlideData, elements: [...currentSlideData.elements, el] },
            true,
          );
          setSelectedIds([el.id]);
        }}
        onClose={() => setSketchModalOpen(false)}
      />

      <FlashcardsStudioModal
        open={flashcardsOpen}
        initialTab="review"
        scopeNotebookId={activeNotebook?.id ?? null}
        onClose={() => setFlashcardsOpen(false)}
      />
    </div>
  );
};

export default SlidesEditor;
