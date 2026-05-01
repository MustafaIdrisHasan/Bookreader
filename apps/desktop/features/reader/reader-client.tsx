"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import type { AudioAsset, Book } from "@/features/library/types";
import { api, apiOptional, apiUrl } from "@/lib/api";

import {
  buildChapterSegmentMeta,
  createReaderAnchorState,
  createReaderSegmentState,
  emptyReaderAnchorState,
  emptyReaderSegmentState,
  normalizeReaderAnchors,
  normalizeReaderSegments,
} from "./segment-utils";
import {
  Chapter,
  ChapterContent,
  ReaderAnchorResponse,
  ReaderContent,
  ReaderSegmentResponse,
  ReadingProgress,
} from "./types";
import { ChapterSidebar } from "./components/chapter-sidebar";
import { EPUBReaderPane } from "./components/epub-reader-pane";
import { ReaderAudioControls } from "./components/reader-audio-controls";

const PDFReaderPane = dynamic(
  () => import("./components/pdf-reader-pane").then((m) => ({ default: m.PDFReaderPane })),
  { ssr: false }
);
import { ReaderHeader } from "./components/reader-header";
import { ReaderLayout } from "./components/reader-layout";
import { useReadAlongController } from "./use-read-along-controller";
import { useTtsController } from "./use-tts-controller";

function primaryPdfPageFromLocator(locator: string | null | undefined): number | null {
  if (!locator?.startsWith("page:")) return null;
  const base = locator.split("#")[0] ?? locator;
  const n = Number(base.replace("page:", ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function chapterIndexForPage(chapters: Chapter[], page: number) {
  return chapters.findIndex((chapter) => {
    const start = primaryPdfPageFromLocator(chapter.start_locator);
    const end = primaryPdfPageFromLocator(chapter.end_locator);
    if (start == null || end == null) return false;
    return page >= start && page <= end;
  });
}

function pageFromLocator(locator: string | null) {
  return primaryPdfPageFromLocator(locator) ?? 1;
}

function asReaderChapters(chapters: ReaderContent["chapters"]): Chapter[] {
  return chapters.map((c) => ({
    id: c.id,
    title: c.title,
    order_index: c.order_index,
    start_locator: c.start_locator,
    end_locator: c.end_locator,
  }));
}

function resolveSourceType(book: Book): "pdf" | "epub" | null {
  if (book.preferred_text_source === "epub" && book.epub_path) return "epub";
  if (book.preferred_text_source === "pdf" && book.pdf_path) return "pdf";
  if (book.epub_path) return "epub";
  if (book.pdf_path) return "pdf";
  return null;
}

function placeholderChapter(bookId: string, source: "pdf" | "epub"): ChapterContent {
  if (source === "pdf") {
    return {
      id: `${bookId}:0`,
      title: "Document",
      order_index: 0,
      start_locator: "page:1",
      end_locator: "page:1",
      paragraphs: [],
    };
  }
  return {
    id: `${bookId}:0`,
    title: "Document",
    order_index: 0,
    start_locator: "",
    end_locator: "",
    paragraphs: [],
  };
}

function libraryChaptersToContent(chapters: Book["chapters"]): ChapterContent[] {
  return chapters.map((c) => ({
    id: c.id,
    title: c.title,
    order_index: c.order_index,
    start_locator: c.start_locator,
    end_locator: c.end_locator,
    paragraphs: [],
  }));
}

function readerContentFromLibraryBook(book: Book): ReaderContent | null {
  const source = resolveSourceType(book);
  const fileUrl = book.reader_file_url ?? null;
  if (!source || !fileUrl) return null;
  const hasChapters = book.chapters.length > 0;
  const chapters = hasChapters ? libraryChaptersToContent(book.chapters) : [placeholderChapter(book.id, source)];
  return {
    book_id: book.id,
    title: book.title,
    source_type: source,
    file_url: fileUrl,
    chapters,
    chapters_pending: !hasChapters,
  };
}

function progressFromBook(book: Book, id: string): ReadingProgress {
  const rp = book.reading_progress;
  if (rp) {
    return {
      id: rp.id,
      book_id: rp.book_id,
      current_locator: rp.current_locator,
      completion_percent: rp.completion_percent,
      last_opened_at: rp.last_opened_at,
    };
  }
  return {
    id: null,
    book_id: id,
    current_locator: null,
    completion_percent: 0,
    last_opened_at: null,
  };
}

export function ReaderClient({ bookId }: { bookId: string }) {
  const [content, setContent] = useState<ReaderContent | null>(null);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);
  const [audioAssets, setAudioAssets] = useState<AudioAsset[]>([]);
  const [segmentState, setSegmentState] = useState(emptyReaderSegmentState());
  const [anchorState, setAnchorState] = useState(emptyReaderAnchorState());
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [requestedPdfPage, setRequestedPdfPage] = useState(1);
  const [pdfScale, setPdfScale] = useState(1.1);
  const [fontScale, setFontScale] = useState(100);
  const [requestedLocator, setRequestedLocator] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readAlong = useReadAlongController({
    audioAssets,
    anchorsBySegment: anchorState.anchorsBySegment,
    anchorsByTime: anchorState.anchorsByTime,
    segmentIndexMap: segmentState.segmentIndexMap,
  });
  const { pausePlayback } = readAlong;
  const tts = useTtsController();

  const loadSegments = useCallback(
    async (chapters: Chapter[]) => {
      setSegmentState(emptyReaderSegmentState("loading"));

      try {
        const bookLevelPayload = await apiOptional<ReaderSegmentResponse>(`/books/${bookId}/segments`);
        const baseSegments = normalizeReaderSegments(bookLevelPayload);
        const chaptersWithSegments = new Set(
          baseSegments.map((segment) => segment.chapter_id).filter((chapterId): chapterId is string => Boolean(chapterId))
        );
        const missingChapters = chapters.filter((chapter) => !chaptersWithSegments.has(chapter.id));

        const chapterPayloads = await Promise.all(
          missingChapters.map(async (chapter) => {
            const payload = await apiOptional<ReaderSegmentResponse>(`/books/${bookId}/segments/${chapter.id}`);
            return normalizeReaderSegments(payload, chapter.id);
          })
        );

        const nextSegments = [...baseSegments, ...chapterPayloads.flat()];
        setSegmentState(createReaderSegmentState(nextSegments));
      } catch (nextError) {
        setSegmentState(
          emptyReaderSegmentState(
            "error",
            nextError instanceof Error ? nextError.message : "Segment data is unavailable."
          )
        );
      }
    },
    [bookId]
  );

  const loadAnchors = useCallback(async () => {
    setAnchorState(emptyReaderAnchorState("loading"));

    try {
      const payload = await apiOptional<ReaderAnchorResponse>(`/books/${bookId}/anchors`);
      const anchors = normalizeReaderAnchors(payload);
      setAnchorState(createReaderAnchorState(anchors));
    } catch (nextError) {
      setAnchorState(
        emptyReaderAnchorState(
          "error",
          nextError instanceof Error ? nextError.message : "Anchor data is unavailable."
        )
      );
    }
  }, [bookId]);

  const loadReader = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      setSegmentState(emptyReaderSegmentState("idle"));
      setAnchorState(emptyReaderAnchorState("idle"));

      const book = await api<Book>(`/library/books/${bookId}`);
      setAudioAssets(book.audio_assets || []);

      const applyShellProgress = (shell: ReaderContent, nextProgress: ReadingProgress) => {
        setContent(shell);
        setProgress(nextProgress);
        if (shell.source_type === "pdf") {
          const initialPage = pageFromLocator(nextProgress.current_locator);
          setCurrentPage(initialPage);
          setRequestedPdfPage(initialPage);
          setRequestedLocator(null);
          setActiveChapterIndex(Math.max(chapterIndexForPage(asReaderChapters(shell.chapters), initialPage), 0));
        } else {
          const initialLocator = nextProgress.current_locator || shell.chapters[0]?.start_locator || null;
          setRequestedLocator(initialLocator);
          setRequestedPdfPage(1);
          const chapterIndex = shell.chapters.findIndex((chapter) => chapter.start_locator === initialLocator);
          setActiveChapterIndex(chapterIndex >= 0 ? chapterIndex : 0);
        }
      };

      const quick = readerContentFromLibraryBook(book);
      if (quick) {
        const nextProgress = progressFromBook(book, bookId);
        setContent(quick);
        setProgress(nextProgress);
        if (quick.source_type === "pdf") {
          const initialPage = pageFromLocator(nextProgress.current_locator);
          setCurrentPage(initialPage);
          setRequestedPdfPage(initialPage);
          setRequestedLocator(null);
          setActiveChapterIndex(Math.max(chapterIndexForPage(asReaderChapters(quick.chapters), initialPage), 0));
        } else {
          const initialLocator = nextProgress.current_locator || null;
          setRequestedLocator(initialLocator);
          setRequestedPdfPage(1);
          const chapterIndex = quick.chapters.findIndex((ch) => ch.start_locator === initialLocator);
          setActiveChapterIndex(chapterIndex >= 0 ? chapterIndex : 0);
        }
        if (!quick.chapters_pending) {
          void Promise.allSettled([loadSegments(asReaderChapters(quick.chapters)), loadAnchors()]);
        } else {
          void loadAnchors();
        }
        setIsLoading(false);

        void (async () => {
          try {
            const [shell, serverProgress] = await Promise.all([
              api<ReaderContent>(`/books/${bookId}/shell`),
              api<ReadingProgress>(`/books/${bookId}/progress`),
            ]);
            applyShellProgress(shell, serverProgress);
            if (!shell.chapters_pending) {
              void loadSegments(asReaderChapters(shell.chapters));
            } else {
              try {
                const full = await api<ReaderContent>(`/books/${bookId}/content`);
                applyShellProgress(full, serverProgress);
                void loadSegments(asReaderChapters(full.chapters));
              } catch (e) {
                console.warn("Background chapter index failed:", e);
              }
            }
          } catch (e) {
            console.warn("Reader server sync failed:", e);
          }
        })();
        return;
      }

      const [shell, nextProgress] = await Promise.all([
        api<ReaderContent>(`/books/${bookId}/shell`),
        api<ReadingProgress>(`/books/${bookId}/progress`),
      ]);

      applyShellProgress(shell, nextProgress);

      if (!shell.chapters_pending) {
        void Promise.allSettled([loadSegments(asReaderChapters(shell.chapters)), loadAnchors()]);
      } else {
        void loadAnchors();
        void (async () => {
          try {
            const full = await api<ReaderContent>(`/books/${bookId}/content`);
            setContent(full);
            void loadSegments(asReaderChapters(full.chapters));
          } catch (e) {
            console.warn("Background chapter index failed:", e);
          }
        })();
      }
    } catch (nextError) {
      const msg =
        nextError instanceof Error &&
        (nextError.name === "AbortError" || nextError.message?.includes("fetch"))
          ? "Connection timed out. Make sure the backend is running at http://localhost:8000"
          : nextError instanceof Error
            ? nextError.message
            : "Failed to load reader.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [bookId, loadAnchors, loadSegments]);

  useEffect(() => {
    void loadReader();

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [loadReader]);

  const saveProgress = useCallback((currentLocator: string, completionPercent: number) => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    setProgress((previous) =>
      previous
        ? { ...previous, current_locator: currentLocator, completion_percent: completionPercent }
        : null
    );

    saveTimeoutRef.current = setTimeout(() => {
      void api<ReadingProgress>(`/books/${bookId}/progress`, {
        method: "PATCH",
        body: JSON.stringify({
          current_locator: currentLocator,
          completion_percent: completionPercent,
        }),
      });
    }, 300);
  }, [bookId]);

  const chapters = useMemo(() => content?.chapters || [], [content]);
  const activeChapter = chapters[activeChapterIndex] || chapters[0];

  const onTtsSpeak = useCallback(() => {
    pausePlayback();
    const ch = chapters[activeChapterIndex];
    if (!ch || !content) return;

    if (content.source_type === "pdf") {
      const paras = segmentState.segments
        .filter((s) => s.segment_type === "paragraph")
        .filter((s) => {
          const p = s.page ?? primaryPdfPageFromLocator(s.locator || s.start_locator);
          return p != null && p === currentPage;
        })
        .sort((a, b) => a.order_index - b.order_index);
      const text = paras.map((p) => p.text).join("\n\n").trim();
      tts.speak(text || "No extracted text to read on this page.");
      return;
    }

    const paras = segmentState.segments
      .filter((s) => s.segment_type === "paragraph" && s.chapter_id === ch.id)
      .sort((a, b) => a.order_index - b.order_index);
    const text = paras.map((p) => p.text).join("\n\n").trim();
    tts.speak(text || "No text for this chapter.");
  }, [
    activeChapterIndex,
    chapters,
    content,
    currentPage,
    pausePlayback,
    segmentState.segments,
    tts.speak,
  ]);
  const chapterSegmentMeta = useMemo(
    () => buildChapterSegmentMeta(chapters, segmentState.segmentsByChapter),
    [chapters, segmentState.segmentsByChapter]
  );

  const requestPdfPage = useCallback(
    (page: number) => {
      const safePage = pageCount > 0 ? Math.max(1, Math.min(page, pageCount)) : Math.max(1, page);
      setCurrentPage(safePage);
      setRequestedPdfPage(safePage);

      const chapterIndex = chapterIndexForPage(chapters, safePage);
      if (chapterIndex >= 0) {
        setActiveChapterIndex(chapterIndex);
      }
    },
    [chapters, pageCount]
  );

  const selectChapter = useCallback((chapter: Chapter, index: number) => {
    setActiveChapterIndex(index);

    if (content?.source_type === "pdf") {
      requestPdfPage(pageFromLocator(chapter.start_locator));
      return;
    }

    setRequestedLocator(chapter.start_locator);
  }, [content?.source_type, requestPdfPage]);

  const goToPreviousChapter = () => {
    if (activeChapterIndex > 0 && chapters[activeChapterIndex - 1]) {
      selectChapter(chapters[activeChapterIndex - 1], activeChapterIndex - 1);
    }
  };

  const goToNextChapter = () => {
    if (activeChapterIndex < chapters.length - 1 && chapters[activeChapterIndex + 1]) {
      selectChapter(chapters[activeChapterIndex + 1], activeChapterIndex + 1);
    }
  };

  const subtitle = content?.source_type === "pdf" ? "PDF reading view" : "EPUB reading view";

  const handlePdfVisiblePageChange = useCallback(
    (page: number) => {
      setCurrentPage(page);

      const chapterIndex = chapterIndexForPage(chapters, page);
      if (chapterIndex >= 0) {
        setActiveChapterIndex(chapterIndex);
      }

      saveProgress(`page:${page}`, pageCount > 0 ? (page / pageCount) * 100 : 0);
    },
    [chapters, pageCount, saveProgress]
  );

  const handleEpubRelocate = useCallback(
    ({ locator, percent, href }: { locator: string; percent: number; href?: string }) => {
      if (href) {
        const nextIndex = chapters.findIndex((chapter) => chapter.start_locator === href);
        if (nextIndex >= 0) {
          setActiveChapterIndex(nextIndex);
        }
      }

      saveProgress(locator, percent);
    },
    [chapters, saveProgress]
  );

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cream-300 border-t-coral-500" />
          <p className="text-[13px] text-charcoal-500">Opening your reading session…</p>
        </div>
      </div>
    );
  }

  if (error || !content) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 px-6">
        <div className="max-w-sm rounded-2xl border border-cream-200 bg-white p-8 text-center shadow-card-lg animate-fade-in">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-coral-50">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="text-coral-500">
              <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10 6.5v4M10 13v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="font-display text-lg font-semibold text-charcoal-900">Unable to open</h2>
          <p className="mt-1.5 text-[13px] text-coral-600">{error || "Reader content could not be loaded."}</p>
          <Link
            href="/library"
            className="mt-4 inline-flex rounded-lg border border-cream-200 bg-white px-4 py-2 text-[13px] font-medium text-charcoal-900 shadow-card-sm transition hover:border-cream-300"
          >
            Back to Library
          </Link>
        </div>
      </div>
    );
  }

  const btnClass = "flex h-8 items-center justify-center rounded-lg border border-cream-200 bg-white px-2.5 text-[12px] font-medium text-charcoal-600 shadow-card-sm transition hover:border-cream-300 hover:text-charcoal-900 disabled:opacity-30 disabled:cursor-not-allowed";
  const badgeClass = "flex h-8 items-center rounded-lg border border-cream-200 bg-white px-2.5 text-[12px] tabular-nums text-charcoal-500 shadow-card-sm";

  const audioControls = (
    <ReaderAudioControls
      canPlayAudio={readAlong.canPlayAudio}
      canReadAlong={readAlong.canReadAlong}
      followAudioEnabled={readAlong.followAudioEnabled}
      isPlaying={readAlong.isPlaying}
      label={readAlong.activeAudioAssetLabel}
      onSeekBack={() => readAlong.seekBy(-15)}
      onSeekForward={() => readAlong.seekBy(15)}
      onToggleFollow={() => readAlong.setFollowAudioEnabled((value) => !value)}
      onTogglePlayback={readAlong.togglePlayback}
      tts={
        tts.supported
          ? {
              available: true,
              ready: tts.ready,
              loadingEngines: tts.loadingEngines,
              speaking: tts.speaking,
              paused: tts.paused,
              loading: tts.loading,
              progress: tts.progress,
              error: tts.error,
              engines: tts.engines,
              engineId: tts.engineId,
              voices: tts.voices,
              voiceId: tts.voiceId,
              rate: tts.rate,
              pitch: tts.pitch,
              volume: tts.volume,
              piperRecommendedVoices: tts.piperRecommendedVoices,
              piperDownloadingId: tts.piperDownloadingId,
              onSpeak: onTtsSpeak,
              onToggle: tts.toggle,
              onStop: tts.stop,
              onSkip: tts.skip,
              onEngineChange: tts.setEngineId,
              onVoiceChange: tts.setVoiceId,
              onRateChange: tts.setRate,
              onPitchChange: tts.setPitch,
              onVolumeChange: tts.setVolume,
              onDownloadPiperVoice: tts.downloadPiperVoice,
            }
          : undefined
      }
    />
  );

  const controls =
    content.source_type === "pdf" ? (
      <div className="flex flex-wrap items-center gap-1.5">
        {audioControls}
        <button type="button" onClick={() => requestPdfPage(currentPage - 1)} disabled={currentPage <= 1} className={btnClass}>Prev</button>
        <div className={badgeClass}>Page {currentPage}/{pageCount}</div>
        <button type="button" onClick={() => requestPdfPage(currentPage + 1)} disabled={currentPage >= pageCount} className={btnClass}>Next</button>
        <button type="button" onClick={() => setPdfScale((value) => Math.max(0.8, value - 0.1))} className={btnClass}>−</button>
        <div className={badgeClass}>{Math.round(pdfScale * 100)}%</div>
        <button type="button" onClick={() => setPdfScale((value) => Math.min(2, value + 0.1))} className={btnClass}>+</button>
      </div>
    ) : (
      <div className="flex flex-wrap items-center gap-1.5">
        {audioControls}
        <button type="button" onClick={() => setFontScale((value) => Math.max(80, value - 10))} className={btnClass}>A−</button>
        <div className={badgeClass}>Text {fontScale}%</div>
        <button type="button" onClick={() => setFontScale((value) => Math.min(160, value + 10))} className={btnClass}>A+</button>
      </div>
    );

  return (
    <ReaderLayout
      header={
        <ReaderHeader
          title={content.title}
          subtitle={subtitle}
          chapterLabel={activeChapter?.title || "Start reading"}
          percent={progress?.completion_percent || 0}
          canGoPrev={activeChapterIndex > 0}
          canGoNext={activeChapterIndex < chapters.length - 1}
          onPrevChapter={goToPreviousChapter}
          onNextChapter={goToNextChapter}
          controls={controls}
          banner={
            content.chapters_pending
              ? "Indexing chapters in the background — you can read the PDF now. The sidebar will update when ready."
              : null
          }
        />
      }
      sidebar={
        <ChapterSidebar
          chapters={chapters}
          activeIndex={activeChapterIndex}
          segmentMetaByChapter={chapterSegmentMeta}
          onSelect={selectChapter}
        />
      }
      pane={
        content.source_type === "pdf" ? (
          <PDFReaderPane
            activeSegmentId={readAlong.activeSegmentId}
            anchorsBySegment={anchorState.anchorsBySegment}
            canAutoFollow={readAlong.canAutoFollow}
            chapters={chapters}
            fileUrl={apiUrl(content.file_url)}
            followAudioEnabled={readAlong.followAudioEnabled}
            onManualInteraction={readAlong.noteManualScroll}
            segments={segmentState.segments}
            segmentsByChapter={segmentState.segmentsByChapter}
            requestedPage={requestedPdfPage}
            scale={pdfScale}
            onDocumentLoad={(pages) => {
              setPageCount(pages);
              const clampedPage = Math.min(currentPage, pages);
              if (clampedPage !== currentPage) {
                setCurrentPage(clampedPage);
                setRequestedPdfPage(clampedPage);
              }
            }}
            onVisiblePageChange={handlePdfVisiblePageChange}
          />
        ) : (
          <EPUBReaderPane
            activeSegmentId={readAlong.activeSegmentId}
            anchorsBySegment={anchorState.anchorsBySegment}
            canAutoFollow={readAlong.canAutoFollow}
            chapters={chapters}
            fileUrl={apiUrl(content.file_url)}
            followAudioEnabled={readAlong.followAudioEnabled}
            onManualInteraction={readAlong.noteManualScroll}
            segmentsByChapter={segmentState.segmentsByChapter}
            onSegmentSeek={readAlong.seekToSegment}
            requestedLocator={requestedLocator}
            fontScale={fontScale}
            onRelocate={handleEpubRelocate}
          />
        )
      }
    />
  );
}
