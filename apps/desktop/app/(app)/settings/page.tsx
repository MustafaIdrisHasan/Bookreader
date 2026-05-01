"use client";

import { useEffect, useState } from "react";

import { getApiOrigin, getDisplayedApiBase } from "@/lib/api";

type BackendStatus = "checking" | "ok" | "unreachable";

function useBackendStatus() {
  const [status, setStatus] = useState<BackendStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const res = await fetch(`${getApiOrigin()}/health`, { signal: AbortSignal.timeout(3000) });
        if (!cancelled) setStatus(res.ok ? "ok" : "unreachable");
      } catch {
        if (!cancelled) setStatus("unreachable");
      }
    }
    void check();
    return () => { cancelled = true; };
  }, []);

  return status;
}

function StatusDot({ status }: { status: BackendStatus }) {
  if (status === "checking") return <span className="h-2 w-2 animate-pulse rounded-full bg-cream-400" />;
  if (status === "ok") return <span className="h-2 w-2 rounded-full bg-emerald-400" />;
  return <span className="h-2 w-2 rounded-full bg-coral-500" />;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <p className="text-[12px] text-charcoal-500">{label}</p>
      <p className="text-right text-[13px] font-medium text-charcoal-900">{value}</p>
    </div>
  );
}

export default function SettingsPage() {
  const backendStatus = useBackendStatus();
  const statusLabel =
    backendStatus === "checking" ? "Checking…" : backendStatus === "ok" ? "Running" : "Unreachable";

  return (
    <section className="flex min-h-screen flex-col animate-fade-in">
      <header className="border-b border-cream-200 bg-white/60 px-8 py-6 backdrop-blur-sm">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-charcoal-900">Settings</h1>
        <p className="mt-1.5 text-[13px] text-charcoal-500">Configuration and system status.</p>
      </header>

      <div className="flex-1 px-8 py-6">
        <div className="mx-auto max-w-xl space-y-4">
          {/* Backend */}
          <section className="rounded-xl border border-cream-200 bg-white shadow-card-sm">
            <div className="border-b border-cream-200 px-4 py-3">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
                  <circle cx="7" cy="7" r="5.5" />
                  <path d="M4.5 7h5M7 4.5v5" />
                </svg>
                Backend
              </p>
            </div>
            <div className="divide-y divide-cream-100 px-4">
              <Row
                label="Status"
                value={
                  <span className="flex items-center gap-2">
                    <StatusDot status={backendStatus} />
                    {statusLabel}
                  </span>
                }
              />
              <Row label="API base" value={<code className="rounded bg-cream-100 px-1.5 py-0.5 text-[11px] font-mono">{getDisplayedApiBase()}</code>} />
              <Row
                label="API docs"
                value={
                  <a
                    href={`${getApiOrigin()}/docs`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[13px] text-coral-500 underline underline-offset-2 hover:text-coral-600"
                  >
                    Open Swagger
                  </a>
                }
              />
            </div>
            {backendStatus === "unreachable" ? (
              <div className="mx-4 mb-4 flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2.5 text-[12px] text-coral-700">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" /><path d="M6 3.5v2.5M6 8v.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
                Backend is unreachable at <code className="mx-0.5 font-mono">{getDisplayedApiBase()}</code>
              </div>
            ) : null}
          </section>

          {/* Storage */}
          <section className="rounded-xl border border-cream-200 bg-white shadow-card-sm">
            <div className="border-b border-cream-200 px-4 py-3">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3.5h10v8H2z" />
                  <path d="M2 3.5L7 1l5 2.5" />
                  <path d="M2 7h10" />
                </svg>
                Storage
              </p>
            </div>
            <div className="divide-y divide-cream-100 px-4">
              <Row label="Books" value="storage/books/" />
              <Row label="Audio" value="storage/audio/" />
              <Row label="Database" value="storage/booksync.db" />
            </div>
            <p className="px-4 pb-3 text-[10px] text-cream-400">Paths relative to project root.</p>
          </section>

          {/* App */}
          <section className="rounded-xl border border-cream-200 bg-white shadow-card-sm">
            <div className="border-b border-cream-200 px-4 py-3">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
                  <rect x="2" y="2" width="10" height="10" rx="2" />
                  <path d="M5 5h4M5 7h4M5 9h2" />
                </svg>
                Application
              </p>
            </div>
            <div className="divide-y divide-cream-100 px-4">
              <Row label="Version" value="0.1.0-dev" />
              <Row label="Stack" value="Next.js · FastAPI · SQLite" />
              <Row label="Desktop" value="Tauri (scaffolded)" />
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
