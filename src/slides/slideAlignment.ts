import type { SlideElement } from '../types/notes';
import { createId } from '../utils/id';

export type SlideAlignAxis =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'center-y'
  | 'bottom'
  | 'distribute-h'
  | 'distribute-v';

/**
 * Expands any selected element IDs to include all peers sharing the same `groupId`.
 */
export function expandSlideSelectionWithGroups(
  elements: SlideElement[],
  selectedIds: string[],
): string[] {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const groupIds = new Set<string>();
  const out = new Set<string>(selectedIds.filter((id) => byId.has(id)));

  for (const id of selectedIds) {
    const el = byId.get(id);
    if (el?.groupId) groupIds.add(el.groupId);
  }
  if (groupIds.size > 0) {
    for (const el of elements) {
      if (el.groupId && groupIds.has(el.groupId)) {
        out.add(el.id);
      }
    }
  }
  return Array.from(out);
}

/**
 * Assigns a shared `groupId` to the selected elements when >= 2 elements are selected.
 */
export function groupSlideElements(
  elements: SlideElement[],
  selectedIds: string[],
): SlideElement[] {
  const expanded = expandSlideSelectionWithGroups(elements, selectedIds);
  if (expanded.length < 2) return elements;
  const set = new Set(expanded);
  const groupId = createId();
  return elements.map((el) => (set.has(el.id) ? { ...el, groupId } : el));
}

/**
 * Clears `groupId` from all selected elements (and any grouped peers).
 */
export function ungroupSlideElements(
  elements: SlideElement[],
  selectedIds: string[],
): SlideElement[] {
  const expanded = expandSlideSelectionWithGroups(elements, selectedIds);
  if (expanded.length === 0) return elements;
  const set = new Set(expanded);
  return elements.map((el) => {
    if (!set.has(el.id)) return el;
    const { groupId: _removed, ...rest } = el;
    void _removed;
    return rest as SlideElement;
  });
}

/**
 * Aligns 1 element relative to the slide canvas, or >= 2 elements relative to selection bounds.
 * Supports even gap distribution horizontally (`distribute-h`) and vertically (`distribute-v`) for >= 3 elements.
 */
export function alignOrDistributeSlideElements(
  elements: SlideElement[],
  selectedIds: string[],
  axis: SlideAlignAxis,
  slideWidth: number,
  slideHeight: number,
): SlideElement[] {
  const expandedIds = expandSlideSelectionWithGroups(elements, selectedIds);
  const selected = elements.filter((el) => expandedIds.includes(el.id) && !el.locked);
  if (selected.length === 0) return elements;

  const updates = new Map<string, { x?: number; y?: number }>();

  if (axis === 'distribute-h' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.x - b.x);
    const minX = sorted[0].x;
    const maxRight = Math.max(...sorted.map((el) => el.x + el.width));
    const totalW = sorted.reduce((sum, el) => sum + el.width, 0);
    const gap = (maxRight - minX - totalW) / (sorted.length - 1);
    let cursor = minX;
    for (const el of sorted) {
      updates.set(el.id, { x: Math.round(cursor) });
      cursor += el.width + gap;
    }
  } else if (axis === 'distribute-v' && selected.length >= 3) {
    const sorted = [...selected].sort((a, b) => a.y - b.y);
    const minY = sorted[0].y;
    const maxBottom = Math.max(...sorted.map((el) => el.y + el.height));
    const totalH = sorted.reduce((sum, el) => sum + el.height, 0);
    const gap = (maxBottom - minY - totalH) / (sorted.length - 1);
    let cursor = minY;
    for (const el of sorted) {
      updates.set(el.id, { y: Math.round(cursor) });
      cursor += el.height + gap;
    }
  } else {
    const boundsMinX =
      selected.length === 1 ? 0 : Math.min(...selected.map((el) => el.x));
    const boundsMaxX =
      selected.length === 1 ? slideWidth : Math.max(...selected.map((el) => el.x + el.width));
    const boundsMinY =
      selected.length === 1 ? 0 : Math.min(...selected.map((el) => el.y));
    const boundsMaxY =
      selected.length === 1 ? slideHeight : Math.max(...selected.map((el) => el.y + el.height));
    const centerX = (boundsMinX + boundsMaxX) / 2;
    const centerY = (boundsMinY + boundsMaxY) / 2;

    for (const el of selected) {
      if (axis === 'left') updates.set(el.id, { x: Math.round(boundsMinX) });
      else if (axis === 'center-x') updates.set(el.id, { x: Math.round(centerX - el.width / 2) });
      else if (axis === 'right') updates.set(el.id, { x: Math.round(boundsMaxX - el.width) });
      else if (axis === 'top') updates.set(el.id, { y: Math.round(boundsMinY) });
      else if (axis === 'center-y') updates.set(el.id, { y: Math.round(centerY - el.height / 2) });
      else if (axis === 'bottom') updates.set(el.id, { y: Math.round(boundsMaxY - el.height) });
    }
  }

  if (updates.size === 0) return elements;
  return elements.map((el) => {
    const patch = updates.get(el.id);
    return patch ? ({ ...el, ...patch } as SlideElement) : el;
  });
}
