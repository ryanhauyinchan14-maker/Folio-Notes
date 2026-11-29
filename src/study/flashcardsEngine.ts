import type {
  Flashcard,
  ImageOcclusionMask,
  NoteDocumentData,
  Page,
} from '../types/notes';

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export interface CreateFlashcardInput {
  notebookId: string;
  pageId?: string | null;
  kind?: 'basic' | 'image-occlusion';
  front: string;
  back: string;
  imageDataUrl?: string;
  masks?: ImageOcclusionMask[];
}

interface JsonNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
}

function extractNodeText(node: JsonNode | undefined): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  return node.content.map((child) => extractNodeText(child)).join('');
}

/**
 * Recursively collects deduplicated target notebook IDs referenced by inline `wikiLink` nodes.
 */
export function extractLinkedNotebookIdsFromNoteJson(
  contentJson: Record<string, unknown> | undefined | null,
): string[] {
  if (!contentJson) return [];
  const seen = new Set<string>();
  const walk = (node: JsonNode | undefined) => {
    if (!node) return;
    if (node.type === 'wikiLink') {
      const targetId = typeof node.attrs?.targetId === 'string' ? node.attrs.targetId.trim() : '';
      if (targetId) seen.add(targetId);
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };
  walk(contentJson as JsonNode);
  return Array.from(seen);
}

export function extractLinkedNotebookIdsFromPages(
  pages: Page[],
  isLocked?: boolean,
): string[] {
  if (isLocked) return [];
  const seen = new Set<string>();
  for (const page of pages) {
    if (!page?.noteData?.contentJson) continue;
    for (const id of extractLinkedNotebookIdsFromNoteJson(page.noteData.contentJson)) {
      seen.add(id);
    }
  }
  return Array.from(seen);
}

const ONE_MINUTE_MS = 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes next SM-2 scheduling state (`intervalDays`, `easeFactor`, `repetitions`, `lapses`, `dueAt`).
 */
export function reviewFlashcardSm2(
  card: Pick<Flashcard, 'intervalDays' | 'easeFactor' | 'repetitions' | 'lapses'>,
  rating: FlashcardRating,
  now = Date.now(),
): Pick<Flashcard, 'intervalDays' | 'easeFactor' | 'repetitions' | 'lapses' | 'dueAt' | 'lastReviewedAt'> {
  let ease = Number.isFinite(card.easeFactor) ? card.easeFactor : 2.5;
  let reps = card.repetitions || 0;
  let interval = card.intervalDays || 0;
  let lapses = card.lapses || 0;

  if (rating === 'again') {
    reps = 0;
    lapses += 1;
    ease = Math.max(1.3, Math.round((ease - 0.2) * 100) / 100);
    return {
      intervalDays: 0,
      easeFactor: ease,
      repetitions: 0,
      lapses,
      dueAt: now + 10 * ONE_MINUTE_MS,
      lastReviewedAt: now,
    };
  }

  if (rating === 'hard') {
    ease = Math.max(1.3, Math.round((ease - 0.15) * 100) / 100);
    if (reps === 0) {
      interval = 1;
    } else if (reps === 1) {
      interval = 3;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * 1.2));
    }
    reps += 1;
  } else if (rating === 'good') {
    if (reps === 0) {
      interval = 1;
    } else if (reps === 1) {
      interval = 6;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * ease));
    }
    reps += 1;
  } else {
    // easy
    ease = Math.max(1.3, Math.round((ease + 0.15) * 100) / 100);
    if (reps === 0) {
      interval = 4;
    } else if (reps === 1) {
      interval = 8;
    } else {
      interval = Math.max(interval + 2, Math.round(interval * ease * 1.3));
    }
    reps += 1;
  }

  return {
    intervalDays: interval,
    easeFactor: ease,
    repetitions: reps,
    lapses,
    dueAt: now + interval * ONE_DAY_MS,
    lastReviewedAt: now,
  };
}

export function formatNextIntervalLabel(
  card: Pick<Flashcard, 'intervalDays' | 'easeFactor' | 'repetitions' | 'lapses'>,
  rating: FlashcardRating,
): string {
  if (rating === 'again') return '10m';
  const next = reviewFlashcardSm2(card, rating, 0);
  return next.intervalDays <= 1 ? '1d' : `${next.intervalDays}d`;
}

/**
 * Generates study flashcards offline from a Notes Mode document:
 * - H2/H3 headings + their section body bullets/paragraphs -> Concept Q&A cards
 * - Callout / Blockquotes -> Highlighted Key Principle cards
 * - Inline `Q: ...` / `A: ...` or `Term: Definition` lines -> Fact cards
 */
export function generateFlashcardsFromNoteDoc(
  notebookId: string,
  docTitle: string,
  noteData: NoteDocumentData,
): CreateFlashcardInput[] {
  const root = (noteData.contentJson ?? { type: 'doc', content: [] }) as JsonNode;
  const nodes = Array.isArray(root.content) ? root.content : [];
  const cards: CreateFlashcardInput[] = [];
  const seenFronts = new Set<string>();

  const pushCard = (front: string, back: string) => {
    const cleanFront = front.replace(/\s+/g, ' ').trim();
    const cleanBack = back.trim();
    if (!cleanFront || !cleanBack) return;
    const key = cleanFront.toLowerCase();
    if (seenFronts.has(key)) return;
    seenFronts.add(key);
    cards.push({ notebookId, kind: 'basic', front: cleanFront, back: cleanBack });
  };

  let currentHeading = '';
  let sectionLines: string[] = [];

  const flushHeadingSection = () => {
    if (currentHeading && sectionLines.length > 0) {
      pushCard(currentHeading, sectionLines.slice(0, 6).join('\n'));
    }
    currentHeading = '';
    sectionLines = [];
  };

  const inspectTermOrQaLine = (line: string) => {
    const qaMatch = line.match(/^Q:\s*(.+?)\s+(?:A:|->)\s*(.+)$/i);
    if (qaMatch) {
      pushCard(qaMatch[1], qaMatch[2]);
      return;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx > 1 && colonIdx < 48) {
      const lhs = line.slice(0, colonIdx).trim();
      const rhs = line.slice(colonIdx + 1).trim();
      if (lhs && rhs && lhs.split(/\s+/).length <= 5 && rhs.length >= 4) {
        pushCard(`What is ${lhs}?`, rhs);
      }
    }
  };

  for (const node of nodes) {
    if (!node?.type) continue;

    if (node.type === 'heading') {
      flushHeadingSection();
      const text = extractNodeText(node).trim();
      if (text) currentHeading = text;
      continue;
    }

    if (node.type === 'blockquote' || node.type === 'calloutBlock') {
      const quote = extractNodeText(node).replace(/\s+/g, ' ').trim();
      if (quote) {
        pushCard(
          currentHeading
            ? `Key Takeaway — ${currentHeading}`
            : `Key Principle (${docTitle || 'Notes'})`,
          quote,
        );
      }
      continue;
    }

    if (node.type === 'bulletList' || node.type === 'orderedList' || node.type === 'taskList') {
      const items = Array.isArray(node.content) ? node.content : [];
      for (const item of items) {
        const txt = extractNodeText(item).replace(/\s+/g, ' ').trim();
        if (!txt) continue;
        sectionLines.push(`• ${txt}`);
        inspectTermOrQaLine(txt);
      }
      continue;
    }

    if (node.type === 'paragraph') {
      const txt = extractNodeText(node).replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      sectionLines.push(txt);
      inspectTermOrQaLine(txt);
    }
  }

  flushHeadingSection();

  if (cards.length === 0 && noteData.plainText.trim()) {
    pushCard(
      `Summarize ${docTitle || 'this document'}`,
      noteData.plainText.trim().slice(0, 420),
    );
  }

  return cards;
}

/**
 * Generates study flashcards offline from a Slides Deck (first text box as prompt, remaining text/speaker notes as answer).
 */
export function generateFlashcardsFromSlides(
  notebookId: string,
  pages: Page[],
): CreateFlashcardInput[] {
  const cards: CreateFlashcardInput[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const slide = page?.slideData;
    if (!slide) continue;
    const textEls = slide.elements
      .filter((el) => el.kind === 'text' && el.text.trim().length > 0)
      .sort((a, b) => a.y - b.y);
    if (textEls.length === 0 && !slide.speakerNotes.trim()) continue;

    const front =
      textEls[0]?.kind === 'text'
        ? textEls[0].text.replace(/\s+/g, ' ').trim()
        : `Slide ${i + 1} Key Points`;
    const bodyParts = textEls
      .slice(1)
      .map((el) => (el.kind === 'text' ? el.text.trim() : ''))
      .filter(Boolean);
    if (slide.speakerNotes.trim()) {
      bodyParts.push(`Notes: ${slide.speakerNotes.trim()}`);
    }
    const back = bodyParts.join('\n\n').trim();
    if (front && back) {
      cards.push({
        notebookId,
        pageId: page.id,
        kind: 'basic',
        front,
        back,
      });
    }
  }
  return cards;
}
