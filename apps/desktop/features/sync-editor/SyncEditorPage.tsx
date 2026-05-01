"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { BookListItem } from "@/features/library/types";
import { api } from "@/lib/api";

import { AnchorControls } from "./AnchorControls";
import { AnchorTimeline } from "./AnchorTimeline";
import { SegmentList } from "./SegmentList";
import { formatTime } from "./anchor-editor-utils";
import { useAnchorEditor } from "./use-anchor-editor";

async function fetchBooks() {
  return api<BookListItem[]>("/library/books");
}

export function SyncEditorPage() {
  const [books, setBooks] = useState<BookListItem[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [isBooksLoading, setIsBooksLoading] = useState(true);
  const [booksError, setBooksError] = useState<string | null>(null);

  useEffect(() => {
    async function loadBooks() {
      try {
        setIsBooksLoading(true);
        setBooksError(null);
        const nextBooks = await fetchBooks();
        setBooks(nextBooks);
        const preferredBook = nextBooks.find((book) => book.audio_asset_count > 0) || nextBooks[0] || null;
        setSelectedBookId(preferredBook?.id || null);
      } catch (nextError) {
        setBooksError(nextError instanceof Error ? nextError.message : "Failed to load books.");
      } finally {
        setIsBooksLoading(false);
      }
    }
    void loadBooks();
  }, []);

  const [isAligning, setIsAligning] = useState(false);
  const [alignmentResult, setAlignmentResult] = useState<{
    anchors_created: number;
    segments_unmatched: number;
    duration_seconds: number;
  } | null>(null);
  const [alignmentError, setAlignmentError] = useState<string | null>(null);

  const editor = useAnchorEditor(selectedBookId);
  const selectedBook = useMemo(
    () => books.find((book) => book.id === selectedBookId) || null,
    [books, selectedBookId]
  );

  const { selectedAudioAssetId: editorAudioAssetId, reloadAnchors } = editor;
  const runAutoAlign = useCallback(async () => {
    if (!selectedBookId || !editorAudioAssetId) return;
    try {
      setIsAligning(true);
      setAlignmentError(null);
      setAlignmentResult(null);
      const result = await api<{
        anchors_created: number;
        segments_unmatched: number;
        duration_seconds: number;
      }>("/alignment/run", {
        method: "POST",
        body: JSON.stringify({
          book_id: selectedBookId,
          audio_asset_id: editorAudioAssetId,
        }),
      });
      setAlignmentResult(result);
      await reloadAnchors();
    } catch (nextError) {
      setAlignmentError(nextError instanceof Error ? nextError.message : "Auto-alignment failed.");
    } finally {
      setIsAligning(false);
    }
  }, [editorAudioAssetId, reloadAnchors, selectedBookId]);

  const handleDragAnchor = useCallback(
    (anchorId: string, time: number) => editor.updateAnchorTime(anchorId, { start_time: time }, { preview: true }),
    [editor]
  );

  return (
    <section className="flex min-h-screen flex-col animate-fade-in">
      {/* Header */}
      <header className="border-b border-cream-200 bg-white/60 px-8 py-5 backdrop-blur-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-charcoal-900">Sync Editor</h1>
            <p className="mt-1 text-[12px] text-charcoal-500">Align audio with text segments, then correct anchors.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Book select */}
            <select
              value={selectedBookId || ""}
              onChange={(e) => setSelectedBookId(e.target.value || null)}
              className="h-9 rounded-lg border border-cream-200 bg-white px-3 text-[13px] text-charcoal-900 shadow-card-sm outline-none transition focus:border-cream-400"
            >
              <option value="">Select book…</option>
              {books.map((book) => (
                <option key={book.id} value={book.id}>{book.title}</option>
              ))}
            </select>

            {/* Audio select */}
            {editor.playableAudioAssets.length > 1 ? (
              <select
                value={editor.selectedAudioAssetId || ""}
                onChange={(e) => editor.setSelectedAudioAssetId(e.target.value || null)}
                className="h-9 rounded-lg border border-cream-200 bg-white px-3 text-[13px] text-charcoal-900 shadow-card-sm outline-none transition focus:border-cream-400"
              >
                {editor.playableAudioAssets.map((asset) => (
                  <option key={asset.id} value={asset.id}>{asset.filename}</option>
                ))}
              </select>
            ) : null}

            {/* Auto-Align button */}
            <button
              type="button"
              onClick={() => void runAutoAlign()}
              disabled={isAligning || !selectedBookId || !editor.selectedAudioAssetId}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-coral-500 px-4 text-[13px] font-medium text-white shadow-card-sm transition hover:bg-coral-600 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isAligning ? (
                <div className="h-3.5 w-3.5 animate-spin rounded-full border border-white/30 border-t-white" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M2 7h1.5M5 4v6M7 2v10M9 4.5v5M11 5.5v3M13 7h-1" />
                </svg>
              )}
              {isAligning ? "Running…" : "Auto-Align"}
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 px-8 py-6">
        {/* Banners */}
        {booksError ? (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-4 py-2.5 text-[13px] text-coral-700 animate-slide-up">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.3" /><path d="M7 4v3M7 9v.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
            {booksError}
          </div>
        ) : null}

        {alignmentResult ? (
          <div className="mb-4 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800 animate-slide-up">
            <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
            <p>
              <strong>{alignmentResult.anchors_created}</strong> anchor{alignmentResult.anchors_created !== 1 ? "s" : ""} created
              {alignmentResult.segments_unmatched > 0
                ? ` · ${alignmentResult.segments_unmatched} unmatched`
                : ""} · {alignmentResult.duration_seconds.toFixed(1)}s
            </p>
            <button type="button" onClick={() => setAlignmentResult(null)} className="ml-auto text-emerald-400 hover:text-emerald-700 transition">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 1l10 10M11 1L1 11" /></svg>
            </button>
          </div>
        ) : null}

        {alignmentError ? (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-4 py-2.5 text-[13px] text-coral-700 animate-slide-up">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.3" /><path d="M7 4v3M7 9v.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
            {alignmentError}
          </div>
        ) : null}

        {/* Main content */}
        {isBooksLoading ? (
          <div className="flex min-h-[300px] items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-cream-300 border-t-coral-500" />
          </div>
        ) : !selectedBookId || !selectedBook ? (
          <div className="flex min-h-[300px] items-center justify-center animate-fade-in">
            <div className="max-w-sm text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-cream-200">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-cream-400">
                  <path d="M3 12h2M7 6v12M11 3v18M15 7v10M19 9v6M22 12h-1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              <h2 className="font-display text-lg font-semibold text-charcoal-900">No book selected</h2>
              <p className="mt-1.5 text-[13px] text-charcoal-500">Import a book with audio to start editing anchors.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-5 animate-slide-up">
            {/* Audio player + Timeline */}
            <section className="rounded-xl border border-cream-200 bg-white p-5 shadow-card-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-[14px] font-semibold text-charcoal-900">{selectedBook.title}</p>
                  <p className="mt-0.5 text-[12px] text-charcoal-500">
                    {editor.book?.author || "Unknown author"}
                    {editor.audioDuration != null ? ` · ${formatTime(editor.audioDuration)}` : ""}
                  </p>
                </div>

                {editor.currentAudioUrl ? (
                  <audio
                    key={editor.currentAudioUrl}
                    ref={editor.audioRef}
                    controls
                    preload="metadata"
                    src={editor.currentAudioUrl}
                    className="w-full max-w-md"
                    onLoadedMetadata={(event) => {
                      const duration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : null;
                      editor.setAudioDuration(duration);
                    }}
                  />
                ) : (
                  <div className="rounded-lg border border-dashed border-cream-300 bg-cream-50 px-4 py-3 text-[12px] text-charcoal-500">
                    No playable audio.{" "}
                    <a href="/library" className="text-coral-500 underline underline-offset-2 hover:text-coral-600">Import audio</a>.
                  </div>
                )}
              </div>

              <div className="mt-5">
                <AnchorTimeline
                  anchors={editor.anchors}
                  duration={editor.audioDuration}
                  selectedAnchorId={editor.selectedAnchorId}
                  onDragAnchor={handleDragAnchor}
                  onSelectAnchor={editor.selectAnchor}
                />
              </div>
            </section>

            {/* Segments + Controls */}
            {editor.isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-cream-300 border-t-coral-500" />
              </div>
            ) : (
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_380px]">
                <SegmentList
                  anchorsBySegment={editor.anchorsBySegment}
                  segments={editor.segments}
                  selectedSegmentId={editor.selectedSegment?.id || editor.selectedSegmentId}
                  onSelectSegment={editor.selectSegment}
                />
                <AnchorControls
                  audioDuration={editor.audioDuration}
                  canCreateAnchor={editor.canCreateAnchor}
                  error={editor.error}
                  isSaving={editor.isSaving}
                  onChangeEnd={(value) => {
                    if (editor.selectedAnchor) editor.updateAnchorTime(editor.selectedAnchor.id, { end_time: value });
                  }}
                  onChangeStart={(value) => {
                    if (editor.selectedAnchor) editor.updateAnchorTime(editor.selectedAnchor.id, { start_time: value });
                  }}
                  onCreateAnchor={() => editor.createAnchor()}
                  onDeleteAnchor={() => editor.deleteAnchor()}
                  onJumpToAnchor={() => editor.jumpToAnchor()}
                  onSaveAnchor={() => editor.saveAnchor()}
                  selectedAnchor={editor.selectedAnchor}
                  selectedSegment={editor.selectedSegment}
                  validationError={editor.validationError}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
