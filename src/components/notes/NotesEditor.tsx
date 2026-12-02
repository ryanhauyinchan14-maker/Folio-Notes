import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Columns2,
  Download,
  FileText,
  GraduationCap,
  ListTree,
  Lock,
  Mic,
  Presentation,
  Printer,
  Settings,
  Sparkles,
} from 'lucide-react';
import { COVER_PRESETS } from '../../constants/covers';
import { createDefaultNoteDocumentData, repository } from '../../db/repository';
import {
  buildStandaloneNoteHtml,
  computeNoteStats,
  downloadNoteFile,
  extractNoteOutline,
  noteJsonToMarkdown,
} from '../../notes/noteExport';
import {
  clearNotesSearch,
  getNotesSearchState,
  replaceActiveSearchMatch,
  replaceAllSearchMatches,
  scrollActiveSearchMatchIntoView,
  setNotesSearchState,
} from '../../notes/searchExtension';
import {
  createNotesExtensions,
  type WikiLinkEventDetail,
} from '../../notes/tiptapExtensions';
import { convertNoteDocToSlides } from '../../slides/docToSlides';
import { useAppStore } from '../../store/useAppStore';
import { generateFlashcardsFromNoteDoc } from '../../study/flashcardsEngine';
import type {
  Notebook,
  NoteDocumentData,
  NotePageMargins,
  NotePageStyle,
} from '../../types/notes';
import {
  buildFolioNotebookExport,
  sanitizeExportFilename,
  triggerBlobDownload,
} from '../../utils/exportNotebook';
import { isSupportedImageFile, processUploadedImage } from '../../utils/imageImport';
import { resolveDeskBackdropProps } from '../../utils/settings';
import {
  blurAiPanelOnOutsidePointerDown,
  blurExternalActiveElement,
  canPassThroughUndoFromTarget,
} from '../../utils/shortcuts';
import { hasVaultSetup } from '../../utils/vaultCrypto';
import { UpdateHeaderButton } from '../common/UpdatePill';
import { FlashcardsStudioModal } from '../modals/FlashcardsStudioModal';
import { InsertSketchModal } from '../modals/InsertSketchModal';
import { SettingsModal } from '../modals/SettingsModal';
import { SplitWorkspacePickerModal } from '../modals/SplitWorkspacePickerModal';
import { UnlockNotebookModal } from '../modals/UnlockNotebookModal';
import { VaultSetupModal } from '../modals/VaultSetupModal';
import { AudioNotesPopover, formatAudioTime } from '../studio/AudioNotesPopover';
import { NotesAiPanel } from './NotesAiPanel';
import { NotesFindBar } from './NotesFindBar';
import { NotesFormattingToolbar } from './NotesFormattingToolbar';
import { NotesOutlineSidebar } from './NotesOutlineSidebar';
import { NotesSlashMenu } from './NotesSlashMenu';
import { WikiLinkPopup } from './WikiLinkPopup';

const MARGIN_PX: Record<NotePageMargins, number> = {
  narrow: 40,
  normal: 72,
  wide: 104,
};

interface NotesEditorProps {
  paneRole?: 'primary' | 'split';
}

export const NotesEditor: React.FC<NotesEditorProps> = ({ paneRole = 'primary' }) => {
  const storeActiveNotebook = useAppStore((s) => s.activeNotebook);
  const storePages = useAppStore((s) => s.pages);
  const splitPane = useAppStore((s) => s.splitPane);
  const activeNotebook =
    paneRole === 'split' ? splitPane?.notebook ?? null : storeActiveNotebook;
  const pages = useMemo(
    () => (paneRole === 'split' ? splitPane?.pages ?? [] : storePages),
    [paneRole, splitPane?.pages, storePages],
  );
  const hasSplitPane = Boolean(splitPane);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const deskBackdrop = useAppStore((s) => s.deskBackdrop);
  const deskCustomColor = useAppStore((s) => s.deskCustomColor);
  const closeNotebook = useAppStore((s) => s.closeNotebook);
  const closeSplitPane = useAppStore((s) => s.closeSplitPane);
  const lockNow = useAppStore((s) => s.lockNow);
  const openNotebook = useAppStore((s) => s.openNotebook);
  const updateNotebookMeta = useAppStore((s) => s.updateNotebookMeta);
  const saveNotePageData = useAppStore((s) => s.saveNotePageData);
  const createNotebook = useAppStore((s) => s.createNotebook);
  const openSplitNotebook = useAppStore((s) => s.openSplitNotebook);
  const createFlashcards = useAppStore((s) => s.createFlashcards);
  const defaultSlideSizePreset = useAppStore((s) => s.defaultSlideSizePreset);
  const blockAiOnVaultLocked = useAppStore((s) => s.blockAiOnVaultLocked);
  const isAiBlockedByVault = Boolean(activeNotebook?.isLocked && blockAiOnVaultLocked);

  const activePage = pages[0] ?? null;
  const initialNoteData: NoteDocumentData = useMemo(
    () => activePage?.noteData ?? createDefaultNoteDocumentData(),
    [activePage?.noteData],
  );

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeNotebook?.title ?? 'Untitled Document');
  const [outlineOpen, setOutlineOpen] = useState(() => !useAppStore.getState().splitPane);
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    if (isAiBlockedByVault && aiOpen) {
      setAiOpen(false);
    }
  }, [isAiBlockedByVault, aiOpen]);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [sketchModalOpen, setSketchModalOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [vaultSetupOpen, setVaultSetupOpen] = useState(false);
  const [lockExistingOpen, setLockExistingOpen] = useState(false);
  const [convertingSlides, setConvertingSlides] = useState(false);
  const [docZoom, setDocZoom] = useState(1);
  const [findOpen, setFindOpen] = useState(false);
  const [replaceExpanded, setReplaceExpanded] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findMatchesCount, setFindMatchesCount] = useState(0);
  const [findActiveIndex, setFindActiveIndex] = useState(-1);
  const [findFocusSignal, setFindFocusSignal] = useState(0);
  const findOpenRef = useRef(findOpen);
  findOpenRef.current = findOpen;

  useEffect(() => {
    if (hasSplitPane) {
      setOutlineOpen(false);
    }
  }, [hasSplitPane]);

  const [pageStyle, setPageStyle] = useState<NotePageStyle>(initialNoteData.pageStyle);
  const [pageMargins, setPageMargins] = useState<NotePageMargins>(initialNoteData.pageMargins);
  const [defaultFont, setDefaultFont] = useState<string>(initialNoteData.defaultFont);
  const [noteJson, setNoteJson] = useState<Record<string, unknown>>(initialNoteData.contentJson);
  const [plainText, setPlainText] = useState<string>(initialNoteData.plainText);

  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    range: { from: number; to: number } | null;
    position: { left: number; top: number };
  }>({ open: false, query: '', range: null, position: { left: 160, top: 200 } });
  const [wikiState, setWikiState] = useState<{
    open: boolean;
    query: string;
    range: { from: number; to: number } | null;
    position: { left: number; top: number };
  }>({ open: false, query: '', range: null, position: { left: 180, top: 220 } });
  const [incomingBacklinks, setIncomingBacklinks] = useState<Notebook[]>([]);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const scrollViewportRef = useRef<HTMLElement | null>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef<NoteDocumentData>(initialNoteData);

  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (useAppStore.getState().ctrlScrollBehavior === 'gui-scale') return;
      e.preventDefault();
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      setDocZoom((prev) => Math.max(0.75, Math.min(2.0, Math.round((prev + step) * 100) / 100)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const extensions = useMemo(() => createNotesExtensions(), []);

  const persistNow = useCallback(
    (data: NoteDocumentData) => {
      if (!activePage) return;
      saveNotePageData(activePage.id, data);
    },
    [activePage, saveNotePageData],
  );

  const schedulePersist = useCallback(
    (data: NoteDocumentData) => {
      latestDataRef.current = data;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        persistNow(latestDataRef.current);
      }, 350);
    },
    [persistNow],
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      const st = useAppStore.getState();
      const targetNb =
        st.activeNotebook?.id === activeNotebook?.id
          ? st.activeNotebook
          : st.splitPane?.notebook.id === activeNotebook?.id
            ? st.splitPane?.notebook
            : null;
      if (activePage && targetNb && !targetNb.isLocked) {
        persistNow(latestDataRef.current);
      }
    }
  }, [activeNotebook?.id, activePage, persistNow]);

  const flushBeforeVaultAction = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!activeNotebook || !activePage) return;
    const st = useAppStore.getState();
    const effectiveKey =
      paneRole === 'split'
        ? (st.splitPane?.unlockedMasterKey ?? null)
        : st.unlockedMasterKey;
    if (activeNotebook.isLocked && !effectiveKey) return;
    saveNotePageData(activePage.id, latestDataRef.current);
    await repository.saveNoteDocument(
      activeNotebook.id,
      activePage.id,
      latestDataRef.current,
      effectiveKey,
    );
  }, [activeNotebook, activePage, paneRole, saveNotePageData]);

  const handleVaultLockClick = useCallback(async () => {
    if (!activeNotebook) return;
    await flushBeforeVaultAction();
    if (activeNotebook.isLocked) {
      if (paneRole === 'split') {
        await closeSplitPane();
      } else {
        await lockNow();
      }
      return;
    }
    if (!hasVaultSetup()) {
      setVaultSetupOpen(true);
      return;
    }
    setLockExistingOpen(true);
  }, [activeNotebook, closeSplitPane, flushBeforeVaultAction, lockNow, paneRole]);

  useEffect(() => {
    return () => {
      flushPendingSave();
    };
  }, [flushPendingSave]);

  useEffect(() => {
    if (!activeNotebook || activeNotebook.isLocked) {
      setIncomingBacklinks([]);
      return;
    }
    let cancelled = false;
    void repository.getIncomingBacklinks(activeNotebook.id).then((items) => {
      if (!cancelled) setIncomingBacklinks(items);
    });
    return () => {
      cancelled = true;
    };
  }, [activeNotebook?.id, activeNotebook?.isLocked]);

  useEffect(() => {
    if (paneRole === 'split') return;
    const handleOpenWiki = (ev: Event) => {
      const detail = (ev as CustomEvent<WikiLinkEventDetail>).detail;
      if (!detail?.targetId) return;
      flushPendingSave();
      if (detail.split) {
        void openSplitNotebook(detail.targetId);
      } else {
        void openNotebook(detail.targetId);
      }
    };
    window.addEventListener('folio:open-wiki-link', handleOpenWiki);
    return () => window.removeEventListener('folio:open-wiki-link', handleOpenWiki);
  }, [paneRole, flushPendingSave, openNotebook, openSplitNotebook]);

  const editor = useEditor({
    extensions,
    content: initialNoteData.contentJson,
    editorProps: {
      attributes: {
        class: 'folio-notes-prose min-h-[680px]',
        'data-testid': 'notes-tiptap-editor',
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(isSupportedImageFile);
        if (files.length === 0) return false;
        event.preventDefault();
        void insertImageFiles(files);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(isSupportedImageFile);
        if (files.length === 0) return false;
        event.preventDefault();
        void insertImageFiles(files);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as Record<string, unknown>;
      const html = ed.getHTML();
      const text = ed.getText({ blockSeparator: '\n' });
      setNoteJson(json);
      setPlainText(text);

      // Detect wiki-link trigger ("[[query") or slash command trigger ("/")
      const { from } = ed.state.selection;
      const $pos = ed.state.selection.$from;
      const textBefore = $pos.parent.textBetween(0, $pos.parentOffset, '\0', '\0');
      const wikiMatch = /\[\[([^\[\]]*)$/.exec(textBefore);
      const match = wikiMatch ? null : /(?:^|\s)\/([a-zA-Z0-9]*)$/.exec(textBefore);

      const computePopupPos = () => {
        let left = 180;
        let top = 220;
        try {
          const coords = ed.view.coordsAtPos(from);
          left = Math.max(16, Math.min(window.innerWidth - 290, coords.left));
          top = Math.max(80, Math.min(window.innerHeight - 300, coords.bottom + 8));
        } catch {
          // Safe fallback in jsdom or detached views
        }
        return { left, top };
      };

      if (wikiMatch) {
        const wQuery = wikiMatch[1] ?? '';
        const wikiFrom = from - wQuery.length - 2;
        setWikiState({
          open: true,
          query: wQuery,
          range: { from: wikiFrom, to: from },
          position: computePopupPos(),
        });
        if (slashState.open) {
          setSlashState((prev) => ({ ...prev, open: false }));
        }
      } else {
        if (wikiState.open) {
          setWikiState((prev) => ({ ...prev, open: false }));
        }
        if (match) {
          const query = match[1] ?? '';
          const slashFrom = from - query.length - 1;
          setSlashState({
            open: true,
            query,
            range: { from: slashFrom, to: from },
            position: computePopupPos(),
          });
        } else if (slashState.open) {
          setSlashState((prev) => ({ ...prev, open: false }));
        }
      }

      const nextData: NoteDocumentData = {
        ...latestDataRef.current,
        contentJson: json,
        contentHtml: html,
        plainText: text,
        pageStyle,
        pageMargins,
        defaultFont,
      };
      if (findOpenRef.current) {
        const searchSt = getNotesSearchState(ed);
        setFindMatchesCount(searchSt?.matches.length ?? 0);
        setFindActiveIndex(searchSt?.activeIndex ?? -1);
      }
      schedulePersist(nextData);
    },
  });

  const insertImageFiles = async (files: File[]) => {
    if (!editor) return;
    for (const file of files) {
      if (!isSupportedImageFile(file)) continue;
      try {
        const { dataUrl } = await processUploadedImage(file);
        editor.chain().focus().setImage({ src: dataUrl, alt: file.name }).run();
      } catch {
        // Skip corrupt images
      }
    }
  };

  useEffect(() => {
    if (!exportOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [exportOpen]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (!findOpen) {
      clearNotesSearch(editor);
      setFindMatchesCount(0);
      setFindActiveIndex(-1);
      return;
    }
    const cur = getNotesSearchState(editor);
    if (
      cur &&
      cur.query === findQuery &&
      cur.caseSensitive === findCaseSensitive
    ) {
      setFindMatchesCount(cur.matches.length);
      setFindActiveIndex(cur.activeIndex);
      return;
    }
    const next = setNotesSearchState(editor, {
      query: findQuery,
      caseSensitive: findCaseSensitive,
    });
    const count = next?.matches.length ?? 0;
    setFindMatchesCount(count);
    setFindActiveIndex(next?.activeIndex ?? -1);
    if (count > 0) {
      if (
        typeof window !== 'undefined' &&
        typeof window.requestAnimationFrame === 'function'
      ) {
        window.requestAnimationFrame(() =>
          scrollActiveSearchMatchIntoView(editor),
        );
      } else {
        scrollActiveSearchMatchIntoView(editor);
      }
    }
  }, [editor, findOpen, findQuery, findCaseSensitive]);

  const openFindBar = useCallback(
    (withReplace = false) => {
      if (editor && !editor.isDestroyed) {
        const { from, to } = editor.state.selection;
        if (from !== to) {
          const selected = editor.state.doc.textBetween(from, to, ' ');
          if (
            selected.length > 0 &&
            selected.length <= 120 &&
            !selected.includes('\n')
          ) {
            setFindQuery(selected);
          }
        }
      }
      setFindOpen(true);
      if (withReplace) {
        setReplaceExpanded(true);
      }
      setFindFocusSignal((n) => n + 1);
    },
    [editor],
  );

  const closeFindBar = useCallback(() => {
    const searchSt = getNotesSearchState(editor);
    const activeMatch =
      searchSt &&
      searchSt.activeIndex >= 0 &&
      searchSt.activeIndex < searchSt.matches.length
        ? searchSt.matches[searchSt.activeIndex]
        : null;
    setFindOpen(false);
    setReplaceExpanded(false);
    if (editor && !editor.isDestroyed) {
      clearNotesSearch(editor);
      if (activeMatch) {
        try {
          editor
            .chain()
            .focus()
            .setTextSelection({ from: activeMatch.from, to: activeMatch.to })
            .run();
        } catch {
          editor.commands.focus();
        }
      } else {
        editor.commands.focus();
      }
    }
  }, [editor]);

  const stepFindMatch = useCallback(
    (delta: number) => {
      if (!editor || editor.isDestroyed) return;
      const cur = getNotesSearchState(editor);
      if (!cur || cur.matches.length === 0) return;
      const next = setNotesSearchState(editor, {
        activeIndex: cur.activeIndex + delta,
      });
      setFindMatchesCount(next?.matches.length ?? 0);
      setFindActiveIndex(next?.activeIndex ?? -1);
      scrollActiveSearchMatchIntoView(editor);
    },
    [editor],
  );

  const handleReplaceOne = useCallback(
    (replacement: string) => {
      if (!editor || editor.isDestroyed) return;
      if (!replaceActiveSearchMatch(editor, replacement)) return;
      const next = getNotesSearchState(editor);
      setFindMatchesCount(next?.matches.length ?? 0);
      setFindActiveIndex(next?.activeIndex ?? -1);
      if ((next?.matches.length ?? 0) > 0) {
        scrollActiveSearchMatchIntoView(editor);
      }
    },
    [editor],
  );

  const handleReplaceAll = useCallback(
    (replacement: string) => {
      if (!editor || editor.isDestroyed) return;
      if (replaceAllSearchMatches(editor, replacement) <= 0) return;
      const next = getNotesSearchState(editor);
      setFindMatchesCount(next?.matches.length ?? 0);
      setFindActiveIndex(next?.activeIndex ?? -1);
    },
    [editor],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (paneRole !== 'primary') return;
      const st = useAppStore.getState();
      if (st.splitPane && activeNotebook && st.activeNotebook?.id !== activeNotebook.id) {
        return;
      }
      if (settingsOpen || splitPickerOpen || sketchModalOpen || flashcardsOpen || !editor) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        openFindBar(false);
        return;
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        e.stopPropagation();
        openFindBar(true);
        return;
      }
      if (findOpen && e.key === 'F3') {
        e.preventDefault();
        e.stopPropagation();
        stepFindMatch(e.shiftKey ? -1 : 1);
        return;
      }
      if (findOpen && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeFindBar();
        return;
      }
      const isUndoOrRedoKey =
        (mod && !e.altKey && e.key.toLowerCase() === 'z') ||
        (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'y');
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (['input', 'textarea', 'select'].includes(target.tagName.toLowerCase()) ||
          target.isContentEditable) &&
        !(isUndoOrRedoKey && canPassThroughUndoFromTarget(target))
      ) {
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        editor.chain().focus().undo().run();
      } else if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        editor.chain().focus().redo().run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeNotebook?.id,
    closeFindBar,
    editor,
    findOpen,
    flashcardsOpen,
    openFindBar,
    paneRole,
    settingsOpen,
    sketchModalOpen,
    splitPickerOpen,
    stepFindMatch,
  ]);

  const stats = useMemo(() => computeNoteStats(plainText), [plainText]);
  const outlineItems = useMemo(() => extractNoteOutline(noteJson), [noteJson]);

  const handlePageStyleChange = (next: NotePageStyle) => {
    setPageStyle(next);
    schedulePersist({ ...latestDataRef.current, pageStyle: next });
  };

  const handlePageMarginsChange = (next: NotePageMargins) => {
    setPageMargins(next);
    schedulePersist({ ...latestDataRef.current, pageMargins: next });
  };

  const handleDefaultFontChange = (nextFont: string) => {
    setDefaultFont(nextFont);
    schedulePersist({ ...latestDataRef.current, defaultFont: nextFont });
  };

  const handleSelectHeading = (index: number) => {
    const headings = editorContainerRef.current?.querySelectorAll('h1, h2, h3');
    const target = headings?.[index] as HTMLElement | undefined;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const commitTitle = () => {
    setEditingTitle(false);
    if (!activeNotebook) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== activeNotebook.title) {
      void updateNotebookMeta(activeNotebook.id, { title: trimmed });
    }
  };

  const handleBackToShelf = async () => {
    flushPendingSave();
    await closeNotebook();
  };

  const handleExportMarkdown = () => {
    setExportOpen(false);
    const md = `# ${activeNotebook?.title ?? 'Untitled Document'}\n\n${noteJsonToMarkdown(noteJson)}`;
    downloadNoteFile(
      `${sanitizeExportFilename(activeNotebook?.title ?? 'Document')}.md`,
      md,
      'text/markdown;charset=utf-8',
    );
  };

  const handleExportHtml = (asWordDoc = false) => {
    setExportOpen(false);
    const html = buildStandaloneNoteHtml(
      activeNotebook?.title ?? 'Untitled Document',
      editor?.getHTML() ?? latestDataRef.current.contentHtml,
      defaultFont,
    );
    const ext = asWordDoc ? 'doc' : 'html';
    const mime = asWordDoc ? 'application/msword;charset=utf-8' : 'text/html;charset=utf-8';
    downloadNoteFile(`${sanitizeExportFilename(activeNotebook?.title ?? 'Document')}.${ext}`, html, mime);
  };

  const handleExportFolio = () => {
    setExportOpen(false);
    if (!activeNotebook) return;
    flushPendingSave();
    const archive = buildFolioNotebookExport(activeNotebook, pages);
    const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `${sanitizeExportFilename(activeNotebook.title)}.folio.json`);
  };

  const handlePrintPdf = () => {
    setExportOpen(false);
    window.print?.();
  };

  const handleConvertToSlides = async (openInSplit: boolean) => {
    if (!activeNotebook || convertingSlides) return;
    setExportOpen(false);
    setConvertingSlides(true);
    try {
      flushPendingSave();
      const { paper, slides } = convertNoteDocToSlides(
        activeNotebook.title,
        latestDataRef.current,
        defaultSlideSizePreset,
      );
      const slidePresetCover = COVER_PRESETS[2] ?? COVER_PRESETS[0];
      const deckTitle = `${activeNotebook.title} — Slides`;
      const created = await createNotebook({
        title: deckTitle,
        mode: 'slides',
        slideSizePreset: defaultSlideSizePreset,
        folderId: activeNotebook.folderId,
        cover: { ...slidePresetCover.cover },
        paper,
        initialSlides: slides,
        openImmediately: !openInSplit,
      });
      if (openInSplit) {
        await openSplitNotebook(created.id);
      }
    } finally {
      setConvertingSlides(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    if (!activeNotebook) return;
    setExportOpen(false);
    flushPendingSave();
    const cards = generateFlashcardsFromNoteDoc(
      activeNotebook.id,
      activeNotebook.title,
      latestDataRef.current,
    );
    if (cards.length > 0) {
      await createFlashcards(cards);
    }
    setFlashcardsOpen(true);
  };

  const deskAppearance = resolveDeskBackdropProps(deskBackdrop, deskCustomColor);

  return (
    <div
      data-testid="notes-editor-shell"
      data-folio-font-area="notes"
      style={deskAppearance.style}
      onPointerDownCapture={(e) => blurAiPanelOnOutsidePointerDown(e.target)}
      onMouseDownCapture={(e) => blurAiPanelOnOutsidePointerDown(e.target)}
      className={`flex h-full flex-col overflow-hidden text-[var(--navy-900)] ${deskAppearance.className}`}
    >
      {/* Top Floating Glass Header */}
      <header className="pointer-events-none sticky top-2.5 z-30 flex items-center justify-between gap-2 px-3 py-2">
        <div className="folio-glass-island pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-2xl px-2 py-1">
          <button
            type="button"
            data-testid="notes-back-to-shelf-btn"
            onClick={() => void handleBackToShelf()}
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
              data-testid="notes-inline-title"
              onClick={() => {
                setTitleDraft(activeNotebook?.title ?? '');
                setEditingTitle(true);
              }}
              className="folio-press max-w-[180px] truncate rounded-xl px-2 py-1 text-xs font-bold hover:bg-[var(--surface-tint)] sm:text-sm"
            >
              {activeNotebook?.title ?? 'Untitled Document'}
            </button>
          )}

          <span
            data-testid="editor-mode-badge"
            className="folio-glass-badge hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-flex"
          >
            <FileText className="h-3 w-3 text-[var(--crimson-500)]" />
            Notes
          </span>

          <button
            type="button"
            data-testid="notes-toggle-outline-btn"
            title="Toggle Document Outline"
            aria-pressed={outlineOpen}
            onClick={() => setOutlineOpen((o) => !o)}
            className={`folio-press hidden h-7 items-center gap-1 rounded-xl px-2 text-xs font-semibold lg:inline-flex ${
              outlineOpen ? 'folio-glass-active' : 'hover:bg-[var(--surface-tint)]'
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            <span>Outline</span>
          </button>
        </div>

        <div className="folio-glass-island pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl px-2 py-1">
          <span className="hidden items-center gap-1 px-2 text-[11px] font-medium text-[var(--navy-600)] sm:inline-flex">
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

          {activeNotebook && (
            <button
              type="button"
              data-testid="notes-vault-lock-btn"
              title={
                activeNotebook.isLocked
                  ? 'Lock this Doc now and clear Vault Master Key from memory'
                  : 'Lock this Doc with Vault encryption (AES-GCM-256)'
              }
              onClick={() => void handleVaultLockClick()}
              className={
                activeNotebook.isLocked
                  ? 'folio-press folio-badge-warning inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold hover:opacity-90'
                  : 'folio-press inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 text-xs font-bold hover:bg-[var(--surface-tint)]'
              }
            >
              <Lock
                className={`h-3.5 w-3.5 ${
                  activeNotebook.isLocked ? '' : 'text-[var(--navy-600)]'
                }`}
              />
              <span className="hidden sm:inline">
                {activeNotebook.isLocked ? 'Lock Now' : 'Lock Doc'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="notes-audio-btn"
            title="Audio Lecture Notes"
            aria-pressed={audioOpen}
            onClick={() => setAudioOpen((o) => !o)}
            className={`folio-press inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-xs font-bold ${
              audioOpen
                ? 'folio-glass-active'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
            }`}
          >
            <Mic className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
            <span className="hidden sm:inline">Audio</span>
          </button>

          <button
            type="button"
            data-testid="notes-split-view-btn"
            title="Open Side-by-Side Split View"
            aria-pressed={hasSplitPane}
            onClick={() => setSplitPickerOpen(true)}
            className={`folio-press inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold ${
              hasSplitPane
                ? 'folio-glass-active'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
            <span className="hidden sm:inline">Split</span>
          </button>

          {!isAiBlockedByVault && (
            <button
              type="button"
              data-testid="notes-toggle-ai-btn"
              onClick={() => setAiOpen((o) => !o)}
              className={`folio-press inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold ${
                aiOpen
                  ? 'folio-glass-active'
                  : 'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-tint)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
              <span>AI Study</span>
            </button>
          )}

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              data-testid="notes-export-btn"
              onClick={() => setExportOpen((o) => !o)}
              className="folio-btn-crimson inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {exportOpen && (
              <div className="folio-popover absolute right-0 top-full z-40 mt-2 w-52 rounded-2xl p-1.5 text-xs font-semibold">
                <button
                  type="button"
                  data-testid="notes-export-md"
                  onClick={handleExportMarkdown}
                  className="folio-press flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-[var(--surface-tint)]"
                >
                  <span>Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  data-testid="notes-export-html"
                  onClick={() => handleExportHtml(false)}
                  className="folio-press flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-[var(--surface-tint)]"
                >
                  <span>Web Document (.html)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportHtml(true)}
                  className="folio-press flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-[var(--surface-tint)]"
                >
                  <span>Word Compatible (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="folio-press flex w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-[var(--surface-tint)]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={handleExportFolio}
                  className="folio-press flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-[var(--surface-tint)]"
                >
                  <span>Folio Backup (.folio.json)</span>
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  disabled={convertingSlides}
                  data-testid="notes-convert-to-slides-btn"
                  onClick={() => void handleConvertToSlides(false)}
                  className="folio-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--crimson-500)] hover:bg-[var(--surface-tint)] disabled:opacity-50"
                >
                  <Presentation className="h-3.5 w-3.5 shrink-0" />
                  <span>Convert to Slides Deck</span>
                </button>
                <button
                  type="button"
                  disabled={convertingSlides}
                  data-testid="notes-convert-to-slides-split-btn"
                  onClick={() => void handleConvertToSlides(true)}
                  className="folio-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-tint)] disabled:opacity-50"
                >
                  <Columns2 className="h-3.5 w-3.5 shrink-0 text-[var(--crimson-500)]" />
                  <span>Convert &amp; Open Split View</span>
                </button>
                <button
                  type="button"
                  data-testid="notes-generate-flashcards-btn"
                  onClick={() => void handleGenerateFlashcards()}
                  className="folio-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-tint)]"
                >
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--crimson-500)]" />
                  <span>Generate Flashcards</span>
                </button>
              </div>
            )}
          </div>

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

      {/* Main Split Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NotesOutlineSidebar
          open={outlineOpen}
          items={outlineItems}
          incomingBacklinks={incomingBacklinks}
          onSelectHeading={handleSelectHeading}
          onOpenBacklink={(id) => {
            flushPendingSave();
            void openNotebook(id);
          }}
          onSplitBacklink={(id) => {
            flushPendingSave();
            void openSplitNotebook(id);
          }}
        />

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <NotesFormattingToolbar
            editor={editor}
            pageStyle={pageStyle}
            pageMargins={pageMargins}
            fontStack={defaultFont}
            onChangePageStyle={handlePageStyleChange}
            onChangePageMargins={handlePageMarginsChange}
            onChangeDefaultFont={handleDefaultFontChange}
            onTriggerImageUpload={() => imageInputRef.current?.click()}
            onOpenInsertSketch={() => setSketchModalOpen(true)}
            onOpenFind={() => openFindBar(false)}
            findOpen={findOpen}
          />

          <NotesFindBar
            open={findOpen}
            replaceExpanded={replaceExpanded}
            query={findQuery}
            caseSensitive={findCaseSensitive}
            matchCount={findMatchesCount}
            activeIndex={findActiveIndex}
            focusSignal={findFocusSignal}
            onQueryChange={setFindQuery}
            onToggleCaseSensitive={() => setFindCaseSensitive((v) => !v)}
            onToggleReplace={() => setReplaceExpanded((v) => !v)}
            onNext={() => stepFindMatch(1)}
            onPrev={() => stepFindMatch(-1)}
            onReplaceOne={handleReplaceOne}
            onReplaceAll={handleReplaceAll}
            onClose={closeFindBar}
          />

          <main
            ref={scrollViewportRef}
            data-testid="notes-scroll-viewport"
            onPointerDownCapture={(e) => blurExternalActiveElement(e.currentTarget)}
            onMouseDownCapture={(e) => blurExternalActiveElement(e.currentTarget)}
            className="custom-scrollbar flex-1 overflow-y-auto px-4 pb-20 pt-4"
          >
            <div
              ref={editorContainerRef}
              onClick={() => editor?.commands.focus()}
              style={{
                fontFamily: defaultFont,
                transform: docZoom !== 1 ? `scale(${docZoom})` : undefined,
                transformOrigin: 'top center',
              }}
              className={`mx-auto transition-all duration-150 ${
                pageStyle === 'paginated'
                  ? 'w-full max-w-[816px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[0_10px_34px_rgba(7,45,89,0.10)]'
                  : 'w-full max-w-5xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/95 shadow-sm'
              }`}
            >
              <div
                style={{
                  paddingLeft: `${MARGIN_PX[pageMargins]}px`,
                  paddingRight: `${MARGIN_PX[pageMargins]}px`,
                  paddingTop: '48px',
                  paddingBottom: '64px',
                }}
              >
                <EditorContent editor={editor} />
              </div>
            </div>
          </main>

          {/* Bottom Floating Word Count & Zoom Pill */}
          <div
            data-testid="notes-status-bar"
            className="folio-glass-island pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-1.5 text-[11px] font-semibold text-[var(--navy-900)]"
          >
            <span className="tabular-nums">
              {stats.words} word{stats.words === 1 ? '' : 's'}
            </span>
            <span className="text-[var(--navy-600)]">·</span>
            <span className="hidden tabular-nums sm:inline">
              {stats.characters} chars
            </span>
            <span className="hidden text-[var(--navy-600)] sm:inline">·</span>
            <span className="tabular-nums">
              {stats.readingMinutes} min read
            </span>
            <span className="text-[var(--navy-600)]">·</span>
            <select
              aria-label="Document zoom"
              data-testid="notes-zoom-select"
              value={String(docZoom)}
              onChange={(e) => setDocZoom(Number(e.target.value))}
              className="bg-transparent font-mono text-[11px] font-bold outline-none"
            >
              {![0.75, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2].includes(docZoom) && (
                <option value={String(docZoom)}>{Math.round(docZoom * 100)}%</option>
              )}
              <option value="0.75">75%</option>
              <option value="0.85">85%</option>
              <option value="1">100%</option>
              <option value="1.15">115%</option>
              <option value="1.3">130%</option>
              <option value="1.5">150%</option>
              <option value="1.75">175%</option>
              <option value="2">200%</option>
            </select>
          </div>

          <NotesSlashMenu
            open={slashState.open}
            query={slashState.query}
            position={slashState.position}
            editor={editor}
            slashRange={slashState.range}
            onPickImage={() => imageInputRef.current?.click()}
            onOpenInsertSketch={() => setSketchModalOpen(true)}
            onClose={() => setSlashState((prev) => ({ ...prev, open: false }))}
          />

          <WikiLinkPopup
            open={wikiState.open}
            query={wikiState.query}
            position={wikiState.position}
            editor={editor}
            wikiRange={wikiState.range}
            currentNotebookId={activeNotebook?.id}
            onClose={() => setWikiState((prev) => ({ ...prev, open: false }))}
          />
        </div>

        <NotesAiPanel
          open={aiOpen && !isAiBlockedByVault}
          documentText={plainText}
          getSelectedText={() => {
            if (!editor) return '';
            const { from, to } = editor.state.selection;
            return from === to ? '' : editor.state.doc.textBetween(from, to, ' ');
          }}
          isVaultLocked={Boolean(activeNotebook?.isLocked)}
          onInsertAtCursor={(text) => {
            editor?.chain().focus().insertContent(`<p>${text.replace(/\n/g, '<br/>')}</p>`).run();
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setAiOpen(false)}
        />
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length > 0) void insertImageFiles(files);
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
        onInsert={({ dataUrl, label }) => {
          editor?.chain().focus().setImage({ src: dataUrl, alt: label }).run();
        }}
        onClose={() => setSketchModalOpen(false)}
      />

      {activeNotebook && (
        <AudioNotesPopover
          open={audioOpen}
          notebook={activeNotebook}
          activePageId={activePage?.id ?? null}
          onInsertTimestampNote={(label, timeSec) => {
            editor
              ?.chain()
              .focus()
              .insertContent(
                `<p><strong>[🎙 ${formatAudioTime(timeSec)}]</strong> ${label}</p>`,
              )
              .run();
          }}
          onClose={() => setAudioOpen(false)}
        />
      )}

      <FlashcardsStudioModal
        open={flashcardsOpen}
        initialTab="review"
        scopeNotebookId={activeNotebook?.id ?? null}
        onClose={() => setFlashcardsOpen(false)}
      />

      <VaultSetupModal
        open={vaultSetupOpen}
        notebookToLock={activeNotebook}
        onClose={() => setVaultSetupOpen(false)}
      />

      <UnlockNotebookModal
        open={lockExistingOpen}
        notebook={activeNotebook}
        mode="lock-existing"
        onClose={() => setLockExistingOpen(false)}
      />
    </div>
  );
};

export default NotesEditor;
