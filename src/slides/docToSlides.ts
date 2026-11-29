import type {
  NoteDocumentData,
  PaperConfig,
  SlideData,
  SlideElement,
  SlideSizePresetId,
} from '../types/notes';
import { createId } from '../utils/id';
import { createSlideImageElement, createSlideLayout } from './slideLayouts';
import { DEFAULT_SLIDE_SIZE_PRESET, resolveSlidePaperConfig } from './slidePresets';

interface JsonNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
}

const MAX_LINES_PER_SLIDE = 6;

function extractPlainText(node: JsonNode | undefined): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  return node.content.map((child) => extractPlainText(child)).join('');
}

function collectImagesFromNode(node: JsonNode | undefined, out: string[]): void {
  if (!node) return;
  if (node.type === 'image' && typeof node.attrs?.src === 'string' && node.attrs.src) {
    out.push(node.attrs.src);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectImagesFromNode(child, out);
    }
  }
}

function makeBulletsSlide(
  heading: string,
  lines: string[],
  imageSrc: string | null,
  width: number,
  height: number,
): SlideData {
  const layout = createSlideLayout('bullets', width, height);
  const textEls = layout.elements.filter((el) => el.kind === 'text');
  const titleEl = textEls[0];
  const bodyEl = textEls[1];

  if (titleEl && titleEl.kind === 'text') {
    titleEl.text = heading;
  }
  if (bodyEl && bodyEl.kind === 'text') {
    bodyEl.text = lines.join('\n');
    if (imageSrc) {
      bodyEl.width = Math.round(width * 0.46);
    }
  }

  const elements: SlideElement[] = [...layout.elements];
  if (imageSrc) {
    const imgEl = createSlideImageElement(
      { dataUrl: imageSrc, naturalWidth: 960, naturalHeight: 720 },
      width,
      height,
      elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1,
    );
    imgEl.x = Math.round(width * 0.56);
    imgEl.y = Math.round(height * 0.27);
    imgEl.width = Math.round(width * 0.36);
    imgEl.height = Math.round(height * 0.56);
    imgEl.objectFit = 'contain';
    elements.push(imgEl);
  }

  return {
    background: layout.background,
    elements,
    speakerNotes: lines.join('\n'),
    transition: 'fade',
    inkStrokes: [],
  };
}

function makeQuoteSlide(
  quoteText: string,
  attribution: string,
  width: number,
  height: number,
): SlideData {
  const layout = createSlideLayout('stat-quote', width, height);
  const textEls = layout.elements.filter((el) => el.kind === 'text');
  if (textEls[0] && textEls[0].kind === 'text') {
    textEls[0].text = `“${quoteText.replace(/^["“]+|["”]+$/g, '')}”`;
  }
  if (textEls[1] && textEls[1].kind === 'text') {
    textEls[1].text = attribution ? `— ${attribution.toUpperCase()}` : '— KEY TAKEAWAY';
  }
  return {
    background: layout.background,
    elements: layout.elements,
    speakerNotes: quoteText,
    transition: 'fade',
    inkStrokes: [],
  };
}

function makeImageSlide(
  heading: string,
  imageSrc: string,
  width: number,
  height: number,
): SlideData {
  const layout = createSlideLayout('blank', width, height);
  const titleEl: SlideElement = {
    id: createId(),
    kind: 'text',
    x: Math.round(width * 0.08),
    y: Math.round(height * 0.08),
    width: Math.round(width * 0.84),
    height: Math.round(height * 0.12),
    rotation: 0,
    opacity: 1,
    zIndex: 1,
    text: heading,
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    fontSize: Math.max(30, Math.round(height * 0.048)),
    bold: true,
    italic: false,
    color: '#072D59',
    align: 'left',
    lineHeight: 1.2,
    padding: 8,
  };
  const imgEl = createSlideImageElement(
    { dataUrl: imageSrc, naturalWidth: 1200, naturalHeight: 800 },
    width,
    height,
    2,
  );
  imgEl.x = Math.round(width * 0.14);
  imgEl.y = Math.round(height * 0.24);
  imgEl.width = Math.round(width * 0.72);
  imgEl.height = Math.round(height * 0.66);
  imgEl.objectFit = 'contain';
  return {
    background: layout.background,
    elements: [titleEl, imgEl],
    speakerNotes: '',
    transition: 'fade',
    inkStrokes: [],
  };
}

/**
 * Converts a Notes Mode TipTap document cleanly into a multi-slide Canva-style presentation deck offline.
 * Headings start structured sections, long bullet lists chunk across continuation slides, blockquotes/callouts
 * become focal Quote slides, and embedded document images become SlideImageElements.
 */
export function convertNoteDocToSlides(
  title: string,
  noteData: NoteDocumentData,
  slideSizePreset: SlideSizePresetId = DEFAULT_SLIDE_SIZE_PRESET,
): { paper: PaperConfig; slides: SlideData[] } {
  const paper = resolveSlidePaperConfig(slideSizePreset);
  const { width, height } = paper;
  const resolvedTitle = title.trim() || 'Untitled Presentation';

  const root = (noteData.contentJson ?? { type: 'doc', content: [] }) as JsonNode;
  const nodes = Array.isArray(root.content) ? root.content : [];

  const slides: SlideData[] = [];
  let leadSubtitle = '';
  let sawAnyHeading = false;
  let currentHeading = '';
  let pendingLines: string[] = [];
  let pendingImages: string[] = [];

  const flushSection = () => {
    if (!currentHeading && pendingLines.length === 0 && pendingImages.length === 0) return;
    const sectionTitle = currentHeading || 'Key Notes';

    if (pendingLines.length === 0 && pendingImages.length > 0) {
      pendingImages.forEach((src, i) => {
        slides.push(
          makeImageSlide(i === 0 ? sectionTitle : `${sectionTitle} (Visual ${i + 1})`, src, width, height),
        );
      });
    } else if (pendingLines.length > 0) {
      const totalChunks = Math.ceil(pendingLines.length / MAX_LINES_PER_SLIDE);
      for (let i = 0; i < totalChunks; i += 1) {
        const chunk = pendingLines.slice(i * MAX_LINES_PER_SLIDE, (i + 1) * MAX_LINES_PER_SLIDE);
        const slideHeading = i === 0 ? sectionTitle : `${sectionTitle} (cont.)`;
        const attachImg = i === 0 ? pendingImages[0] ?? null : null;
        slides.push(makeBulletsSlide(slideHeading, chunk, attachImg, width, height));
      }
      for (let j = 1; j < pendingImages.length; j += 1) {
        slides.push(makeImageSlide(`${sectionTitle} (Visual ${j + 1})`, pendingImages[j], width, height));
      }
    } else if (currentHeading) {
      const secLayout = createSlideLayout('section', width, height);
      const tEl = secLayout.elements.find((el) => el.kind === 'text');
      if (tEl && tEl.kind === 'text') {
        tEl.text = sectionTitle;
      }
      slides.push({
        background: secLayout.background,
        elements: secLayout.elements,
        speakerNotes: '',
        transition: 'slide',
        inkStrokes: [],
      });
    }

    currentHeading = '';
    pendingLines = [];
    pendingImages = [];
  };

  for (const node of nodes) {
    if (!node || !node.type) continue;
    collectImagesFromNode(node, pendingImages);

    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      const text = extractPlainText(node).trim();
      if (!text) continue;
      if (level <= 2) {
        flushSection();
        sawAnyHeading = true;
        currentHeading = text;
      } else {
        pendingLines.push(`▸ ${text}`);
      }
      continue;
    }

    if (node.type === 'blockquote' || node.type === 'calloutBlock') {
      const quoteText = extractPlainText(node).replace(/\s+/g, ' ').trim();
      if (quoteText) {
        flushSection();
        slides.push(makeQuoteSlide(quoteText, currentHeading || resolvedTitle, width, height));
      }
      continue;
    }

    if (node.type === 'bulletList' || node.type === 'orderedList' || node.type === 'taskList') {
      const items = Array.isArray(node.content) ? node.content : [];
      items.forEach((item, idx) => {
        const line = extractPlainText(item).replace(/\s+/g, ' ').trim();
        if (!line) return;
        if (node.type === 'orderedList') {
          pendingLines.push(`${idx + 1}. ${line}`);
        } else if (node.type === 'taskList') {
          const checked = Boolean(item.attrs?.checked);
          pendingLines.push(`${checked ? '[✓]' : '[ ]'} ${line}`);
        } else {
          pendingLines.push(`• ${line}`);
        }
      });
      continue;
    }

    if (node.type === 'paragraph' || node.type === 'codeBlock') {
      const text = extractPlainText(node).trim();
      if (!text) continue;
      if (!sawAnyHeading && !leadSubtitle && !currentHeading && text.length <= 140) {
        leadSubtitle = text;
      } else {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        lines.forEach((line) => pendingLines.push(`• ${line}`));
      }
    }
  }

  flushSection();

  // Prepend Cover Title Hero slide
  const coverLayout = createSlideLayout('title', width, height);
  const coverTexts = coverLayout.elements.filter((el) => el.kind === 'text');
  if (coverTexts[0] && coverTexts[0].kind === 'text') {
    coverTexts[0].text = resolvedTitle;
  }
  if (coverTexts[1] && coverTexts[1].kind === 'text') {
    coverTexts[1].text = leadSubtitle || 'Generated from Folio Notes Document';
  }
  const coverSlide: SlideData = {
    background: coverLayout.background,
    elements: coverLayout.elements,
    speakerNotes: leadSubtitle,
    transition: 'fade',
    inkStrokes: [],
  };

  return {
    paper,
    slides: [coverSlide, ...slides],
  };
}
