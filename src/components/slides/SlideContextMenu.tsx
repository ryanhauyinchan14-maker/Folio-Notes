import React, { useEffect } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckSquare,
  Clipboard,
  Copy,
  CopyPlus,
  Group,
  Lock,
  Maximize2,
  MoveHorizontal,
  Trash2,
  Type,
  Ungroup,
  Unlock,
} from 'lucide-react';

export interface SlideContextMenuState {
  clientX: number;
  clientY: number;
  target: 'element' | 'canvas';
}

interface SlideContextMenuProps {
  menu: SlideContextMenuState | null;
  selectedCount: number;
  hasGroupedSelection?: boolean;
  isLocked?: boolean;
  canPaste?: boolean;
  onCopy?: () => void;
  onPaste?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onExpandFullWidth?: () => void;
  onSetFullSlide?: () => void;
  onBringForward?: () => void;
  onSendBackward?: () => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onSaveToLibrary?: () => void;
  onToggleLock?: () => void;
  onAddTextBox?: () => void;
  onSelectAll?: () => void;
  onClose: () => void;
}

const MenuRow: React.FC<{
  testId?: string;
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ testId, icon, label, shortcut, danger, disabled, onClick }) => (
  <button
    type="button"
    data-testid={testId}
    disabled={disabled}
    onClick={onClick}
    className={`folio-press flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40 ${
      danger
        ? 'text-[var(--state-danger-text)] hover:bg-[var(--state-danger-bg)]'
        : 'text-[var(--navy-900)] hover:bg-[var(--surface-tint)]'
    }`}
  >
    <span className="flex items-center gap-2.5">
      <span className={danger ? 'text-[var(--state-danger-text)]' : 'text-[var(--navy-600)]'}>
        {icon}
      </span>
      <span>{label}</span>
    </span>
    {shortcut && (
      <kbd className="rounded-md bg-[var(--surface-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--navy-600)]">
        {shortcut}
      </kbd>
    )}
  </button>
);

export const SlideContextMenu: React.FC<SlideContextMenuProps> = ({
  menu,
  selectedCount,
  hasGroupedSelection = false,
  isLocked = false,
  canPaste = false,
  onCopy,
  onPaste,
  onDuplicate,
  onDelete,
  onExpandFullWidth,
  onSetFullSlide,
  onBringForward,
  onSendBackward,
  onGroup,
  onUngroup,
  onSaveToLibrary,
  onToggleLock,
  onAddTextBox,
  onSelectAll,
  onClose,
}) => {
  useEffect(() => {
    if (!menu) return;
    const handleMouseDown = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('scroll', handleMouseDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('scroll', handleMouseDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.min(vw - 252, Math.max(8, menu.clientX));
  const top = Math.min(vh - 360, Math.max(8, menu.clientY));

  return (
    <div
      data-testid="slide-context-menu"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{ left: `${left}px`, top: `${top}px` }}
      className="folio-popover fixed z-50 w-60 rounded-2xl p-1.5 text-[var(--navy-900)]"
    >
      {menu.target === 'element' ? (
        <>
          {onCopy && (
            <MenuRow
              testId="slide-ctx-copy"
              icon={<Copy className="h-3.5 w-3.5" />}
              label="Copy"
              shortcut="Ctrl+C"
              onClick={() => {
                onCopy();
                onClose();
              }}
            />
          )}
          {onPaste && (
            <MenuRow
              testId="slide-ctx-paste"
              icon={<Clipboard className="h-3.5 w-3.5" />}
              label="Paste"
              shortcut="Ctrl+V"
              disabled={!canPaste}
              onClick={() => {
                onPaste();
                onClose();
              }}
            />
          )}
          {onDuplicate && (
            <MenuRow
              testId="slide-ctx-duplicate"
              icon={<CopyPlus className="h-3.5 w-3.5" />}
              label="Duplicate"
              shortcut="Ctrl+D"
              onClick={() => {
                onDuplicate();
                onClose();
              }}
            />
          )}
          {onDelete && (
            <MenuRow
              testId="slide-ctx-delete"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              label="Delete"
              shortcut="DELETE"
              danger
              onClick={() => {
                onDelete();
                onClose();
              }}
            />
          )}

          <div className="my-1 h-px bg-[var(--border-subtle)]" />

          {onExpandFullWidth && (
            <MenuRow
              testId="slide-ctx-full-width"
              icon={<MoveHorizontal className="h-3.5 w-3.5" />}
              label="Expand to full width"
              onClick={() => {
                onExpandFullWidth();
                onClose();
              }}
            />
          )}
          {onSetFullSlide && (
            <MenuRow
              testId="slide-ctx-full-slide"
              icon={<Maximize2 className="h-3.5 w-3.5" />}
              label="Set as full slide"
              onClick={() => {
                onSetFullSlide();
                onClose();
              }}
            />
          )}
          {onBringForward && (
            <MenuRow
              testId="slide-ctx-forward"
              icon={<ArrowUp className="h-3.5 w-3.5" />}
              label="Bring forward"
              onClick={() => {
                onBringForward();
                onClose();
              }}
            />
          )}
          {onSendBackward && (
            <MenuRow
              testId="slide-ctx-backward"
              icon={<ArrowDown className="h-3.5 w-3.5" />}
              label="Send backward"
              onClick={() => {
                onSendBackward();
                onClose();
              }}
            />
          )}

          <div className="my-1 h-px bg-[var(--border-subtle)]" />

          {selectedCount >= 2 && onGroup && (
            <MenuRow
              testId="slide-ctx-group"
              icon={<Group className="h-3.5 w-3.5" />}
              label="Group"
              shortcut="Ctrl+G"
              onClick={() => {
                onGroup();
                onClose();
              }}
            />
          )}
          {hasGroupedSelection && onUngroup && (
            <MenuRow
              testId="slide-ctx-ungroup"
              icon={<Ungroup className="h-3.5 w-3.5" />}
              label="Ungroup"
              shortcut="Ctrl+Shift+G"
              onClick={() => {
                onUngroup();
                onClose();
              }}
            />
          )}
          {onSaveToLibrary && (
            <MenuRow
              testId="slide-ctx-save"
              icon={<BookmarkPlus className="h-3.5 w-3.5 text-[var(--crimson-500)]" />}
              label="Save to My Elements"
              onClick={() => {
                onSaveToLibrary();
                onClose();
              }}
            />
          )}
          {onToggleLock && (
            <MenuRow
              testId="slide-ctx-lock"
              icon={isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              label={isLocked ? 'Unlock' : 'Lock'}
              onClick={() => {
                onToggleLock();
                onClose();
              }}
            />
          )}
        </>
      ) : (
        <>
          {onPaste && (
            <MenuRow
              testId="slide-ctx-paste"
              icon={<Clipboard className="h-3.5 w-3.5" />}
              label="Paste"
              shortcut="Ctrl+V"
              disabled={!canPaste}
              onClick={() => {
                onPaste();
                onClose();
              }}
            />
          )}
          {onAddTextBox && (
            <MenuRow
              testId="slide-ctx-add-text"
              icon={<Type className="h-3.5 w-3.5" />}
              label="Add text box"
              onClick={() => {
                onAddTextBox();
                onClose();
              }}
            />
          )}
          {onSelectAll && (
            <MenuRow
              testId="slide-ctx-select-all"
              icon={<CheckSquare className="h-3.5 w-3.5" />}
              label="Select all"
              shortcut="Ctrl+A"
              onClick={() => {
                onSelectAll();
                onClose();
              }}
            />
          )}
        </>
      )}
    </div>
  );
};
