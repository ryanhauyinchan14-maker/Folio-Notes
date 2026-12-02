import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  KeyRound,
  Loader2,
  PlusCircle,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { askDocumentNotesWithAi, classifyAiError } from '../../ai/aiClient';
import {
  extractClipboardImageBlobs,
  fileToAiImagePart,
  isAiAttachableImageBlob,
  MAX_AI_ATTACHED_IMAGES,
  type SnapshotImagePart,
} from '../../ai/pageSnapshot';
import { useAppStore } from '../../store/useAppStore';
import { formatAiMarkdownForTextbox } from '../../utils/aiMarkdown';
import { AI_PROVIDER_META, resolveActiveAiConfig } from '../../utils/settings';
import { getCssFallbackZoomFactor } from '../../utils/uiZoom';
import {
  AI_SIDEBAR_ABS_MAX_WIDTH,
  AI_SIDEBAR_DEFAULT_WIDTH,
  AI_SIDEBAR_MIN_WIDTH,
} from '../editor/AiSidebar';
import { AiRichText } from '../editor/AiRichText';

interface NotesAiPanelProps {
  open: boolean;
  documentText: string;
  getSelectedText: () => string;
  isVaultLocked?: boolean;
  onInsertAtCursor: (text: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Summarize this document clearly',
  'Extract key action items & takeaways',
  'Polish grammar and clarity',
  'Generate 5 study review questions',
];

export const NotesAiPanel: React.FC<NotesAiPanelProps> = ({
  open,
  documentText,
  getSelectedText,
  isVaultLocked,
  onInsertAtCursor,
  onOpenSettings,
  onClose,
}) => {
  const activeNotebook = useAppStore((s) => s.activeNotebook);
  const blockAiOnVaultLocked = useAppStore((s) => s.blockAiOnVaultLocked);
  const activeAiProvider = useAppStore((s) => s.activeAiProvider);
  const aiProviderKeys = useAppStore((s) => s.aiProviderKeys);
  const aiProviderModels = useAppStore((s) => s.aiProviderModels);
  const aiCustomBaseUrl = useAppStore((s) => s.aiCustomBaseUrl);

  const activeAi = resolveActiveAiConfig({
    activeAiProvider,
    aiProviderKeys,
    aiProviderModels,
    aiCustomBaseUrl,
  });
  const effectiveVaultLocked = isVaultLocked ?? Boolean(activeNotebook?.isLocked);
  const isVaultBlocked = Boolean(effectiveVaultLocked && blockAiOnVaultLocked);

  const [width, setWidth] = useState(AI_SIDEBAR_DEFAULT_WIDTH);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      images?: Array<{ label: string; dataUrl: string }>;
    }>
  >([]);
  const [attachedImages, setAttachedImages] = useState<
    Array<{ id: string; part: SnapshotImagePart }>
  >([]);
  const [isDragOverImage, setIsDragOverImage] = useState(false);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  const attachImageFiles = useCallback(async (blobs: Blob[]) => {
    const valid = blobs.filter(isAiAttachableImageBlob);
    if (valid.length === 0) return;
    try {
      const converted: Array<{ id: string; part: SnapshotImagePart }> = [];
      for (let idx = 0; idx < valid.length; idx++) {
        const part = await fileToAiImagePart(valid[idx], `Attached Image ${idx + 1}`);
        converted.push({
          id: `notes-ai-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
          part,
        });
      }
      setAttachedImages((prev) => [...prev, ...converted].slice(0, MAX_AI_ATTACHED_IMAGES));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to attach image.');
    }
  }, []);

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragCleanupRef.current?.();
      const startX = e.clientX;
      const startW = width;
      const zoomFactor = getCssFallbackZoomFactor();
      const onMove = (ev: PointerEvent) => {
        const next = Math.round(startW + (startX - ev.clientX) / zoomFactor);
        setWidth(Math.max(AI_SIDEBAR_MIN_WIDTH, Math.min(AI_SIDEBAR_ABS_MAX_WIDTH, next)));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        dragCleanupRef.current = null;
      };
      dragCleanupRef.current = onUp;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [width],
  );

  if (!open) return null;

  const submitPrompt = async (overrideText?: string) => {
    const rawQ = (overrideText ?? prompt).trim();
    const attachedForTurn = attachedImages;
    if ((!rawQ && attachedForTurn.length === 0) || busy) return;
    const q = rawQ || 'Analyze the attached image(s).';
    const sentImages =
      attachedForTurn.length > 0
        ? attachedForTurn.map((a) => ({ label: a.part.label, dataUrl: a.part.dataUrl }))
        : undefined;
    setErrorMsg(null);
    setBusy(true);
    if (!overrideText) setPrompt('');
    if (attachedForTurn.length > 0) setAttachedImages([]);
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user' as const,
      text: q,
      ...(sentImages ? { images: sentImages } : {}),
    };
    setMessages((prev) => [...prev, userMsg]);
    try {
      const res = await askDocumentNotesWithAi({
        config: activeAi,
        prompt: q,
        documentText,
        selectedText: getSelectedText(),
        snapshots: attachedForTurn.map((a) => a.part),
        history: messages.map((m) => ({ role: m.role, text: m.text })),
        guard: { isVaultLocked: effectiveVaultLocked, blockAiOnVaultLocked },
      });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: res.text },
      ]);
    } catch (err) {
      setErrorMsg(classifyAiError(err, AI_PROVIDER_META[activeAi.provider].label).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      data-testid="notes-ai-panel"
      aria-label="Notes AI Assistant"
      tabIndex={-1}
      onPaste={(e) => {
        if (isVaultBlocked || !activeAi.configured) return;
        const blobs = extractClipboardImageBlobs(e.clipboardData);
        if (blobs.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          void attachImageFiles(blobs);
        }
      }}
      onDragOver={(e) => {
        if (isVaultBlocked || !activeAi.configured) return;
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'copy';
          if (!isDragOverImage) setIsDragOverImage(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) {
          return;
        }
        setIsDragOverImage(false);
      }}
      onDrop={(e) => {
        setIsDragOverImage(false);
        if (isVaultBlocked || !activeAi.configured) return;
        const files = Array.from(e.dataTransfer?.files ?? []).filter(isAiAttachableImageBlob);
        if (files.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          void attachImageFiles(files);
        }
      }}
      style={{ width: `${width}px` }}
      className={`relative z-20 flex h-full max-w-full shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--navy-900)] shadow-[var(--shadow-floating)] outline-none ${
        isDragOverImage ? 'ring-2 ring-inset ring-[var(--crimson-500)]' : ''
      }`}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        onPointerDown={handleResizePointerDown}
        onDoubleClick={() => setWidth(AI_SIDEBAR_DEFAULT_WIDTH)}
        className="absolute inset-y-0 -left-1.5 z-30 flex w-3 cursor-col-resize items-center justify-center"
      >
        <div className="h-14 w-1 rounded-full bg-[var(--navy-900)]/18" />
      </div>

      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[linear-gradient(135deg,#DBF2FC_0%,#F6FAFE_65%,#FCE7EE_100%)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="folio-glass-badge flex h-8 w-8 items-center justify-center rounded-xl">
            <Sparkles className="h-4 w-4 text-[var(--crimson-500)]" />
          </span>
          <div>
            <h2 className="text-sm font-bold">Notes AI Assistant</h2>
            <div className="font-mono text-[10px] font-semibold text-[var(--navy-600)]">
              {activeAi.shortLabel} · {activeAi.model}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Open AI Settings"
            onClick={onOpenSettings}
            className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--surface-elevated)]"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close Notes AI Assistant"
            onClick={onClose}
            className="folio-press rounded-lg p-1.5 text-[var(--navy-600)] hover:bg-[var(--surface-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isVaultBlocked ? (
        <div className="p-4">
          <div className="folio-badge-warning space-y-2.5 rounded-2xl p-4 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <ShieldAlert className="h-4 w-4 text-[var(--state-warning)]" />
              Vault Privacy Protection Active
            </div>
            <p className="text-[var(--state-warning-text)]">
              Outbound AI requests are blocked while this document is Vault-locked.
            </p>
          </div>
        </div>
      ) : !activeAi.configured ? (
        <div className="p-4">
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-tint)]/60 p-4 text-xs">
            <KeyRound className="h-5 w-5 text-[var(--crimson-500)]" />
            <div className="font-bold">Connect an AI Provider</div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="folio-btn-crimson w-full rounded-xl px-3 py-2 text-xs font-semibold"
            >
              Open Settings → AI &amp; Providers
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto p-3.5">
            {messages.length === 0 && (
              <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-seal-muted)] p-3">
                <p className="text-xs font-semibold">Ask AI to summarize, polish, or quiz your notes:</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={busy}
                      onClick={() => void submitPrompt(q)}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--crimson-500)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="folio-badge-danger rounded-xl px-3 py-2 text-xs font-medium">
                {errorMsg}
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'folio-glass-badge ml-6'
                    : 'mr-2 border border-[var(--border-subtle)] bg-[var(--surface-canvas)]'
                }`}
              >
                {m.role === 'assistant' ? (
                  <>
                    <AiRichText content={m.text} />
                    <div className="mt-2 flex gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                      <button
                        type="button"
                        data-testid="notes-ai-insert-btn"
                        onClick={() => onInsertAtCursor(formatAiMarkdownForTextbox(m.text))}
                        className="folio-btn-navy inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                      >
                        <PlusCircle className="h-3 w-3" />
                        Insert at Cursor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(m.text);
                          setCopiedId(m.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="folio-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                      >
                        {copiedId === m.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedId === m.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    {m.images && m.images.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.images.map((im, imIdx) => (
                          <img
                            key={`${m.id}-img-${imIdx}`}
                            src={im.dataUrl}
                            alt={im.label}
                            className="h-14 w-14 rounded-lg border border-[var(--border-subtle)] bg-white object-cover"
                          />
                        ))}
                      </div>
                    )}
                    <div>{m.text}</div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitPrompt();
            }}
            className="space-y-2 border-t border-[var(--border-subtle)] p-2.5"
          >
            <input
              ref={imageFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/*"
              multiple
              data-testid="notes-ai-image-input"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (files.length > 0) void attachImageFiles(files);
              }}
            />
            {attachedImages.length > 0 && (
              <div
                data-testid="notes-ai-attached-tray"
                className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1.5"
              >
                {attachedImages.map((item) => (
                  <div
                    key={item.id}
                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-white"
                  >
                    <img
                      src={item.part.dataUrl}
                      alt={item.part.label}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${item.part.label}`}
                      onClick={() =>
                        setAttachedImages((prev) => prev.filter((x) => x.id !== item.id))
                      }
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#072D59]/80 text-white hover:bg-[#F95573]"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="notes-ai-attach-btn"
                aria-label="Attach image"
                title="Attach image (or Ctrl+V / drag & drop)"
                disabled={busy || attachedImages.length >= MAX_AI_ATTACHED_IMAGES}
                onClick={() => imageFileInputRef.current?.click()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--navy-900)] hover:border-[var(--crimson-500)] hover:text-[var(--crimson-500)] disabled:opacity-45"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </button>
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask AI or paste/drop an image…"
                className="folio-input flex-1 rounded-xl px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busy || (!prompt.trim() && attachedImages.length === 0)}
                aria-label="Send prompt"
                className="folio-btn-crimson flex h-8 w-8 items-center justify-center rounded-xl disabled:opacity-45"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </div>
          </form>
        </>
      )}
    </aside>
  );
};
