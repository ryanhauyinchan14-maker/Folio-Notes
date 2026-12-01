import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface SearchMatch {
  from: number;
  to: number;
}

export interface NotesSearchState {
  query: string;
  caseSensitive: boolean;
  matches: SearchMatch[];
  activeIndex: number;
  decorations: DecorationSet;
}

export interface NotesSearchMeta {
  query?: string;
  caseSensitive?: boolean;
  activeIndex?: number;
}

export const NOTES_SEARCH_PLUGIN_KEY = new PluginKey<NotesSearchState>('notesSearch');

/**
 * Finds all non-overlapping occurrences of `query` within ProseMirror textblocks,
 * seamlessly matching across inline formatting marks (bold/italic/highlight/links).
 */
export function findSearchMatchesInDoc(
  doc: ProseMirrorNode,
  query: string,
  caseSensitive = false,
): SearchMatch[] {
  if (!query) return [];

  const needle = caseSensitive ? query : query.toLowerCase();
  if (!needle) return [];

  const matches: SearchMatch[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;

    let blockText = '';
    const charPositions: number[] = [];

    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        const basePos = pos + 1 + offset;
        for (let k = 0; k < child.text.length; k++) {
          charPositions.push(basePos + k);
        }
        blockText += child.text;
      } else if (child.isInline) {
        // Inline atom / hardBreak acts as a match barrier between adjacent runs
        charPositions.push(-1);
        blockText += '\uFFFC';
      }
    });

    if (blockText.length >= needle.length) {
      const haystack = caseSensitive ? blockText : blockText.toLowerCase();
      let startIdx = 0;
      while (startIdx <= haystack.length - needle.length) {
        const hitIdx = haystack.indexOf(needle, startIdx);
        if (hitIdx === -1) break;

        const endCharIdx = hitIdx + needle.length - 1;
        if (
          endCharIdx < charPositions.length &&
          charPositions[hitIdx] >= 0 &&
          charPositions[endCharIdx] >= 0
        ) {
          let crossesBarrier = false;
          for (let i = hitIdx; i <= endCharIdx; i++) {
            if (charPositions[i] < 0) {
              crossesBarrier = true;
              break;
            }
          }
          if (!crossesBarrier) {
            matches.push({
              from: charPositions[hitIdx],
              to: charPositions[endCharIdx] + 1,
            });
            startIdx = hitIdx + needle.length;
            continue;
          }
        }

        startIdx = hitIdx + 1;
      }
    }

    return false;
  });

  return matches;
}

function buildSearchDecorations(
  doc: ProseMirrorNode,
  matches: SearchMatch[],
  activeIndex: number,
): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty;

  const decos = matches.map((m, idx) =>
    Decoration.inline(
      m.from,
      m.to,
      idx === activeIndex
        ? {
            class: 'folio-search-match folio-search-match-active',
            'data-search-active': 'true',
          }
        : { class: 'folio-search-match' },
    ),
  );
  return DecorationSet.create(doc, decos);
}

export const NotesSearchExtension = Extension.create({
  name: 'notesSearch',

  addProseMirrorPlugins() {
    return [
      new Plugin<NotesSearchState>({
        key: NOTES_SEARCH_PLUGIN_KEY,
        state: {
          init: () => ({
            query: '',
            caseSensitive: false,
            matches: [],
            activeIndex: -1,
            decorations: DecorationSet.empty,
          }),
          apply: (tr, prev, _oldState, newState) => {
            const meta = tr.getMeta(NOTES_SEARCH_PLUGIN_KEY) as
              | NotesSearchMeta
              | undefined;
            if (!meta && !tr.docChanged) {
              return prev;
            }

            const queryChanged =
              meta?.query !== undefined && meta.query !== prev.query;
            const caseChanged =
              meta?.caseSensitive !== undefined &&
              meta.caseSensitive !== prev.caseSensitive;
            const nextQuery = meta?.query ?? prev.query;
            const nextCase = meta?.caseSensitive ?? prev.caseSensitive;

            if (!nextQuery) {
              if (
                prev.query === '' &&
                prev.matches.length === 0 &&
                prev.activeIndex === -1
              ) {
                return prev;
              }
              return {
                query: '',
                caseSensitive: nextCase,
                matches: [],
                activeIndex: -1,
                decorations: DecorationSet.empty,
              };
            }

            const matches =
              queryChanged || caseChanged || tr.docChanged
                ? findSearchMatchesInDoc(newState.doc, nextQuery, nextCase)
                : prev.matches;

            let nextActiveIndex = prev.activeIndex;
            if (matches.length === 0) {
              nextActiveIndex = -1;
            } else if (meta?.activeIndex !== undefined) {
              nextActiveIndex =
                ((meta.activeIndex % matches.length) + matches.length) %
                matches.length;
            } else if (queryChanged || caseChanged || nextActiveIndex < 0) {
              nextActiveIndex = 0;
            } else if (nextActiveIndex >= matches.length) {
              nextActiveIndex = matches.length - 1;
            }

            return {
              query: nextQuery,
              caseSensitive: nextCase,
              matches,
              activeIndex: nextActiveIndex,
              decorations: buildSearchDecorations(
                newState.doc,
                matches,
                nextActiveIndex,
              ),
            };
          },
        },
        props: {
          decorations: (state) =>
            NOTES_SEARCH_PLUGIN_KEY.getState(state)?.decorations ??
            DecorationSet.empty,
        },
      }),
    ];
  },
});

export function getNotesSearchState(
  editor: Editor | null,
): NotesSearchState | null {
  if (!editor || editor.isDestroyed) return null;
  return NOTES_SEARCH_PLUGIN_KEY.getState(editor.state) ?? null;
}

export function setNotesSearchState(
  editor: Editor | null,
  patch: NotesSearchMeta,
): NotesSearchState | null {
  if (!editor || editor.isDestroyed) return null;
  const tr = editor.state.tr
    .setMeta(NOTES_SEARCH_PLUGIN_KEY, patch)
    .setMeta('addToHistory', false);
  editor.view.dispatch(tr);
  return getNotesSearchState(editor);
}

export function clearNotesSearch(editor: Editor | null): void {
  if (!editor || editor.isDestroyed) return;
  const cur = getNotesSearchState(editor);
  if (cur && cur.query === '' && cur.matches.length === 0) return;
  setNotesSearchState(editor, { query: '', activeIndex: -1 });
}

export function scrollActiveSearchMatchIntoView(editor: Editor | null): void {
  if (!editor || editor.isDestroyed) return;
  try {
    const activeEl = editor.view.dom.querySelector<HTMLElement>(
      '[data-search-active="true"]',
    );
    activeEl?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'center',
      inline: 'nearest',
    });
  } catch {
    // Safe fallback in headless/jsdom views without full layout
  }
}

export function replaceActiveSearchMatch(
  editor: Editor | null,
  replacement: string,
): boolean {
  if (!editor || editor.isDestroyed) return false;
  const state = getNotesSearchState(editor);
  if (!state || state.matches.length === 0) return false;
  const idx = Math.max(0, Math.min(state.matches.length - 1, state.activeIndex));
  const match = state.matches[idx];
  const tr = editor.state.tr.insertText(replacement, match.from, match.to);
  editor.view.dispatch(tr);
  return true;
}

export function replaceAllSearchMatches(
  editor: Editor | null,
  replacement: string,
): number {
  if (!editor || editor.isDestroyed) return 0;
  const state = getNotesSearchState(editor);
  if (!state || state.matches.length === 0) return 0;
  const count = state.matches.length;
  const tr = editor.state.tr;
  for (let i = state.matches.length - 1; i >= 0; i--) {
    const m = state.matches[i];
    tr.insertText(replacement, m.from, m.to);
  }
  editor.view.dispatch(tr);
  return count;
}
