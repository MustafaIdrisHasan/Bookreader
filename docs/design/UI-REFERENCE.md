# BookSync UI Design Reference

> Reference image: `docs/design/ui-reference.png`

This document defines the visual language for all BookSync UI work. Every new component or restyled screen must be checked against these rules.

---

## Source Inspiration

The reference is a mobile e-reader concept with 6 screens: splash, library list, reading stats, reader (light), reader (dark with audio), and profile/history. We adapt its visual language to a **desktop-first reading product**.

---

## Color System

### Tailwind tokens (defined in `tailwind.config.ts`)

| Token | Hex | Use |
|---|---|---|
| `cream-50` | `#faf8f4` | Card backgrounds, header bars |
| `cream-100` | `#f5efe6` | **Primary page background** |
| `cream-200` | `#ede8df` | Reader surround, muted backgrounds |
| `cream-300` | `#e2dbd0` | Borders, dividers, subtle lines |
| `cream-400` | `#d4cbbf` | Disabled border state |
| `cream-500` | `#b8afa3` | Muted label text, subtle UI text |
| `charcoal-600` | `#35353d` | — |
| `charcoal-700` | `#2a2a32` | Secondary dark surface |
| `charcoal-800` | `#222228` | Dark inputs, dark secondary |
| `charcoal-900` | `#1c1c22` | **Primary dark surface** — sidebar, reader chapter nav, sync editor header |
| `charcoal-950` | `#141418` | Overlay backdrop |
| `coral-50` | `#fef3f0` | Light error/selected background |
| `coral-100` | `#fde4de` | Decorative circles, light accent fills |
| `coral-200` | `#facabd` | Error borders, light hover |
| `coral-300` | `#f2a28f` | Decorative arcs |
| `coral-400` | `#d4796a` | Active nav text, secondary accent |
| `coral-500` | `#c96b5b` | **Primary accent** — buttons, play, progress, active states |
| `coral-600` | `#b55a4a` | Accent hover |
| `coral-700` | `#974a3d` | Accent pressed / dark accent text |

### How to use

- **Page backgrounds**: always `cream-100` or `cream-200` (never pure white `#fff` as a page fill)
- **Card surfaces**: `white` (actual `#fff`) on cream backgrounds — this creates the card lift effect
- **Dark panels**: `charcoal-900` for sidebar, chapter sidebar, sync editor header, reading panels
- **Primary actions**: `coral-500` background + white text
- **Secondary actions**: white background + `cream-300` border + `charcoal-900` text
- **Destructive / error**: `coral-500` or `coral-600` text on `coral-50` background with `coral-200` border
- **Selected / active items**: `coral-500/15` background with `coral-400` text (in dark panels) or `coral-50` background (in light panels)
- **Progress bars**: `coral-500` fill on `cream-200` or `cream-300` track
- **Read-along highlight**: `coral-500` at 10% opacity background + 3px left inset border at 50% opacity
- **Muted text**: `charcoal-700/50` or `charcoal-700/60` (never pure `slate-*` or `gray-*`)
- **Label / caption text**: `cream-500` or `cream-500/40` (on dark surfaces)

---

## Typography

### Fonts

| Role | Font | Tailwind class |
|---|---|---|
| Display headings (h1, h2, h3) | Georgia, Times New Roman, serif | `font-display` |
| Body text and UI | Inter (loaded via next/font/google) | `font-sans` / `font-body` |

### Hierarchy

| Element | Size | Weight | Class pattern |
|---|---|---|---|
| Page title | 4xl (36px) | semibold | `font-display text-4xl font-semibold text-charcoal-900` |
| Section title | 2xl (24px) | semibold | `font-display text-2xl font-semibold text-charcoal-900` |
| Card title | base (16px) | semibold | `font-display text-base font-semibold text-charcoal-900` |
| Overline / label | 10px | semibold, uppercase | `text-[10px] font-semibold uppercase tracking-[0.25em] text-cream-500` |
| Body text | 13–14px | normal | `text-[13px] text-charcoal-700/50` or `text-sm` |
| Tabular data | 13px | normal, tabular | `text-[13px] tabular-nums text-charcoal-700/50` |

### Rules from the reference

- Headings are **serif** (Georgia) — this creates the editorial, literary feel
- Overline labels use **very wide letter-spacing** (`tracking-[0.25em]`) and uppercase
- Body text is always lighter than headings — use opacity modifiers (`/50`, `/60`)
- Numbers in stats/data contexts use `tabular-nums` for alignment

---

## Surfaces & Cards

### Border radius

| Element | Radius | Token |
|---|---|---|
| Large cards, modals, panels | 28px | `rounded-3.5xl` |
| Medium cards, sections | 20px | `rounded-2.5xl` |
| Inputs, small cards, buttons | 12px | `rounded-xl` |
| Badges, pills | 8px | `rounded-lg` |

### Shadows

| Use | Token | Value |
|---|---|---|
| Default card | `shadow-card` | `0 8px 40px rgba(120,100,80,0.06)` |
| Elevated card | `shadow-card-lg` | `0 16px 64px rgba(120,100,80,0.08)` |
| Modal / overlay | `shadow-card-xl` | `0 24px 80px rgba(120,100,80,0.10)` |
| Inset input | `shadow-inner-soft` | `inset 0 1px 2px rgba(120,100,80,0.06)` |

All shadows use **warm brown tones** (120, 100, 80) — never cold blue `(15, 23, 42)`.

### Card pattern

```
rounded-2.5xl border border-cream-300/60 bg-white p-5 shadow-card
```

### Modal pattern

```
fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/50 backdrop-blur-sm
  → inner: rounded-3.5xl border border-cream-300/50 bg-white p-7 shadow-card-xl
```

---

## Decorative Elements (from reference)

The reference uses **coral circles and arcs** as background framing. In the desktop adaptation:

- Use sparingly — only on **empty states** and **splash/landing** contexts
- A small `bg-coral-100` circle (h-16 w-16 to h-20 w-20, `rounded-full`) as a decorative accent above empty state headings
- Do **not** add large background SVG shapes to every page
- Do **not** use halftone/dotted pattern fills — keep it clean

---

## Buttons

### Primary (coral)
```
rounded-xl bg-coral-500 px-5 py-2.5 text-sm font-medium text-white shadow-card
  hover:bg-coral-600 active:scale-[0.97]
  disabled:cursor-not-allowed disabled:opacity-40
```

### Secondary (outlined)
```
rounded-xl border border-cream-300 bg-white px-5 py-2.5 text-sm font-medium text-charcoal-900 shadow-card
  hover:border-cream-400
  disabled:cursor-not-allowed disabled:opacity-40
```

### Destructive
```
rounded-xl border border-coral-200 bg-white px-4 py-2 text-sm font-medium text-coral-600
  hover:border-coral-300 hover:bg-coral-50
  disabled:cursor-not-allowed disabled:opacity-40
```

### Dark surface button (sidebar, dark headers)
```
rounded-xl border border-white/10 bg-charcoal-800 px-4 py-2.5 text-sm text-cream-300
```

---

## Inputs

```
rounded-xl border border-cream-300 bg-cream-50 px-4 py-3 text-sm text-charcoal-900 outline-none
  focus:border-coral-400 focus:ring-1 focus:ring-coral-400/20
```

Search inputs on light backgrounds:
```
rounded-2xl border border-cream-300 bg-white px-4 shadow-inner-soft
```

---

## Navigation Sidebar

- Background: `charcoal-900`
- Active link: `bg-coral-500/15 text-coral-400`
- Inactive link: `text-cream-400/70 hover:bg-white/5 hover:text-cream-300`
- Version footer: `text-cream-500/40` with `border-t border-white/[0.06]`

---

## Dark Panels (reader chapter sidebar, sync editor header)

- Background: `charcoal-900`
- Heading text: `text-white`
- Body text: `text-cream-400/50` or `text-cream-400/40`
- Labels: `text-cream-500/40`
- Active item: `bg-coral-500/15 text-white` with label `text-coral-400/80`
- Borders: `border-white/[0.06]` or `border-white/10`

---

## Error & Feedback States

### Error banner
```
rounded-2xl border border-coral-200 bg-coral-50 px-5 py-3 text-sm text-coral-700
```

### Success banner
```
rounded-2xl border border-cream-300/60 bg-white px-5 py-4 shadow-card
  (green dot: h-2 w-2 rounded-full bg-emerald-400)
```

### Loading text
```
text-sm text-cream-500
```

---

## Scrollbars

Use the `.editorial-scroll` class for panels with scrollable content:

```css
.editorial-scroll::-webkit-scrollbar { width: 6px }
.editorial-scroll::-webkit-scrollbar-track { background: transparent }
.editorial-scroll::-webkit-scrollbar-thumb { background: rgba(120,100,80,0.18); border-radius: 3px }
```

---

## Forbidden Patterns

Do NOT use:
- `slate-*` colors anywhere (Tailwind default slate)
- `gray-*` colors
- Cold blue shadows `rgba(15, 23, 42, ...)`
- Hardcoded hex backgrounds like `#f6f3ee`, `#f4efe6`, `#f8f3ea`, `#fbf8f2`, `#f7f2e8` — use `cream-*` tokens instead
- Neon, gradient, or glassmorphism effects
- `border-black/10` — use `border-cream-300` or `border-cream-300/60`
- `text-slate-*` — use `text-charcoal-*` or `text-cream-*`
- Dashboard-style layouts or AI prototype aesthetics
- Large decorative backgrounds on every page

---

## File Locations

| File | Role |
|---|---|
| `tailwind.config.ts` | Token definitions |
| `app/globals.css` | Base styles, read-along highlight, scrollbar |
| `app/layout.tsx` | Inter font loading |
| `app/(app)/layout.tsx` | Sidebar shell |
| Reference image | `docs/design/ui-reference.png` |
