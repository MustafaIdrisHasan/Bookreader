"use client";

import Link from "next/link";

import { Book } from "../types";

type BookDetailsModalProps = {
  book: Book | null;
  onClose: () => void;
};

function fileNameFromPath(path: string | null) {
  if (!path) return null;
  const parts = path.replaceAll("\\", "/").split("/");
  return parts[parts.length - 1];
}

function formatDuration(seconds: number | null) {
  if (!seconds || !Number.isFinite(seconds)) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

const COVER_PALETTES = [
  { from: "#1c1c22", to: "#2a2a32" },
  { from: "#974a3d", to: "#c96b5b" },
  { from: "#6b5a4e", to: "#8b7a6e" },
  { from: "#3c5a4c", to: "#5a7a6a" },
  { from: "#4a3c5a", to: "#6a5a7a" },
  { from: "#3c4a5a", to: "#5a6a7a" },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

export function BookDetailsModal({ book, onClose }: BookDetailsModalProps) {
  if (!book) return null;

  const palette = COVER_PALETTES[hashString(book.title) % COVER_PALETTES.length];
  const initial = book.title.charAt(0).toUpperCase();
  const progressPercent = book.reading_progress?.completion_percent ?? 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-charcoal-950/40 p-6 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="w-full max-w-2xl animate-scale-in rounded-2xl border border-cream-200 bg-white shadow-card-xl" onClick={(e) => e.stopPropagation()}>
        {/* Cover header */}
        <div
          className="relative flex h-32 items-end rounded-t-2xl p-6"
          style={{ background: `linear-gradient(135deg, ${palette.from} 0%, ${palette.to} 100%)` }}
        >
          <span className="font-display text-7xl font-bold leading-none text-white/10">{initial}</span>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white/60 backdrop-blur-sm transition hover:bg-white/20 hover:text-white"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M1 1l10 10M11 1L1 11" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-5">
          <h2 className="font-display text-2xl font-semibold text-charcoal-900">{book.title}</h2>
          <p className="mt-1 text-[13px] text-charcoal-500">{book.author || "Unknown author"}</p>

          {/* Progress bar */}
          {progressPercent > 0 ? (
            <div className="mt-4 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream-200">
                <div className="h-full rounded-full bg-coral-500 transition-all" style={{ width: `${progressPercent}%` }} />
              </div>
              <span className="text-[11px] tabular-nums text-charcoal-500">{Math.round(progressPercent)}%</span>
            </div>
          ) : null}

          {/* Content grid */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {/* Files */}
            <div className="rounded-xl border border-cream-200 bg-cream-50/50 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Linked files</p>
              <div className="mt-3 space-y-2.5">
                <FileRow label="PDF" value={fileNameFromPath(book.pdf_path)} />
                <FileRow label="EPUB" value={fileNameFromPath(book.epub_path)} />
                <FileRow label="Source" value={book.preferred_text_source || "Auto"} />
              </div>
            </div>

            {/* Audio */}
            <div className="rounded-xl border border-cream-200 bg-cream-50/50 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Audio</p>
              {book.audio_assets.length === 0 ? (
                <p className="mt-3 text-[12px] text-charcoal-500">No audio files linked yet.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {book.audio_assets.map((asset) => (
                    <div key={asset.id}>
                      <p className="text-[13px] font-medium text-charcoal-900">{asset.filename}</p>
                      <p className="text-[11px] text-charcoal-500">
                        {asset.format?.toUpperCase() || "Audio"}
                        {asset.part_number ? ` · Part ${asset.part_number}` : ""}
                        {formatDuration(asset.duration_seconds) ? ` · ${formatDuration(asset.duration_seconds)}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {book.pdf_path || book.epub_path ? (
              <Link
                href={`/reader?bookId=${book.id}`}
                className="rounded-lg bg-charcoal-900 px-4 py-2 text-[13px] font-medium text-white shadow-card-sm transition hover:bg-charcoal-800"
              >
                Open Reader
              </Link>
            ) : null}
            {book.audio_assets.length > 0 ? (
              <Link
                href="/sync"
                className="rounded-lg border border-cream-300 bg-white px-4 py-2 text-[13px] font-medium text-charcoal-900 shadow-card-sm transition hover:border-cream-400"
              >
                Sync Editor
              </Link>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-[13px] text-charcoal-500 transition hover:bg-cream-100 hover:text-charcoal-900"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FileRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-medium text-charcoal-600">{label}</span>
      <span className={`truncate text-[12px] ${value ? "text-charcoal-900" : "text-cream-400"}`}>
        {value || "Not linked"}
      </span>
    </div>
  );
}
