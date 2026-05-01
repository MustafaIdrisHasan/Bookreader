"use client";

import { BookListItem } from "../types";

type BookCardProps = {
  book: BookListItem;
  onSelect: (bookId: string) => void;
};

const COVER_PALETTES = [
  { from: "#1c1c22", to: "#2a2a32" },
  { from: "#974a3d", to: "#c96b5b" },
  { from: "#6b5a4e", to: "#8b7a6e" },
  { from: "#3c5a4c", to: "#5a7a6a" },
  { from: "#4a3c5a", to: "#6a5a7a" },
  { from: "#3c4a5a", to: "#5a6a7a" },
  { from: "#5a3c3c", to: "#7a5a5a" },
  { from: "#3c5a5a", to: "#5a7a7a" },
  { from: "#5a4a3c", to: "#7a6a5a" },
  { from: "#4a3c4a", to: "#6a5a6a" },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function BookCard({ book, onSelect }: BookCardProps) {
  const palette = COVER_PALETTES[hashString(book.title) % COVER_PALETTES.length];
  const initial = book.title.charAt(0).toUpperCase();

  return (
    <button
      type="button"
      onClick={() => onSelect(book.id)}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-cream-200 bg-white text-left shadow-card-sm transition-all duration-200 hover:border-cream-300 hover:shadow-card-hover hover:-translate-y-0.5 active:scale-[0.99]"
    >
      {/* Generated book cover */}
      <div
        className="relative flex h-36 items-end p-4"
        style={{ background: `linear-gradient(135deg, ${palette.from} 0%, ${palette.to} 100%)` }}
      >
        <span className="font-display text-5xl font-bold leading-none text-white/20">{initial}</span>
        <div className="absolute right-3 top-3 flex gap-1">
          {book.pdf_path ? (
            <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/70 backdrop-blur-sm">PDF</span>
          ) : null}
          {book.epub_path ? (
            <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/70 backdrop-blur-sm">EPUB</span>
          ) : null}
          {book.audio_asset_count > 0 ? (
            <span className="rounded-md bg-coral-500/80 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              Audio
            </span>
          ) : null}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
        <p className="font-display text-[15px] font-semibold leading-snug text-charcoal-900 group-hover:text-coral-600 transition-colors">
          {book.title}
        </p>
        <p className="mt-1 text-[12px] text-charcoal-500">{book.author || "Unknown author"}</p>

        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="text-[11px] text-cream-400">{formatDate(book.updated_at)}</span>
          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
            book.status === "ready" ? "bg-emerald-50 text-emerald-600" : "bg-cream-100 text-cream-500"
          }`}>
            {book.status}
          </span>
        </div>
      </div>
    </button>
  );
}
