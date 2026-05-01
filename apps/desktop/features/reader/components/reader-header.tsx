import Link from "next/link";
import { ReactNode } from "react";

import { ReadingProgressIndicator } from "./reading-progress-indicator";

type ReaderHeaderProps = {
  title: string;
  subtitle: string;
  chapterLabel: string;
  percent: number;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  controls?: ReactNode;
  /** Optional status line under the header row */
  banner?: string | null;
};

export function ReaderHeader({
  title,
  subtitle,
  chapterLabel,
  percent,
  canGoPrev,
  canGoNext,
  onPrevChapter,
  onNextChapter,
  controls,
  banner,
}: ReaderHeaderProps) {
  const btnClass =
    "flex h-8 items-center justify-center rounded-lg border border-cream-200 bg-white px-2.5 text-[12px] font-medium text-charcoal-600 shadow-card-sm transition hover:border-cream-300 hover:text-charcoal-900 disabled:opacity-30 disabled:cursor-not-allowed";

  return (
    <header className="z-10 w-full shrink-0 border-b border-cream-200 bg-white/80 backdrop-blur-md">
      {/* Top progress bar */}
      <div className="h-0.5 w-full bg-cream-200">
        <div
          className="h-full bg-coral-500/60 transition-all duration-500"
          style={{ width: `${Math.max(0, Math.min(percent, 100))}%` }}
        />
      </div>

      <div className="flex w-full min-w-0 items-center justify-between gap-4 px-4 py-2.5">
        {/* Back + Title */}
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-2">
          <Link
            href="/library"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cream-200 bg-white text-charcoal-500 shadow-card-sm transition hover:border-cream-300 hover:text-charcoal-900"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 2L4 7l5 5" />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[13px] font-semibold text-charcoal-900">{title}</h1>
            <p className="truncate text-[11px] text-charcoal-500">
              {chapterLabel}
            </p>
          </div>
        </div>

        {/* Controls — pinned to the right edge of the window */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          <button type="button" onClick={onPrevChapter} disabled={!canGoPrev} className={btnClass}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 1L3 6l5 5" />
            </svg>
          </button>
          <button type="button" onClick={onNextChapter} disabled={!canGoNext} className={btnClass}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 1l5 5-5 5" />
            </svg>
          </button>
          <div className="mx-1 h-4 w-px bg-cream-200" />
          {controls}
          <ReadingProgressIndicator percent={percent} />
        </div>
      </div>
      {banner ? (
        <div className="w-full border-t border-amber-200/80 bg-amber-50/90 px-4 py-1.5 text-center text-[11px] text-amber-950">
          {banner}
        </div>
      ) : null}
    </header>
  );
}
