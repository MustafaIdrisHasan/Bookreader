"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Chapter, ReaderAnchor, ReaderSegment } from "../types";

type EPUBReaderPaneProps = {
  activeSegmentId: string | null;
  anchorsBySegment: Record<string, ReaderAnchor[]>;
  canAutoFollow: () => boolean;
  chapters: Chapter[];
  fileUrl: string;
  followAudioEnabled: boolean;
  onManualInteraction: () => void;
  onSegmentSeek: (segmentId: string) => void;
  segmentsByChapter: Record<string, ReaderSegment[]>;
  requestedLocator: string | null;
  fontScale: number;
  onRelocate: (payload: { locator: string; percent: number; href?: string }) => void;
};

function normalizeLocatorBase(locator: string | null | undefined) {
  if (!locator) return null;
  return locator.split("#")[0]?.replace(/^\/+/, "").toLowerCase() || null;
}

function chapterForHref(chapters: Chapter[], href?: string | null, fallbackLocator?: string | null) {
  const normalizedHref = normalizeLocatorBase(href) || normalizeLocatorBase(fallbackLocator);
  if (!normalizedHref) return null;
  return (
    chapters.find((chapter) => {
      const chapterHref = normalizeLocatorBase(chapter.start_locator);
      return Boolean(
        chapterHref &&
          (normalizedHref === chapterHref ||
            normalizedHref.endsWith(chapterHref) ||
            chapterHref.endsWith(normalizedHref))
      );
    }) || null
  );
}

function clearSegmentAttributes(root: ParentNode) {
  root.querySelectorAll("[data-segment-id]").forEach((element) => {
    element.removeAttribute("data-segment-id");
    element.removeAttribute("data-segment-order");
    element.removeAttribute("data-segment-locator");
    element.removeAttribute("data-segment-chapter-id");
    element.removeAttribute("data-anchor-start");
    element.removeAttribute("data-anchor-end");
    element.removeAttribute("data-readalong-active");
  });
}

export function EPUBReaderPane({
  activeSegmentId,
  anchorsBySegment,
  canAutoFollow,
  chapters,
  fileUrl,
  followAudioEnabled,
  onManualInteraction,
  onSegmentSeek,
  segmentsByChapter,
  requestedLocator,
  fontScale,
  onRelocate,
}: EPUBReaderPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renditionRef = useRef<any>(null);
  const bookRef = useRef<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const activeElementsRef = useRef<HTMLElement[]>([]);

  const withEpubDocuments = useCallback((callback: (document: Document) => void) => {
    const frames = Array.from(containerRef.current?.querySelectorAll("iframe") || []) as HTMLIFrameElement[];
    frames.forEach((frame) => {
      const document = frame.contentDocument;
      if (document?.body) callback(document);
    });
  }, []);

  const ensureReadAlongStyles = useCallback((document: Document) => {
    if (document.getElementById("booksync-readalong-style")) return;
    const style = document.createElement("style");
    style.id = "booksync-readalong-style";
    style.textContent = `
      [data-segment-id][data-anchor-start] { cursor: pointer; }
      [data-readalong-active="true"] {
        background: rgba(201, 107, 91, 0.10);
        box-shadow: inset 3px 0 0 0 rgba(201, 107, 91, 0.50);
        border-radius: 4px;
        transition: background-color 200ms ease, box-shadow 200ms ease;
      }
    `;
    document.head.appendChild(style);
  }, []);

  /** Undo per-file publisher CSS so every spine uses the same centered column + text flow. */
  const ensureLayoutNormalizeStyles = useCallback((document: Document) => {
    if (document.getElementById("booksync-layout-style")) return;
    const style = document.createElement("style");
    style.id = "booksync-layout-style";
    style.textContent = `
      html {
        min-height: 100%;
      }
      body {
        margin: 0 auto !important;
        max-width: 42.5rem !important;
        width: 100% !important;
        box-sizing: border-box !important;
        padding: 2.5rem clamp(1rem, 4vw, 2.75rem) 5rem !important;
        text-align: start !important;
      }
      body * {
        box-sizing: border-box;
      }
      body > * {
        margin-left: auto !important;
        margin-right: auto !important;
        max-width: 100% !important;
      }
      p, li, blockquote, pre, td, th, dd, dt {
        text-align: start !important;
      }
      h1, h2, h3, h4, h5, h6 {
        text-align: start !important;
      }
      img, svg, video {
        max-width: 100% !important;
        height: auto !important;
      }
    `;
    document.head.appendChild(style);
  }, []);

  const applySegmentAttributesToDocument = useCallback(
    (document: Document, href?: string | null) => {
      if (!document.body) return;
      clearSegmentAttributes(document);
      ensureLayoutNormalizeStyles(document);
      ensureReadAlongStyles(document);

      const chapter = chapterForHref(chapters, href, requestedLocator);
      const chapterSegments = chapter
        ? (segmentsByChapter[chapter.id] || []).filter((s) => s.segment_type !== "sentence")
        : [];
      const blockElements = Array.from(document.body.querySelectorAll("p, li, blockquote"));

      document.body.setAttribute("data-chapter-id", chapter?.id || "");
      document.body.setAttribute("data-chapter-locator", chapter?.start_locator || "");
      document.body.setAttribute("data-segment-count", `${chapterSegments.length}`);

      if (!document.body.dataset.readalongBound) {
        document.body.dataset.readalongBound = "true";
        document.addEventListener("click", (event) => {
          const target = event.target instanceof Element ? event.target.closest("[data-segment-id][data-anchor-start]") : null;
          const segmentId = target?.getAttribute("data-segment-id");
          if (segmentId) onSegmentSeek(segmentId);
        });
        document.addEventListener("wheel", onManualInteraction, { passive: true });
        document.addEventListener("pointerdown", onManualInteraction);
        document.addEventListener("touchstart", onManualInteraction, { passive: true });
        document.addEventListener("keydown", onManualInteraction);
      }

      blockElements.forEach((element, index) => {
        const segment = chapterSegments[index];
        if (!segment) return;
        element.setAttribute("data-segment-id", segment.id);
        element.setAttribute("data-segment-order", `${segment.order_index}`);
        if (segment.locator || segment.start_locator) {
          element.setAttribute("data-segment-locator", segment.locator || segment.start_locator || "");
        }
        if (segment.chapter_id) {
          element.setAttribute("data-segment-chapter-id", segment.chapter_id);
        }
        const segmentAnchors = anchorsBySegment[segment.id] || [];
        const firstAnchor = segmentAnchors[0];
        const lastAnchor = segmentAnchors[segmentAnchors.length - 1];
        if (firstAnchor) element.setAttribute("data-anchor-start", `${firstAnchor.start_time}`);
        if (lastAnchor) element.setAttribute("data-anchor-end", `${lastAnchor.end_time}`);
      });
    },
    [
      anchorsBySegment,
      chapters,
      ensureLayoutNormalizeStyles,
      ensureReadAlongStyles,
      onManualInteraction,
      onSegmentSeek,
      requestedLocator,
      segmentsByChapter,
    ]
  );

  const applySegmentAttributes = useCallback(
    (href?: string | null) => {
      withEpubDocuments((document) => {
        const documentHref = document.body?.getAttribute("data-chapter-locator") || href || requestedLocator;
        applySegmentAttributesToDocument(document, documentHref);
      });
    },
    [applySegmentAttributesToDocument, requestedLocator, withEpubDocuments]
  );

  useEffect(() => {
    let active = true;

    async function mountBook() {
      setIsLoading(true);
      const epubModule = await import("epubjs");
      const epubFactory = epubModule.default;

      if (!containerRef.current || !active) return;

      bookRef.current?.destroy?.();
      bookRef.current = epubFactory(fileUrl);
      renditionRef.current = bookRef.current.renderTo(containerRef.current, {
        width: "100%",
        height: "100%",
        manager: "continuous",
        flow: "scrolled-doc",
        spread: "none",
      });

      renditionRef.current.themes.default({
        body: {
          background: "#faf8f4",
          color: "#1c1c22",
          "font-family": "Georgia, Cambria, 'Times New Roman', Times, serif",
          "font-size": "1.05rem",
          "line-height": "1.9",
          margin: "0 auto",
          padding: "40px clamp(16px, 4vw, 44px) 80px",
          "max-width": "42.5rem",
          "text-align": "start",
        },
        p: { "margin-bottom": "1.1em", "text-align": "start" },
        h1: {
          "font-size": "2rem",
          "font-weight": "600",
          "margin-bottom": "1rem",
          "text-align": "start",
        },
        h2: {
          "font-size": "1.45rem",
          "font-weight": "600",
          "margin-bottom": "0.9rem",
          "text-align": "start",
        },
        h3: {
          "font-size": "1.2rem",
          "font-weight": "600",
          "margin-bottom": "0.75rem",
          "text-align": "start",
        },
      });

      renditionRef.current.themes.select("default");
      renditionRef.current.themes.fontSize(`${fontScale}%`);

      renditionRef.current.on("rendered", (section: any, view: any) => {
        const renderedDocument = view?.document as Document | undefined;
        if (renderedDocument) {
          window.requestAnimationFrame(() => applySegmentAttributesToDocument(renderedDocument, section?.href));
        }
      });

      renditionRef.current.on("relocated", (location: any) => {
        const locator = location?.start?.cfi || location?.start?.href || requestedLocator || "";
        const percent = typeof location?.start?.percentage === "number" ? location.start.percentage * 100 : 0;
        window.requestAnimationFrame(() => applySegmentAttributes(location?.start?.href));
        onRelocate({ locator, percent, href: location?.start?.href });
      });

      await renditionRef.current.display(requestedLocator || undefined);
      if (active) {
        window.requestAnimationFrame(() => applySegmentAttributes(requestedLocator));
        setIsLoading(false);
      }
    }

    void mountBook();

    return () => {
      active = false;
      renditionRef.current?.destroy?.();
      bookRef.current?.destroy?.();
    };
  }, [applySegmentAttributes, applySegmentAttributesToDocument, fileUrl, onRelocate, requestedLocator]);

  useEffect(() => {
    if (!renditionRef.current) return;
    renditionRef.current.themes.fontSize(`${fontScale}%`);
  }, [fontScale]);

  useEffect(() => {
    if (!renditionRef.current || !requestedLocator) return;
    void renditionRef.current.display(requestedLocator);
  }, [requestedLocator]);

  useEffect(() => {
    window.requestAnimationFrame(() => applySegmentAttributes(requestedLocator));
  }, [applySegmentAttributes, requestedLocator, segmentsByChapter]);

  useEffect(() => {
    activeElementsRef.current.forEach((el) => el.removeAttribute("data-readalong-active"));
    activeElementsRef.current = [];
    if (!activeSegmentId) return;

    window.requestAnimationFrame(() => {
      const nextActiveElements: HTMLElement[] = [];
      withEpubDocuments((document) => {
        ensureReadAlongStyles(document);
        document.querySelectorAll(`[data-segment-id="${activeSegmentId}"]`).forEach((el) => {
          if (el instanceof HTMLElement) {
            el.setAttribute("data-readalong-active", "true");
            nextActiveElements.push(el);
          }
        });
      });
      activeElementsRef.current = nextActiveElements;

      const primaryElement = nextActiveElements[0];
      if (!primaryElement || !followAudioEnabled || !canAutoFollow()) return;
      const ownerWindow = primaryElement.ownerDocument.defaultView;
      if (!ownerWindow) return;

      const rect = primaryElement.getBoundingClientRect();
      const upperBand = ownerWindow.innerHeight * 0.18;
      const lowerBand = ownerWindow.innerHeight * 0.78;
      if (rect.top >= upperBand && rect.bottom <= lowerBand) return;
      primaryElement.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [activeSegmentId, canAutoFollow, ensureLayoutNormalizeStyles, ensureReadAlongStyles, followAudioEnabled, withEpubDocuments]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.addEventListener("wheel", onManualInteraction, { passive: true });
    container.addEventListener("pointerdown", onManualInteraction);
    container.addEventListener("touchstart", onManualInteraction, { passive: true });
    return () => {
      container.removeEventListener("wheel", onManualInteraction);
      container.removeEventListener("pointerdown", onManualInteraction);
      container.removeEventListener("touchstart", onManualInteraction);
    };
  }, [onManualInteraction]);

  return (
    <div className="relative h-full overflow-hidden bg-cream-50">
      {isLoading ? (
        <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 border-b border-cream-200 bg-cream-50/95 px-6 py-2.5 text-[12px] text-cream-500 backdrop-blur-sm">
          <div className="h-3.5 w-3.5 animate-spin rounded-full border border-cream-300 border-t-coral-500" />
          Opening EPUB…
        </div>
      ) : null}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
