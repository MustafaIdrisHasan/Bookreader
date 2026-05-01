"use client";

import { useEffect, useMemo, useState } from "react";

import { api } from "@/lib/api";

import { Book, BookListItem } from "./types";
import { BookCard } from "./components/book-card";
import { BookDetailsModal } from "./components/book-details-modal";
import { ImportDialog } from "./components/import-dialog";

async function fetchBooks() {
  return api<BookListItem[]>("/library/books");
}

async function fetchBook(bookId: string) {
  return api<Book>(`/library/books/${bookId}`);
}

export function LibraryClient() {
  const [books, setBooks] = useState<BookListItem[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [query, setQuery] = useState("");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const visibleBooks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return books;
    }

    return books.filter((book) => {
      return [book.title, book.author || ""].some((value) => value.toLowerCase().includes(normalizedQuery));
    });
  }, [books, query]);

  const stats = useMemo(() => {
    const withAudio = books.filter((b) => b.audio_asset_count > 0).length;
    return { total: books.length, withAudio };
  }, [books]);

  const loadBooks = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setBooks(await fetchBooks());
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Failed to load library.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadBooks();
  }, []);

  const openBook = async (bookId: string) => {
    try {
      setSelectedBook(await fetchBook(bookId));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Failed to load book.");
    }
  };

  return (
    <>
      <section className="flex min-h-screen flex-col">
        {/* Header */}
        <header className="border-b border-cream-300/50 bg-white/60 px-8 py-6 backdrop-blur-sm">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-charcoal-900">Library</h1>
              <p className="mt-1.5 text-[13px] text-charcoal-500">
                {stats.total > 0
                  ? `${stats.total} book${stats.total !== 1 ? "s" : ""}${stats.withAudio > 0 ? ` · ${stats.withAudio} with audio` : ""}`
                  : "Your local collection"}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Search */}
              <div className="flex min-w-[240px] items-center gap-2 rounded-xl border border-cream-300/60 bg-white px-3.5 shadow-card-sm transition-shadow focus-within:border-cream-400 focus-within:shadow-card">
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" className="shrink-0 text-cream-400">
                  <circle cx="6.5" cy="6.5" r="5" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M10 10l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search books…"
                  className="h-9 w-full bg-transparent text-[13px] text-charcoal-900 outline-none placeholder:text-cream-400"
                />
              </div>

              {/* Import button */}
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-4 py-2 text-[13px] font-medium text-white shadow-card-sm transition-all hover:bg-charcoal-800 hover:shadow-card active:scale-[0.98]"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M7 2v10M2 7h10" />
                </svg>
                Import
              </button>
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 px-8 py-6">
          {error ? (
            <div className="animate-slide-up mb-5 flex items-center gap-3 rounded-xl border border-coral-200 bg-coral-50 px-4 py-3 text-[13px] text-coral-700">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                <path d="M8 5v3.5M8 10.5v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              {error}
            </div>
          ) : null}

          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-cream-200 bg-white p-0 shadow-card-sm">
                  <div className="skeleton h-36 rounded-t-2xl" />
                  <div className="p-4">
                    <div className="skeleton h-4 w-3/4" />
                    <div className="skeleton mt-2 h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleBooks.length === 0 ? (
            <div className="animate-fade-in flex min-h-[420px] items-center justify-center">
              <div className="max-w-sm text-center">
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-cream-200">
                  <svg width="32" height="32" viewBox="0 0 32 32" fill="none" className="text-cream-400">
                    <rect x="4" y="4" width="8" height="24" rx="2" stroke="currentColor" strokeWidth="2" />
                    <rect x="14" y="6" width="7" height="22" rx="2" stroke="currentColor" strokeWidth="2" />
                    <rect x="23" y="3" width="7" height="25" rx="2" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </div>
                <h2 className="font-display text-xl font-semibold text-charcoal-900">
                  {query ? "No matches found" : "Your library is empty"}
                </h2>
                <p className="mt-2 text-[13px] leading-6 text-charcoal-500">
                  {query
                    ? "Try a different search term or clear your filter."
                    : "Import a PDF, EPUB, or audiobook to start building your collection."}
                </p>
                {!query ? (
                  <button
                    type="button"
                    onClick={() => setIsImportOpen(true)}
                    className="mt-5 rounded-xl bg-charcoal-900 px-5 py-2.5 text-[13px] font-medium text-white shadow-card-sm transition hover:bg-charcoal-800"
                  >
                    Import Files
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="animate-fade-in grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visibleBooks.map((book, index) => (
                <div key={book.id} className="animate-slide-up" style={{ animationDelay: `${index * 30}ms`, animationFillMode: "both" }}>
                  <BookCard book={book} onSelect={openBook} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ImportDialog open={isImportOpen} onClose={() => setIsImportOpen(false)} onImported={loadBooks} />
      <BookDetailsModal book={selectedBook} onClose={() => setSelectedBook(null)} />
    </>
  );
}
