import { db } from '../db/database';
import type { CustomFontRecord, UploadedInterfaceFontMeta } from '../types/notes';

export const DEFAULT_INTERFACE_FONT_ID = 'folio-default';

export const COMMON_SYSTEM_FONT_NAMES: readonly string[] = [
  'Arial',
  'Calibri',
  'Cambria',
  'Comic Sans MS',
  'Consolas',
  'Courier New',
  'Georgia',
  'Helvetica',
  'Impact',
  'Lucida Console',
  'Palatino Linotype',
  'Segoe UI',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
];

export const DEFAULT_FONT_SANS_STACK =
  '"Switzer", -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, system-ui, sans-serif';
export const DEFAULT_FONT_DISPLAY_STACK =
  '"Zodiak", Georgia, Cambria, "Times New Roman", serif';
export const DEFAULT_FONT_MONO_STACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

const FALLBACK_SANS_TAIL =
  '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, system-ui, sans-serif';
const FALLBACK_SERIF_TAIL = 'Georgia, Cambria, "Times New Roman", serif';
const FALLBACK_MONO_TAIL =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export type InterfaceFontCategory = 'sans' | 'serif' | 'accessible' | 'mono';

export interface InterfaceFontPreset {
  id: string;
  name: string;
  category: InterfaceFontCategory;
  subtitle: string;
  sansStack: string;
  displayStack: string;
  monoStack?: string;
  previewStack: string;
  googleFamilySpec?: string;
  fontshareSlug?: string;
}

export const INTERFACE_FONT_PRESETS: InterfaceFontPreset[] = [
  {
    id: 'folio-default',
    name: 'Folio Default',
    category: 'sans',
    subtitle: 'Switzer + Zodiak editorial',
    sansStack: DEFAULT_FONT_SANS_STACK,
    displayStack: DEFAULT_FONT_DISPLAY_STACK,
    monoStack: DEFAULT_FONT_MONO_STACK,
    previewStack: DEFAULT_FONT_SANS_STACK,
  },
  {
    id: 'inter',
    name: 'Inter',
    category: 'sans',
    subtitle: 'Crisp studio neutral',
    sansStack: `"Inter", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Inter", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Inter", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Inter:wght@400;500;600;700',
  },
  {
    id: 'satoshi',
    name: 'Satoshi',
    category: 'sans',
    subtitle: 'Modern Swiss geometric',
    sansStack: `"Satoshi", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Satoshi", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Satoshi", ${FALLBACK_SANS_TAIL}`,
    fontshareSlug: 'satoshi@400,500,600,700',
  },
  {
    id: 'general-sans',
    name: 'General Sans',
    category: 'sans',
    subtitle: 'Architectural minimalist',
    sansStack: `"General Sans", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"General Sans", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"General Sans", ${FALLBACK_SANS_TAIL}`,
    fontshareSlug: 'general-sans@400,500,600,700',
  },
  {
    id: 'plus-jakarta-sans',
    name: 'Plus Jakarta Sans',
    category: 'sans',
    subtitle: 'Warm geometric modern',
    sansStack: `"Plus Jakarta Sans", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Plus Jakarta Sans", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Plus Jakarta Sans", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Plus+Jakarta+Sans:wght@400;500;600;700',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    category: 'sans',
    subtitle: 'Low contrast clean UI',
    sansStack: `"DM Sans", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"DM Sans", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"DM Sans", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'DM+Sans:wght@400;500;600;700',
  },
  {
    id: 'manrope',
    name: 'Manrope',
    category: 'sans',
    subtitle: 'Refined modern grotesque',
    sansStack: `"Manrope", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Manrope", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Manrope", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Manrope:wght@400;500;600;700',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    category: 'sans',
    subtitle: 'Sleek rounded geometric',
    sansStack: `"Outfit", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Outfit", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Outfit", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Outfit:wght@400;500;600;700',
  },
  {
    id: 'bricolage-grotesque',
    name: 'Bricolage Grotesque',
    category: 'sans',
    subtitle: 'Expressive editorial sans',
    sansStack: `"Bricolage Grotesque", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Bricolage Grotesque", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Bricolage Grotesque", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Bricolage+Grotesque:wght@400;500;600;700',
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    category: 'sans',
    subtitle: 'Sharp technical grotesque',
    sansStack: `"Space Grotesk", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Space Grotesk", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Space Grotesk", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Space+Grotesk:wght@400;500;600;700',
  },
  {
    id: 'nunito',
    name: 'Nunito',
    category: 'sans',
    subtitle: 'Soft friendly rounded',
    sansStack: `"Nunito", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Nunito", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Nunito", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Nunito:wght@400;500;600;700',
  },
  {
    id: 'system-ui',
    name: 'System UI',
    category: 'sans',
    subtitle: 'Native desktop look',
    sansStack: `system-ui, ${FALLBACK_SANS_TAIL}`,
    displayStack: `system-ui, ${FALLBACK_SANS_TAIL}`,
    previewStack: `system-ui, ${FALLBACK_SANS_TAIL}`,
  },
  {
    id: 'newsreader',
    name: 'Newsreader',
    category: 'serif',
    subtitle: 'Refined literary serif',
    sansStack: `"Newsreader", ${FALLBACK_SERIF_TAIL}`,
    displayStack: `"Newsreader", ${FALLBACK_SERIF_TAIL}`,
    previewStack: `"Newsreader", ${FALLBACK_SERIF_TAIL}`,
    googleFamilySpec: 'Newsreader:wght@400;500;600;700',
  },
  {
    id: 'lora',
    name: 'Lora',
    category: 'serif',
    subtitle: 'Soft brushed journal',
    sansStack: `"Lora", ${FALLBACK_SERIF_TAIL}`,
    displayStack: `"Lora", ${FALLBACK_SERIF_TAIL}`,
    previewStack: `"Lora", ${FALLBACK_SERIF_TAIL}`,
    googleFamilySpec: 'Lora:wght@400;500;600;700',
  },
  {
    id: 'fraunces',
    name: 'Fraunces',
    category: 'serif',
    subtitle: 'Warm expressive serif',
    sansStack: `"Fraunces", ${FALLBACK_SERIF_TAIL}`,
    displayStack: `"Fraunces", ${FALLBACK_SERIF_TAIL}`,
    previewStack: `"Fraunces", ${FALLBACK_SERIF_TAIL}`,
    googleFamilySpec: 'Fraunces:wght@400;500;600;700',
  },
  {
    id: 'source-serif-4',
    name: 'Source Serif 4',
    category: 'serif',
    subtitle: 'Clean academic reading',
    sansStack: `"Source Serif 4", ${FALLBACK_SERIF_TAIL}`,
    displayStack: `"Source Serif 4", ${FALLBACK_SERIF_TAIL}`,
    previewStack: `"Source Serif 4", ${FALLBACK_SERIF_TAIL}`,
    googleFamilySpec: 'Source+Serif+4:wght@400;500;600;700',
  },
  {
    id: 'atkinson-hyperlegible',
    name: 'Atkinson Hyperlegible',
    category: 'accessible',
    subtitle: 'High clarity distinct glyphs',
    sansStack: `"Atkinson Hyperlegible", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Atkinson Hyperlegible", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Atkinson Hyperlegible", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Atkinson+Hyperlegible:wght@400;700',
  },
  {
    id: 'lexend',
    name: 'Lexend',
    category: 'accessible',
    subtitle: 'Calm wide reading rhythm',
    sansStack: `"Lexend", ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Lexend", ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Lexend", ${FALLBACK_SANS_TAIL}`,
    googleFamilySpec: 'Lexend:wght@400;500;600;700',
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    category: 'mono',
    subtitle: 'Studio developer monospace',
    sansStack: `"JetBrains Mono", ${FALLBACK_MONO_TAIL}`,
    displayStack: `"JetBrains Mono", ${FALLBACK_MONO_TAIL}`,
    monoStack: `"JetBrains Mono", ${FALLBACK_MONO_TAIL}`,
    previewStack: `"JetBrains Mono", ${FALLBACK_MONO_TAIL}`,
  },
  {
    id: 'ibm-plex-mono',
    name: 'IBM Plex Mono',
    category: 'mono',
    subtitle: 'Precision technical mono',
    sansStack: `"IBM Plex Mono", ${FALLBACK_MONO_TAIL}`,
    displayStack: `"IBM Plex Mono", ${FALLBACK_MONO_TAIL}`,
    monoStack: `"IBM Plex Mono", ${FALLBACK_MONO_TAIL}`,
    previewStack: `"IBM Plex Mono", ${FALLBACK_MONO_TAIL}`,
    googleFamilySpec: 'IBM+Plex+Mono:wght@400;500;600;700',
  },
  {
    id: 'kalam',
    name: 'Kalam',
    category: 'mono',
    subtitle: 'Neat notebook handwriting',
    sansStack: `"Kalam", cursive, ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Kalam", cursive, ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Kalam", cursive, ${FALLBACK_SANS_TAIL}`,
  },
  {
    id: 'caveat',
    name: 'Caveat',
    category: 'mono',
    subtitle: 'Casual pen script',
    sansStack: `"Caveat", cursive, ${FALLBACK_SANS_TAIL}`,
    displayStack: `"Caveat", cursive, ${FALLBACK_SANS_TAIL}`,
    previewStack: `"Caveat", cursive, ${FALLBACK_SANS_TAIL}`,
  },
];

export const INTERFACE_FONT_PRESET_MAP = new Map<string, InterfaceFontPreset>(
  INTERFACE_FONT_PRESETS.map((p) => [p.id, p]),
);

const MAX_FONT_FILE_BYTES = 8 * 1024 * 1024;
const FONT_EXT_REGEX = /\.(?:ttf|otf|woff|woff2)$/i;

const loadedGoogleCustomFonts = new Map<string, 'google'>();
const failedGoogleCustomFonts = new Set<string>();
const registeredUploadedFaces = new Map<string, string>();
let curatedPreviewInjected = false;

export type FontAreaId = 'global' | 'shelf' | 'canvas' | 'notes' | 'slides';
export type ScopedFontAreaId = Exclude<FontAreaId, 'global'>;
export type FontRoleId = 'all' | 'sans' | 'display' | 'mono';
export type SpecificFontRoleId = Exclude<FontRoleId, 'all'>;

export interface FontRoleChoice {
  fontId: string;
  customFont: string;
}

export interface AreaFontConfig {
  fontId: string;
  customFont: string;
  sans?: FontRoleChoice;
  display?: FontRoleChoice;
  mono?: FontRoleChoice;
}

export type WorkspaceAreaFontsMap = Record<FontAreaId, AreaFontConfig>;

export const FONT_AREA_ORDER: FontAreaId[] = ['global', 'slides', 'shelf', 'canvas', 'notes'];
export const SCOPED_FONT_AREAS: ScopedFontAreaId[] = ['slides', 'shelf', 'canvas', 'notes'];
export const SPECIFIC_FONT_ROLES: SpecificFontRoleId[] = ['sans', 'display', 'mono'];

export const FONT_AREA_META: Record<
  FontAreaId,
  {
    id: FontAreaId;
    label: string;
    shortLabel: string;
    description: string;
    previewHeading: string;
    previewBody: string;
    previewMono: string;
  }
> = {
  global: {
    id: 'global',
    label: 'Whole App (Default)',
    shortLabel: 'Whole App',
    description: 'Default typography across every workspace unless an area overrides it.',
    previewHeading: 'Your Notes, Ready.',
    previewBody: 'Clean workspace menus, buttons, and labels.',
    previewMono: '100% · Ctrl+K',
  },
  slides: {
    id: 'slides',
    label: 'Presentation Area (Slides)',
    shortLabel: 'Presentations',
    description: 'Slides studio chrome, left rail, filmstrip & present mode.',
    previewHeading: 'Quarterly Pitch Deck',
    previewBody: 'Slides rail, templates, filmstrip & speaker notes.',
    previewMono: '16:9 · 1920×1080',
  },
  shelf: {
    id: 'shelf',
    label: 'Home Shelf',
    shortLabel: 'Home Shelf',
    description: 'Library shelf hero banner, folder list, and notebook cards.',
    previewHeading: 'Your Library Shelf',
    previewBody: 'Sidebar folders, filters, and notebook cards.',
    previewMono: '12 items · 48 pages',
  },
  canvas: {
    id: 'canvas',
    label: 'Drawing & Whiteboard',
    shortLabel: 'Canvas & Board',
    description: 'Notebook header, floating pen dock, and pages drawer.',
    previewHeading: 'Studio Canvas',
    previewBody: 'Top bar, floating tool dock & pages drawer.',
    previewMono: 'Zoom 135% · 0.6mm',
  },
  notes: {
    id: 'notes',
    label: 'Notes Docs',
    shortLabel: 'Notes Docs',
    description: 'Rich text document header, formatting toolbar, and outline.',
    previewHeading: 'Research Document',
    previewBody: 'Rich text toolbar, outline & page controls.',
    previewMono: '1,240 words · H2',
  },
};

export const FONT_ROLE_META: Array<{
  id: FontRoleId;
  label: string;
  subtitle: string;
}> = [
  { id: 'all', label: 'All Text', subtitle: 'Set UI, headings & labels together' },
  { id: 'sans', label: 'UI & Body', subtitle: 'Menus, buttons, labels & controls' },
  { id: 'display', label: 'Headings', subtitle: 'Display titles & section banners' },
  { id: 'mono', label: 'Numbers & Mono', subtitle: 'Dimensions, counts, shortcuts & code' },
];

export function createDefaultAreaFonts(
  globalFontId = DEFAULT_INTERFACE_FONT_ID,
  globalCustomFont = '',
): WorkspaceAreaFontsMap {
  const cleanGlobalCustom = sanitizeCustomFontName(globalCustomFont);
  let normalizedGlobalId = isValidInterfaceFontId(globalFontId)
    ? globalFontId
    : DEFAULT_INTERFACE_FONT_ID;
  if (normalizedGlobalId === 'custom' && !cleanGlobalCustom) {
    normalizedGlobalId = DEFAULT_INTERFACE_FONT_ID;
  }
  return {
    global: {
      fontId: normalizedGlobalId,
      customFont: cleanGlobalCustom,
    },
    slides: { fontId: '', customFont: '' },
    shelf: { fontId: '', customFont: '' },
    canvas: { fontId: '', customFont: '' },
    notes: { fontId: '', customFont: '' },
  };
}

function sanitizeRoleChoice(raw: unknown): FontRoleChoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<FontRoleChoice>;
  const cleanCustom = sanitizeCustomFontName(obj.customFont ?? '');
  const rawId = typeof obj.fontId === 'string' ? obj.fontId.trim() : '';
  if (!rawId || !isValidInterfaceFontId(rawId)) return undefined;
  if (rawId === 'custom' && !cleanCustom) return undefined;
  return {
    fontId: rawId,
    customFont: rawId === 'custom' || rawId.startsWith('uploaded:') ? cleanCustom : '',
  };
}

export function sanitizeAreaFontsMap(
  raw: unknown,
  fallbackGlobalId = DEFAULT_INTERFACE_FONT_ID,
  fallbackGlobalCustom = '',
): WorkspaceAreaFontsMap {
  const base = createDefaultAreaFonts(fallbackGlobalId, fallbackGlobalCustom);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Partial<Record<FontAreaId, unknown>>;
  for (const areaId of FONT_AREA_ORDER) {
    const entry = obj[areaId];
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<AreaFontConfig>;
    const cleanCustom = sanitizeCustomFontName(item.customFont ?? '');
    const rawId = typeof item.fontId === 'string' ? item.fontId.trim() : '';
    let fontId = areaId === 'global' ? base.global.fontId : '';
    let customFont = areaId === 'global' ? base.global.customFont : '';

    if (rawId === '' && areaId !== 'global') {
      fontId = '';
      customFont = '';
    } else if (rawId && isValidInterfaceFontId(rawId)) {
      if (rawId === 'custom' && !cleanCustom) {
        fontId = areaId === 'global' ? DEFAULT_INTERFACE_FONT_ID : '';
        customFont = '';
      } else {
        fontId = rawId;
        customFont = cleanCustom;
      }
    }

    const sans = sanitizeRoleChoice(item.sans);
    const display = sanitizeRoleChoice(item.display);
    const mono = sanitizeRoleChoice(item.mono);

    base[areaId] = {
      fontId,
      customFont,
      ...(sans ? { sans } : {}),
      ...(display ? { display } : {}),
      ...(mono ? { mono } : {}),
    };
  }
  return base;
}

export function hasAreaFontOverride(
  areaId: FontAreaId,
  areaFonts: WorkspaceAreaFontsMap,
): boolean {
  const cfg = areaFonts[areaId];
  if (!cfg) return false;
  const hasRoles = Boolean(cfg.sans || cfg.display || cfg.mono);
  if (areaId === 'global') {
    return (
      (cfg.fontId !== '' && cfg.fontId !== DEFAULT_INTERFACE_FONT_ID) ||
      hasRoles
    );
  }
  return cfg.fontId !== '' || hasRoles;
}

export function getEffectiveRoleChoice(
  areaId: FontAreaId,
  role: FontRoleId,
  areaFonts: WorkspaceAreaFontsMap,
): { fontId: string; customFont: string; inherited: boolean } {
  const areaCfg = areaFonts[areaId];
  const globalCfg = areaFonts.global;

  if (role === 'all') {
    if (areaId === 'global') {
      return {
        fontId: globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
        customFont: globalCfg.customFont,
        inherited: false,
      };
    }
    if (areaCfg.fontId) {
      return {
        fontId: areaCfg.fontId,
        customFont: areaCfg.customFont,
        inherited: false,
      };
    }
    return {
      fontId: globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
      customFont: globalCfg.customFont,
      inherited: true,
    };
  }

  const areaRole = areaCfg[role];
  if (areaRole) {
    return { fontId: areaRole.fontId, customFont: areaRole.customFont, inherited: false };
  }
  if (areaId !== 'global' && areaCfg.fontId) {
    return { fontId: areaCfg.fontId, customFont: areaCfg.customFont, inherited: true };
  }
  const globalRole = globalCfg[role];
  if (globalRole) {
    return { fontId: globalRole.fontId, customFont: globalRole.customFont, inherited: true };
  }
  return {
    fontId: globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
    customFont: globalCfg.customFont,
    inherited: true,
  };
}

export function getAreaFontSummaryLabel(
  areaId: FontAreaId,
  areaFonts: WorkspaceAreaFontsMap,
  uploadedFonts: UploadedInterfaceFontMeta[],
): string {
  const cfg = areaFonts[areaId];
  const roleCount = SPECIFIC_FONT_ROLES.filter((r) => Boolean(cfg[r])).length;

  if (areaId !== 'global' && !cfg.fontId) {
    if (roleCount === 0) return 'Inherits Whole App';
    if (roleCount === 1) {
      const role = SPECIFIC_FONT_ROLES.find((r) => Boolean(cfg[r]))!;
      const c = cfg[role]!;
      return `${getActiveInterfaceFontLabel(c.fontId, c.customFont, uploadedFonts)} (${
        FONT_ROLE_META.find((m) => m.id === role)?.label
      })`;
    }
    return `Whole App + ${roleCount} roles`;
  }

  const baseLabel = getActiveInterfaceFontLabel(
    cfg.fontId || DEFAULT_INTERFACE_FONT_ID,
    cfg.customFont,
    uploadedFonts,
  );
  return roleCount > 0 ? `${baseLabel} + ${roleCount} role${roleCount > 1 ? 's' : ''}` : baseLabel;
}

export function resolveSingleChoiceStacks(
  fontId: string,
  customFont = '',
  uploadedFonts: UploadedInterfaceFontMeta[] = [],
): {
  sans: string;
  display: string;
  mono: string;
  label: string;
  isDefault: boolean;
} {
  if (fontId.startsWith('uploaded:')) {
    const uploadedId = fontId.slice('uploaded:'.length);
    const safeId = uploadedId.replace(/[^a-zA-Z0-9_-]/g, '') || 'custom';
    const cssFamily = `FolioUploaded_${safeId}`;
    const match = uploadedFonts.find((f) => f.id === uploadedId);
    const label = sanitizeCustomFontName(match?.name || customFont) || 'Imported Font';
    const stack = `"${cssFamily}", "${label}", ${FALLBACK_SANS_TAIL}`;
    return {
      sans: stack,
      display: stack,
      mono: DEFAULT_FONT_MONO_STACK,
      label,
      isDefault: false,
    };
  }

  if (fontId === 'custom') {
    const cleanName = sanitizeCustomFontName(customFont);
    if (cleanName) {
      const stack = `"${cleanName}", ${FALLBACK_SANS_TAIL}`;
      return {
        sans: stack,
        display: stack,
        mono: DEFAULT_FONT_MONO_STACK,
        label: cleanName,
        isDefault: false,
      };
    }
  }

  const preset = INTERFACE_FONT_PRESET_MAP.get(fontId);
  if (preset && preset.id !== DEFAULT_INTERFACE_FONT_ID) {
    return {
      sans: preset.sansStack,
      display: preset.displayStack,
      mono: preset.monoStack ?? DEFAULT_FONT_MONO_STACK,
      label: preset.name,
      isDefault: false,
    };
  }

  return {
    sans: DEFAULT_FONT_SANS_STACK,
    display: DEFAULT_FONT_DISPLAY_STACK,
    mono: DEFAULT_FONT_MONO_STACK,
    label: 'Folio Default',
    isDefault: true,
  };
}

export function resolveEffectiveAreaStacks(
  areaId: FontAreaId,
  areaFonts: WorkspaceAreaFontsMap,
  uploadedFonts: UploadedInterfaceFontMeta[] = [],
): {
  sans: string;
  display: string;
  mono: string;
  inherited: boolean;
} {
  const globalCfg = areaFonts.global;
  const globalBase = resolveSingleChoiceStacks(
    globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
    globalCfg.customFont,
    uploadedFonts,
  );
  const globalSans = globalCfg.sans
    ? resolveSingleChoiceStacks(globalCfg.sans.fontId, globalCfg.sans.customFont, uploadedFonts).sans
    : globalBase.sans;
  const globalDisplay = globalCfg.display
    ? resolveSingleChoiceStacks(
        globalCfg.display.fontId,
        globalCfg.display.customFont,
        uploadedFonts,
      ).display
    : globalBase.display;
  const globalMono = globalCfg.mono
    ? resolveSingleChoiceStacks(globalCfg.mono.fontId, globalCfg.mono.customFont, uploadedFonts)
        .sans
    : globalBase.mono;

  if (areaId === 'global') {
    return {
      sans: globalSans,
      display: globalDisplay,
      mono: globalMono,
      inherited: false,
    };
  }

  const areaCfg = areaFonts[areaId];
  const areaBase = areaCfg.fontId
    ? resolveSingleChoiceStacks(areaCfg.fontId, areaCfg.customFont, uploadedFonts)
    : null;

  const sans = areaCfg.sans
    ? resolveSingleChoiceStacks(areaCfg.sans.fontId, areaCfg.sans.customFont, uploadedFonts).sans
    : areaBase
      ? areaBase.sans
      : globalSans;
  const display = areaCfg.display
    ? resolveSingleChoiceStacks(areaCfg.display.fontId, areaCfg.display.customFont, uploadedFonts)
        .display
    : areaBase
      ? areaBase.display
      : globalDisplay;
  const mono = areaCfg.mono
    ? resolveSingleChoiceStacks(areaCfg.mono.fontId, areaCfg.mono.customFont, uploadedFonts).sans
    : areaBase
      ? areaBase.mono
      : globalMono;

  return {
    sans,
    display,
    mono,
    inherited: !hasAreaFontOverride(areaId, areaFonts),
  };
}

export function sanitizeCustomFontName(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/["'`{};\\<>()\r\n\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function isValidInterfaceFontId(id: string): boolean {
  if (typeof id !== 'string') return false;
  if (id === 'custom') return true;
  if (INTERFACE_FONT_PRESET_MAP.has(id)) return true;
  return /^uploaded:[a-zA-Z0-9_-]{1,64}$/.test(id);
}

export function isSupportedFontFile(
  file: Pick<File, 'name' | 'size'>,
): { ok: boolean; error?: string } {
  if (!FONT_EXT_REGEX.test(file.name)) {
    return {
      ok: false,
      error: 'Unsupported font format. Please choose a .ttf, .otf, .woff, or .woff2 file.',
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Selected font file is empty.' };
  }
  if (file.size > MAX_FONT_FILE_BYTES) {
    return { ok: false, error: 'Font file exceeds the 8 MB limit.' };
  }
  return { ok: true };
}

export function deriveFontDisplayNameFromFile(fileName: string): string {
  const base = fileName.replace(FONT_EXT_REGEX, '');
  const spaced = base
    .replace(/[_-]+/g, ' ')
    .replace(/\b(?:Regular|VariableFont|opsz|wght)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const clean = sanitizeCustomFontName(spaced);
  return clean || 'Imported Font';
}

function appendStylesheetOnce(key: string, href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.head.querySelector(`link[data-folio-font-sheet="${key}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.setAttribute('data-folio-font-sheet', key);
  document.head.appendChild(link);
}

/**
 * Loads batched Google Fonts & Fontshare preview stylesheets only when the user opens
 * Preferences -> Appearance so startup makes zero extra network requests by default.
 */
export function ensureCuratedPreviewFontsLoaded(): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (curatedPreviewInjected) return;
  curatedPreviewInjected = true;

  const googleSpecs = INTERFACE_FONT_PRESETS.map((p) => p.googleFamilySpec).filter(
    (spec): spec is string => Boolean(spec),
  );
  if (googleSpecs.length > 0) {
    const query = googleSpecs.map((s) => `family=${s}`).join('&');
    appendStylesheetOnce(
      'curated-google',
      `https://fonts.googleapis.com/css2?${query}&display=swap`,
    );
  }

  const fontshareSlugs = INTERFACE_FONT_PRESETS.map((p) => p.fontshareSlug).filter(
    (slug): slug is string => Boolean(slug),
  );
  if (fontshareSlugs.length > 0) {
    const query = fontshareSlugs.map((s) => `f[]=${s}`).join('&');
    appendStylesheetOnce(
      'curated-fontshare',
      `https://api.fontshare.com/v2/css?${query}&display=swap`,
    );
  }
}

export function ensurePresetStylesheetLoaded(preset: InterfaceFontPreset): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (curatedPreviewInjected) return;
  if (preset.googleFamilySpec) {
    appendStylesheetOnce(
      `preset-${preset.id}`,
      `https://fonts.googleapis.com/css2?family=${preset.googleFamilySpec}&display=swap`,
    );
  } else if (preset.fontshareSlug) {
    appendStylesheetOnce(
      `preset-${preset.id}`,
      `https://api.fontshare.com/v2/css?f[]=${preset.fontshareSlug}&display=swap`,
    );
  }
}

export async function ensureCustomGoogleFontLoaded(
  rawFamilyName: string,
): Promise<'google' | 'local'> {
  const familyName = sanitizeCustomFontName(rawFamilyName);
  if (!familyName) return 'local';

  const key = familyName.toLowerCase();
  if (loadedGoogleCustomFonts.has(key)) return 'google';
  if (failedGoogleCustomFonts.has(key)) return 'local';
  if (typeof fetch !== 'function' || typeof document === 'undefined' || !document.head) {
    return 'local';
  }

  const encodedPlus = encodeURIComponent(familyName).replace(/%20/g, '+');
  const urls = [
    `https://fonts.googleapis.com/css2?family=${encodedPlus}:wght@400;500;600;700&display=swap`,
    `https://fonts.googleapis.com/css2?family=${encodedPlus}&display=swap`,
  ];

  for (const url of urls) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const css = await resp.text();
      if (!css || !css.includes('@font-face')) continue;

      const existing = document.head.querySelector(`style[data-folio-custom-google-font="${key}"]`);
      if (!existing) {
        const styleEl = document.createElement('style');
        styleEl.setAttribute('data-folio-custom-google-font', key);
        styleEl.textContent = css;
        document.head.appendChild(styleEl);
      }
      loadedGoogleCustomFonts.set(key, 'google');
      return 'google';
    } catch {
      // Offline or blocked network: fall back cleanly to local OS/installed font without noisy logs
      failedGoogleCustomFonts.add(key);
      return 'local';
    }
  }

  failedGoogleCustomFonts.add(key);
  return 'local';
}

export async function registerUploadedFontFace(
  record: Pick<CustomFontRecord, 'id' | 'data'>,
): Promise<string> {
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'custom';
  const cssFamily = `FolioUploaded_${safeId}`;

  if (registeredUploadedFaces.has(cssFamily)) {
    return cssFamily;
  }

  if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
    try {
      const face = new FontFace(cssFamily, record.data.slice(0));
      const loaded = await face.load();
      document.fonts.add(loaded);
      registeredUploadedFaces.set(cssFamily, cssFamily);
    } catch {
      // Keep fallback stack safely if FontFace fails in synthetic environments
    }
  }

  return cssFamily;
}

export async function preloadUploadedFontFaces(): Promise<void> {
  try {
    const records = await db.customFonts.toArray();
    for (const rec of records) {
      await registerUploadedFontFace(rec);
    }
  } catch {
    // Ignore IndexedDB lookup errors in constrained environments
  }
}

function setRootFontVars(
  sans: string,
  display: string,
  mono: string,
  fontId: string,
  fontName: string,
): void {
  if (typeof document === 'undefined') return;
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--font-sans', sans);
  rootStyle.setProperty('--font-display', display);
  rootStyle.setProperty('--font-mono', mono);
  document.documentElement.dataset.interfaceFont = fontId;
  document.documentElement.dataset.interfaceFontName = fontName;
}

async function ensureChoiceFontLoaded(
  fontId: string,
  customFontName = '',
  opts?: { skipGoogleLookup?: boolean; uploadedRecord?: CustomFontRecord | null },
): Promise<{
  source: 'default' | 'preset' | 'google' | 'local' | 'uploaded';
  label: string;
  loadedName?: string;
}> {
  if (fontId.startsWith('uploaded:')) {
    const uploadedId = fontId.slice('uploaded:'.length);
    let record: CustomFontRecord | null | undefined = opts?.uploadedRecord;
    if (!record || record.id !== uploadedId) {
      record = undefined;
    }
    if (!record && uploadedId) {
      try {
        record = await db.customFonts.get(uploadedId);
      } catch {
        record = null;
      }
    }
    if (record) {
      await registerUploadedFontFace(record);
      return { source: 'uploaded', label: record.name, loadedName: record.name };
    }
  }

  if (fontId === 'custom') {
    const cleanName = sanitizeCustomFontName(customFontName);
    if (cleanName) {
      if (opts?.skipGoogleLookup) {
        return { source: 'local', label: cleanName };
      }
      const source = await ensureCustomGoogleFontLoaded(cleanName);
      return { source, label: cleanName };
    }
  }

  const preset = INTERFACE_FONT_PRESET_MAP.get(fontId);
  if (preset && preset.id !== DEFAULT_INTERFACE_FONT_ID) {
    ensurePresetStylesheetLoaded(preset);
    return { source: 'preset', label: preset.name };
  }

  return { source: 'default', label: 'Folio Default' };
}

export async function applyWorkspaceFontsToRuntime(
  areaFonts: WorkspaceAreaFontsMap,
  opts?: { skipGoogleLookup?: boolean; uploadedRecord?: CustomFontRecord | null },
): Promise<{
  source: 'default' | 'preset' | 'google' | 'local' | 'uploaded';
  label: string;
}> {
  const uploadedMeta: UploadedInterfaceFontMeta[] = [];
  const loadChoice = async (fontId: string, customFont: string) => {
    const res = await ensureChoiceFontLoaded(fontId, customFont, opts);
    if (fontId.startsWith('uploaded:') && res.loadedName) {
      uploadedMeta.push({
        id: fontId.slice('uploaded:'.length),
        name: res.loadedName,
        fileName: res.loadedName,
        createdAt: 0,
      });
    }
    return res;
  };

  const globalCfg = areaFonts.global;
  const primaryResult = await loadChoice(
    globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
    globalCfg.customFont,
  );
  for (const role of SPECIFIC_FONT_ROLES) {
    const rc = globalCfg[role];
    if (rc) {
      await loadChoice(rc.fontId, rc.customFont);
    }
  }

  const activeOverrides: ScopedFontAreaId[] = [];
  for (const areaId of SCOPED_FONT_AREAS) {
    if (!hasAreaFontOverride(areaId, areaFonts)) continue;
    activeOverrides.push(areaId);
    const cfg = areaFonts[areaId];
    if (cfg.fontId) {
      await loadChoice(cfg.fontId, cfg.customFont);
    }
    for (const role of SPECIFIC_FONT_ROLES) {
      const rc = cfg[role];
      if (rc) {
        await loadChoice(rc.fontId, rc.customFont);
      }
    }
  }

  const globalStacks = resolveEffectiveAreaStacks('global', areaFonts, uploadedMeta);
  const globalHasRoles = Boolean(globalCfg.sans || globalCfg.display || globalCfg.mono);

  if (typeof document !== 'undefined') {
    const rootStyle = document.documentElement.style;
    if (
      (globalCfg.fontId === '' || globalCfg.fontId === DEFAULT_INTERFACE_FONT_ID) &&
      !globalHasRoles
    ) {
      rootStyle.removeProperty('--font-sans');
      rootStyle.removeProperty('--font-display');
      rootStyle.removeProperty('--font-mono');
      document.documentElement.dataset.interfaceFont = DEFAULT_INTERFACE_FONT_ID;
      document.documentElement.dataset.interfaceFontName = 'Folio Default';
    } else {
      setRootFontVars(
        globalStacks.sans,
        globalStacks.display,
        globalStacks.mono,
        globalCfg.fontId || DEFAULT_INTERFACE_FONT_ID,
        primaryResult.label,
      );
    }

    if (activeOverrides.length > 0) {
      document.documentElement.dataset.areaFonts = activeOverrides.join(',');
    } else {
      delete document.documentElement.dataset.areaFonts;
    }

    if (document.head) {
      const styleSelector = 'style[data-folio-area-fonts="true"]';
      let styleEl = document.head.querySelector<HTMLStyleElement>(styleSelector);
      const cssBlocks: string[] = [
        `[data-folio-font-area="global"] {\n  --font-sans: ${globalStacks.sans};\n  --font-display: ${globalStacks.display};\n  --font-mono: ${globalStacks.mono};\n  font-family: var(--font-sans);\n}`,
      ];
      for (const areaId of activeOverrides) {
        const stacks = resolveEffectiveAreaStacks(areaId, areaFonts, uploadedMeta);
        cssBlocks.push(
          `[data-folio-font-area="${areaId}"] {\n  --font-sans: ${stacks.sans};\n  --font-display: ${stacks.display};\n  --font-mono: ${stacks.mono};\n  font-family: var(--font-sans);\n}`,
        );
      }
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.setAttribute('data-folio-area-fonts', 'true');
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = cssBlocks.join('\n');
    }
  }

  return { source: primaryResult.source, label: primaryResult.label };
}

export async function applyInterfaceFontToRuntime(
  fontId: string,
  customFontName = '',
  opts?: { skipGoogleLookup?: boolean; uploadedRecord?: CustomFontRecord | null },
): Promise<{
  source: 'default' | 'preset' | 'google' | 'local' | 'uploaded';
  label: string;
}> {
  if (fontId.startsWith('uploaded:')) {
    const uploadedId = fontId.slice('uploaded:'.length);
    let record: CustomFontRecord | null | undefined = opts?.uploadedRecord;
    if (!record && uploadedId) {
      try {
        record = await db.customFonts.get(uploadedId);
      } catch {
        record = null;
      }
    }
    if (record) {
      const cssFamily = await registerUploadedFontFace(record);
      const stack = `"${cssFamily}", "${sanitizeCustomFontName(record.name)}", ${FALLBACK_SANS_TAIL}`;
      setRootFontVars(stack, stack, DEFAULT_FONT_MONO_STACK, fontId, record.name);
      return { source: 'uploaded', label: record.name };
    }
  }

  if (fontId === 'custom') {
    const cleanName = sanitizeCustomFontName(customFontName);
    if (cleanName) {
      const stack = `"${cleanName}", ${FALLBACK_SANS_TAIL}`;
      setRootFontVars(stack, stack, DEFAULT_FONT_MONO_STACK, 'custom', cleanName);
      if (opts?.skipGoogleLookup) {
        return { source: 'local', label: cleanName };
      }
      const source = await ensureCustomGoogleFontLoaded(cleanName);
      return { source, label: cleanName };
    }
  }

  const preset = INTERFACE_FONT_PRESET_MAP.get(fontId);
  if (preset && preset.id !== DEFAULT_INTERFACE_FONT_ID) {
    ensurePresetStylesheetLoaded(preset);
    setRootFontVars(
      preset.sansStack,
      preset.displayStack,
      preset.monoStack ?? DEFAULT_FONT_MONO_STACK,
      preset.id,
      preset.name,
    );
    return { source: 'preset', label: preset.name };
  }

  // Default Folio styling (Switzer + Zodiak + JetBrains Mono)
  if (typeof document !== 'undefined') {
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--font-sans');
    rootStyle.removeProperty('--font-display');
    rootStyle.removeProperty('--font-mono');
    document.documentElement.dataset.interfaceFont = DEFAULT_INTERFACE_FONT_ID;
    document.documentElement.dataset.interfaceFontName = 'Folio Default';
  }
  return { source: 'default', label: 'Folio Default' };
}

export function getActiveInterfaceFontLabel(
  fontId: string,
  customFontName: string,
  uploadedFonts: UploadedInterfaceFontMeta[],
): string {
  if (fontId.startsWith('uploaded:')) {
    const uploadedId = fontId.slice('uploaded:'.length);
    const match = uploadedFonts.find((f) => f.id === uploadedId);
    if (match) return match.name;
    const clean = sanitizeCustomFontName(customFontName);
    return clean || 'Imported Font';
  }
  if (fontId === 'custom') {
    return sanitizeCustomFontName(customFontName) || 'Folio Default';
  }
  return INTERFACE_FONT_PRESET_MAP.get(fontId)?.name ?? 'Folio Default';
}
