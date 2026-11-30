import type { CSSProperties } from 'react';
import type { Page } from '../types/notes';

export const MAX_SEARCH_SNIPPET_LENGTH = 4000;
export const MAX_NOTEBOOK_TAGS = 8;
export const MAX_TAG_LENGTH = 28;

export interface TagColorPaletteItem {
  id: string;
  backgroundColor: string;
  color: string;
  borderColor: string;
}

/**
 * Luminous muted pastel glass pill styles compliant with Folio's Seal/Crimson/Slate design system.
 * Uses inline RGBA values rather than dark solid Tailwind utilities so `glassyUiAudit` remains clean.
 */
const TAG_COLOR_PALETTE: TagColorPaletteItem[] = [
  {
    id: 'navy',
    backgroundColor: 'rgba(15, 76, 129, 0.10)',
    color: '#0B3A63',
    borderColor: 'rgba(15, 76, 129, 0.24)',
  },
  {
    id: 'crimson',
    backgroundColor: 'rgba(217, 56, 86, 0.11)',
    color: '#9F1C36',
    borderColor: 'rgba(217, 56, 86, 0.26)',
  },
  {
    id: 'emerald',
    backgroundColor: 'rgba(5, 150, 105, 0.10)',
    color: '#065F46',
    borderColor: 'rgba(5, 150, 105, 0.24)',
  },
  {
    id: 'amber',
    backgroundColor: 'rgba(217, 119, 6, 0.11)',
    color: '#92400E',
    borderColor: 'rgba(217, 119, 6, 0.26)',
  },
  {
    id: 'violet',
    backgroundColor: 'rgba(109, 40, 217, 0.10)',
    color: '#5B21B6',
    borderColor: 'rgba(109, 40, 217, 0.24)',
  },
  {
    id: 'teal',
    backgroundColor: 'rgba(13, 148, 136, 0.10)',
    color: '#115E59',
    borderColor: 'rgba(13, 148, 136, 0.24)',
  },
  {
    id: 'rose',
    backgroundColor: 'rgba(190, 24, 93, 0.10)',
    color: '#831843',
    borderColor: 'rgba(190, 24, 93, 0.24)',
  },
  {
    id: 'indigo',
    backgroundColor: 'rgba(67, 56, 202, 0.10)',
    color: '#3730A3',
    borderColor: 'rgba(67, 56, 202, 0.24)',
  },
];

export function normalizeTagLabel(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^#+/, '')
    .slice(0, MAX_TAG_LENGTH);
}

export function normalizeTagList(tags: string[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of tags) {
    const clean = normalizeTagLabel(String(item ?? ''));
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(clean);
    if (normalized.length >= MAX_NOTEBOOK_TAGS) break;
  }
  return normalized;
}

export function getTagColorStyle(tag: string): CSSProperties {
  const clean = normalizeTagLabel(tag).toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % TAG_COLOR_PALETTE.length;
  const entry = TAG_COLOR_PALETTE[index];
  return {
    backgroundColor: entry.backgroundColor,
    color: entry.color,
    borderColor: entry.borderColor,
  };
}

/**
 * Extracts normalized plain text across unlocked pages for instant shelf & command-palette search.
 * Vault guardrail: strictly returns '' when `isLocked` is true so encrypted material never persists
 * into unencrypted search indexes.
 */
export function buildSearchSnippetFromPages(pages: Page[], isLocked?: boolean): string {
  if (isLocked) return '';
  if (!Array.isArray(pages) || pages.length === 0) return '';

  const chunks: string[] = [];
  let totalLen = 0;

  const pushChunk = (value: string | undefined) => {
    if (!value) return;
    const cleaned = value.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    chunks.push(cleaned);
    totalLen += cleaned.length + 1;
  };

  for (const page of pages) {
    if (!page) continue;

    // Notes mode plainText
    if (page.noteData?.plainText) {
      pushChunk(page.noteData.plainText);
    }

    // Slides mode elements + speaker notes
    if (page.slideData) {
      if (Array.isArray(page.slideData.elements)) {
        for (const el of page.slideData.elements) {
          if (el && el.kind === 'text' && typeof el.text === 'string') {
            pushChunk(el.text);
          } else if (el && el.kind === 'table' && Array.isArray(el.rows)) {
            for (const row of el.rows) {
              pushChunk(row.join(' '));
            }
          } else if (el && el.kind === 'chart') {
            pushChunk(el.title);
            for (const pt of el.data ?? []) {
              pushChunk(pt.label);
            }
          } else if (el && el.kind === 'graphic' && typeof el.label === 'string') {
            pushChunk(el.label);
          }
          if (totalLen >= MAX_SEARCH_SNIPPET_LENGTH) break;
        }
      }
      if (page.slideData.speakerNotes) {
        pushChunk(page.slideData.speakerNotes);
      }
    }

    // Drawing Board / Whiteboard textboxes
    if (Array.isArray(page.textboxes)) {
      for (const box of page.textboxes) {
        if (box && typeof box.text === 'string') {
          pushChunk(box.text);
        }
        if (totalLen >= MAX_SEARCH_SNIPPET_LENGTH) break;
      }
    }

    if (totalLen >= MAX_SEARCH_SNIPPET_LENGTH) break;
  }

  return chunks.join(' • ').slice(0, MAX_SEARCH_SNIPPET_LENGTH).trim();
}

/**
 * Finds a compact 1-line excerpt around `query` inside `snippet`, returning null if no match.
 */
export function extractMatchingExcerpt(
  snippet: string | undefined,
  query: string,
  maxLength = 76,
): string | null {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery || !snippet) return null;

  const normalized = snippet.replace(/\s+/g, ' ').trim();
  if (!normalized) return null;

  const idx = normalized.toLowerCase().indexOf(cleanQuery);
  if (idx === -1) return null;

  const halfContext = Math.max(18, Math.floor((maxLength - cleanQuery.length) / 2));
  let start = Math.max(0, idx - halfContext);
  let end = Math.min(normalized.length, idx + cleanQuery.length + halfContext);

  if (start > 0) {
    const spaceAfter = normalized.indexOf(' ', start);
    if (spaceAfter !== -1 && spaceAfter < idx) {
      start = spaceAfter + 1;
    }
  }
  if (end < normalized.length) {
    const spaceBefore = normalized.lastIndexOf(' ', end);
    if (spaceBefore > idx + cleanQuery.length) {
      end = spaceBefore;
    }
  }

  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}
