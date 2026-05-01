"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { useBackendStatus } from "@/lib/backend-status";

const NAV_LINKS = [
  {
    href: "/library",
    label: "Library",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="4" height="14" rx="1" />
        <rect x="7.5" y="3" width="3.5" height="13" rx="1" />
        <rect x="12.5" y="1" width="3.5" height="15" rx="1" />
      </svg>
    ),
  },
  {
    href: "/reader",
    label: "Reader",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 4C7.5 2.8 5.5 2 3 2v12c2.5 0 4.5.8 6 2 1.5-1.2 3.5-2 6-2V2c-2.5 0-4.5.8-6 2z" />
        <path d="M9 4v12" />
      </svg>
    ),
  },
  {
    href: "/sync",
    label: "Sync Editor",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M2 9h1M5 5.5v7M8 3v12M11 6v6M14 4.5v9M16 9h1" />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="9" cy="9" r="2.5" />
        <path d="M7.5 1.5h3l.4 2.1a5.5 5.5 0 011.5.9l2-.8 1.5 2.6-1.6 1.3a5.5 5.5 0 010 1.8l1.6 1.3-1.5 2.6-2-.8a5.5 5.5 0 01-1.5.9l-.4 2.1h-3l-.4-2.1a5.5 5.5 0 01-1.5-.9l-2 .8-1.5-2.6 1.6-1.3a5.5 5.5 0 010-1.8L2.1 6.3l1.5-2.6 2 .8a5.5 5.5 0 011.5-.9L7.5 1.5z" />
      </svg>
    ),
  },
];

function AppLayoutInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { status: apiStatus, apiBase } = useBackendStatus();
  const isReaderSession = pathname === "/reader" && searchParams.has("bookId");

  if (isReaderSession) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-cream-100 text-charcoal-900">
      <aside className="hidden w-[220px] flex-col border-r border-cream-300/40 bg-cream-50 lg:flex">
        {/* Brand */}
        <div className="px-5 pb-2 pt-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral-500 shadow-card-sm">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 2h3v12H3V2zm4 1h3v11H7V3zm4-1h3v12h-3V2z" fill="white" opacity="0.9" />
              </svg>
            </div>
            <div>
              <p className="text-[13px] font-semibold tracking-tight text-charcoal-900">BookSync</p>
              <p className="text-[10px] text-charcoal-500">Desktop Reader</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="mt-6 flex-1 px-3">
          <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Navigate</p>
          {NAV_LINKS.map(({ href, label, icon }) => {
            const isActive =
              href === "/library"
                ? pathname === href || pathname === "/"
                : href === "/reader"
                  ? pathname === "/reader"
                  : pathname.startsWith(href);

            return (
              <Link
                key={href}
                href={href}
                className={`group relative mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-charcoal-900 text-white shadow-card-sm"
                    : "text-charcoal-600 hover:bg-cream-200/80 hover:text-charcoal-900"
                }`}
              >
                <span className={`${isActive ? "text-coral-300" : "text-cream-500 group-hover:text-charcoal-500"} transition-colors`}>
                  {icon}
                </span>
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-cream-300/40 px-5 py-4">
          <div className="flex items-center gap-2">
            <div
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                apiStatus === "ok" ? "bg-emerald-400" : apiStatus === "offline" ? "bg-coral-500" : "bg-cream-400"
              }`}
            />
            <p className="text-[11px] text-cream-500">
              {apiStatus === "pending" && "Checking API…"}
              {apiStatus === "ok" && `API · ${apiBase}`}
              {apiStatus === "offline" && `API offline · ${apiBase}`}
            </p>
          </div>
          <p className="mt-1.5 text-[10px] tabular-nums text-cream-400">Local · v0.1.0-dev</p>
        </div>
      </aside>

      <main className="min-w-0 flex-1 animate-fade-in">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream-100" />}>
      <AppLayoutInner>{children}</AppLayoutInner>
    </Suspense>
  );
}
