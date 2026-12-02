import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileText,
  FileUp,
  Folder as FolderIcon,
  FolderPlus,
  GraduationCap,
  Home,
  Layers,
  Lock,
  LockOpen,
  MoreVertical,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Presentation,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_WHITEBOARD_PAPER } from '../../canvas/whiteboard';
import { COVER_PRESETS } from '../../constants/covers';
import {
  ALL_BUILT_IN_PAPER_VARIANTS,
  ALL_BUILT_IN_WHITEBOARD_VARIANTS,
  DEFAULT_PAPER_CONFIG,
  formatPaperPatternLabel,
} from '../../constants/papers';
import { formatTrashTimeRemaining, repository } from '../../db/repository';
import { BUILT_IN_NOTE_TEMPLATES } from '../../notes/noteTemplates';
import { resolveSlidePaperConfig } from '../../slides/slidePresets';
import { BUILT_IN_SLIDE_TEMPLATES } from '../../slides/slideTemplates';
import { useAppStore } from '../../store/useAppStore';
import { useUpdaterStore } from '../../store/useUpdaterStore';
import {
  type Folder,
  type Notebook,
  type NotebookMode,
  type NoteDocumentData,
  type Page,
  type PageImage,
  type PaperConfig,
  type SlideData,
  type SlideSizePresetId,
  type Stroke,
  type Textbox,
  getWorkspaceCategory,
} from '../../types/notes';
import { isPdfFile } from '../../utils/pdfEngine';
import { extractMatchingExcerpt, getTagColorStyle } from '../../utils/studioTags';
import {
  getCanInstallPwa,
  subscribePwaInstall,
  triggerPwaInstall,
} from '../../utils/pwa';
import { hasVaultSetup } from '../../utils/vaultCrypto';
import { PaperShaderBackdrop } from '../common/PaperShaderBackdrop';
import { UpdateHeaderButton } from '../common/UpdatePill';
import { CommandPaletteModal } from '../modals/CommandPaletteModal';
import { ExportModal } from '../modals/ExportModal';
import { FlashcardsStudioModal } from '../modals/FlashcardsStudioModal';
import { FolderModal } from '../modals/FolderModal';
import { NotebookModal } from '../modals/NotebookModal';
import { SettingsModal } from '../modals/SettingsModal';
import { TemplatePickerModal } from '../modals/TemplatePickerModal';
import { UnlockNotebookModal } from '../modals/UnlockNotebookModal';
import { VaultSetupModal } from '../modals/VaultSetupModal';
import { BookTiltCard } from './BookTiltCard';
import { CoverPreview } from './CoverPreview';

type SortMode = 'updated' | 'title' | 'created';

function formatRelativeDate(ts: number): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const HomeShelf: React.FC = () => {
  const currentFolderId = useAppStore((s) => s.currentFolderId);
  const activeWorkspaceFilter = useAppStore((s) => s.activeWorkspaceFilter);
  const setActiveWorkspaceFilter = useAppStore((s) => s.setActiveWorkspaceFilter);
  const folders = useAppStore((s) => s.folders);
  const notebooks = useAppStore((s) => s.notebooks);
  const breadcrumbs = useAppStore((s) => s.breadcrumbs);
  const customTemplates = useAppStore((s) => s.customTemplates);
  const dueFlashcardCount = useAppStore((s) => s.dueFlashcardCount);
  const shelfLoading = useAppStore((s) => s.shelfLoading);
  const heroHeadline = useAppStore((s) => s.heroHeadline);
  const defaultSlideSizePreset = useAppStore((s) => s.defaultSlideSizePreset);

  const navigateToFolder = useAppStore((s) => s.navigateToFolder);
  const openNotebook = useAppStore((s) => s.openNotebook);
  const togglePinNotebook = useAppStore((s) => s.togglePinNotebook);
  const duplicateNotebook = useAppStore((s) => s.duplicateNotebook);
  const deleteNotebook = useAppStore((s) => s.deleteNotebook);
  const deleteNotebooks = useAppStore((s) => s.deleteNotebooks);
  const deleteFolder = useAppStore((s) => s.deleteFolder);
  const trashedNotebooks = useAppStore((s) => s.trashedNotebooks);
  const restoreTrashedNotebook = useAppStore((s) => s.restoreTrashedNotebook);
  const permanentlyDeleteTrashedNotebook = useAppStore((s) => s.permanentlyDeleteTrashedNotebook);
  const emptyTrash = useAppStore((s) => s.emptyTrash);
  const recentDeletedNotebooks = useAppStore((s) => s.recentDeletedNotebooks);
  const undoLastNotebookDelete = useAppStore((s) => s.undoLastNotebookDelete);
  const dismissNotebookDeleteUndo = useAppStore((s) => s.dismissNotebookDeleteUndo);
  const createNotebook = useAppStore((s) => s.createNotebook);
  const importFolioNotebook = useAppStore((s) => s.importFolioNotebook);
  const importPdfAsNotebook = useAppStore((s) => s.importPdfAsNotebook);
  const setHeroHeadline = useAppStore((s) => s.setHeroHeadline);
  const updateStatus = useUpdaterStore((s) => s.status);
  const updateRestarting = useUpdaterStore((s) => s.restarting);
  const restartAndInstall = useUpdaterStore((s) => s.restartAndInstall);

  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [editingHeroHeadline, setEditingHeroHeadline] = useState(false);
  const [heroDraft, setHeroDraft] = useState(heroHeadline);
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [notebookModalOpen, setNotebookModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNotebookIds, setSelectedNotebookIds] = useState<Set<string>>(() => new Set());
  const [massDeleting, setMassDeleting] = useState(false);
  const lastSelectedNotebookIdRef = useRef<string | null>(null);
  const [confirmEmptyShelfTrash, setConfirmEmptyShelfTrash] = useState(false);
  const [allFolders, setAllFolders] = useState<Folder[]>([]);
  const [allNotebooks, setAllNotebooks] = useState<Notebook[]>([]);
  const [vaultSetupNotebook, setVaultSetupNotebook] = useState<Notebook | null>(null);
  const [vaultSetupOpen, setVaultSetupOpen] = useState(false);
  const [unlockModalState, setUnlockModalState] = useState<{
    open: boolean;
    notebook: Notebook | null;
    notebooks?: Notebook[];
    folder?: Folder | null;
    mode:
      | 'open'
      | 'remove-lock'
      | 'lock-existing'
      | 'export'
      | 'delete'
      | 'delete-folder'
      | 'delete-many';
  }>({ open: false, notebook: null, notebooks: [], folder: null, mode: 'open' });
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const shelfDragDepthRef = useRef(0);
  const openingNotebookRef = useRef(false);
  const [openingNotebookId, setOpeningNotebookId] = useState<string | null>(null);
  const [canInstallPwa, setCanInstallPwa] = useState(() => getCanInstallPwa());
  const [shelfDropActive, setShelfDropActive] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
    notebookId?: string;
  } | null>(null);
  const [exportState, setExportState] = useState<{
    open: boolean;
    notebook: Notebook | null;
    pages: Page[];
    pdfAssets?: Map<string, ArrayBuffer>;
  }>({ open: false, notebook: null, pages: [] });

  useEffect(() => {
    if (currentFolderId === null && folders.length === 0 && !commandPaletteOpen) {
      setAllFolders([]);
      setAllNotebooks(notebooks);
      return;
    }
    let active = true;
    void Promise.all([repository.getAllFolders(), repository.getAllNotebooks()]).then(
      ([folderList, nbList]) => {
        if (!active) return;
        setAllFolders([...folderList].sort((a, b) => a.name.localeCompare(b.name)));
        setAllNotebooks(nbList);
      },
    );
    return () => {
      active = false;
    };
  }, [currentFolderId, folders, notebooks, commandPaletteOpen]);

  useEffect(() => {
    setCanInstallPwa(getCanInstallPwa());
    return subscribePwaInstall(() => setCanInstallPwa(getCanInstallPwa()));
  }, []);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        const target = e.target as HTMLElement | null;
        if (
          !commandPaletteOpen &&
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
        return;
      }

      if (
        !e.repeat &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        const target = e.target as HTMLElement | null;
        const isEditable =
          Boolean(target) &&
          (target!.tagName === 'INPUT' ||
            target!.tagName === 'TEXTAREA' ||
            target!.tagName === 'SELECT' ||
            target!.isContentEditable);
        const anyModalOpen =
          commandPaletteOpen ||
          folderModalOpen ||
          notebookModalOpen ||
          templatesOpen ||
          settingsOpen ||
          vaultSetupOpen ||
          unlockModalState.open ||
          exportState.open;
        if (
          !isEditable &&
          !anyModalOpen &&
          useAppStore.getState().recentDeletedNotebooks.length > 0
        ) {
          e.preventDefault();
          void undoLastNotebookDelete();
        }
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [
    commandPaletteOpen,
    folderModalOpen,
    notebookModalOpen,
    templatesOpen,
    settingsOpen,
    vaultSetupOpen,
    unlockModalState.open,
    exportState.open,
    undoLastNotebookDelete,
  ]);

  useEffect(() => {
    if (editingHeroHeadline && heroInputRef.current) {
      heroInputRef.current.focus();
      heroInputRef.current.select();
    }
  }, [editingHeroHeadline]);

  useEffect(() => {
    if (trashedNotebooks.length === 0) {
      setConfirmEmptyShelfTrash(false);
    }
  }, [trashedNotebooks.length]);

  const commitHeroHeadline = () => {
    setEditingHeroHeadline(false);
    setHeroHeadline(heroDraft);
  };

  const handleImportFolioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const created = await importFolioNotebook(raw, false);
      setImportNotice({
        kind: 'success',
        message: `Imported "${created.title}" into your shelf.`,
        notebookId: created.id,
      });
    } catch (err) {
      setImportNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to import .folio.json archive.',
      });
    }
  };

  const handleImportPdfFiles = async (files: File[]) => {
    const pdfs = files.filter(isPdfFile);
    if (pdfs.length === 0) return;

    if (pdfs.length === 1) {
      try {
        await importPdfAsNotebook(pdfs[0], true);
      } catch (err) {
        setImportNotice({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to import PDF document.',
        });
      }
      return;
    }

    let importedCount = 0;
    let lastNotebook: Notebook | null = null;
    try {
      for (const pdf of pdfs) {
        const created = await importPdfAsNotebook(pdf, false);
        if (created) {
          importedCount++;
          lastNotebook = created;
        }
      }
      if (importedCount > 0 && lastNotebook) {
        setImportNotice({
          kind: 'success',
          message: `Imported ${importedCount} PDF notebooks into your shelf.`,
          notebookId: lastNotebook.id,
        });
      }
    } catch (err) {
      setImportNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to import PDF document.',
      });
    }
  };

  const handleShelfDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    shelfDragDepthRef.current += 1;
    setShelfDropActive(true);
  };

  const handleShelfDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleShelfDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    shelfDragDepthRef.current = Math.max(0, shelfDragDepthRef.current - 1);
    if (shelfDragDepthRef.current === 0) {
      setShelfDropActive(false);
    }
  };

  const handleShelfDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    shelfDragDepthRef.current = 0;
    setShelfDropActive(false);
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length === 0) return;

    const pdfs = files.filter(isPdfFile);
    const folioFiles = files.filter((f) => f.name.toLowerCase().endsWith('.json'));
    if (pdfs.length === 0 && folioFiles.length === 0) return;

    e.preventDefault();
    e.stopPropagation();

    if (pdfs.length > 0) {
      await handleImportPdfFiles(pdfs);
      return;
    }

    if (folioFiles.length > 0) {
      try {
        const raw = await folioFiles[0].text();
        const created = await importFolioNotebook(raw, false);
        setImportNotice({
          kind: 'success',
          message: `Imported "${created.title}" into your shelf.`,
          notebookId: created.id,
        });
      } catch (err) {
        setImportNotice({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to import .folio.json archive.',
        });
      }
    }
  };

  const handleExportFromMenu = async (notebook: Notebook) => {
    setOpenMenuId(null);
    if (notebook.isLocked) {
      setUnlockModalState({ open: true, notebook, folder: null, mode: 'export' });
      return;
    }
    try {
      const loaded = await repository.getNotebookWithPages(notebook.id);
      if (!loaded) return;
      setExportState({ open: true, notebook: loaded.notebook, pages: loaded.pages });
    } catch (err) {
      setImportNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to load notebook for export.',
      });
    }
  };

  const handleNotebookCardClick = useCallback(
    async (notebook: Notebook) => {
      setOpenMenuId(null);
      if (notebook.isLocked) {
        setUnlockModalState({ open: true, notebook, folder: null, mode: 'open' });
        return;
      }
      if (openingNotebookRef.current) return;
      openingNotebookRef.current = true;
      setOpeningNotebookId(notebook.id);
      try {
        await openNotebook(notebook.id);
      } catch (err) {
        setImportNotice({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to open studio item.',
        });
      } finally {
        openingNotebookRef.current = false;
        setOpeningNotebookId(null);
      }
    },
    [openNotebook],
  );

  const handleToggleNotebookMenu = useCallback((notebookId: string) => {
    const key = `nb-${notebookId}`;
    setOpenMenuId((prev) => (prev === key ? null : key));
  }, []);

  const handleLockActionFromMenu = (notebook: Notebook) => {
    setOpenMenuId(null);
    if (!notebook.isLocked && notebook.mode !== 'notes') {
      return;
    }
    if (notebook.isLocked) {
      setUnlockModalState({ open: true, notebook, folder: null, mode: 'remove-lock' });
      return;
    }
    if (!hasVaultSetup()) {
      setVaultSetupNotebook(notebook);
      setVaultSetupOpen(true);
      return;
    }
    setUnlockModalState({ open: true, notebook, folder: null, mode: 'lock-existing' });
  };

  const handleDeleteNotebookFromMenu = (notebook: Notebook) => {
    setOpenMenuId(null);
    if (notebook.isLocked) {
      setUnlockModalState({ open: true, notebook, folder: null, mode: 'delete' });
      return;
    }
    void deleteNotebook(notebook.id);
  };

  const handleDeleteFolderFromMenu = async (folder: Folder) => {
    setOpenMenuId(null);
    const hasLocked = await repository.folderContainsLockedNotebook(folder.id);
    if (hasLocked) {
      setUnlockModalState({ open: true, notebook: null, folder, mode: 'delete-folder' });
      return;
    }
    await deleteFolder(folder.id);
  };

  const handleQuickCreateWhiteboard = async () => {
    const presetCover = (COVER_PRESETS[3] ?? COVER_PRESETS[0]).cover;
    await createNotebook({
      title: 'Untitled Whiteboard',
      mode: 'whiteboard',
      folderId: currentFolderId,
      cover: { ...presetCover },
      paper: { ...DEFAULT_WHITEBOARD_PAPER },
      openImmediately: true,
    });
  };

  const handleQuickCreateNote = async () => {
    const presetCover = (COVER_PRESETS[1] ?? COVER_PRESETS[0]).cover;
    await createNotebook({
      title: 'Untitled Document',
      mode: 'notes',
      folderId: currentFolderId,
      cover: { ...presetCover },
      paper: { ...DEFAULT_PAPER_CONFIG },
      openImmediately: true,
    });
  };

  const handleQuickCreateSlides = async () => {
    const presetCover = (COVER_PRESETS[2] ?? COVER_PRESETS[0]).cover;
    const preset = defaultSlideSizePreset || '16:9';
    await createNotebook({
      title: 'Untitled Presentation',
      mode: 'slides',
      slideSizePreset: preset,
      folderId: currentFolderId,
      cover: { ...presetCover },
      paper: resolveSlidePaperConfig(preset),
      openImmediately: true,
    });
  };

  const handleLaunchTemplate = async (
    title: string,
    paper: PaperConfig,
    strokes?: Stroke[],
    textboxes?: Textbox[],
    images?: PageImage[],
    mode: NotebookMode = 'notebook',
    extra?: {
      slideSizePreset?: SlideSizePresetId;
      initialNoteData?: NoteDocumentData;
      initialSlides?: SlideData[];
    },
  ) => {
    const defaultCover =
      mode === 'whiteboard'
        ? COVER_PRESETS[3]?.cover ?? COVER_PRESETS[0]?.cover
        : mode === 'slides'
          ? COVER_PRESETS[2]?.cover ?? COVER_PRESETS[0]?.cover
          : mode === 'notes'
            ? COVER_PRESETS[1]?.cover ?? COVER_PRESETS[0]?.cover
            : COVER_PRESETS[0]?.cover;
    await createNotebook({
      title,
      mode,
      ...(extra?.slideSizePreset ? { slideSizePreset: extra.slideSizePreset } : {}),
      folderId: currentFolderId,
      cover: {
        ...(defaultCover ?? {
          styleId: 'classic-navy',
          primaryColor: '#072D59',
          accentColor: '#DBF2FC',
          pattern: 'spine-band',
        }),
      },
      paper,
      initialStrokes: strokes,
      initialTextboxes: textboxes,
      initialImages: images,
      ...(extra?.initialNoteData ? { initialNoteData: extra.initialNoteData } : {}),
      ...(extra?.initialSlides ? { initialSlides: extra.initialSlides } : {}),
      openImmediately: true,
    });
  };

  const filteredFolders = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? folders.filter((f) => f.name.toLowerCase().includes(q)) : folders;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [folders, query]);

  const availableTags = useMemo(() => {
    const tagMap = new Map<string, string>();
    for (const nb of notebooks) {
      for (const raw of nb.tags ?? []) {
        const clean = raw.trim();
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!tagMap.has(lower)) tagMap.set(lower, clean);
      }
    }
    return Array.from(tagMap.values()).sort((a, b) => a.localeCompare(b));
  }, [notebooks]);

  useEffect(() => {
    if (
      selectedTag &&
      !availableTags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
    ) {
      setSelectedTag(null);
    }
  }, [availableTags, selectedTag]);

  const filteredNotebooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byMode =
      activeWorkspaceFilter === 'all'
        ? notebooks
        : notebooks.filter((n) => getWorkspaceCategory(n.mode) === activeWorkspaceFilter);
    const byTag = selectedTag
      ? byMode.filter((n) =>
          (n.tags ?? []).some((t) => t.toLowerCase() === selectedTag.toLowerCase()),
        )
      : byMode;
    const list = q
      ? byTag.filter((n) => {
          const matchesTitle = n.title.toLowerCase().includes(q);
          const matchesTag = (n.tags ?? []).some((t) => t.toLowerCase().includes(q));
          // Vault guardrail: never search or match plaintext snippets of locked notebooks
          const matchesSnippet =
            !n.isLocked && Boolean(n.searchSnippet?.toLowerCase().includes(q));
          return matchesTitle || matchesTag || matchesSnippet;
        })
      : byTag;
    return [...list].sort((a, b) => {
      if (sortMode === 'title') return a.title.localeCompare(b.title);
      if (sortMode === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });
  }, [activeWorkspaceFilter, notebooks, query, selectedTag, sortMode]);

  const pinnedNotebooks = useMemo(
    () => filteredNotebooks.filter((n) => Boolean(n.pinned)),
    [filteredNotebooks],
  );
  const libraryNotebooks = useMemo(
    () => filteredNotebooks.filter((n) => !n.pinned),
    [filteredNotebooks],
  );
  const orderedVisibleNotebooks = useMemo(
    () => [...pinnedNotebooks, ...libraryNotebooks],
    [pinnedNotebooks, libraryNotebooks],
  );
  const selectedNotebooksList = useMemo(
    () => notebooks.filter((n) => selectedNotebookIds.has(n.id)),
    [notebooks, selectedNotebookIds],
  );
  const allVisibleSelected = useMemo(
    () =>
      orderedVisibleNotebooks.length > 0 &&
      orderedVisibleNotebooks.every((n) => selectedNotebookIds.has(n.id)),
    [orderedVisibleNotebooks, selectedNotebookIds],
  );

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedNotebookIds(new Set());
    lastSelectedNotebookIdRef.current = null;
  }, []);

  const toggleSelectionMode = useCallback(() => {
    setOpenMenuId(null);
    setSelectionMode((prev) => {
      if (prev) {
        setSelectedNotebookIds(new Set());
        lastSelectedNotebookIdRef.current = null;
        return false;
      }
      return true;
    });
  }, []);

  const handleToggleSelectNotebook = useCallback(
    (notebookId: string, shiftKey: boolean) => {
      const anchorId = lastSelectedNotebookIdRef.current;
      const rangeIds = (() => {
        if (!shiftKey || !anchorId) return null;
        const anchorIdx = orderedVisibleNotebooks.findIndex((n) => n.id === anchorId);
        const targetIdx = orderedVisibleNotebooks.findIndex((n) => n.id === notebookId);
        if (anchorIdx === -1 || targetIdx === -1) return null;
        const start = Math.min(anchorIdx, targetIdx);
        const end = Math.max(anchorIdx, targetIdx);
        return orderedVisibleNotebooks.slice(start, end + 1).map((n) => n.id);
      })();

      setSelectedNotebookIds((prev) => {
        const next = new Set(prev);
        if (rangeIds) {
          for (const id of rangeIds) {
            next.add(id);
          }
          return next;
        }
        if (next.has(notebookId)) {
          next.delete(notebookId);
        } else {
          next.add(notebookId);
        }
        return next;
      });
      lastSelectedNotebookIdRef.current = notebookId;
    },
    [orderedVisibleNotebooks],
  );

  const handleToggleSelectAllVisible = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedNotebookIds(new Set());
      lastSelectedNotebookIdRef.current = null;
      return;
    }
    setSelectedNotebookIds(new Set(orderedVisibleNotebooks.map((n) => n.id)));
  }, [allVisibleSelected, orderedVisibleNotebooks]);

  const handleMassDeleteSelected = useCallback(async () => {
    if (selectedNotebooksList.length === 0 || massDeleting) return;
    if (selectedNotebooksList.some((n) => Boolean(n.isLocked))) {
      setUnlockModalState({
        open: true,
        notebook: null,
        notebooks: selectedNotebooksList,
        folder: null,
        mode: 'delete-many',
      });
      return;
    }
    setMassDeleting(true);
    try {
      await deleteNotebooks(selectedNotebooksList.map((n) => n.id));
      exitSelectionMode();
    } finally {
      setMassDeleting(false);
    }
  }, [deleteNotebooks, exitSelectionMode, massDeleting, selectedNotebooksList]);

  useEffect(() => {
    exitSelectionMode();
  }, [currentFolderId, exitSelectionMode]);

  useEffect(() => {
    const validIds = new Set(notebooks.map((n) => n.id));
    setSelectedNotebookIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [notebooks]);

  useEffect(() => {
    if (!selectionMode) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const modalBlocking =
        commandPaletteOpen ||
        folderModalOpen ||
        notebookModalOpen ||
        templatesOpen ||
        settingsOpen ||
        flashcardsOpen ||
        vaultSetupOpen ||
        unlockModalState.open ||
        exportState.open;
      if (modalBlocking) return;
      e.preventDefault();
      exitSelectionMode();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [
    selectionMode,
    commandPaletteOpen,
    folderModalOpen,
    notebookModalOpen,
    templatesOpen,
    settingsOpen,
    flashcardsOpen,
    vaultSetupOpen,
    unlockModalState.open,
    exportState.open,
    exitSelectionMode,
  ]);

  const renderNotebookCard = (notebook: Notebook, idx: number) => {
    const menuOpen = !selectionMode && openMenuId === `nb-${notebook.id}`;
    const trimmedQ = query.trim();
    const matchExcerpt =
      trimmedQ &&
      !notebook.isLocked &&
      notebook.searchSnippet?.toLowerCase().includes(trimmedQ.toLowerCase())
        ? extractMatchingExcerpt(notebook.searchSnippet, trimmedQ)
        : null;
    return (
      <BookTiltCard
        key={notebook.id}
        notebook={notebook}
        index={idx}
        relativeUpdatedLabel={formatRelativeDate(notebook.updatedAt)}
        matchExcerpt={matchExcerpt}
        menuOpen={menuOpen}
        opening={openingNotebookId === notebook.id}
        selectionMode={selectionMode}
        selected={selectedNotebookIds.has(notebook.id)}
        onOpen={handleNotebookCardClick}
        onToggleMenu={handleToggleNotebookMenu}
        onToggleSelect={handleToggleSelectNotebook}
        onSelectTag={(tag) =>
          setSelectedTag((prev) => (prev?.toLowerCase() === tag.toLowerCase() ? null : tag))
        }
        menuNode={
          menuOpen ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="folio-popover absolute bottom-10 right-0 z-50 w-48 rounded-xl p-1.5"
            >
              <button
                type="button"
                data-testid="notebook-card-pin-btn"
                onClick={() => {
                  setOpenMenuId(null);
                  void togglePinNotebook(notebook.id);
                }}
                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
              >
                {notebook.pinned ? (
                  <>
                    <PinOff className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                    Unpin from Top
                  </>
                ) : (
                  <>
                    <Pin className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                    Pin to Top
                  </>
                )}
              </button>
              {(notebook.mode === 'notes' || notebook.isLocked) && (
                <button
                  type="button"
                  data-testid="notebook-card-lock-btn"
                  onClick={() => handleLockActionFromMenu(notebook)}
                  className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
                >
                  {notebook.isLocked ? (
                    <>
                      <LockOpen className="h-3.5 w-3.5 text-[var(--state-warning)]" />
                      Unlock / Remove Lock
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-[var(--navy-600)]" />
                      Lock Doc
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  setEditingNotebook(notebook);
                  setNotebookModalOpen(true);
                }}
                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Cover
              </button>
              <button
                type="button"
                data-testid="notebook-card-export-btn"
                onClick={() => void handleExportFromMenu(notebook)}
                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                {notebook.isLocked ? 'Unlock & Export…' : 'Export…'}
              </button>
              {!notebook.isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenuId(null);
                    void duplicateNotebook(notebook.id);
                  }}
                  className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
              )}
              <button
                type="button"
                data-testid="notebook-card-delete-btn"
                onClick={() => handleDeleteNotebookFromMenu(notebook)}
                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--state-danger-text)] hover:bg-[var(--state-danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {notebook.isLocked ? 'Unlock & Delete…' : 'Delete Notebook'}
              </button>
            </div>
          ) : null
        }
      />
    );
  };

  const filteredTrashedNotebooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? trashedNotebooks.filter((item) => item.notebook.title.toLowerCase().includes(q))
      : trashedNotebooks;
  }, [trashedNotebooks, query]);

  const matchingTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const noteMatches = BUILT_IN_NOTE_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q) ||
        'doc'.includes(q) ||
        'notes'.includes(q) ||
        'document'.includes(q),
    ).map((t) => ({
      id: t.id,
      name: t.name,
      mode: 'notes' as NotebookMode,
      subtitle: t.badge,
      paper: { ...DEFAULT_PAPER_CONFIG },
      strokes: [] as Stroke[],
      textboxes: undefined,
      images: undefined,
      extra: { initialNoteData: t.buildNoteData() },
    }));
    const slideMatches = BUILT_IN_SLIDE_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.aspectLabel.toLowerCase().includes(q) ||
        'slide'.includes(q) ||
        'slides'.includes(q) ||
        'deck'.includes(q) ||
        'presentation'.includes(q),
    ).map((t) => {
      const built = t.buildDeck();
      return {
        id: t.id,
        name: t.name,
        mode: 'slides' as NotebookMode,
        subtitle: `Slides · ${t.aspectLabel}`,
        paper: built.paper,
        strokes: [] as Stroke[],
        textboxes: undefined,
        images: undefined,
        extra: { slideSizePreset: t.slideSizePreset, initialSlides: built.slides },
      };
    });
    const customMatches = customTemplates
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.paper.pattern.toLowerCase().includes(q) ||
          (t.mode === 'whiteboard' &&
            ('whiteboard'.includes(q) || 'board'.includes(q) || 'infinite'.includes(q))),
      )
      .map((t) => ({
        id: t.id,
        name: t.name,
        mode: (t.mode ?? 'notebook') as NotebookMode,
        subtitle: `Saved template · ${formatPaperPatternLabel(t.paper.pattern)}`,
        paper: t.paper,
        strokes: t.strokes,
        textboxes: t.textboxes,
        images: t.images,
        extra: undefined,
      }));
    const whiteboardMatches = ALL_BUILT_IN_WHITEBOARD_VARIANTS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.groupName.toLowerCase().includes(q) ||
        (b.variantLabel?.toLowerCase().includes(q) ?? false) ||
        b.paper.pattern.toLowerCase().includes(q) ||
        'whiteboard'.includes(q) ||
        'board'.includes(q) ||
        'infinite'.includes(q),
    ).map((b) => ({
      id: b.id,
      name: b.name,
      mode: 'whiteboard' as NotebookMode,
      subtitle: 'Infinite Board',
      paper: b.paper,
      strokes: [] as Stroke[],
      textboxes: undefined,
      images: undefined,
      extra: undefined,
    }));
    const builtInMatches = ALL_BUILT_IN_PAPER_VARIANTS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.groupName.toLowerCase().includes(q) ||
        (b.variantLabel?.toLowerCase().includes(q) ?? false) ||
        b.paper.pattern.toLowerCase().includes(q) ||
        formatPaperPatternLabel(b.paper.pattern).toLowerCase().includes(q),
    ).map((b) => ({
      id: b.id,
      name: b.name,
      mode: 'notebook' as NotebookMode,
      subtitle: formatPaperPatternLabel(b.paper.pattern),
      paper: b.paper,
      strokes: [] as Stroke[],
      textboxes: undefined,
      images: undefined,
      extra: undefined,
    }));
    return [...noteMatches, ...slideMatches, ...customMatches, ...whiteboardMatches, ...builtInMatches];
  }, [query, customTemplates]);

  const activeFolderName =
    breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].name : null;

  const librarySummary = useMemo(() => {
    const source = allNotebooks.length > 0 ? allNotebooks : notebooks;
    const drawingCount = source.filter((n) => getWorkspaceCategory(n.mode) === 'drawing').length;
    const notesCount = source.filter((n) => n.mode === 'notes').length;
    const slidesCount = source.filter((n) => n.mode === 'slides').length;
    const totalPages = source.reduce((acc, n) => acc + Math.max(1, n.pageOrder.length), 0);
    return { drawingCount, notesCount, slidesCount, totalPages };
  }, [allNotebooks, notebooks]);

  const anyModalOpen =
    commandPaletteOpen ||
    notebookModalOpen ||
    settingsOpen ||
    templatesOpen ||
    folderModalOpen ||
    vaultSetupOpen ||
    unlockModalState.open ||
    exportState.open;

  return (
    <div
      data-folio-font-area="shelf"
      className="relative flex min-h-screen flex-col overflow-x-clip bg-[var(--surface-canvas)] text-[var(--navy-900)] md:flex-row"
      onClick={() => {
        if (openMenuId) setOpenMenuId(null);
      }}
      onDragEnter={handleShelfDragEnter}
      onDragOver={handleShelfDragOver}
      onDragLeave={handleShelfDragLeave}
      onDrop={(e) => void handleShelfDrop(e)}
    >
      {/* Drag-and-Drop PDF Shelf Overlay */}
      {shelfDropActive && (
        <div
          data-testid="shelf-pdf-drop-overlay"
          className="folio-modal-backdrop pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
        >
          <div className="folio-modal-card flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[var(--crimson-500)] px-8 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-seal)] text-[var(--navy-900)]">
              <FileUp className="h-6 w-6 text-[var(--crimson-500)]" />
            </div>
            <p className="text-sm font-bold text-[var(--navy-900)]">
              Drop PDF to create an annotated canvas
            </p>
            <p className="text-xs text-[var(--navy-600)]">
              100% offline · Preserves page aspect ratios &amp; crisp framed cover
            </p>
          </div>
        </div>
      )}

      {/* Hidden Folio Backup & PDF Import Inputs */}
      <input
        ref={importInputRef}
        type="file"
        accept=".folio.json,.json,application/json"
        data-testid="import-folio-input"
        onChange={(e) => void handleImportFolioFile(e)}
        className="hidden"
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        data-testid="import-pdf-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length > 0) {
            void handleImportPdfFiles(files);
          }
        }}
        className="hidden"
      />

      {/* Detached Floating Glass Navigation Capsule (Left-Edge Centered Desktop / Bottom Pill < md) */}
      <nav
        data-testid="home-icon-rail"
        aria-label="Primary workspace navigation"
        className="folio-nav-capsule fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1 overflow-hidden rounded-full px-3 py-1.5 text-[var(--navy-900)] md:bottom-auto md:left-4 md:top-1/2 md:w-[64px] md:-translate-y-1/2 md:translate-x-0 md:flex-col md:gap-2 md:rounded-[24px] md:p-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <PaperShaderBackdrop
          variant="static-accent"
          maxPixelCount={240 * 480}
          data-testid="home-rail-shader"
        />
        <div
          aria-hidden="true"
          className="folio-rail-scrim pointer-events-none absolute inset-0 z-[1]"
        />

        {/* All */}
        <button
          type="button"
          data-testid="rail-nav-home"
          aria-label="All Workspaces"
          title="All Workspaces"
          onClick={() => {
            setQuery('');
            setActiveWorkspaceFilter('all');
            void navigateToFolder(null);
          }}
          className={`folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2 py-1.5 md:h-10 md:w-11 md:px-0 md:py-0 ${
            activeWorkspaceFilter === 'all' && currentFolderId === null
              ? 'bg-white/88 text-[var(--navy-900)] shadow-xs ring-1 ring-white/85 backdrop-blur-sm'
              : 'text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)]'
          }`}
        >
          <Home className="h-4.5 w-4.5" />
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">All</span>
        </button>

        {/* Drawing Board Mode */}
        <button
          type="button"
          data-testid="rail-nav-drawing"
          aria-label="Drawing Board Mode"
          title="Drawing Boards (Procreate-style)"
          onClick={() => setActiveWorkspaceFilter('drawing')}
          className={`folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2 py-1.5 md:h-10 md:w-11 md:px-0 md:py-0 ${
            activeWorkspaceFilter === 'drawing'
              ? 'bg-white/88 text-[var(--navy-900)] shadow-xs ring-1 ring-white/85 backdrop-blur-sm'
              : 'text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)]'
          }`}
        >
          <Palette className="h-4.5 w-4.5" />
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Draw</span>
        </button>

        {/* Notes Mode */}
        <button
          type="button"
          data-testid="rail-nav-notes"
          aria-label="Notes Mode"
          title="Notes Mode (Docs-style)"
          onClick={() => setActiveWorkspaceFilter('notes')}
          className={`folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2 py-1.5 md:h-10 md:w-11 md:px-0 md:py-0 ${
            activeWorkspaceFilter === 'notes'
              ? 'bg-white/88 text-[var(--navy-900)] shadow-xs ring-1 ring-white/85 backdrop-blur-sm'
              : 'text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)]'
          }`}
        >
          <FileText className="h-4.5 w-4.5" />
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Notes</span>
        </button>

        {/* Slides Mode */}
        <button
          type="button"
          data-testid="rail-nav-slides"
          aria-label="Slides Mode"
          title="Slides Mode (Canva-style)"
          onClick={() => setActiveWorkspaceFilter('slides')}
          className={`folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2 py-1.5 md:h-10 md:w-11 md:px-0 md:py-0 ${
            activeWorkspaceFilter === 'slides'
              ? 'bg-white/88 text-[var(--navy-900)] shadow-xs ring-1 ring-white/85 backdrop-blur-sm'
              : 'text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)]'
          }`}
        >
          <Presentation className="h-4.5 w-4.5" />
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Slides</span>
        </button>

        <div className="relative z-10 h-5 w-px bg-white/60 md:h-px md:w-6" aria-hidden="true" />

        {/* Templates */}
        <button
          type="button"
          data-testid="rail-nav-templates"
          aria-label="Templates"
          title="Templates"
          onClick={() => setTemplatesOpen(true)}
          className="folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)] md:h-11 md:w-11 md:px-0 md:py-0"
        >
          <Layers className="h-4.5 w-4.5" />
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Templates</span>
        </button>

        {updateStatus?.phase === 'ready' && (
          <button
            type="button"
            data-testid="rail-update-btn"
            disabled={updateRestarting}
            title={`Restart to Update (v${updateStatus.availableVersion ?? updateStatus.currentVersion})`}
            aria-label="Restart to Update"
            onClick={() => void restartAndInstall()}
            className="folio-btn-crimson relative z-10 flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 disabled:opacity-75 md:h-11 md:w-11 md:px-0 md:py-0"
          >
            <RefreshCw className={`h-4.5 w-4.5 ${updateRestarting ? 'animate-spin' : ''}`} />
            <span className="mt-0.5 text-[9px] font-bold md:hidden">Update</span>
          </button>
        )}

        {/* Active Study Flashcards */}
        <button
          type="button"
          title="Flashcards & Image Occlusion Studio"
          aria-label="Open Flashcards Studio"
          data-testid="rail-nav-study"
          onClick={() => setFlashcardsOpen(true)}
          className="folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)] md:h-11 md:w-11 md:px-0 md:py-0"
        >
          <span className="relative">
            <GraduationCap className="h-4.5 w-4.5 text-[var(--crimson-500)]" />
            {dueFlashcardCount > 0 && (
              <span
                data-testid="rail-study-due-badge"
                className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--crimson-500)] px-1 text-[9px] font-bold text-white"
              >
                {dueFlashcardCount > 99 ? '99+' : dueFlashcardCount}
              </span>
            )}
          </span>
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Study</span>
        </button>

        {/* Settings */}
        <button
          type="button"
          title="Settings"
          aria-label="Open Settings"
          data-testid="rail-nav-settings"
          onClick={() => setSettingsOpen(true)}
          className="folio-press relative z-10 flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-[var(--navy-900)]/85 drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] hover:bg-white/70 hover:text-[var(--navy-900)] md:h-11 md:w-11 md:px-0 md:py-0"
        >
          <span className="relative">
            <Settings className="h-4.5 w-4.5" />
            {updateStatus?.phase === 'ready' && (
              <span
                data-testid="rail-settings-update-dot"
                className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[var(--crimson-500)] ring-2 ring-white/90"
              />
            )}
          </span>
          <span className="mt-0.5 text-[9px] font-semibold md:hidden">Settings</span>
        </button>
      </nav>

      {/* Main Seamless Mist Studio Canvas */}
      <div className="folio-shelf-canvas flex min-w-0 flex-1 flex-col gap-6 px-4 pb-24 pt-4 sm:px-7 sm:pt-6 md:pb-12 md:pl-[96px]">
        {/* Compact Studio Header Backed by Live Paper Shader */}
        <div className="mx-auto w-full max-w-6xl">
          <header
            data-testid="home-hero-banner"
            className="relative overflow-hidden rounded-[26px] border border-[var(--border-subtle)] shadow-[var(--shadow-hero)]"
          >
            <PaperShaderBackdrop variant="hero" paused={anyModalOpen} />
            {/* Guardrail #1: Directional frosted scrim keeps hero text crisp against moving #072D59 shader stops */}
            <div
              aria-hidden="true"
              className="folio-hero-scrim pointer-events-none absolute inset-0 z-[1]"
            />

            <div className="relative z-10 flex min-w-0 flex-col items-start p-5 sm:px-7 sm:py-6">
              {breadcrumbs.length > 0 && (
                <nav
                  aria-label="Folder breadcrumbs"
                  className="mb-2.5 inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/88 px-2.5 py-0.5 text-xs backdrop-blur-md"
                >
                  <button
                    type="button"
                    onClick={() => void navigateToFolder(null)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-[var(--navy-600)] transition duration-150 hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
                  >
                    <Home className="h-3 w-3" />
                    <span>All Notes</span>
                  </button>
                  {breadcrumbs.map((crumb, idx) => {
                    const isLast = idx === breadcrumbs.length - 1;
                    return (
                      <React.Fragment key={crumb.id}>
                        <ChevronRight className="h-3 w-3 text-[var(--navy-600)]/60" />
                        <button
                          type="button"
                          onClick={() => void navigateToFolder(crumb.id)}
                          className={`rounded-full px-2 py-0.5 font-semibold transition duration-150 ${
                            isLast
                              ? 'folio-glass-active'
                              : 'text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]'
                          }`}
                        >
                          {crumb.name}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </nav>
              )}

              <div className="flex w-full flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {activeFolderName ? (
                    <h1 className="folio-display-heading text-3xl font-bold tracking-[-0.03em] text-[var(--navy-900)] sm:text-[40px] sm:leading-[1.08]">
                      {activeFolderName}
                    </h1>
                  ) : editingHeroHeadline ? (
                    <input
                      ref={heroInputRef}
                      data-testid="hero-headline-input"
                      type="text"
                      maxLength={80}
                      value={heroDraft}
                      onChange={(e) => setHeroDraft(e.target.value)}
                      onBlur={commitHeroHeadline}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitHeroHeadline();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setHeroDraft(heroHeadline);
                          setEditingHeroHeadline(false);
                        }
                      }}
                      aria-label="Edit workspace headline"
                      className="folio-display-heading w-full max-w-lg rounded-2xl border border-[var(--crimson-500)] bg-[var(--surface-elevated)] px-3.5 py-1 text-3xl font-bold tracking-[-0.03em] text-[var(--navy-900)] shadow-sm outline-none ring-4 ring-[var(--crimson-glow)] sm:text-[40px]"
                    />
                  ) : (
                    <h1 className="folio-display-heading text-3xl font-bold tracking-[-0.03em] text-[var(--navy-900)] sm:text-[40px] sm:leading-[1.08]">
                      <button
                        type="button"
                        data-testid="hero-headline-button"
                        title="Click to customize your workspace headline"
                        onClick={() => {
                          setHeroDraft(heroHeadline);
                          setEditingHeroHeadline(true);
                        }}
                        className="group -ml-2 inline-flex items-center gap-2 rounded-2xl px-2 py-0.5 text-left transition duration-150 hover:bg-[var(--surface-elevated)]/65"
                      >
                        <span>{heroHeadline}</span>
                        <Pencil className="h-4 w-4 shrink-0 text-[var(--navy-600)] opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                      </button>
                    </h1>
                  )}
                </div>
                <UpdateHeaderButton />
              </div>

              <p className="mt-1.5 text-xs font-medium text-[var(--navy-600)] tabular-nums">
                {librarySummary.drawingCount} canvas
                {librarySummary.drawingCount === 1 ? '' : 'es'} · {librarySummary.notesCount} doc
                {librarySummary.notesCount === 1 ? '' : 's'} · {librarySummary.slidesCount} deck
                {librarySummary.slidesCount === 1 ? '' : 's'} · {librarySummary.totalPages} page
                {librarySummary.totalPages === 1 ? '' : 's'}
              </p>

              {/* Studio Action Bar: Primary 3-Mode Pink Pill Trio + Frosted Secondary Actions */}
              <div
                data-testid="quick-create-row"
                className="mt-4 flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  data-testid="hero-new-notebook-btn"
                  onClick={() => {
                    setEditingNotebook(null);
                    setNotebookModalOpen(true);
                  }}
                  className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span>New Canvas</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-create-note"
                  onClick={() => void handleQuickCreateNote()}
                  className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>New Doc</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-create-slides"
                  onClick={() => void handleQuickCreateSlides()}
                  className="folio-btn-crimson inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
                >
                  <Presentation className="h-3.5 w-3.5" />
                  <span>New Slides</span>
                </button>

                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-5 w-px bg-[var(--navy-900)]/15 sm:inline-block"
                />

                <button
                  type="button"
                  data-testid="quick-create-whiteboard"
                  onClick={() => void handleQuickCreateWhiteboard()}
                  className="folio-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--navy-900)] shadow-2xs backdrop-blur-md hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                  <span>Infinite Board</span>
                </button>

                <button
                  type="button"
                  data-testid="import-pdf-btn"
                  onClick={() => pdfInputRef.current?.click()}
                  className="folio-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--navy-900)] shadow-2xs backdrop-blur-md hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                >
                  <FileUp className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                  <span>Import PDF</span>
                </button>

                <button
                  type="button"
                  data-testid="import-folio-btn"
                  onClick={() => importInputRef.current?.click()}
                  className="folio-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--navy-900)] shadow-2xs backdrop-blur-md hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--navy-600)]" />
                  <span>Import .folio</span>
                </button>

                <button
                  type="button"
                  data-testid="shelf-mass-delete-toggle-btn"
                  aria-label={
                    selectionMode ? 'Exit mass delete selection' : 'Select notebooks to delete'
                  }
                  aria-pressed={selectionMode}
                  title={
                    selectionMode
                      ? 'Exit select-to-delete mode (Esc)'
                      : 'Select notebooks to delete'
                  }
                  onClick={toggleSelectionMode}
                  className={`folio-press inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-2xs backdrop-blur-md transition ${
                    selectionMode
                      ? 'border-[var(--state-danger-border)] bg-[var(--state-danger-bg)] text-[var(--state-danger-text)] ring-2 ring-[var(--crimson-glow)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 text-[var(--navy-600)] hover:border-[var(--state-danger-border)] hover:bg-[var(--state-danger-bg)] hover:text-[var(--state-danger-text)]'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>

                {canInstallPwa && (
                  <button
                    type="button"
                    data-testid="pwa-install-btn"
                    onClick={() => void triggerPwaInstall()}
                    className="folio-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--navy-900)] shadow-2xs backdrop-blur-md hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                    <span>Install App</span>
                  </button>
                )}
              </div>
            </div>
          </header>
        </div>

        {/* Centered Shelf Content + Inline Filter Toolbar */}
        <div className="mx-auto w-full max-w-6xl space-y-6">
          {/* Search Filter & Folder Actions Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="folio-glass-surface relative flex min-w-[210px] flex-1 max-w-md items-center rounded-full px-3.5 py-1.5 transition duration-150 focus-within:border-[var(--crimson-500)] focus-within:bg-[var(--surface-elevated)] focus-within:ring-4 focus-within:ring-[var(--crimson-glow)]">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--navy-600)]" />
              <input
                type="search"
                data-testid="shelf-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search canvases, docs, slides, folders & templates…"
                className="w-full bg-transparent pl-2 pr-1 text-xs font-medium text-[var(--navy-900)] placeholder:text-[var(--navy-600)]/75 outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="folio-press rounded-full p-0.5 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="new-folder-btn"
                onClick={() => {
                  setEditingFolder(null);
                  setFolderModalOpen(true);
                }}
                className="folio-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
                <span>New Folder</span>
              </button>

              <select
                aria-label="Sort notebooks"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="folio-input rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <option value="updated">Recently Edited</option>
                <option value="created">Newest Created</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Sticky Google Photos-Style Selection Action Bar */}
          {selectionMode && (
            <div
              data-testid="mass-delete-action-bar"
              className="folio-glass-surface sticky top-3 z-30 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--crimson-border)] bg-[var(--surface-elevated)]/95 px-4 py-2.5 shadow-[var(--shadow-popover)]"
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-testid="mass-delete-cancel-btn"
                  aria-label="Cancel selection"
                  onClick={exitSelectionMode}
                  className="folio-press rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
                >
                  <X className="h-4 w-4" />
                </button>
                <span
                  data-testid="mass-delete-count"
                  className="text-xs font-bold text-[var(--navy-900)] tabular-nums"
                >
                  {selectedNotebooksList.length === 0
                    ? 'Select notebooks to delete'
                    : `${selectedNotebooksList.length} selected`}
                </span>
                <span className="hidden text-[11px] font-medium text-[var(--navy-600)] sm:inline">
                  Shift+click to select range
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="mass-delete-select-all-btn"
                  disabled={orderedVisibleNotebooks.length === 0}
                  onClick={handleToggleSelectAllVisible}
                  className="folio-btn-secondary folio-press rounded-xl px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {allVisibleSelected ? 'Deselect All' : 'Select All'}
                </button>
                <button
                  type="button"
                  data-testid="mass-delete-confirm-btn"
                  disabled={selectedNotebooksList.length === 0 || massDeleting}
                  onClick={() => void handleMassDeleteSelected()}
                  className="folio-btn-danger folio-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {massDeleting
                      ? 'Deleting…'
                      : selectedNotebooksList.length > 0
                        ? `Delete (${selectedNotebooksList.length})`
                        : 'Delete'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Import / Status Banner */}
          {importNotice && (
            <div
              data-testid="import-folio-notice"
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-[var(--shadow-ambient)] ${
                importNotice.kind === 'error'
                  ? 'folio-badge-danger'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-900)]'
              }`}
            >
              <span className="font-semibold">{importNotice.message}</span>
              <div className="flex items-center gap-2">
                {importNotice.notebookId && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = importNotice.notebookId;
                      setImportNotice(null);
                      if (targetId) void openNotebook(targetId);
                    }}
                    className="folio-btn-crimson rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    Open Notebook
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  onClick={() => setImportNotice(null)}
                  className="folio-press rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Main Shelf Body */}
          {shelfLoading ? (
            <div className="py-16 text-center text-sm font-medium text-[var(--navy-600)]">
              Loading your local library…
            </div>
          ) : (
            <main className="space-y-7">
              {/* Search Matching Templates */}
              {matchingTemplates.length > 0 && (
                <section data-testid="matching-templates-section">
                  <div className="mb-2.5 flex items-center justify-between">
                    <h2 className="folio-section-label tabular-nums">
                      Matching Templates ({matchingTemplates.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {matchingTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          void handleLaunchTemplate(
                            tpl.name,
                            tpl.paper,
                            tpl.strokes,
                            tpl.textboxes,
                            tpl.images,
                            tpl.mode,
                            tpl.extra,
                          )
                        }
                        className="folio-press flex items-center gap-3 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-left shadow-[var(--shadow-ambient)] hover:-translate-y-0.5 hover:border-[var(--crimson-border)]"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-seal)] text-[var(--navy-900)]">
                          {tpl.mode === 'slides' ? (
                            <Presentation className="h-4.5 w-4.5 text-[var(--crimson-500)]" />
                          ) : tpl.mode === 'notes' ? (
                            <FileText className="h-4.5 w-4.5 text-[var(--crimson-500)]" />
                          ) : tpl.mode === 'whiteboard' ? (
                            <Palette className="h-4.5 w-4.5 text-[var(--crimson-500)]" />
                          ) : (
                            <Sparkles className="h-4.5 w-4.5 text-[var(--crimson-500)]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[var(--navy-900)]">
                              {tpl.name}
                            </span>
                          </div>
                          <div className="truncate text-[11px] font-medium text-[var(--navy-600)]">
                            {tpl.subtitle}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Folders Grid */}
              {filteredFolders.length > 0 && (
                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="folio-section-label tabular-nums">
                      Folders ({filteredFolders.length})
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {filteredFolders.map((folder) => {
                      const menuOpen = openMenuId === `folder-${folder.id}`;
                      return (
                        <div
                          key={folder.id}
                          className={`group relative flex items-center justify-between rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 shadow-[var(--shadow-ambient)] transition duration-150 hover:-translate-y-0.5 hover:border-[var(--border-strong)] ${
                            menuOpen ? 'z-30' : 'z-0'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void navigateToFolder(folder.id)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_2px_8px_rgba(7,45,89,0.16)]"
                              style={{ backgroundColor: folder.color }}
                            >
                              <FolderIcon className="h-5 w-5 fill-current/25" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[var(--navy-900)]">
                                {folder.name}
                              </div>
                              <div className="text-[11px] font-medium text-[var(--navy-600)]">
                                Folder
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            aria-label={`Folder options for ${folder.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId(menuOpen ? null : `folder-${folder.id}`);
                            }}
                            className="folio-press rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="folio-popover absolute right-2 top-12 z-30 w-42 rounded-xl p-1.5"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEditingFolder(folder);
                                  setFolderModalOpen(true);
                                }}
                                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Rename / Color
                              </button>
                              <button
                                type="button"
                                data-testid="folder-card-delete-btn"
                                onClick={() => void handleDeleteFolderFromMenu(folder)}
                                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--state-danger-text)] hover:bg-[var(--state-danger-bg)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Folder
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Tag Filter Bar (shown whenever at least 1 item in shelf carries tags) */}
              {availableTags.length > 0 && (
                <section
                  data-testid="shelf-tag-filter-bar"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
                    <Tag className="h-3 w-3 text-[var(--crimson-500)]" />
                    Tags
                  </span>
                  <button
                    type="button"
                    data-testid="shelf-tag-filter-all"
                    aria-pressed={selectedTag === null}
                    onClick={() => setSelectedTag(null)}
                    className={`folio-press rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      selectedTag === null ? 'folio-glass-active' : 'folio-btn-secondary'
                    }`}
                  >
                    All
                  </button>
                  {availableTags.map((tag) => {
                    const active = selectedTag?.toLowerCase() === tag.toLowerCase();
                    return (
                      <button
                        key={tag}
                        type="button"
                        data-testid={`shelf-tag-filter-${tag}`}
                        aria-pressed={active}
                        onClick={() => setSelectedTag(active ? null : tag)}
                        style={active ? undefined : getTagColorStyle(tag)}
                        className={`folio-press rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                          active ? 'folio-glass-active border-transparent' : ''
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </section>
              )}

              {/* Pinned Shelf Section (only shown when ≥ 1 pinned item matches current filters) */}
              {pinnedNotebooks.length > 0 && (
                <section data-testid="pinned-notebooks-section">
                  <div className="mb-3.5 flex items-center gap-2">
                    <Pin className="h-3.5 w-3.5 fill-current text-[var(--crimson-500)]" />
                    <h2 className="folio-section-label tabular-nums">
                      Pinned ({pinnedNotebooks.length})
                    </h2>
                  </div>
                  <div
                    data-testid="pinned-notebooks-grid"
                    className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                  >
                    {pinnedNotebooks.map((notebook, idx) => renderNotebookCard(notebook, idx))}
                  </div>
                </section>
              )}

              {/* Grid Section Header + Mode Filter Pills */}
              <section>
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="folio-section-label tabular-nums">
                    {activeWorkspaceFilter === 'drawing'
                      ? `Canvases & Boards (${libraryNotebooks.length})`
                      : activeWorkspaceFilter === 'notes'
                        ? `Docs (${libraryNotebooks.length})`
                        : activeWorkspaceFilter === 'slides'
                          ? `Slide Decks (${libraryNotebooks.length})`
                          : `Library (${libraryNotebooks.length})`}
                  </h2>

                  <div
                    data-testid="shelf-mode-filter-pills"
                    className="folio-segmented-track inline-flex items-center rounded-full p-0.5 text-[11px] font-semibold"
                  >
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'drawing', label: 'Canvases' },
                        { id: 'notes', label: 'Docs' },
                        { id: 'slides', label: 'Slides' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`shelf-filter-pill-${opt.id}`}
                        aria-pressed={activeWorkspaceFilter === opt.id}
                        onClick={() => setActiveWorkspaceFilter(opt.id)}
                        className={`folio-press rounded-full px-3 py-1 transition-colors ${
                          activeWorkspaceFilter === opt.id
                            ? 'folio-glass-active'
                            : 'text-[var(--navy-600)] hover:text-[var(--navy-900)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredNotebooks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-glass)] py-14 text-center shadow-[var(--specular-rim)]">
                    <p className="text-sm font-semibold text-[var(--navy-900)]">
                      {query.trim()
                        ? `Nothing matches "${query.trim()}"`
                        : selectedTag
                          ? `No studio items tagged #${selectedTag}`
                          : activeWorkspaceFilter === 'notes'
                            ? 'No docs here yet'
                            : activeWorkspaceFilter === 'slides'
                              ? 'No slide decks here yet'
                              : activeWorkspaceFilter === 'drawing'
                                ? 'No canvases here yet'
                                : 'No studio items in this folder yet'}
                    </p>
                    <p className="mt-1 text-xs text-[var(--navy-600)]">
                      Use New Canvas, New Doc, New Slides, or Studio Templates to get started.
                    </p>
                  </div>
                ) : libraryNotebooks.length === 0 ? (
                  <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--surface-glass)] px-4 py-5 text-center text-xs font-medium text-[var(--navy-600)]">
                    All matching items are pinned above.
                  </div>
                ) : (
                  <div
                    data-testid="notebooks-grid"
                    className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                  >
                    {libraryNotebooks.map((notebook, idx) => renderNotebookCard(notebook, idx))}
                  </div>
                )}
              </section>

              {/* Recently Deleted Grid (matches Notebooks 5-column book card layout) */}
              {currentFolderId === null && filteredTrashedNotebooks.length > 0 && (
                <section data-testid="recently-deleted-section">
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="folio-section-label tabular-nums">
                      Recently Deleted ({filteredTrashedNotebooks.length})
                    </h2>
                    <div className="flex items-center gap-2">
                      {!confirmEmptyShelfTrash ? (
                        <button
                          type="button"
                          data-testid="shelf-empty-trash-btn"
                          onClick={() => setConfirmEmptyShelfTrash(true)}
                          className="folio-btn-secondary folio-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-[var(--state-danger-text)] hover:border-[var(--state-danger-border)] hover:bg-[var(--state-danger-bg)]"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Empty Trash</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid="shelf-confirm-empty-trash-btn"
                            onClick={() => {
                              setConfirmEmptyShelfTrash(false);
                              void emptyTrash();
                            }}
                            className="folio-press inline-flex items-center gap-1 rounded-full border border-[var(--state-danger-border)] bg-[var(--state-danger-bg)] px-3 py-1 text-[11px] font-bold text-[var(--state-danger-text)]"
                          >
                            Confirm Empty
                          </button>
                          <button
                            type="button"
                            data-testid="shelf-cancel-empty-trash-btn"
                            onClick={() => setConfirmEmptyShelfTrash(false)}
                            className="folio-btn-secondary folio-press rounded-full px-2.5 py-1 text-[11px] font-semibold"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div
                    data-testid="recently-deleted-grid"
                    className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                  >
                    {filteredTrashedNotebooks.map((item) => {
                      const menuOpen = openMenuId === `trash-${item.id}`;
                      const pageCount = Math.max(
                        1,
                        item.pages.length || item.notebook.pageOrder.length,
                      );
                      const isWhiteboard = item.notebook.mode === 'whiteboard';
                      return (
                        <div
                          key={item.id}
                          data-testid={`recently-deleted-card-${item.id}`}
                          className={`folio-card-enter group relative flex flex-col ${
                            menuOpen ? 'z-40' : 'z-0 hover:z-10'
                          }`}
                        >
                          <button
                            type="button"
                            draggable={false}
                            data-testid={`recently-deleted-cover-restore-${item.id}`}
                            aria-label={`Restore ${item.notebook.title}`}
                            title="Click to restore notebook"
                            onClick={() => {
                              setOpenMenuId(null);
                              void restoreTrashedNotebook(item.id);
                            }}
                            className="relative block aspect-[3/4] w-full cursor-pointer touch-manipulation select-none rounded-2xl text-left transition-transform duration-150 group-hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-[var(--crimson-500)]"
                          >
                            <CoverPreview
                              cover={item.notebook.cover}
                              title={item.notebook.title}
                              mode={item.notebook.mode}
                              locked={Boolean(item.notebook.isLocked)}
                              className="h-full w-full opacity-80 transition duration-200 group-hover:opacity-100"
                            />
                            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center pt-4 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                              <span className="folio-glass-badge inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold">
                                <RotateCcw className="h-3 w-3" />
                                <span>Restore</span>
                              </span>
                            </div>
                          </button>

                          <div className="mt-2.5 flex items-start justify-between gap-1 px-0.5">
                            <button
                              type="button"
                              draggable={false}
                              onClick={() => {
                                setOpenMenuId(null);
                                void restoreTrashedNotebook(item.id);
                              }}
                              className="group/meta min-w-0 flex-1 cursor-pointer touch-manipulation select-none rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[var(--crimson-500)]"
                            >
                              <div className="block w-full truncate text-sm font-bold text-[var(--navy-900)] transition duration-150 group-hover/meta:text-[var(--crimson-500)]">
                                {item.notebook.title}
                              </div>
                              <div className="text-[11px] font-medium text-[var(--navy-600)] tabular-nums">
                                {isWhiteboard
                                  ? 'Whiteboard'
                                  : `${pageCount} page${pageCount === 1 ? '' : 's'}`}{' '}
                                · {formatTrashTimeRemaining(item.expiresAt)}
                              </div>
                            </button>

                            <button
                              type="button"
                              aria-label={`Recently deleted options for ${item.notebook.title}`}
                              aria-expanded={menuOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(menuOpen ? null : `trash-${item.id}`);
                              }}
                              className="folio-press rounded-lg p-1 text-[var(--navy-600)] opacity-85 hover:bg-[var(--surface-elevated)] hover:text-[var(--navy-900)] group-hover:opacity-100"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="folio-popover absolute bottom-10 right-0 z-50 w-44 rounded-xl p-1.5"
                            >
                              <button
                                type="button"
                                data-testid={`recently-deleted-restore-${item.id}`}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void restoreTrashedNotebook(item.id);
                                }}
                                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--navy-900)] hover:bg-[var(--surface-tint)]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Restore Notebook
                              </button>
                              <button
                                type="button"
                                data-testid={`recently-deleted-delete-${item.id}`}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void permanentlyDeleteTrashedNotebook(item.id);
                                }}
                                className="folio-press flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--state-danger-text)] hover:bg-[var(--state-danger-bg)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Forever
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </main>
          )}
        </div>
      </div>

      {/* Modals */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        notebooks={allNotebooks.length > 0 ? allNotebooks : notebooks}
        folders={allFolders}
        customTemplates={customTemplates}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectNotebook={handleNotebookCardClick}
        onSelectFolder={(folder) => void navigateToFolder(folder.id)}
        onLaunchTemplate={(name, paper, strokes, textboxes, images, mode, extra) =>
          void handleLaunchTemplate(name, paper, strokes, textboxes, images, mode, extra)
        }
        onNewNotebook={() => {
          setEditingNotebook(null);
          setNotebookModalOpen(true);
        }}
        onNewNote={() => void handleQuickCreateNote()}
        onNewSlides={() => void handleQuickCreateSlides()}
        onNewWhiteboard={() => void handleQuickCreateWhiteboard()}
        onImportPdf={() => pdfInputRef.current?.click()}
        onImportFolio={() => importInputRef.current?.click()}
        onNewFolder={() => {
          setEditingFolder(null);
          setFolderModalOpen(true);
        }}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenFlashcards={() => setFlashcardsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <FlashcardsStudioModal
        open={flashcardsOpen}
        onClose={() => setFlashcardsOpen(false)}
      />
      <FolderModal
        open={folderModalOpen}
        editingFolder={editingFolder}
        onClose={() => setFolderModalOpen(false)}
      />

      <NotebookModal
        open={notebookModalOpen}
        editingNotebook={editingNotebook}
        initialMode={
          activeWorkspaceFilter === 'notes'
            ? 'notes'
            : activeWorkspaceFilter === 'slides'
              ? 'slides'
              : 'notebook'
        }
        defaultFolderId={currentFolderId}
        onClose={() => setNotebookModalOpen(false)}
      />

      <TemplatePickerModal
        open={templatesOpen}
        currentPaper={null}
        onSelect={async (paper, strokes, textboxes, images, meta) => {
          const resolvedMode = meta?.mode ?? 'notebook';
          const resolvedTitle =
            meta?.title ??
            (resolvedMode === 'slides'
              ? 'Untitled Presentation'
              : resolvedMode === 'notes'
                ? 'Untitled Document'
                : resolvedMode === 'whiteboard'
                  ? 'Untitled Whiteboard'
                  : `Canvas (${paper.pattern})`);
          await handleLaunchTemplate(
            resolvedTitle,
            paper,
            strokes,
            textboxes,
            images,
            resolvedMode,
            {
              slideSizePreset: meta?.slideSizePreset,
              initialNoteData: meta?.initialNoteData,
              initialSlides: meta?.initialSlides,
            },
          );
        }}
        onClose={() => setTemplatesOpen(false)}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <VaultSetupModal
        open={vaultSetupOpen}
        notebookToLock={vaultSetupNotebook}
        onClose={() => {
          setVaultSetupOpen(false);
          setVaultSetupNotebook(null);
        }}
      />

      <UnlockNotebookModal
        open={unlockModalState.open}
        notebook={unlockModalState.notebook}
        notebooks={unlockModalState.notebooks}
        folder={unlockModalState.folder ?? null}
        mode={unlockModalState.mode}
        onBatchDeleted={exitSelectionMode}
        onUnlockedForExport={(unlockedNotebook, unlockedPages, pdfAssets) => {
          setExportState({
            open: true,
            notebook: unlockedNotebook,
            pages: unlockedPages,
            pdfAssets,
          });
        }}
        onClose={() => setUnlockModalState((s) => ({ ...s, open: false }))}
      />

      <ExportModal
        open={exportState.open}
        notebook={exportState.notebook}
        pages={exportState.pages}
        currentPageIndex={0}
        preloadedPdfAssets={exportState.pdfAssets}
        onClose={() => setExportState((s) => ({ ...s, open: false, pdfAssets: undefined }))}
      />

      {recentDeletedNotebooks.length > 0 && (() => {
        const latestUndo = recentDeletedNotebooks[recentDeletedNotebooks.length - 1];
        return (
          <div
            data-testid="delete-undo-toast"
            role="status"
            className="folio-glass-surface fixed bottom-5 left-1/2 z-40 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/95 shadow-[var(--shadow-popover)]"
          >
            <div className="flex items-center gap-3 px-4 py-2.5 text-xs">
              <span className="min-w-0 flex-1 truncate font-semibold text-[var(--navy-900)]">
                Moved &ldquo;{latestUndo.title}&rdquo; to Trash
                {recentDeletedNotebooks.length > 1
                  ? ` (+${recentDeletedNotebooks.length - 1} more)`
                  : ''}
              </span>
              <button
                type="button"
                data-testid="delete-undo-btn"
                onClick={() => void undoLastNotebookDelete()}
                className="folio-btn-navy folio-press inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
                <kbd className="rounded bg-white/18 px-1 py-0.5 text-[9px] font-semibold text-white">Ctrl+Z</kbd>
              </button>
              <button
                type="button"
                aria-label="Dismiss undo"
                onClick={() => dismissNotebookDeleteUndo(latestUndo.notebookId)}
                className="folio-press shrink-0 rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)] hover:text-[var(--navy-900)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div
              key={`${latestUndo.notebookId}-${latestUndo.deletedAt}`}
              aria-hidden="true"
              className="folio-undo-progress h-0.5 w-full bg-[var(--crimson-500)]"
            />
          </div>
        );
      })()}
    </div>
  );
};
