# Phase 9.5: Visual Refresh and Run Readiness

## Design Inspiration Translation

The visual refresh is inspired by a mobile editorial/reading UI characterized by:

- **Warm cream/sand backgrounds** — translated to a `cream-100` (`#f5efe6`) base across all non-reader surfaces
- **Charcoal dark panels** — used for the app sidebar and sync editor header (`charcoal-900`: `#1c1c22`)
- **Muted coral-red accents** — applied to primary actions, active states, progress bars, selected items, and the read-along highlight (`coral-500`: `#c96b5b`)
- **Large rounded panels** — cards use `rounded-2.5xl` (20px) and `rounded-3.5xl` (28px) instead of the previous `rounded-2xl`/`rounded-3xl`
- **Warm-toned shadows** — `rgba(120,100,80,0.06)` instead of cold `rgba(15,23,42,...)` shadows
- **Serif display headings** — Georgia serif for h1/h2/h3 throughout the app, creating an editorial feel
- **Inter body text** — loaded via `next/font/google` for consistent rendering

The adaptation is desktop-first — no mobile-only patterns were adopted. The dark sidebar and sync editor header create a "workstation" feel appropriate for a desktop reading/editing product.

---

## Frontend Files Changed

### Design system
| File | Change |
|---|---|
| `tailwind.config.ts` | Added `cream`, `charcoal`, `coral` color palettes, custom border-radius (`2.5xl`, `3.5xl`, `4xl`), warm box-shadows (`card`, `card-lg`, `card-xl`, `inner-soft`), serif display + Inter body font families |
| `app/globals.css` | Updated base body color to cream, added serif headings, coral read-along highlight with left-border accent, editorial scrollbar styling |
| `app/layout.tsx` | Next.js `Inter` font loaded via `next/font/google`, body uses `bg-cream-100 text-charcoal-900` |

### App shell
| File | Change |
|---|---|
| `app/(app)/layout.tsx` | Charcoal sidebar with coral active nav states, version footer, removed old white/slate styling |

### Library
| File | Change |
|---|---|
| `features/library/library-client.tsx` | Cream background, coral Import button, warm-toned empty state with decorative circle, refined header typography |
| `features/library/components/book-card.tsx` | Coral decorative bar at top, warm shadows, coral audio badge, charcoal format badges |
| `features/library/components/book-details-modal.tsx` | Charcoal backdrop, cream sections, coral progress bar, coral Open Reader button |
| `features/library/components/import-dialog.tsx` | Charcoal backdrop, coral drag-over highlight, cream file list, coral Import button |

### Reader
| File | Change |
|---|---|
| `features/reader/components/reader-layout.tsx` | `bg-cream-200` surround, white reading surface with warm shadow |
| `features/reader/components/reader-header.tsx` | Cream header bar, serif title, cream-toned control buttons |
| `features/reader/components/chapter-sidebar.tsx` | Charcoal dark sidebar with coral active chapter states |
| `features/reader/components/reader-audio-controls.tsx` | Coral Play button, cream-toned control buttons, sync status with cream labels |
| `features/reader/components/reading-progress-indicator.tsx` | Coral progress bar instead of slate |
| `features/reader/reader-client.tsx` | Updated loading/error states to cream + coral, refactored control buttons to use consistent `btnClass`/`badgeClass` patterns |

### Sync Editor
| File | Change |
|---|---|
| `features/sync-editor/SyncEditorPage.tsx` | Charcoal header, cream body, coral Auto-Align button, green success dot on results banner, coral error states |
| `features/sync-editor/AnchorTimeline.tsx` | Cream track, coral selected markers with shadow glow, removed redundant wrapper section |
| `features/sync-editor/SegmentList.tsx` | Cream table header, coral selection highlight, editorial scrollbar, segment count badge |
| `features/sync-editor/AnchorControls.tsx` | Cream input styling with coral focus ring, coral Save button, coral Delete button |

### Other pages
| File | Change |
|---|---|
| `app/(app)/reader/page.tsx` | Decorative coral circle, serif heading, coral CTA button |
| `app/(app)/settings/page.tsx` | Cream cards, coral links and status dots, cream dividers |

### Design reference (final pass)
| File | Change |
|---|---|
| `docs/design/UI-REFERENCE.md` | Comprehensive design system reference with color tokens, typography, patterns, forbidden patterns |
| `docs/design/ui-reference.png` | Saved copy of the inspiration mockup |
| `features/reader/components/pdf-reader-pane.tsx` | Removed all slate/hardcoded-hex/cold-shadow remnants |
| `features/reader/components/epub-reader-pane.tsx` | Updated EPUB theme colors, read-along highlight to coral, removed all old style remnants |

---

## Major UI Improvements

1. **Coherent color system** — every surface, button, accent, and state uses the cream/charcoal/coral palette consistently
2. **Charcoal sidebar** — dark navigation that frames the warm content area, with coral active states
3. **Editorial typography** — Georgia serif headings create a literary/reading product feel
4. **Warm shadows** — all cards use brown-tinted shadows instead of blue-tinted slate shadows
5. **Coral read-along highlight** — the synced text highlight now uses a warm coral tint with a left-border accent instead of a generic slate overlay
6. **Coral progress indicators** — all progress bars (reading, alignment) use coral instead of charcoal
7. **Charcoal reader sidebar** — chapter navigation uses the same dark panel treatment as the app sidebar
8. **Charcoal sync editor header** — creates a "studio" feel for the editing workspace
9. **Custom scrollbar styling** — `.editorial-scroll` class for thin, warm-toned scrollbars in chapter lists and segment tables
10. **Inter font loaded properly** — via `next/font/google` with CSS variable fallback for consistent rendering

---

## Runtime / Setup Issues Fixed

No runtime/setup issues were found during this phase. The existing dev setup commands work correctly.

---

## Exact Local Run Commands

```powershell
# Terminal 1 — Backend
cd apps\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

```powershell
# Terminal 2 — Frontend
cd apps\desktop
npm install
npm run dev
```

| URL | Purpose |
|---|---|
| http://localhost:3000 | Frontend |
| http://localhost:8000 | Backend API |
| http://localhost:8000/docs | Swagger docs |

---

## Remaining Blockers

None — the app should be fully runnable after the commands above.

If `npm install` fails with peer dependency conflicts, try:
```powershell
npm install --legacy-peer-deps
```

---

## What to Test Manually

1. **Library** — open http://localhost:3000/library
   - Verify warm cream background, charcoal sidebar with coral active state
   - Verify Import button is coral-colored
   - Import a PDF/EPUB + audio file
   - Verify book card has coral decorative bar at top, warm shadow
   - Click a book card → verify modal has coral CTA and progress bar

2. **Reader** — click "Open Reader" in book details
   - Verify charcoal chapter sidebar with coral active chapter
   - Verify cream surround with white reading surface
   - Verify coral Play button in audio controls
   - If anchors exist: verify read-along highlight is a warm coral tint with left border

3. **Sync Editor** — navigate to /sync
   - Verify charcoal header with coral Auto-Align button
   - Verify cream body with warm-shadowed cards
   - Verify timeline markers turn coral when selected
   - Verify segment list highlights selected row in coral
   - Verify anchor controls have coral focus rings on inputs

4. **Settings** — navigate to /settings
   - Verify cream cards with coral status dot and links
   - Backend status should show green dot if backend is running

5. **Empty states** — verify the /reader empty state has a coral circle accent and coral CTA

6. **Sidebar navigation** — click through all four nav items, verify coral active state follows correctly

---

## Final Consistency Pass

A full audit was performed after the initial visual refresh:

### Old style remnants found and fixed

| File | Issue | Fix |
|---|---|---|
| `pdf-reader-pane.tsx` | `bg-[#f6f0e5]` hardcoded hex | → `bg-cream-200` |
| `pdf-reader-pane.tsx` | `text-slate-500` loading text | → `text-cream-500` |
| `pdf-reader-pane.tsx` | `text-red-600` error text | → `text-coral-600` |
| `pdf-reader-pane.tsx` | `text-slate-400` page labels | → `text-cream-500` with design-system overline pattern |
| `pdf-reader-pane.tsx` | `border-black/5` + cold blue shadow on PDF pages | → `border-cream-300/50 shadow-card-lg` |
| `epub-reader-pane.tsx` | `bg-[#f6f0e5]` container | → `bg-cream-200` |
| `epub-reader-pane.tsx` | `border-black/5 bg-[#fffdf7]` reading surface | → `border-cream-300/50 bg-cream-50 shadow-card-xl` |
| `epub-reader-pane.tsx` | `text-slate-500` loading bar | → `text-cream-500` |
| `epub-reader-pane.tsx` | EPUB theme `background: "#fffdf7"`, `color: "#1f2937"` | → `#faf8f4` (cream-50), `#1c1c22` (charcoal-900) |
| `epub-reader-pane.tsx` | Inline read-along CSS used cold slate `rgba(148,163,184,0.16)` | → coral `rgba(201,107,91,0.10)` with coral left-border accent |

### Verification results

- **Zero** remaining `slate-*` classes in any `.tsx`, `.ts`, or `.css` file
- **Zero** remaining hardcoded `bg-[#...]` backgrounds
- **Zero** remaining `border-black` references
- **Zero** remaining cold blue shadows `rgba(15,23,42,...)`
- **Zero** remaining `text-red-*` or `text-gray-*` references
- All routes verified: 8 page files, all export default components
- All imports verified: no broken import paths
- API_BASE correctly defaults to `http://localhost:8000`
- Tailwind content paths include `features/**`
- All dependencies present in `package.json`

### Design reference created

`docs/design/UI-REFERENCE.md` — comprehensive design system document with:
- Full color token table with hex values and usage rules
- Typography hierarchy with exact class patterns
- Surface, card, button, input, and navigation patterns
- Forbidden patterns checklist
- Reference image saved at `docs/design/ui-reference.png`

---

## Resulting Product State

The BookSync app now has a cohesive editorial/reading product identity:

- Warm cream/sand backgrounds evoke paper and literature
- Charcoal panels create professional workspace framing
- Coral accents unify all interactive elements (including the EPUB read-along highlight)
- Serif headings establish an editorial, bookish tone
- The visual system is consistent across all 8 surfaces (library, import, reader PDF, reader EPUB, sync editor, settings, empty states, modals)
- No SaaS, dashboard, neon, or AI-prototype aesthetics remain
- The design feels intentional, restrained, premium, and calm
- A written design reference ensures future changes stay on-system
