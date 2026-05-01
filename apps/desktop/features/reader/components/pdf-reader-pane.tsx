"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { Chapter, ReaderAnchor, ReaderSegment } from "../types";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

/** How many pages above/below the viewport anchor stay mounted as real PDF pages. */
const PAGE_BUFFER = 2;

type PDFReaderPaneProps = {
  activeSegmentId: string | null;
  anchorsBySegment: Record<string, ReaderAnchor[]>;
  canAutoFollow: () => boolean;
  fileUrl: string;
  followAudioEnabled: boolean;
  chapters: Chapter[];
  onManualInteraction: () => void;
  segments: ReaderSegment[];
  segmentsByChapter: Record<string, ReaderSegment[]>;
  requestedPage: number;
  scale: number;
  onDocumentLoad: (pages: number) => void;
  onVisiblePageChange: (page: number) => void;
};

function pageFromLocator(locator: string | null) {
  if (!locator?.startsWith("page:")) return null;
  const [pageToken] = locator.split("#");
  const page = Number(pageToken.replace("page:", ""));
  return Number.isFinite(page) && page > 0 ? page : null;
}

function chapterForPage(chapters: Chapter[], pageNumber: number) {
  return chapters.find((chapter) => {
    const startPage = pageFromLocator(chapter.start_locator);
    const endPage = pageFromLocator(chapter.end_locator);
    if (!startPage || !endPage) return false;
    return pageNumber >= startPage && pageNumber <= endPage;
  });
}

function segmentsForPage(
  pageNumber: number,
  chapters: Chapter[],
  segments: ReaderSegment[],
  segmentsByChapter: Record<string, ReaderSegment[]>
): ReaderSegment[] {
  const activeChapter = chapterForPage(chapters, pageNumber);
  return segments.filter((segment) => {
    if (segment.segment_type === "sentence") return false;
    if (segment.page === pageNumber) return true;
    const locatorPage = pageFromLocator(segment.locator || segment.start_locator);
    if (locatorPage === pageNumber) return true;
    if (!activeChapter?.id) return false;
    return Boolean(segmentsByChapter[activeChapter.id]?.some((cs) => cs.id === segment.id));
  });
}

export function PDFReaderPane({
  activeSegmentId,
  anchorsBySegment,
  canAutoFollow,
  fileUrl,
  followAudioEnabled,
  chapters,
  onManualInteraction,
  segments,
  segmentsByChapter,
  requestedPage,
  scale,
  onDocumentLoad,
  onVisiblePageChange,
}: PDFReaderPaneProps) {
  const documentOptions = useMemo(() => ({ cMapUrl: "cmaps/" }), []);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lastReportedPageRef = useRef(0);
  const activePageRef = useRef<HTMLDivElement | null>(null);
  const onVisiblePageChangeRef = useRef(onVisiblePageChange);
  const [pageCount, setPageCount] = useState(0);
  /** Page index used to center the render window (scroll + TOC). */
  const [anchorPage, setAnchorPage] = useState(1);
  /** Measured slot height from first rendered PDF page (px). */
  const [slotHeightPx, setSlotHeightPx] = useState<number | null>(null);

  const estimatedSlotPx = Math.round(1056 * scale);

  useEffect(() => {
    onVisiblePageChangeRef.current = onVisiblePageChange;
  }, [onVisiblePageChange]);

  useEffect(() => {
    pageRefs.current = [];
    lastReportedPageRef.current = 0;
    setPageCount(0);
    setSlotHeightPx(null);
    setAnchorPage(1);
  }, [fileUrl]);

  useEffect(() => {
    if (!pageCount) return;
    const next = Math.max(1, Math.min(pageCount, requestedPage));
    setAnchorPage((prev) => (prev === next ? prev : next));
  }, [requestedPage, pageCount]);

  const windowRange = useMemo(() => {
    if (!pageCount) return { start: 1, end: 0 };
    const center = Math.max(1, Math.min(pageCount, anchorPage));
    const start = Math.max(1, center - PAGE_BUFFER);
    const end = Math.min(pageCount, center + PAGE_BUFFER);
    return { start, end };
  }, [anchorPage, pageCount]);

  useEffect(() => {
    if (!pageCount || !requestedPage) return;
    const nextTarget = pageRefs.current[requestedPage - 1];
    if (!nextTarget) return;
    nextTarget.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pageCount, requestedPage]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !pageCount) return;
    let frame = 0;

    const updateVisiblePage = () => {
      cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const containerRect = container.getBoundingClientRect();
        const viewportCenter = containerRect.top + containerRect.height * 0.35;
        let closestPage = 1;
        let closestDistance = Number.POSITIVE_INFINITY;

        pageRefs.current.forEach((node, index) => {
          if (!node) return;
          const rect = node.getBoundingClientRect();
          if (rect.height < 8) return;
          const pageCenter = rect.top + rect.height / 2;
          const distance = Math.abs(pageCenter - viewportCenter);
          if (distance < closestDistance) {
            closestDistance = distance;
            closestPage = index + 1;
          }
        });

        if (closestPage !== lastReportedPageRef.current) {
          lastReportedPageRef.current = closestPage;
          onVisiblePageChangeRef.current(closestPage);
        }

        setAnchorPage((prev) => {
          const next = Math.max(1, Math.min(pageCount, closestPage));
          return prev === next ? prev : next;
        });
      });
    };

    updateVisiblePage();
    container.addEventListener("scroll", updateVisiblePage, { passive: true });
    window.addEventListener("resize", updateVisiblePage);
    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener("scroll", updateVisiblePage);
      window.removeEventListener("resize", updateVisiblePage);
    };
  }, [pageCount, scale]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleManualInteraction = () => onManualInteraction();
    container.addEventListener("wheel", handleManualInteraction, { passive: true });
    container.addEventListener("pointerdown", handleManualInteraction);
    container.addEventListener("touchstart", handleManualInteraction, { passive: true });
    return () => {
      container.removeEventListener("wheel", handleManualInteraction);
      container.removeEventListener("pointerdown", handleManualInteraction);
      container.removeEventListener("touchstart", handleManualInteraction);
    };
  }, [onManualInteraction]);

  useEffect(() => {
    if (activePageRef.current) {
      activePageRef.current.removeAttribute("data-readalong-active");
    }

    if (!activeSegmentId) {
      activePageRef.current = null;
      return;
    }

    const nextActivePage =
      pageRefs.current.find((node) => node?.dataset.segmentIds?.split(" ").includes(activeSegmentId)) || null;

    if (!nextActivePage) {
      activePageRef.current = null;
      return;
    }

    nextActivePage.setAttribute("data-readalong-active", "true");
    activePageRef.current = nextActivePage;

    if (!followAudioEnabled || !canAutoFollow()) return;

    const container = containerRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const pageRect = nextActivePage.getBoundingClientRect();
    const upperBand = containerRect.top + containerRect.height * 0.2;
    const lowerBand = containerRect.top + containerRect.height * 0.78;

    if (pageRect.top >= upperBand && pageRect.bottom <= lowerBand) return;

    const targetTop = container.scrollTop + (pageRect.top - containerRect.top) - container.clientHeight * 0.22;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  }, [activeSegmentId, canAutoFollow, followAudioEnabled]);

  const captureSlotHeight = useCallback(
    (page: { getViewport: (opts: { scale: number }) => { height: number } }) => {
      setSlotHeightPx((prev) => {
        if (prev != null) return prev;
        try {
          const h = page.getViewport({ scale }).height;
          return Number.isFinite(h) ? Math.ceil(h) + 4 : null;
        } catch {
          return null;
        }
      });
    },
    []
  );

  const slotMinHeight = slotHeightPx ?? estimatedSlotPx;

  return (
    <div ref={containerRef} className="editorial-scroll h-full w-full min-w-0 overflow-y-auto bg-cream-100 px-6 py-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-6">
        <Document
          file={fileUrl}
          options={documentOptions}
          loading={
            <div className="py-24 text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-cream-300 border-t-coral-500" />
              <p className="mt-3 text-[12px] text-cream-500">Preparing PDF…</p>
            </div>
          }
          error={
            <div className="flex flex-col items-center py-24 text-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-coral-400">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
                <path d="M12 8v4M12 14v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <p className="mt-2 text-[13px] text-coral-600">Unable to render this PDF.</p>
            </div>
          }
          onLoadSuccess={({ numPages }) => {
            setPageCount(numPages);
            onDocumentLoad(numPages);
          }}
        >
          {pageCount > 0
            ? Array.from({ length: pageCount }, (_, index) => {
                const pageNumber = index + 1;
                const inWindow = pageNumber >= windowRange.start && pageNumber <= windowRange.end;
                const activeChapter = chapterForPage(chapters, pageNumber);
                const pageSegments = inWindow
                  ? segmentsForPage(pageNumber, chapters, segments, segmentsByChapter)
                  : [];

                return (
                  <div
                    key={pageNumber}
                    ref={(node) => {
                      pageRefs.current[index] = node;
                    }}
                    data-page-number={pageNumber}
                    data-chapter-id={activeChapter?.id || undefined}
                    data-segment-count={pageSegments.length}
                    data-segment-ids={pageSegments.map((s) => s.id).join(" ") || undefined}
                    className="scroll-mt-6 flex w-full shrink-0 justify-center"
                    style={{ minHeight: slotMinHeight }}
                  >
                    {inWindow ? (
                      <div className="pdf-page-shell relative max-w-full overflow-hidden rounded-lg border border-cream-200 bg-white shadow-card">
                        <Page
                          pageNumber={pageNumber}
                          scale={scale}
                          renderAnnotationLayer={false}
                          renderTextLayer
                          className="pdf-reader-page"
                          onLoadSuccess={captureSlotHeight}
                        />
                        {pageSegments.length > 0 ? (
                          <div className="sr-only" aria-hidden="true">
                            {pageSegments.map((segment) => {
                              const segmentAnchors = anchorsBySegment[segment.id] || [];
                              const firstAnchor = segmentAnchors[0];
                              const lastAnchor = segmentAnchors[segmentAnchors.length - 1];
                              return (
                                <span
                                  key={segment.id}
                                  data-segment-id={segment.id}
                                  data-segment-locator={segment.locator || segment.start_locator || undefined}
                                  data-segment-order={segment.order_index}
                                  data-segment-chapter-id={segment.chapter_id || undefined}
                                  data-anchor-start={firstAnchor?.start_time}
                                  data-anchor-end={lastAnchor?.end_time}
                                />
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div
                        className="flex w-full max-w-[min(100%,48rem)] items-center justify-center rounded-lg border border-dashed border-cream-300/80 bg-cream-50/50"
                        style={{ minHeight: slotMinHeight }}
                        aria-hidden
                      />
                    )}
                  </div>
                );
              })
            : null}
        </Document>
      </div>
    </div>
  );
}
