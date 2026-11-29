import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Lock,
  Mic,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { repository } from '../../db/repository';
import type { AudioNoteBookmark, AudioNoteClip, Notebook } from '../../types/notes';
import { createId } from '../../utils/id';

interface AudioNotesPopoverProps {
  open: boolean;
  notebook: Notebook;
  activePageId: string | null;
  onInsertTimestampNote?: (label: string, timeSec: number) => void;
  onClose: () => void;
}

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AudioNotesPopover: React.FC<AudioNotesPopoverProps> = ({
  open,
  notebook,
  activePageId,
  onInsertTimestampNote,
  onClose,
}) => {
  const [clips, setClips] = useState<AudioNoteClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string>('');
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [bookmarkDraft, setBookmarkDraft] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recStartRef = useRef<number>(0);

  const reloadClips = async (selectId?: string) => {
    const loaded = await repository.getAudioClipsForNotebook(notebook.id);
    setClips(loaded);
    setActiveClipId((prev) =>
      selectId ?? (loaded.some((c) => c.id === prev) ? prev : loaded[0]?.id ?? ''),
    );
  };

  useEffect(() => {
    if (!open || notebook.isLocked) {
      setClips([]);
      return;
    }
    setStatusError(null);
    void reloadClips();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, notebook.id, notebook.isLocked]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current !== null) {
        window.clearInterval(recTimerRef.current);
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null,
    [clips, activeClipId],
  );

  const [audioObjectUrl, setAudioObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!activeClip?.audioData || typeof URL.createObjectURL !== 'function') {
      setAudioObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([activeClip.audioData], { type: activeClip.mimeType || 'audio/webm' }),
    );
    setAudioObjectUrl(url);
    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url);
      }
    };
  }, [activeClip?.id, activeClip?.audioData, activeClip?.mimeType]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioObjectUrl]);

  if (!open) return null;

  const stopStream = () => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const handleToggleRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setStatusError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setStatusError('Microphone recording unavailable here — use Import Audio to attach clips.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported?.('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recStartRef.current = Date.now();
      setRecordingSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const elapsed = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stopStream();
        void blob.arrayBuffer().then(async (buf) => {
          const created = await repository.createAudioClip({
            notebookId: notebook.id,
            pageId: activePageId,
            title: `Lecture ${clips.length + 1}`,
            mimeType: blob.type || 'audio/webm',
            durationSec: elapsed,
            audioData: buf,
          });
          await reloadClips(created.id);
        });
      };

      recorder.start();
      setRecording(true);
      recTimerRef.current = window.setInterval(() => {
        setRecordingSec(Math.round((Date.now() - recStartRef.current) / 1000));
      }, 500);
    } catch {
      stopStream();
      setStatusError('Microphone permission denied — import an audio file instead.');
    }
  };

  const handleImportAudioFile = async (file: File) => {
    setStatusError(null);
    const buffer = await file.arrayBuffer();
    const created = await repository.createAudioClip({
      notebookId: notebook.id,
      pageId: activePageId,
      title: file.name.replace(/\.[^.]+$/, '') || 'Imported Lecture',
      mimeType: file.type || 'audio/mpeg',
      durationSec: 0,
      audioData: buffer,
    });
    await reloadClips(created.id);
  };

  const handleAddBookmark = async () => {
    if (!activeClip) return;
    const timeSec = Math.max(0, Math.floor(audioRef.current?.currentTime ?? 0));
    const label = bookmarkDraft.trim() || `Key Point @ ${formatAudioTime(timeSec)}`;
    const nextBookmark: AudioNoteBookmark = {
      id: createId(),
      timeSec,
      label,
      pageId: activePageId,
    };
    const nextList = [...activeClip.bookmarks, nextBookmark];
    await repository.updateAudioClipBookmarks(activeClip.id, nextList);
    setBookmarkDraft('');
    await reloadClips(activeClip.id);
  };

  const handleJumpBookmark = (bm: AudioNoteBookmark) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = bm.timeSec;
    void audioRef.current.play?.().catch(() => {
      // Ignore autoplay restriction in headless browsers
    });
  };

  const handleDeleteClip = async (clipId: string) => {
    await repository.deleteAudioClip(clipId);
    await reloadClips();
  };

  return (
    <div
      data-testid="audio-notes-popover"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="folio-popover fixed right-4 top-16 z-50 w-80 overflow-hidden rounded-2xl p-3.5 text-[var(--navy-900)] sm:w-96"
    >
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--surface-tint)] text-[var(--crimson-500)]">
            <Mic className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="text-xs font-extrabold tracking-tight">Audio Lecture Notes</div>
            <div className="text-[10px] font-medium text-[var(--navy-600)]">
              Local IndexedDB · Clickable timestamps
            </div>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close Audio Notes"
          onClick={onClose}
          className="folio-press rounded-lg p-1 text-[var(--navy-600)] hover:bg-[var(--surface-tint)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {notebook.isLocked ? (
        <div
          data-testid="audio-vault-blocked-notice"
          className="flex items-start gap-2 rounded-xl border border-[var(--state-warning-border)] bg-[var(--state-warning-bg)] p-3 text-xs font-medium text-[var(--navy-900)]"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-warning)]" />
          <span>
            Audio lecture notes are disabled on Vault-locked items to prevent unencrypted audio from persisting alongside encrypted pages.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Capture / Import Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="audio-record-toggle-btn"
              onClick={() => void handleToggleRecord()}
              className={`folio-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                recording ? 'folio-btn-crimson' : 'folio-glass-active'
              }`}
            >
              {recording ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop ({formatAudioTime(recordingSec)})</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Record Lecture</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="audio-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="folio-btn-secondary folio-press inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--crimson-500)]" />
              <span>Import</span>
            </button>
          </div>

          {statusError && (
            <div className="rounded-xl bg-[var(--surface-tint)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--navy-700)]">
              {statusError}
            </div>
          )}

          {/* Saved Clips List */}
          {clips.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-tint)]/45 py-6 text-center text-[11px] font-medium text-[var(--navy-600)]">
              No lecture clips yet. Record live audio or import `.mp3` / `.wav` / `.m4a`.
            </div>
          ) : (
            <>
              <div className="custom-scrollbar max-h-28 space-y-1 overflow-y-auto pr-0.5">
                {clips.map((clip) => {
                  const selected = clip.id === activeClip?.id;
                  return (
                    <div
                      key={clip.id}
                      data-testid={`audio-clip-item-${clip.id}`}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs ${
                        selected
                          ? 'border-[var(--crimson-500)]/45 bg-[var(--surface-tint)] font-bold'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveClipId(clip.id)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {clip.title}
                        {clip.durationSec > 0 ? ` (${formatAudioTime(clip.durationSec)})` : ''}
                      </button>
                      <span className="shrink-0 rounded-full bg-[var(--surface-seal)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--navy-900)]">
                        {clip.bookmarks.length} pts
                      </span>
                      <button
                        type="button"
                        data-testid={`audio-delete-clip-${clip.id}`}
                        aria-label={`Delete ${clip.title}`}
                        onClick={() => void handleDeleteClip(clip.id)}
                        className="rounded p-1 text-[var(--navy-600)] hover:bg-[var(--state-danger-bg)] hover:text-[var(--state-danger-text)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Active Clip Player + Timestamps */}
              {activeClip && (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-bold text-[var(--navy-900)]">
                      {activeClip.title}
                    </span>
                    <select
                      aria-label="Playback speed"
                      value={String(playbackRate)}
                      onChange={(e) => setPlaybackRate(Number(e.target.value))}
                      className="folio-input rounded-lg px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    >
                      <option value="0.75">0.75×</option>
                      <option value="1">1×</option>
                      <option value="1.25">1.25×</option>
                      <option value="1.5">1.5×</option>
                      <option value="2">2×</option>
                    </select>
                  </div>

                  {audioObjectUrl && (
                    <audio
                      ref={audioRef}
                      controls
                      src={audioObjectUrl}
                      className="h-8 w-full"
                    />
                  )}

                  {/* Add Bookmark Row */}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      data-testid="audio-bookmark-input"
                      value={bookmarkDraft}
                      onChange={(e) => setBookmarkDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddBookmark();
                        }
                      }}
                      placeholder="Timestamp note..."
                      className="folio-input min-w-0 flex-1 rounded-lg px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      data-testid="audio-add-bookmark-btn"
                      onClick={() => void handleAddBookmark()}
                      className="folio-btn-crimson inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      <BookmarkPlus className="h-3 w-3" />
                      <span>Stamp</span>
                    </button>
                  </div>

                  {activeClip.bookmarks.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {activeClip.bookmarks.map((bm) => (
                        <div key={bm.id} className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            data-testid={`audio-bookmark-${bm.id}`}
                            onClick={() => handleJumpBookmark(bm)}
                            className="folio-press inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--navy-900)] hover:border-[var(--crimson-500)]"
                            title={`Jump to ${formatAudioTime(bm.timeSec)}`}
                          >
                            <span className="font-mono text-[var(--crimson-500)]">
                              {formatAudioTime(bm.timeSec)}
                            </span>
                            <span className="max-w-[130px] truncate">{bm.label}</span>
                          </button>
                          {onInsertTimestampNote && (
                            <button
                              type="button"
                              aria-label={`Insert timestamp ${bm.label} into doc`}
                              onClick={() => onInsertTimestampNote(bm.label, bm.timeSec)}
                              className="folio-press rounded-full p-0.5 text-[var(--crimson-500)] hover:bg-[var(--surface-tint)]"
                              title="Insert timestamp into note"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        data-testid="audio-import-input"
        type="file"
        accept="audio/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportAudioFile(f);
        }}
        className="hidden"
      />
    </div>
  );
};
