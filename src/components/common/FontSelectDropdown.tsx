import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { getCssFallbackZoomFactor } from '../../utils/uiZoom';

export interface FontSelectOption {
  value: string;
  label: string;
  fontFamily: string;
  subtitle?: string;
  group?: string;
}

interface FontSelectDropdownProps {
  value: string;
  options: FontSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  testId?: string;
  placeholder?: string;
  searchable?: boolean;
  triggerClassName?: string;
  menuWidthClassName?: string;
  onOpen?: () => void;
}

/**
 * Custom portal dropdown that renders every font option's label in its own fontFamily
 * so users visually preview Arial, Inter, Fraunces, etc. directly inside the picker.
 */
export const FontSelectDropdown: React.FC<FontSelectDropdownProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  testId,
  placeholder = 'Select font…',
  searchable = false,
  triggerClassName = 'folio-input h-7 max-w-[180px] rounded-lg px-2 text-[11px] font-semibold',
  menuWidthClassName = 'w-64',
  onOpen,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q)) ||
        (opt.group && opt.group.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const orderedSections = useMemo(() => {
    const ungrouped: FontSelectOption[] = [];
    const groups = new Map<string, FontSelectOption[]>();
    const groupOrder: string[] = [];

    for (const opt of filteredOptions) {
      if (!opt.group) {
        ungrouped.push(opt);
      } else {
        if (!groups.has(opt.group)) {
          groups.set(opt.group, []);
          groupOrder.push(opt.group);
        }
        groups.get(opt.group)!.push(opt);
      }
    }

    const flatList: FontSelectOption[] = [...ungrouped];
    for (const g of groupOrder) {
      flatList.push(...(groups.get(g) ?? []));
    }

    return { ungrouped, groups, groupOrder, flatList };
  }, [filteredOptions]);

  useEffect(() => {
    if (!open) {
      setMenuPos(null);
      setQuery('');
      return;
    }

    const selectedIdx = orderedSections.flatList.findIndex((o) => o.value === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, value, orderedSections.flatList]);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const zoomFactor = Math.max(0.25, getCssFallbackZoomFactor());
      const viewportW = (window.innerWidth || 1280) / zoomFactor;
      const viewportH = (window.innerHeight || 800) / zoomFactor;
      const MENU_W = 256;
      const MAX_LIST_H = 320;
      const MARGIN = 10;

      const trigLeft = rect.left / zoomFactor;
      const trigBottom = rect.bottom / zoomFactor;
      const trigTop = rect.top / zoomFactor;

      const spaceBelow = viewportH - trigBottom - MARGIN;
      const spaceAbove = trigTop - MARGIN;
      const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

      const availableH = Math.max(
        160,
        Math.min(MAX_LIST_H, openUpward ? spaceAbove - 6 : spaceBelow - 6),
      );
      const top = openUpward
        ? Math.max(MARGIN, Math.round(trigTop - availableH - 6))
        : Math.round(trigBottom + 6);
      const left = Math.max(
        MARGIN,
        Math.min(viewportW - MENU_W - MARGIN, Math.round(trigLeft)),
      );

      setMenuPos({ left, top, maxHeight: availableH });
    };

    updatePosition();

    const handleOutside = (ev: Event) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setHighlightedIndex((prev) => {
          const len = orderedSections.flatList.length;
          return len === 0 ? 0 : (prev + 1) % len;
        });
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setHighlightedIndex((prev) => {
          const len = orderedSections.flatList.length;
          return len === 0 ? 0 : (prev - 1 + len) % len;
        });
      } else if (ev.key === 'Enter') {
        const picked = orderedSections.flatList[highlightedIndex];
        if (picked) {
          ev.preventDefault();
          ev.stopPropagation();
          onChange(picked.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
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
  }, [open, orderedSections.flatList, highlightedIndex, onChange]);

  useEffect(() => {
    if (open && searchable) {
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, searchable]);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) onOpen?.();
      return next;
    });
  };

  let runningFlatIndex = -1;
  const renderOption = (opt: FontSelectOption) => {
    runningFlatIndex += 1;
    const isSelected = opt.value === value;
    const isHighlighted = runningFlatIndex === highlightedIndex;
    const currentIdx = runningFlatIndex;

    return (
      <button
        key={`${opt.group ?? 'top'}-${opt.value}`}
        type="button"
        role="option"
        aria-selected={isSelected}
        data-font-value={opt.value}
        onMouseEnter={() => setHighlightedIndex(currentIdx)}
        onClick={() => {
          onChange(opt.value);
          setOpen(false);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
          isSelected
            ? 'bg-[#DBF2FC]/70 font-bold text-[#072D59]'
            : isHighlighted
              ? 'bg-[var(--surface-tint)] text-[var(--navy-900)]'
              : 'text-[var(--navy-900)] hover:bg-[var(--surface-tint)]'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span
            className="block truncate text-[12.5px] leading-snug"
            style={{ fontFamily: opt.fontFamily }}
          >
            {opt.label}
          </span>
          {opt.subtitle && (
            <span className="block truncate text-[10px] font-normal text-[var(--navy-600)]">
              {opt.subtitle}
            </span>
          )}
        </span>
        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--crimson-500)]" />}
      </button>
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        className={`inline-flex items-center justify-between gap-1.5 text-left ${triggerClassName}`}
      >
        <span
          className="min-w-0 flex-1 truncate"
          style={selectedOption ? { fontFamily: selectedOption.fontFamily } : undefined}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-[var(--navy-600)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            data-testid={testId ? `${testId}-menu` : undefined}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: `${menuPos.left}px`,
              top: `${menuPos.top}px`,
              maxHeight: `${menuPos.maxHeight}px`,
            }}
            className={`folio-popover fixed z-[90] flex flex-col overflow-hidden rounded-2xl p-1.5 text-[var(--navy-900)] ${menuWidthClassName}`}
          >
            {searchable && (
              <div className="relative mb-1.5 shrink-0 px-0.5 pt-0.5">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--navy-600)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid={testId ? `${testId}-search` : undefined}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') {
                      e.stopPropagation();
                    }
                  }}
                  placeholder="Search fonts…"
                  className="folio-input h-7 w-full rounded-lg pl-7 pr-2 text-[11px] font-medium"
                />
              </div>
            )}

            <div className="custom-scrollbar flex-1 space-y-1 overflow-y-auto pr-0.5">
              {orderedSections.flatList.length === 0 ? (
                <div className="px-2.5 py-4 text-center text-[11px] text-[var(--navy-600)]">
                  No matching fonts
                </div>
              ) : (
                <>
                  {orderedSections.ungrouped.map((opt) => renderOption(opt))}
                  {orderedSections.groupOrder.map((groupName) => (
                    <div key={groupName} className="pt-1 first:pt-0">
                      <div className="px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--navy-600)]">
                        {groupName}
                      </div>
                      {orderedSections.groups.get(groupName)!.map((opt) => renderOption(opt))}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
