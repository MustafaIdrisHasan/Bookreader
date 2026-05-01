"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ReaderClient } from "@/features/reader/reader-client";

function ReaderContent() {
  const searchParams = useSearchParams();
  const bookId = searchParams.get("bookId");

  if (!bookId) {
    return (
      <div className="flex min-h-screen items-center justify-center p-10 animate-fade-in">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-cream-200">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" className="text-cream-400">
              <path d="M16 6c-3 -2.4-7-4-12-4v22c5 0 9 1.6 12 4 3-2.4 7-4 12-4V2c-5 0-9 1.6-12 4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <path d="M16 6v22" stroke="currentColor" strokeWidth="2" />
            </svg>
          </div>
          <h1 className="font-display text-2xl font-semibold text-charcoal-900">No book open</h1>
          <p className="mt-2 text-[13px] leading-6 text-charcoal-500">
            Choose a book from your library to start reading.
          </p>
          <Link
            href="/library"
            className="mt-5 inline-flex rounded-lg bg-charcoal-900 px-4 py-2 text-[13px] font-medium text-white shadow-card-sm transition hover:bg-charcoal-800"
          >
            Open Library
          </Link>
        </div>
      </div>
    );
  }

  return <ReaderClient bookId={bookId} />;
}

export default function ReaderPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-cream-100">
        <div className="text-sm text-charcoal-500">Loading reader…</div>
      </div>
    }>
      <ReaderContent />
    </Suspense>
  );
}
