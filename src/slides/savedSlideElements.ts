import type { SlideElement } from '../types/notes';
import { createId } from '../utils/id';

export const FAVORITE_ELEMENTS_STORAGE_KEY = 'folio_slides_favorite_elements_v1';
export const RECENT_ELEMENTS_STORAGE_KEY = 'folio_slides_recent_elements_v1';
export const SAVED_CUSTOM_ELEMENTS_STORAGE_KEY = 'folio_slides_saved_elements_v1';

const MAX_RECENT_ELEMENTS = 12;
const MAX_SAVED_CUSTOM_ELEMENTS = 60;

export interface SavedSlideElementRecord {
  id: string;
  name: string;
  elements: SlideElement[];
  previewKind: SlideElement['kind'] | 'group';
  accentColor?: string;
  createdAt: number;
}

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

export function loadFavoriteElementIds(): string[] {
  const list = readStorageJson<unknown>(FAVORITE_ELEMENTS_STORAGE_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function toggleFavoriteElementId(presetId: string): string[] {
  const current = loadFavoriteElementIds();
  const exists = current.includes(presetId);
  const next = exists ? current.filter((id) => id !== presetId) : [presetId, ...current];
  writeStorageJson(FAVORITE_ELEMENTS_STORAGE_KEY, next);
  return next;
}

export function loadRecentElementIds(): string[] {
  const list = readStorageJson<unknown>(RECENT_ELEMENTS_STORAGE_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function recordRecentElementId(presetId: string): string[] {
  const current = loadRecentElementIds().filter((id) => id !== presetId);
  const next = [presetId, ...current].slice(0, MAX_RECENT_ELEMENTS);
  writeStorageJson(RECENT_ELEMENTS_STORAGE_KEY, next);
  return next;
}

export function loadSavedCustomElements(): SavedSlideElementRecord[] {
  const list = readStorageJson<unknown>(SAVED_CUSTOM_ELEMENTS_STORAGE_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is SavedSlideElementRecord =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as SavedSlideElementRecord).id === 'string' &&
      typeof (item as SavedSlideElementRecord).name === 'string' &&
      Array.isArray((item as SavedSlideElementRecord).elements),
  );
}

function resolveAccentColor(elements: SlideElement[]): string | undefined {
  for (const el of elements) {
    if (el.kind === 'graphic') {
      return el.fillColor !== 'transparent' ? el.fillColor : el.strokeColor;
    }
    if (el.kind === 'shape') {
      return el.fillColor !== 'transparent' ? el.fillColor : el.strokeColor;
    }
    if (el.kind === 'text') {
      return el.color;
    }
  }
  return undefined;
}

/**
 * Deep-clones the selected element(s), normalizes their bounding box origin to (0, 0),
 * and persists the reusable template in "My Saved Elements".
 */
export function saveCustomElementPreset(
  name: string,
  elements: SlideElement[],
): SavedSlideElementRecord[] {
  if (elements.length === 0) return loadSavedCustomElements();

  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);
  const minX = Math.min(...sorted.map((el) => el.x));
  const minY = Math.min(...sorted.map((el) => el.y));

  const normalized = sorted.map((el, idx) => ({
    ...structuredClone(el),
    x: Math.round(el.x - minX),
    y: Math.round(el.y - minY),
    zIndex: idx + 1,
  }));

  const record: SavedSlideElementRecord = {
    id: createId(),
    name: name.trim() || 'Saved Element',
    elements: normalized,
    previewKind: normalized.length > 1 ? 'group' : normalized[0].kind,
    accentColor: resolveAccentColor(normalized),
    createdAt: Date.now(),
  };

  const next = [record, ...loadSavedCustomElements()].slice(0, MAX_SAVED_CUSTOM_ELEMENTS);
  writeStorageJson(SAVED_CUSTOM_ELEMENTS_STORAGE_KEY, next);
  return next;
}

export function deleteSavedCustomElement(id: string): SavedSlideElementRecord[] {
  const next = loadSavedCustomElements().filter((rec) => rec.id !== id);
  writeStorageJson(SAVED_CUSTOM_ELEMENTS_STORAGE_KEY, next);
  return next;
}

/**
 * Instantiates fresh slide elements (with new IDs and fresh groupId if multi-element)
 * centered on the target slide canvas.
 */
export function instantiateSavedCustomElements(
  record: SavedSlideElementRecord,
  slideW: number,
  slideH: number,
  startZ: number,
): SlideElement[] {
  if (!record.elements || record.elements.length === 0) return [];
  const maxX = Math.max(...record.elements.map((el) => el.x + el.width));
  const maxY = Math.max(...record.elements.map((el) => el.y + el.height));
  const offsetX = Math.max(24, Math.round((slideW - maxX) / 2));
  const offsetY = Math.max(24, Math.round((slideH - maxY) / 2));
  const freshGroupId = record.elements.length > 1 ? createId() : undefined;

  return record.elements.map((el, idx) => ({
    ...structuredClone(el),
    id: createId(),
    x: el.x + offsetX,
    y: el.y + offsetY,
    zIndex: startZ + idx,
    groupId: freshGroupId,
  }));
}
