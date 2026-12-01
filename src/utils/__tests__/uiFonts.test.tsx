// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseWindowsFontRegistryOutput } from '../../../electron/systemFontsCore';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { SettingsModal } from '../../components/modals/SettingsModal';
import { NotesFormattingToolbar } from '../../components/notes/NotesFormattingToolbar';
import { SlidesPropertyBar } from '../../components/slides/SlidesPropertyBar';
import type { Editor } from '@tiptap/react';
import {
  getWorkspacePreferences,
  sanitizeWorkspacePreferences,
  saveWorkspacePreferences,
} from '../settings';
import {
  applyInterfaceFontToRuntime,
  applyWorkspaceFontsToRuntime,
  createDefaultAreaFonts,
  DEFAULT_INTERFACE_FONT_ID,
  INTERFACE_FONT_PRESETS,
  sanitizeCustomFontName,
} from '../uiFonts';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('v1.4.17 Interface Font system, presets, Google/OS custom fonts & local font file import', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    window.localStorage.clear();
    delete window.folioDesktop;
    document.documentElement.style.removeProperty('--font-sans');
    document.documentElement.style.removeProperty('--font-display');
    document.documentElement.style.removeProperty('--font-mono');
    delete document.documentElement.dataset.interfaceFont;
    delete document.documentElement.dataset.interfaceFontName;
    delete document.documentElement.dataset.areaFonts;
    document.head
      .querySelectorAll(
        'link[data-folio-font-sheet], style[data-folio-custom-google-font], style[data-folio-area-fonts]',
      )
      .forEach((el) => el.remove());

    await db.customFonts.clear();
    useAppStore.setState({
      interfaceFontId: DEFAULT_INTERFACE_FONT_ID,
      interfaceCustomFont: '',
      areaFonts: createDefaultAreaFonts(),
      uploadedFonts: [],
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('parses Windows font registry output into clean, deduplicated family names', () => {
    const sample = `
HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts
    Arial (TrueType)    REG_SZ    arial.ttf
    Arial Bold (TrueType)    REG_SZ    arialbd.ttf
    Arial Bold Italic (TrueType)    REG_SZ    arialbi.ttf
    Arial Black (TrueType)    REG_SZ    ariblk.ttf
    Cambria & Cambria Math (TrueType)    REG_SZ    cambria.ttc
    Segoe UI Semibold (TrueType)    REG_SZ    seguisb.ttf
    Cascadia Code Regular (TrueType)    REG_SZ    CascadiaCode.ttf
    @Yu Gothic UI (TrueType)    REG_SZ    YuGothR.ttf
    Wingdings (TrueType)    REG_SZ    wingding.ttf
`;
    const parsed = parseWindowsFontRegistryOutput([sample]);
    expect(parsed).toContain('Arial');
    expect(parsed).toContain('Arial Black');
    expect(parsed).toContain('Cambria');
    expect(parsed).toContain('Cambria Math');
    expect(parsed).toContain('Segoe UI');
    expect(parsed).toContain('Cascadia Code');
    expect(parsed.some((f) => f.startsWith('@'))).toBe(false);
    expect(parsed.includes('Wingdings')).toBe(false);
    // Deduplicates Arial / Bold / Bold Italic
    expect(parsed.filter((f) => f === 'Arial')).toHaveLength(1);
  });

  it('sanitizes and persists interfaceFontId and interfaceCustomFont safely', () => {
    expect(sanitizeCustomFontName('  "Fira Code"; background: red  ')).toBe('Fira Code background: red');

    const saved = sanitizeWorkspacePreferences({
      interfaceFontId: 'custom',
      interfaceCustomFont: '  "Poppins"  ',
    });
    expect(saved.interfaceFontId).toBe('custom');
    expect(saved.interfaceCustomFont).toBe('Poppins');

    saveWorkspacePreferences(saved);
    const loaded = getWorkspacePreferences();
    expect(loaded.interfaceFontId).toBe('custom');
    expect(loaded.interfaceCustomFont).toBe('Poppins');

    // Custom with empty name falls back to default
    const emptyCustom = sanitizeWorkspacePreferences({
      interfaceFontId: 'custom',
      interfaceCustomFont: '   ""   ',
    });
    expect(emptyCustom.interfaceFontId).toBe(DEFAULT_INTERFACE_FONT_ID);

    const invalidId = sanitizeWorkspacePreferences({
      interfaceFontId: 'malicious<script>',
    });
    expect(invalidId.interfaceFontId).toBe(DEFAULT_INTERFACE_FONT_ID);
  });

  it('applies default, preset, Google custom, local offline custom, and uploaded font variables cleanly', async () => {
    // 1. Default
    await applyInterfaceFontToRuntime(DEFAULT_INTERFACE_FONT_ID);
    expect(document.documentElement.dataset.interfaceFont).toBe('folio-default');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toBe('');

    // 2. Curated preset (Inter)
    await applyInterfaceFontToRuntime('inter');
    expect(document.documentElement.dataset.interfaceFont).toBe('inter');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain('"Inter"');
    expect(
      document.head.querySelector('link[data-folio-font-sheet="preset-inter"]'),
    ).not.toBeNull();

    // 3. Custom font loaded from Google Fonts CSS
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response("@font-face { font-family: 'Poppins'; src: url(https://example.com/p.woff2); }", {
        status: 200,
      }),
    );
    const gRes = await applyInterfaceFontToRuntime('custom', 'Poppins');
    expect(gRes.source).toBe('google');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain('"Poppins"');
    expect(
      document.head.querySelector('style[data-folio-custom-google-font="poppins"]'),
    ).not.toBeNull();

    // 4. Offline / unknown custom font falls back smoothly without throwing
    fetchSpy.mockRejectedValueOnce(new Error('Offline'));
    const localRes = await applyInterfaceFontToRuntime('custom', 'MyLocalFont');
    expect(localRes.source).toBe('local');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain('"MyLocalFont"');

    // 5. Uploaded font stored in Dexie
    const rec = {
      id: 'font-1',
      name: 'Custom Studio',
      fileName: 'CustomStudio.ttf',
      mimeType: 'font/ttf',
      data: new ArrayBuffer(16),
      createdAt: Date.now(),
    };
    await db.customFonts.put(rec);
    const upRes = await applyInterfaceFontToRuntime('uploaded:font-1', 'Custom Studio');
    expect(upRes.source).toBe('uploaded');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain(
      '"FolioUploaded_font-1"',
    );
  });

  it('lets users browse 22 curated fonts, apply any typed/system font, import a local font file, and reset in SettingsModal', async () => {
    window.folioDesktop = {
      isElectron: true,
      platform: 'win32',
      setUiZoomFactor: (f) => f,
      getUiZoomFactor: () => 1.35,
      aiFetch: vi.fn(),
      fonts: {
        listSystemFonts: vi.fn(async () => ['Bahnschrift', 'Georgia', 'Verdana']),
      },
    };
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));

    await act(async () => {
      root.render(
        <SettingsModal open initialTab="appearance" onClose={() => {}} />,
      );
      await Promise.resolve();
    });

    // All 22 curated presets render
    expect(INTERFACE_FONT_PRESETS).toHaveLength(22);
    for (const preset of INTERFACE_FONT_PRESETS) {
      expect(
        container.querySelector(`[data-testid="settings-font-preset-${preset.id}"]`),
      ).not.toBeNull();
    }

    // Select a curated serif preset ("Newsreader")
    const newsreaderBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="settings-font-preset-newsreader"]',
    )!;
    await act(async () => {
      newsreaderBtn.click();
    });
    expect(useAppStore.getState().interfaceFontId).toBe('newsreader');
    expect(
      container.querySelector('[data-testid="settings-active-font-badge"]')?.textContent,
    ).toBe('Newsreader');

    // Filter to Accessible category
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="settings-font-cat-accessible"]')!
        .click();
    });
    expect(
      container.querySelector('[data-testid="settings-font-preset-atkinson-hyperlegible"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="settings-font-preset-newsreader"]'),
    ).toBeNull();

    // Switch back to All, type any font name and apply it
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-font-cat-all"]')!.click();
    });
    const searchInput = container.querySelector<HTMLInputElement>(
      '[data-testid="settings-font-search-input"]',
    )!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!;
      setter.call(searchInput, 'Comic Neue');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const useCustomBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="settings-apply-custom-font-btn"]',
    )!;
    expect(useCustomBtn.textContent).toContain('Comic Neue');
    await act(async () => {
      useCustomBtn.click();
      await Promise.resolve();
    });
    expect(useAppStore.getState().interfaceFontId).toBe('custom');
    expect(useAppStore.getState().interfaceCustomFont).toBe('Comic Neue');

    // Clear search and select an installed Windows System font from the System tab
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!;
      setter.call(searchInput, '');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      container
        .querySelector<HTMLButtonElement>('[data-testid="settings-font-cat-system"]')!
        .click();
    });
    const sysBtns = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[data-testid="settings-system-font-btn"]'),
    );
    expect(sysBtns.some((b) => b.textContent?.includes('Bahnschrift'))).toBe(true);
    await act(async () => {
      sysBtns.find((b) => b.textContent?.includes('Bahnschrift'))!.click();
    });
    expect(useAppStore.getState().interfaceFontId).toBe('custom');
    expect(useAppStore.getState().interfaceCustomFont).toBe('Bahnschrift');

    // Import a local .ttf font file via action and verify UI lists & deletes it
    const fakeFontFile = new File([new Uint8Array([0, 1, 0, 0])], 'My_Clean_Sans-Regular.ttf', {
      type: 'font/ttf',
    });
    Object.defineProperty(fakeFontFile, 'arrayBuffer', {
      value: async () => new Uint8Array([0, 1, 0, 0]).buffer,
    });
    let importedId = '';
    await act(async () => {
      const res = await useAppStore.getState().importCustomInterfaceFont(fakeFontFile);
      expect(res.ok).toBe(true);
      importedId = res.fontId!.replace('uploaded:', '');
      container
        .querySelector<HTMLButtonElement>('[data-testid="settings-font-cat-imported"]')!
        .click();
    });
    expect(
      container.querySelector(`[data-testid="settings-font-uploaded-${importedId}"]`),
    ).not.toBeNull();

    // Delete imported font -> falls back cleanly to Folio Default
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(`[data-testid="settings-font-uploaded-delete-${importedId}"]`)!
        .click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(useAppStore.getState().interfaceFontId).toBe('folio-default');
    expect(await db.customFonts.count()).toBe(0);
  });

  it('persists per-area and role fonts cleanly, emits scoped CSS only for overridden areas, and cleans up deleted uploads', async () => {
    const saved = sanitizeWorkspacePreferences({
      areaFonts: {
        global: { fontId: 'folio-default', customFont: '' },
        slides: {
          fontId: 'plus-jakarta-sans',
          customFont: '',
          display: { fontId: 'fraunces', customFont: '' },
        },
        shelf: { fontId: '', customFont: '' },
        canvas: { fontId: '', customFont: '' },
        notes: { fontId: '', customFont: '' },
      },
    });
    saveWorkspacePreferences(saved);
    const loaded = getWorkspacePreferences();
    expect(loaded.areaFonts.slides.fontId).toBe('plus-jakarta-sans');
    expect(loaded.areaFonts.slides.display?.fontId).toBe('fraunces');
    expect(loaded.areaFonts.canvas.fontId).toBe('');

    await applyWorkspaceFontsToRuntime(loaded.areaFonts);

    // Whole app root stays clean default while Slides gets scoped CSS vars
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toBe('');
    expect(document.documentElement.dataset.areaFonts).toBe('slides');

    const areaStyle = document.head.querySelector('style[data-folio-area-fonts="true"]');
    expect(areaStyle).not.toBeNull();
    const cssText = areaStyle?.textContent ?? '';
    expect(cssText).toContain('[data-folio-font-area="slides"]');
    expect(cssText).toContain('"Plus Jakarta Sans"');
    expect(cssText).toContain('"Fraunces"');
    expect(cssText).not.toContain('[data-folio-font-area="canvas"]');

    // Importing a custom file specifically for slides works and cleans up on delete
    const slideFont = new File([new Uint8Array([0, 1, 0, 0])], 'SlideDeck-Bold.ttf', {
      type: 'font/ttf',
    });
    Object.defineProperty(slideFont, 'arrayBuffer', {
      value: async () => new Uint8Array([0, 1, 0, 0]).buffer,
    });
    const res = await useAppStore.getState().importCustomInterfaceFont(slideFont, {
      area: 'slides',
      role: 'display',
    });
    expect(res.ok).toBe(true);
    expect(useAppStore.getState().areaFonts.slides.display?.fontId).toBe(res.fontId);
    expect(useAppStore.getState().interfaceFontId).toBe('folio-default');

    const uploadedId = res.fontId!.replace('uploaded:', '');
    await useAppStore.getState().deleteCustomInterfaceFont(uploadedId);
    expect(useAppStore.getState().areaFonts.slides.display).toBeUndefined();
  });

  it('lets users control only Presentation Area fonts from General Settings and refine roles in Font Studio', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline test'));

    await act(async () => {
      root.render(
        <SettingsModal open initialTab="general" onClose={() => {}} />,
      );
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="settings-general-area-fonts"]')).not.toBeNull();
    const slidesSelectBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="settings-general-area-font-select-slides"]',
    )!;
    expect(slidesSelectBtn).not.toBeNull();

    // Open custom font menu and verify every option renders in its own typeface
    await act(async () => {
      slidesSelectBtn.click();
      await Promise.resolve();
    });

    const slidesMenu = document.body.querySelector<HTMLElement>(
      '[data-testid="settings-general-area-font-select-slides-menu"]',
    )!;
    expect(slidesMenu).not.toBeNull();

    const getOptionLabelFont = (menu: HTMLElement, val: string) =>
      menu.querySelector<HTMLElement>(`[role="option"][data-font-value="${val}"] > span > span`)
        ?.style.fontFamily ?? '';

    expect(getOptionLabelFont(slidesMenu, 'newsreader')).toContain('Newsreader');
    expect(getOptionLabelFont(slidesMenu, 'fraunces')).toContain('Fraunces');
    expect(getOptionLabelFont(slidesMenu, 'inter')).toContain('Inter');
    expect(getOptionLabelFont(slidesMenu, 'custom:Arial')).toContain('Arial');

    // Change ONLY Presentation Area font in General settings -> Whole App stays Folio Default
    await act(async () => {
      slidesMenu
        .querySelector<HTMLButtonElement>('[role="option"][data-font-value="newsreader"]')!
        .click();
      await Promise.resolve();
    });

    expect(useAppStore.getState().areaFonts.slides.fontId).toBe('newsreader');
    expect(useAppStore.getState().interfaceFontId).toBe('folio-default');
    expect(
      container.querySelector('[data-testid="settings-general-area-font-badge-slides"]')?.textContent,
    ).toBe('Newsreader');
    expect(
      container.querySelector('[data-testid="settings-general-area-font-badge-slides"]')?.getAttribute('style'),
    ).toContain('Newsreader');

    const areaStyle = document.head.querySelector('style[data-folio-area-fonts="true"]');
    expect(areaStyle?.textContent).toContain('[data-folio-font-area="slides"]');
    expect(areaStyle?.textContent).toContain('"Newsreader"');

    // Click "Roles" next to Presentation Area -> jumps directly to Appearance Font Studio targeted at Presentations
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="settings-general-area-font-customize-slides"]')!
        .click();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="settings-panel-appearance"]')).not.toBeNull();
    expect(
      container
        .querySelector('[data-testid="settings-font-area-slides"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');

    // Switch role to Headings and choose Fraunces for Presentation Headings only
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-font-role-display"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-font-preset-fraunces"]')!.click();
      await Promise.resolve();
    });

    expect(useAppStore.getState().areaFonts.slides.fontId).toBe('newsreader');
    expect(useAppStore.getState().areaFonts.slides.display?.fontId).toBe('fraunces');
    expect(useAppStore.getState().areaFonts.canvas.fontId).toBe('');

    // Reset Presentation Area back to Inherit Whole App
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-area-font-inherit"]')!.click();
      await Promise.resolve();
    });

    expect(useAppStore.getState().areaFonts.slides.fontId).toBe('');
    expect(useAppStore.getState().areaFonts.slides.display).toBeUndefined();
    expect(document.documentElement.dataset.areaFonts).toBeUndefined();
  });

  it('renders font pickers in Notes and Slides toolbars with every font displayed in its own typeface including Arial', async () => {
    const appliedNotesFonts: string[] = [];
    const onDefaultNotesFont = vi.fn();
    const onUpdateSlideElement = vi.fn();

    const chainProxy = {
      focus: () => chainProxy,
      setFontFamily: (font: string) => {
        appliedNotesFonts.push(font);
        return chainProxy;
      },
      run: () => true,
    };

    const mockEditor = {
      getAttributes: () => ({ fontFamily: '' }),
      isActive: () => false,
      can: () => ({ undo: () => false, redo: () => false }),
      chain: () => chainProxy,
    } as unknown as Editor;

    await act(async () => {
      root.render(
        <>
          <NotesFormattingToolbar
            editor={mockEditor}
            pageStyle="paginated"
            pageMargins="normal"
            fontStack="Inter, system-ui, sans-serif"
            onChangePageStyle={() => {}}
            onChangePageMargins={() => {}}
            onChangeDefaultFont={onDefaultNotesFont}
            onTriggerImageUpload={() => {}}
          />
          <SlidesPropertyBar
            selectedElement={{
              id: 'txt-1',
              kind: 'text',
              x: 40,
              y: 40,
              width: 300,
              height: 80,
              rotation: 0,
              opacity: 1,
              text: 'Hello',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              fontSize: 28,
              color: '#072D59',
              bold: false,
              italic: false,
              align: 'left',
              lineHeight: 1.3,
              padding: 8,
              zIndex: 1,
            }}
            selectedCount={1}
            transition="none"
            onChangeTransition={() => {}}
            onOpenResize={() => {}}
            onUpdateElement={onUpdateSlideElement}
            onBringForward={() => {}}
            onSendBackward={() => {}}
            onDuplicateSelected={() => {}}
            onToggleLock={() => {}}
            onDeleteSelected={() => {}}
          />
        </>,
      );
    });

    // Open Notes font picker and verify self-styled options
    const notesBtn = container.querySelector<HTMLButtonElement>('[data-testid="notes-font-select"]')!;
    expect(notesBtn).not.toBeNull();
    await act(async () => {
      notesBtn.click();
    });
    const notesMenu = document.body.querySelector<HTMLElement>('[data-testid="notes-font-select-menu"]')!;
    expect(notesMenu).not.toBeNull();
    const notesArialOpt = notesMenu.querySelector<HTMLButtonElement>(
      '[role="option"][data-font-value=\'"Arial", sans-serif\']',
    )!;
    expect(notesArialOpt).not.toBeNull();
    expect(notesArialOpt.querySelector<HTMLElement>('span > span')?.style.fontFamily).toContain('Arial');

    await act(async () => {
      notesArialOpt.click();
    });
    expect(appliedNotesFonts[0]).toContain('Arial');
    expect(onDefaultNotesFont).toHaveBeenCalledWith('"Arial", sans-serif');

    // Open Slides font picker and verify self-styled options
    const slidesBtn = container.querySelector<HTMLButtonElement>('[data-testid="slides-font-select"]')!;
    expect(slidesBtn).not.toBeNull();
    await act(async () => {
      slidesBtn.click();
    });
    const slidesMenu = document.body.querySelector<HTMLElement>('[data-testid="slides-font-select-menu"]')!;
    expect(slidesMenu).not.toBeNull();
    const slideOpts = Array.from(slidesMenu.querySelectorAll<HTMLElement>('[role="option"] > span > span'));
    expect(slideOpts.length).toBeGreaterThan(10);
    for (const labelSpan of slideOpts) {
      expect(labelSpan.style.fontFamily).toBeTruthy();
    }
    const slidesArialOpt = slidesMenu.querySelector<HTMLButtonElement>(
      '[role="option"][data-font-value=\'"Arial", sans-serif\']',
    )!;
    expect(slidesArialOpt).not.toBeNull();
    await act(async () => {
      slidesArialOpt.click();
    });
    expect(onUpdateSlideElement).toHaveBeenCalledWith({ fontFamily: '"Arial", sans-serif' });
  });
});
