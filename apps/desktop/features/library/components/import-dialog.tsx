"use client";

import { ChangeEvent, DragEvent, useMemo, useRef, useState } from "react";

import { isLikelyConnectivityError, useBackendStatus } from "@/lib/backend-status";
import { api } from "@/lib/api";

import { ImportResponse, ImportResult } from "../types";

type ImportDialogProps = {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
};

type NativePath = { name: string; path: string };

function isTauri(): boolean {
  return typeof window !== "undefined" && !!(window as any).__TAURI_INTERNALS__;
}

async function openNativeFileDialog(): Promise<NativePath[]> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: true,
    filters: [
      { name: "Books", extensions: ["pdf", "epub"] },
      { name: "Audio", extensions: ["mp3", "m4a", "wav", "aac"] },
    ],
  });
  if (!selected) return [];
  const paths = Array.isArray(selected) ? selected : [selected];
  return paths.map((p) => {
    const segments = p.replace(/\\/g, "/").split("/");
    return { name: segments[segments.length - 1], path: p };
  });
}

const FILE_ICONS: Record<string, string> = {
  PDF: "M3 2h8l4 4v10a2 2 0 01-2 2H3a2 2 0 01-2-2V4a2 2 0 012-2z",
  EPUB: "M3 2h8l4 4v10a2 2 0 01-2 2H3a2 2 0 01-2-2V4a2 2 0 012-2z",
  MP3: "M9 2v12M5 12a3 3 0 11-6 0 3 3 0 016 0zM15 10a3 3 0 11-6 0 3 3 0 016 0z",
};

function formatKind(name: string) {
  return name.split(".").pop()?.toUpperCase() || "FILE";
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportDialog({ open, onClose, onImported }: ImportDialogProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [nativePaths, setNativePaths] = useState<NativePath[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [response, setResponse] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { status: apiStatus, apiBase, recheck } = useBackendStatus();

  const hasItems = files.length > 0 || nativePaths.length > 0;
  const displayItems = nativePaths.length > 0
    ? nativePaths.map((p) => ({ name: p.name, size: null as number | null }))
    : files.map((f) => ({ name: f.name, size: f.size }));

  const hasConfirmation = useMemo(
    () => Boolean(response?.results.some((item) => item.action === "confirmation_required")),
    [response]
  );

  if (!open) {
    return null;
  }

  const reset = () => {
    setFiles([]);
    setNativePaths([]);
    setResponse(null);
    setError(null);
    setIsSubmitting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const updateFiles = (nextFiles: FileList | File[]) => {
    setFiles(Array.from(nextFiles));
    setNativePaths([]);
    setResponse(null);
    setError(null);
  };

  const handleBrowse = async () => {
    if (isTauri()) {
      try {
        const selected = await openNativeFileDialog();
        if (selected.length > 0) {
          setNativePaths(selected);
          setFiles([]);
          setResponse(null);
          setError(null);
        }
      } catch {
        inputRef.current?.click();
      }
    } else {
      inputRef.current?.click();
    }
  };

  const submit = async (options?: { confirmBookId?: string; forceNew?: boolean; fileNames?: string[] }) => {
    if (!hasItems) {
      setError("Select at least one file to import.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      let nextResponse: ImportResponse;

      if (nativePaths.length > 0) {
        const pathsToSubmit = options?.fileNames?.length
          ? nativePaths.filter((p) => options.fileNames?.includes(p.name))
          : nativePaths;

        nextResponse = await api<ImportResponse>("/library/import-path", {
          method: "POST",
          body: JSON.stringify({
            paths: pathsToSubmit.map((p) => p.path),
            confirm_book_id: options?.confirmBookId || null,
            force_new: options?.forceNew || false,
          }),
        });
      } else {
        const filesToSubmit = options?.fileNames?.length
          ? files.filter((file) => options.fileNames?.includes(file.name))
          : files;

        const formData = new FormData();
        filesToSubmit.forEach((file) => formData.append("files", file));
        if (options?.confirmBookId) {
          formData.append("confirm_book_id", options.confirmBookId);
        }
        if (options?.forceNew) {
          formData.append("force_new", "true");
        }

        nextResponse = await api<ImportResponse>("/library/import", {
          method: "POST",
          body: formData,
        });
      }

      setResponse(nextResponse);

      if (!nextResponse.results.some((item) => item.action === "confirmation_required")) {
        await onImported();
        handleClose();
      }
    } catch (nextError) {
      const msg =
        nextError instanceof TypeError && nextError.message === "Failed to fetch"
          ? `Cannot reach backend. Ensure the server is running at ${apiBase}`
          : nextError instanceof Error
            ? nextError.message
            : "Import failed.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      updateFiles(event.target.files);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length > 0) {
      updateFiles(event.dataTransfer.files);
    }
  };

  const showErrorBanner = Boolean(
    error && !(apiStatus === "ok" && isLikelyConnectivityError(error))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/40 p-6 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-xl animate-scale-in rounded-2xl border border-cream-200 bg-white shadow-card-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cream-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-charcoal-900">Import files</h2>
            <p className="mt-0.5 text-[12px] text-charcoal-500">PDF, EPUB, MP3, M4A, WAV, or AAC</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-cream-400 transition hover:bg-cream-100 hover:text-charcoal-900"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M1 1l12 12M13 1L1 13" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-5">
          {apiStatus === "offline" ? (
            <div className="mb-4 rounded-xl border border-coral-200 bg-coral-50 px-3 py-2.5 text-[12px] leading-relaxed text-coral-900">
              <strong className="font-medium">API unreachable</strong>
              <p className="mt-1 text-coral-800">
                Nothing at <span className="font-mono text-[11px]">{apiBase}</span>. Start the backend, then use Check again (no need to refresh the whole page).
              </p>
              <button
                type="button"
                onClick={() => recheck()}
                className="mt-2 rounded-lg border border-coral-300 bg-white px-3 py-1.5 text-[11px] font-medium text-coral-900 transition hover:bg-coral-100/80"
              >
                Check again
              </button>
            </div>
          ) : apiStatus === "ok" ? (
            <p className="mb-4 text-[11px] text-emerald-700">Connected to {apiBase}</p>
          ) : (
            <p className="mb-4 text-[11px] text-charcoal-400">Checking API (once)…</p>
          )}
          {/* Drop zone */}
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all ${
              isDragging
                ? "border-coral-400 bg-coral-50/50 scale-[1.01]"
                : "border-cream-300 bg-cream-50/50 hover:border-cream-400"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              accept=".pdf,.epub,.mp3,.m4a,.wav,.aac,application/pdf,application/epub+zip,audio/*"
              onChange={onInputChange}
            />
            <div className={`mb-3 flex h-12 w-12 items-center justify-center rounded-xl transition ${isDragging ? "bg-coral-100" : "bg-cream-200"}`}>
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none" className={isDragging ? "text-coral-500" : "text-cream-400"}>
                <path d="M11 2v14M5 8l6-6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <p className="text-[13px] font-medium text-charcoal-900">Drop files here</p>
            <p className="mt-1 text-[12px] text-charcoal-500">or</p>
            <button
              type="button"
              onClick={handleBrowse}
              className="mt-2 rounded-lg border border-cream-300 bg-white px-3.5 py-1.5 text-[12px] font-medium text-charcoal-900 shadow-card-sm transition hover:border-cream-400 hover:shadow-card"
            >
              Browse files
            </button>
          </div>

          {/* File list */}
          {displayItems.length > 0 ? (
            <div className="mt-4 space-y-1.5">
              {displayItems.map((item, index) => (
                <div key={`${item.name}-${index}`} className="flex items-center gap-3 rounded-lg bg-cream-50 px-3 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream-200">
                    <svg width="14" height="14" viewBox="0 0 16 18" fill="none" className="text-charcoal-500">
                      <path d={FILE_ICONS[formatKind(item.name)] || FILE_ICONS.PDF} stroke="currentColor" strokeWidth="1.5" fill="none" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-charcoal-900">{item.name}</p>
                    {item.size !== null ? (
                      <p className="text-[11px] text-charcoal-500">{formatFileSize(item.size)}</p>
                    ) : null}
                  </div>
                  <span className="rounded-md bg-cream-200 px-1.5 py-0.5 text-[10px] font-semibold text-charcoal-500">
                    {formatKind(item.name)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {showErrorBanner ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2.5 text-[13px] text-coral-700">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.3" />
                <path d="M7 4v3M7 9v.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              {error}
            </div>
          ) : null}

          {response ? (
            <div className="mt-4 space-y-2">
              {response.results.map((result, index) => (
                <ImportResultCard
                  key={`${result.action}-${index}`}
                  result={result}
                  onConfirm={() =>
                    submit({
                      confirmBookId: result.suggested_match?.suggested_book_id || undefined,
                      fileNames: result.files.map((file) => file.filename),
                    })
                  }
                  onKeepSeparate={() => submit({ forceNew: true, fileNames: result.files.map((file) => file.filename) })}
                  disabled={isSubmitting}
                />
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-cream-200 px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg px-3.5 py-2 text-[13px] font-medium text-charcoal-500 transition hover:bg-cream-100 hover:text-charcoal-900"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submit()}
            disabled={isSubmitting || hasConfirmation || !hasItems || apiStatus === "offline"}
            className="rounded-lg bg-charcoal-900 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-charcoal-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSubmitting ? "Importing…" : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}

type ImportResultCardProps = {
  result: ImportResult;
  onConfirm: () => void;
  onKeepSeparate: () => void;
  disabled: boolean;
};

function ImportResultCard({ result, onConfirm, onKeepSeparate, disabled }: ImportResultCardProps) {
  return (
    <div className="rounded-xl border border-cream-200 bg-cream-50 p-4">
      <p className="text-[13px] font-medium text-charcoal-900">{result.message}</p>
      <div className="mt-1.5 space-y-0.5 text-[12px] text-charcoal-500">
        {result.files.map((file) => (
          <p key={file.filename}>{file.filename}</p>
        ))}
      </div>

      {result.suggested_match?.suggested_book_title ? (
        <div className="mt-3 rounded-lg border border-cream-200 bg-white p-3">
          <p className="text-[13px] font-medium text-charcoal-900">
            Match: {result.suggested_match.suggested_book_title}
          </p>
          <p className="mt-0.5 text-[12px] text-charcoal-500">{result.suggested_match.reason}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={onConfirm}
              disabled={disabled}
              className="rounded-lg bg-charcoal-900 px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-charcoal-800 disabled:opacity-40"
            >
              Link to Book
            </button>
            <button
              type="button"
              onClick={onKeepSeparate}
              disabled={disabled}
              className="rounded-lg border border-cream-300 px-3 py-1.5 text-[12px] font-medium text-charcoal-600 transition hover:border-cream-400 disabled:opacity-40"
            >
              Keep Separate
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
