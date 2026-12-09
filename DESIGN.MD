---
version: 1.0
name: TripMe
description: Design system for TripMe, a mobile-first PWA that shows sights around the user's live position on a map and explains each place in a short AI summary. Warm, editorial and calm: a cream canvas, a terracotta/coral brand accent, a readable serif for place names and summaries, and a humanist sans for UI. Map-first on every screen; the map is the hero, chrome stays out of its way. Full light and dark themes.

colors:
  # Brand
  primary: "#a9583e"            # terracotta — buttons, active states, text links (5.0:1 on white)
  primary-pressed: "#8c4630"
  primary-bright: "#cc785c"     # coral — non-text brand fills: route polyline, logo, radius ring, selected marker halo
  primary-soft: "#f6e4dc"       # tinted background for selected chips / active nav item
  primary-disabled: "#e6dfd8"
  on-primary: "#ffffff"

  # Light surfaces
  canvas: "#faf9f5"             # app background, side panel, sheets
  surface-soft: "#f5f0e8"       # section bands inside panels, list hover
  surface-card: "#efe9de"       # cards, AI summary block, chips (inactive)
  surface-strong: "#e8e0d2"     # pressed rows, skeleton base
  surface-raised: "#ffffff"     # floating controls over the map (FAB, search bar) for max contrast in sunlight
  hairline: "#e6dfd8"
  hairline-soft: "#ebe6df"
  scrim: "rgba(20,20,19,0.40)"

  # Light text
  ink: "#141413"
  body: "#3d3d3a"
  muted: "#6c6a64"              # secondary text (5.1:1 on canvas)
  muted-soft: "#8e8b82"         # decorative / non-essential only (3.2:1) — never for information

  # Dark surfaces (theme: dark)
  dark-canvas: "#181715"
  dark-surface: "#1f1e1b"
  dark-card: "#252320"
  dark-raised: "#2e2c28"
  dark-hairline: "#3a3833"
  dark-ink: "#faf9f5"
  dark-body: "#e3e0d8"
  dark-muted: "#a09d96"
  dark-primary: "#d98a6e"       # brand accent in dark mode
  dark-on-primary: "#141413"

  # Semantic
  success: "#2f7d4a"            # "Open now", visited, saved confirmation
  warning: "#a86b00"            # "Closes soon", stale data, budget notices
  error: "#b93a3a"              # "Closed", validation, failures
  info: "#2b6cb0"               # neutral notices (offline banner icon, tips)
  favorite: "#d64561"           # heart icon and favorite badge

  # Map-specific
  user-location: "#1a73e8"      # blue dot — the one deliberate blue, follows platform convention
  user-accuracy: "rgba(26,115,232,0.15)"
  route-alternative: "#9a978f"
  route-corridor: "rgba(204,120,92,0.14)"
  visited-marker: "#b9b5ab"

  # POI categories (marker fill; white icon on top, all ≥ 3:1)
  cat-landmark: "#b4532a"       # Landmarks & monuments
  cat-museum: "#6b4fa3"         # Museums & galleries
  cat-religious: "#8a6d1f"      # Religious sites
  cat-nature: "#3f7d4e"         # Parks & nature
  cat-viewpoint: "#2f7c8a"      # Viewpoints
  cat-historic: "#8a5a3c"       # Historic sites & ruins
  cat-culture: "#b23a6b"        # Culture & entertainment
  cat-food: "#c77700"           # Food & drink (opt-in)

typography:
  display-lg:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: -0.5px
  display-md:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: 26px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: -0.3px
  place-title:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.2px
  summary:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: 0
  title-md:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: 0
  title-sm:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0
  body-md:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-sm:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: 0
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: 0
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 0
  overline:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0.8px
  tab-label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: 0
  marker-number:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 700
    lineHeight: 1
    letterSpacing: 0
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0

rounded:
  xs: 4px
  sm: 6px
  md: 10px      # buttons, inputs (shadcn --radius = 0.625rem)
  lg: 14px      # cards, list rows when boxed, dialogs
  xl: 20px      # bottom sheet top corners, floating search bar
  pill: 9999px  # chips, badges, segmented controls
  full: 50%     # FABs, avatars, markers

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px      # default screen gutter on mobile
  lg: 24px      # side panel gutter on desktop
  xl: 32px
  xxl: 48px

size:
  tap-target: 44px
  fab: 48px
  bottom-nav: 64px              # + env(safe-area-inset-bottom)
  top-search: 48px
  side-panel: 400px
  nav-rail: 72px
  sheet-peek: 136px             # handle + title + first row hint
  sheet-half: 50dvh
  sheet-full: "calc(100dvh - 56px)"
  list-thumb: 64px
  marker: 36px
  marker-selected: 48px

elevation:
  flat: "none"
  raised: "0 1px 2px rgba(20,20,19,0.06), 0 2px 8px rgba(20,20,19,0.08)"      # FABs, search bar, chips over map
  sheet: "0 -4px 24px rgba(20,20,19,0.12)"                                     # bottom sheet
  panel: "4px 0 24px rgba(20,20,19,0.08)"                                      # desktop side panel edge
  marker: "0 2px 4px rgba(20,20,19,0.30)"
  dialog: "0 12px 40px rgba(20,20,19,0.20)"

motion:
  fast: 120ms
  base: 200ms
  sheet: 280ms
  easing: "cubic-bezier(0.2, 0, 0, 1)"
  marker-pop: "scale 0.6 → 1, 160ms"
  location-pulse: "2s ease-out infinite"

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 0 20px
  button-primary-pressed:
    backgroundColor: "{colors.primary-pressed}"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    border: "1px {colors.hairline}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 44px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 44px
  button-destructive:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: 44px
  icon-button:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: 44px
  map-fab:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "{size.fab}"
    shadow: "{elevation.raised}"
  map-fab-active:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.user-location}"
  search-bar:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.xl}"
    height: "{size.top-search}"
    shadow: "{elevation.raised}"
  search-this-area:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: 40px
    padding: 0 16px
  bottom-nav:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    typography: "{typography.tab-label}"
    height: "{size.bottom-nav}"
    border: "1px top {colors.hairline}"
  bottom-nav-item-active:
    textColor: "{colors.primary}"
    indicator: "{colors.primary-soft} pill behind icon, 56×32"
  nav-rail:
    backgroundColor: "{colors.canvas}"
    width: "{size.nav-rail}"
    border: "1px right {colors.hairline}"
  side-panel:
    backgroundColor: "{colors.canvas}"
    width: "{size.side-panel}"
    shadow: "{elevation.panel}"
    padding: "{spacing.lg}"
  bottom-sheet:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.xl} {rounded.xl} 0 0"
    shadow: "{elevation.sheet}"
    handle: "36×4, {colors.hairline}, 8px from top"
  filter-chip:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: 36px            # 44px hit area via padding
    padding: 0 14px
  filter-chip-selected:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-pressed}"
    border: "1px {colors.primary}"
  segmented-control:
    backgroundColor: "{colors.surface-card}"
    rounded: "{rounded.pill}"
    segmentActive: "{colors.canvas} + {elevation.raised}"
    height: 40px
  poi-list-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    minHeight: 88px
    padding: "{spacing.sm} {spacing.md}"
    divider: "1px {colors.hairline-soft}"
  poi-list-row-highlighted:
    backgroundColor: "{colors.surface-soft}"
  place-header:
    typography: "{typography.place-title}"
    textColor: "{colors.ink}"
  photo-carousel:
    rounded: "{rounded.lg}"
    aspectRatio: "16 / 10"
    attribution: "{typography.caption} on bottom gradient"
  ai-summary-card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.body}"
    typography: "{typography.summary}"
    rounded: "{rounded.lg}"
    padding: "{spacing.md}"
  info-row:
    typography: "{typography.body-md}"
    iconColor: "{colors.muted}"
    minHeight: 44px
  fact-tile:
    backgroundColor: "{colors.surface-soft}"
    rounded: "{rounded.md}"
    padding: "{spacing.sm}"
  status-badge:
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 2px 8px
  source-badge:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.xs}"
  route-field:
    backgroundColor: "{colors.surface-soft}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    height: 44px
  route-timeline-item:
    rail: "2px {colors.hairline}, numbered node {colors.primary-bright}"
    typography: "{typography.body-md}"
    meta: "{typography.caption} {colors.muted}"
  next-poi-banner:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.lg}"
    padding: "{spacing.sm} {spacing.md}"
  banner:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
  text-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    border: "1px {colors.hairline}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 0 14px
  text-input-focused:
    border: "1px {colors.primary}"
    ring: "3px rgba(169,88,62,0.18)"
  skeleton:
    backgroundColor: "{colors.surface-strong}"
    rounded: "{rounded.sm}"
---

# TripMe Design System

Source of truth for TripMe's look and feel. Product behaviour is defined in `docs/Product_Specification.md`; this file defines **how it looks**. Tokens above map to CSS variables in `app/src/index.css` (see [Implementation mapping](#implementation-mapping-shadcnui--tailwind-v4)).

## Overview

TripMe is a **map-first travel companion**. On every main screen the map is the hero and the UI is a thin, calm layer on top of it. The tone is **warm and editorial**, like a good guidebook, not a dashboard:

- A **cream canvas** (`{colors.canvas}` #faf9f5) instead of pure white, so panels and sheets feel like paper sitting over the map.
- A **terracotta/coral accent**: `{colors.primary}` (#a9583e) for interactive elements and `{colors.primary-bright}` (#cc785c) for brand fills on the map (route line, radius ring). It evokes sun-warmed stone and old maps, and contrasts with the blues and greens of the base map.
- A **serif for content** (place names, AI summaries) and a **humanist sans for UI** (buttons, labels, lists). The serif signals "something worth reading"; the sans keeps controls quick to scan.
- **Eight category colors** do the heavy lifting on the map. Everything else in the chrome stays neutral so markers stand out.

Design priorities, in order:
1. **Glanceable while walking:** big targets, high contrast, short text, one-handed use.
2. **The map stays visible:** sheets and panels never fully hide it except at the sheet's full snap point.
3. **Trust:** AI text is always labelled, sources and attributions are always visible.
4. **Same features, layout per device:** bottom sheet and tab bar on phones, side panel and rail on desktop.

## Colors

### Brand
- **Primary** (`{colors.primary}` #a9583e): primary buttons, active tab, selected chip border, text links, focus ring. 5.0:1 against white, so it is safe for text and small UI.
- **Primary Pressed** (`{colors.primary-pressed}` #8c4630): pressed state; text on `{colors.primary-soft}`.
- **Primary Bright** (`{colors.primary-bright}` #cc785c): **non-text** brand fills only: route polyline, radius circle while adjusting, selected-marker halo, logo, PWA icon/splash. Fails text contrast, so never put white text on it.
- **Primary Soft** (`{colors.primary-soft}` #f6e4dc): selected chip background, active nav pill, highlighted timeline item.

### Surfaces (light)
| Token | Hex | Use |
|---|---|---|
| `canvas` | #faf9f5 | App background, side panel, bottom sheet, auth pages |
| `surface-soft` | #f5f0e8 | Hovered/highlighted list rows, fact tiles, route fields |
| `surface-card` | #efe9de | AI summary block, inactive chips, banners, cards |
| `surface-strong` | #e8e0d2 | Pressed rows, skeleton base |
| `surface-raised` | #ffffff | Floating controls **over the map** (search bar, FABs, "Search this area"). Pure white is reserved for these, for maximum contrast in sunlight |
| `hairline` / `hairline-soft` | #e6dfd8 / #ebe6df | Borders and list dividers |

### Surfaces (dark)
Dark theme is a full theme, not an afterthought (Settings → Theme: system / light / dark). The map switches to the matching dark Google map style.

| Light token | Dark value |
|---|---|
| `canvas` | `{colors.dark-canvas}` #181715 |
| `surface-soft` / `surface-card` | `{colors.dark-surface}` #1f1e1b / `{colors.dark-card}` #252320 |
| `surface-raised` | `{colors.dark-raised}` #2e2c28 |
| `hairline` | `{colors.dark-hairline}` #3a3833 |
| `ink` / `body` / `muted` | #faf9f5 / #e3e0d8 / #a09d96 |
| `primary` | `{colors.dark-primary}` #d98a6e with `{colors.dark-on-primary}` #141413 text |

Category colors stay the same in dark mode. Markers carry a 2px white ring, which keeps them readable on dark map tiles.

### Text
- **Ink** #141413: titles, primary text, icons.
- **Body** #3d3d3a: running text, AI summary.
- **Muted** #6c6a64: secondary info (distance, "Closes at 18:00", captions). Lowest contrast allowed for information.
- **Muted Soft** #8e8b82: decorative only (placeholder hints, disabled). Never use it for information you need to read.

### Semantic
| Token | Hex | Use |
|---|---|---|
| `success` | #2f7d4a | "Open now", visited check, saved confirmation |
| `warning` | #a86b00 | "Closes soon", stale-data labels, budget-degraded notice |
| `error` | #b93a3a | "Closed", form errors, failed jobs (admin) |
| `info` | #2b6cb0 | Offline / location-off banner icon, tips |
| `favorite` | #d64561 | Heart icon (filled when saved) and the favorite marker badge |

Status is never shown by color alone. Always pair it with text or an icon, e.g. "● Open now · Closes 18:00".

### POI category palette
Each category has one fill color plus one Lucide icon. The same pair is used on markers, list-row icons, filter chips (as a leading dot) and cluster badges.

| Category | Token | Hex | Icon (lucide) |
|---|---|---|---|
| Landmarks & monuments | `cat-landmark` | #b4532a | `landmark` |
| Museums & galleries | `cat-museum` | #6b4fa3 | `palette` |
| Religious sites | `cat-religious` | #8a6d1f | `church` |
| Parks & nature | `cat-nature` | #3f7d4e | `trees` |
| Viewpoints | `cat-viewpoint` | #2f7c8a | `binoculars` |
| Historic sites & ruins | `cat-historic` | #8a5a3c | `castle` |
| Culture & entertainment | `cat-culture` | #b23a6b | `drama` |
| Food & drink (opt-in) | `cat-food` | #c77700 | `utensils` |

All fills reach ≥ 3:1 against a white icon (WCAG non-text contrast). Do not add a ninth category color without checking it against the others and against both map styles.

### Map colors
- **User location** `{colors.user-location}` #1a73e8: the only blue in the system. It follows the convention people know from Google and Apple Maps, so they find themselves at once. Accuracy circle is `{colors.user-accuracy}`.
- **Route**: active polyline 6px `{colors.primary-bright}` with a 2px white casing. Alternatives are 5px `{colors.route-alternative}`. The corridor is a translucent `{colors.route-corridor}` band with no stroke.
- **Base map style**: custom light and dark JSON styles that hide Google's own POI icons and business labels (`poi` → visibility off, except parks as soft green areas), so only TripMe markers carry meaning. Roads stay neutral grey; water is a muted blue-grey.

## Typography

### Families
- **Source Serif 4** (open source, variable): place names, screen titles, AI summary. Gives content an editorial, guidebook voice.
- **Inter** (open source, variable): all UI, including navigation, buttons, chips, lists, forms and metadata. Use tabular numbers (`font-variant-numeric: tabular-nums`) for distances, durations and ratings.
- **JetBrains Mono**: admin area only (job payloads, error traces).

Load both via `@fontsource-variable/*` (self-hosted, so the service worker can cache them for offline use). Fallbacks: `Georgia, serif` and `system-ui, sans-serif`.

### Scale
| Token | Font | Size / Weight / LH | Use |
|---|---|---|---|
| `display-lg` | Serif | 32 / 500 / 1.15 | Auth & onboarding headlines, empty-state titles |
| `display-md` | Serif | 26 / 500 / 1.2 | Screen titles on desktop (Favorites, Routes, Profile) |
| `place-title` | Serif | 22 / 600 / 1.25 | Place name in the place sheet header |
| `summary` | Serif | 17 / 400 / 1.6 | AI "In short" text and "Read more" text |
| `title-md` | Sans | 18 / 600 / 1.35 | Section headings inside panels, mobile screen titles |
| `title-sm` | Sans | 16 / 600 / 1.4 | POI name in list rows, card titles |
| `body-md` | Sans | 16 / 400 / 1.5 | Default text, inputs, info rows |
| `body-sm` | Sans | 14 / 400 / 1.45 | Secondary text, banners, toasts |
| `label` | Sans | 14 / 500 / 1.2 | Buttons, chips, segmented controls |
| `caption` | Sans | 13 / 500 / 1.35 | Distance/time meta, attributions, badges |
| `overline` | Sans | 12 / 600 / 1.3 / +0.8px, uppercase | Section labels ("IN SHORT", "KEY FACTS", "SOURCES") |
| `tab-label` | Sans | 12 / 500 / 1.2 | Bottom-nav labels (only place text drops to 12px) |
| `marker-number` | Sans | 13 / 700 | Numbers on route markers and cluster counts |

Rules:
- **Body text is never below 16px on mobile** (spec §5.1). 13–14px is for metadata only.
- The serif is for **content, not controls**. Never set buttons, chips, tabs or inputs in the serif.
- Truncate POI names to 2 lines in lists and 3 in the place header. Never truncate the AI summary.

## Layout

### App shell: mobile (< 768px)
```
┌──────────────────────────┐  ← safe-area-inset-top
│ [ 🔍 Search places    ⚙ ]│  search-bar, 16px from edges
│   [Location off banner]  │  (conditional)
│                          │
│          MAP             │  full-bleed, 100dvh
│              (Search this area)
│                     [◎]  │  map-fabs: recenter/follow, layers & filters
│                     [≡]  │  bottom-right thumb zone, above sheet
│ ╭──────────────────────╮ │
│ │ ───  12 places · 1 km│ │  bottom-sheet (peek / half / full)
│ ╰──────────────────────╯ │
│ Explore Routes Favs  Me  │  bottom-nav 64px + safe-area-inset-bottom
└──────────────────────────┘
```
- Screen gutter `{spacing.md}` (16px).
- FABs sit 16px from the right edge and 16px above the sheet's current top edge, and move with the sheet up to the half snap point. At full snap they hide.
- The search bar stays pinned at the top. At full sheet snap it merges into the sheet header.
- Use `100dvh` and `env(safe-area-inset-*)` everywhere. No hover-only interactions.

### App shell: desktop (≥ 1024px)
```
┌────┬──────────────────┬─────────────────────────────┐
│ ◉  │ [/ Search…     ] │                             │
│Expl│ Radius · Filters │                             │
│Rout│──────────────────│            MAP              │
│Favs│ POI list  /      │                       [◎]   │
│ Me │ Place details    │                       [≡]   │
│    │ (stacked, ← Back)│                       [+/-] │
└────┴──────────────────┴─────────────────────────────┘
 72px      400px                 remaining
```
- **Nav rail** 72px (icons + labels) on the far left; the logo sits at the top and the avatar menu at the bottom.
- **Side panel** 400px, `{spacing.lg}` gutter, scrolls on its own. Place details push on top of the list with a back button. They never open in a modal.
- Map controls sit at the right edge. Zoom +/- is shown on desktop only.
- **Tablet (768–1023px)**: desktop layout, but the side panel is collapsible (chevron tab on its edge; collapsed width 0 with a floating "Show list" button).

### Non-map screens
Favorites, Routes and Profile follow the same shell. On mobile they are full-screen lists (with a "Map" toggle for Favorites). On desktop the list lives in the side panel and the map shows the items. Settings and Admin are plain content pages with a max width of 720px (admin tables up to 1200px).

### Spacing
4px base. Tokens: 4 · 8 · 12 · 16 · 24 · 32 · 48. Panels use 16px (mobile) or 24px (desktop) gutters; the gap between sections inside a sheet or panel is 24px, and between related rows 8–12px.

## Elevation & Depth

The base is flat: panels, lists and sheets use color blocks and hairlines. **Shadows are reserved for things that float over the map**, because they need to separate from busy map tiles:

| Level | Token | Use |
|---|---|---|
| Flat | — | Lists, side-panel content, cards inside sheets |
| Hairline | 1px `hairline` | Inputs, dividers, nav borders |
| Raised | `elevation.raised` | Search bar, FABs, "Search this area" pill, banners over map |
| Sheet | `elevation.sheet` | Bottom sheet |
| Panel | `elevation.panel` | Desktop side panel edge onto the map |
| Marker | `elevation.marker` | All map markers |
| Dialog | `elevation.dialog` + `scrim` | Confirm dialogs (delete account), filter sheet on mobile |

## Shapes

| Token | Value | Use |
|---|---|---|
| `xs` | 4px | Source badges, tiny tags |
| `sm` | 6px | Skeleton bars, thumbnails in dense rows |
| `md` | 10px | Buttons, inputs, route fields, fact tiles (shadcn `--radius`) |
| `lg` | 14px | Cards, AI summary, photo carousel, dialogs |
| `xl` | 20px | Bottom-sheet top corners, floating search bar |
| `pill` | 9999px | Chips, status badges, segmented controls, "Search this area" |
| `full` | 50% | FABs, icon buttons, avatars, marker heads |

Photos: list thumbnails are 64×64 with `rounded.md`; carousel images are 16:10 with `rounded.lg`. Images always have a `surface-strong` placeholder background so empty slots don't flash white.

## Components

All components build on shadcn/ui primitives in `app/src/components/ui/` (Button, Sheet, Tabs, Badge, Skeleton, Toast, Dialog, Switch, Command…). Map-specific components live in the map feature folder.

### Map markers (Google Advanced Markers, custom SVG/HTML)
| Variant | Spec |
|---|---|
| **Default** | 36px teardrop pin, fill = category color, 2px white ring, white 18px Lucide icon, `elevation.marker`. Hit area is padded to 44px. |
| **Selected** | 48px, raised z-index, 4px `primary-bright` halo at 40% alpha, plays `marker-pop` on select. The matching list row is highlighted. |
| **Hovered** (desktop) | Scales to 42px. Linked both ways with the list row (`poi-list-row-highlighted`). |
| **Favorite** | Default pin + 16px `favorite` heart badge at top-right with a white ring. Always shown, even when its category is filtered out. |
| **On-route** | Round 32px pin with the order number (`marker-number`, white) on the category fill. The category icon moves into a 14px badge. |
| **Visited** | Fill `visited-marker`, icon at 70% opacity, plus a small check badge. |
| **Cluster** | Circle 36–52px (scales with count), fill = dominant category color, white count in `marker-number`, 3px white ring. |
| **User location** | 16px `user-location` dot, 3px white ring, `location-pulse` halo, `user-accuracy` circle, and a 60° gradient heading cone when heading is known. Never a pin. |

Each marker has an `aria-label` such as "Acropolis Museum, museum, 450 metres", and markers are reachable by keyboard.

### Search bar
Floating pill-ish bar (`search-bar`) at top of map on mobile and at the top of the side panel on desktop (shown there as a flat `text-input` with a leading search icon). It shows the `/` shortcut hint on desktop. Results open as a list (shadcn `Command`) beneath it: each row has a category icon, name, locality and distance. Selecting one centers the map and opens the place sheet, which offers "Explore around here" and "Route to here".

### Map controls (FABs)
48px circular `map-fab` buttons, stacked with 12px gaps:
- **Recenter / follow**: `locate` icon when not following, `locate-fixed` in `user-location` blue when following.
- **Layers & filters**: `sliders-horizontal`. Opens the filter sheet on mobile and scrolls to filters in the panel on desktop. Shows a `primary` dot badge when non-default filters are active.

### "Search this area" pill
Appears top-center below the search bar after a manual pan. Ink background, cream text, `refresh-cw` icon. Fades in at `motion.base`.

### Bottom sheet (mobile)
Built on a drag-capable sheet (e.g. `vaul` drawer) with three snap points: **peek** (`size.sheet-peek`), **half** (50dvh) and **full**. 36×4 drag handle. The header shows the result count and radius ("14 places · 1 km") with sort control on the right. At half, the map stays interactive above the sheet. Swipe down from peek on a place sheet returns to the list. Background is `canvas`, with top corners `rounded.xl`.

### Filter controls
- **Category chips** (`filter-chip`): multi-select, leading 8px category-color dot, horizontal scroll row in the panel. In the mobile filter sheet they wrap into a grid. Selected chips use `filter-chip-selected` plus a check icon. Food & drink sits last and is off by default.
- **Radius** (`segmented-control`): 500 m · 1 km · 2 km · 5 km · 10 km. While adjusting, the radius circle (`primary-bright` 2px stroke, 8% fill) is drawn on the map.
- **Sort**: Recommended · Nearest · Top rated, as a compact select.
- The mobile filter sheet has "Reset" (ghost) and "Show N places" (primary, full width) pinned at the bottom.

### POI list row (`poi-list-row`)
```
[64 thumb] Acropolis Museum                    [♡]
           🏛 Museum · 450 m · 6 min walk
           ★ 4.7 (32k) · ● Open · Closes 20:00   [W]
```
- Thumbnail 64px `rounded.md`. With no photo, show a category-colored tile with the white icon.
- Name in `title-sm`, max 2 lines. The meta line is `caption`/`muted` with tabular numbers.
- Open status uses `status-badge` colors (success/warning/error text, no fill).
- The `[W]` Wikipedia `source-badge` appears for Wikipedia-only places.
- Heart toggle is a 44px `icon-button` with an optimistic fill and a haptic tick.
- On route timeline rows, the meta line reads "km 12 · 400 m off route · ~5 min detour".

### Place sheet / panel
Stacked top to bottom, 24px between sections:
1. **Header**: `place-title` name; category chip + distance; a row of actions: **Save** (heart), **Directions** (primary button), **Add to route** (secondary, only when a route is active), plus a close (mobile) or back (desktop) button.
2. **Photo carousel**: 16:10 with snap scrolling and dots. A caption on a bottom gradient shows the author attribution ("Photo: Jane D. · Google").
3. **AI summary** (`ai-summary-card`):
   - `overline` "IN SHORT" with a `sparkles` icon, and a **Listen** `icon-button` (`volume-2`, toggles to `square` while speaking) on the right.
   - Text in `summary` serif, 60–120 words.
   - "Read more" text link expands to the long version in place.
   - Footer in `caption`/`muted`: "AI-generated summary · may contain mistakes", followed by "Sources:" links (Wikipedia · Google Maps) and "From Wikipedia, CC BY-SA" when Wikipedia was used.
   - **Generating**: a three-line shimmer with "Writing summary…" in `caption`, after which the text streams in.
   - **No sources**: `muted` text "No detailed information available", with no card fill.
   - **AI unavailable**: `banner` "Summary isn't available right now".
4. **Practical info**: `info-row` list with Lucide icons in `muted`: address (`map-pin`), hours (`clock`, expandable week table, status line "Open now · Closes at 18:00"), rating (`star`), website (`globe`), phone (`phone`), price level, wheelchair (`accessibility`). Stale data gets a `caption`/`warning` label such as "Hours updated 3 h ago".
5. **Key facts**: 2-column grid of `fact-tile` (overline label + `body-md` value): Built, Architect, Heritage (UNESCO badge), Height.
6. **Attribution footer**: Google Maps attribution when Google content is shown.

### Routes
- **Route planner** (side panel or full-screen sheet): stacked `route-field`s for Origin (default "My location" with `locate` icon), up to 5 stops (drag handle `grip-vertical`, remove `x`) and Destination, joined by a dotted vertical connector. Includes a "+ Add stop" ghost button and a swap button. The travel mode `segmented-control` offers walk · bike · drive (`footprints`, `bike`, `car`).
- **Route summary card**: distance and duration in `title-md` with tabular numbers. Alternatives appear as small cards (`surface-card`); the selected one has a `primary` border.
- **Corridor**: a slider (100 m – 10 km) with a value label, plus the same category chips as Nearby.
- **POI timeline** (`route-timeline-item`): a vertical rail with numbered nodes in `primary-bright` that match the on-route markers. Each item shows "km 12 · Castle of X · 400 m off route · ~5 min detour" and an "Add as stop" ghost action.
- **Next-POI banner** (`next-poi-banner`): pinned at the top of the map while on the move. Ink surface: "Next: Old Bridge — 1.2 km ahead" with the category icon.
- **Proximity alert**: a `toast` with the category icon, name and "200 m away · View", plus a vibration.
- **Start navigation**: primary full-width button with `navigation` icon. It deep-links to Google Maps or Apple Maps.
- **Saved routes list**: rows with name (`title-sm`), "Athens → Delphi · 182 km · Drive" (`caption`), updated date and an overflow menu (rename, delete).

### Favorites
List and map toggle (mobile) or panel list and map (desktop). Above the list: a search input, category filter chips, and a sort select (Date saved · Name · Distance). Rows use `poi-list-row` plus a visited checkbox and a one-line note preview in `body-sm`/`muted`. Visited rows dim the thumbnail to 60%. Tapping a row opens the place sheet, which shows a **Note** textarea (500 chars, counter in `caption`) and a **Visited** switch.

### Banners, toasts & system states
- **Location off banner**: `banner` under the search bar with `info` icon: "Location off — exploring around *Plaka*" and a "Turn on" text link.
- **Offline banner**: "You're offline — showing saved data", `wifi-off` icon, pinned at the top.
- **Budget / rate limit**: `banner` with `warning` icon. A 429 shows "You're going a bit fast — try again in a minute."
- **Toasts** (shadcn Toaster): ink background, bottom-center above the sheet or tab bar on mobile, bottom-right of the map on desktop. Auto-dismiss after 4s; undo is offered for unsave.
- **Skeletons**: list rows (thumb + 2 bars) and place sheet (carousel block + title bar + 4 lines) on `surface-strong`, with a gentle shimmer that is disabled under reduced motion.
- **Empty state**: centered in the sheet or panel with a line icon, a `title-md` message and an action. Example: "Nothing notable within 1 km" with a "Try 5 km" primary button.
- **Error state**: inline, never a blank screen: "Couldn't load places" with a "Retry" secondary button. Show partial results whenever possible.

### Onboarding & permission
- **Pre-permission screen**: full-screen `canvas` with a simple line illustration (coral and ink strokes), a `display-lg` headline "See what's around you", one paragraph explaining why location is needed, then "Allow location" (primary) and "Not now" (ghost).
- **3-step intro**: a carousel (location, favorites, routes) with dots, a "Skip" ghost button at top-right, and "Next" / "Start exploring" primary.
- **Add to Home Screen prompt**: bottom `banner` card with app icon, "Install TripMe" and Install / Dismiss.

### Auth & account
Centered single column (max 400px) on `canvas` with the logo, a `display-lg` serif headline ("Welcome back"), 44px inputs, a full-width primary button and text links. Errors show inline under fields in `error` `body-sm`.
Settings is a grouped list (shadcn `Card`-less, separated by `overline` group titles): Account, Preferences (language, units, travel mode, radius, categories, theme, proximity alerts), Danger zone (delete account → `button-destructive` + confirmation dialog requiring typed confirmation).

### Admin (role ADMIN)
Desktop-oriented content pages using shadcn `Table` and `Tabs` (Integrations · Usage · Jobs · Summaries). Health uses status dots (success/warning/error with text labels) and p95 values in tabular numbers. Job payloads and errors are in `mono` inside `surface-soft` blocks. Retry, regenerate and delete use secondary or destructive buttons with confirmation. Charts follow the chart tokens (`--chart-1..5`) mapped from the category palette.

## Motion

- Standard easing `cubic-bezier(0.2, 0, 0, 1)`. Durations: 120ms (press, toggle), 200ms (fades, chip select), 280ms (sheet snap, panel push).
- Sheet snapping uses spring-like easing; dragging tracks the finger 1:1.
- Map camera moves use Google's built-in `panTo` / smooth zoom. Never animate the camera on every GPS tick; follow mode eases at most once per second.
- The heart toggle scales to 1.15 and back and fills with `favorite`.
- **`prefers-reduced-motion`**: disable the pulse, shimmer and marker pop; sheet and panel transitions become 0ms fades; camera moves jump instead of fly.

## Accessibility

- WCAG 2.1 AA. Text contrast ≥ 4.5:1 (all `ink`/`body`/`muted` on `canvas`/`surface-*` pass), and non-text UI ≥ 3:1.
- Tap targets ≥ 44×44 everywhere on touch, including markers via padded hit areas.
- Visible focus: 2px `primary` outline + 2px offset (`ring` token). Never remove outlines.
- The list view is the full non-map alternative. Every marker action is also available from its list row.
- Focus moves to the sheet or panel heading when a place opens, and returns to the originating row or marker when it closes. The bottom sheet is a labelled dialog region at full snap.
- Keyboard (desktop): `/` search, `Esc` close place panel, `↑/↓` move through results (and highlight the marker), `Enter` open, `F` toggle favorite.
- Announce async changes via `aria-live="polite"`: "12 places found", "Saved to favorites", proximity alerts.
- Outdoor readability: on mobile, never place `muted` text directly on map tiles. Floating text always sits on `surface-raised`.

## Implementation mapping (shadcn/ui + Tailwind v4)

Replace the neutral shadcn defaults in `app/src/index.css` with these values. Add custom tokens to `@theme inline` so they are usable as Tailwind utilities (`bg-cat-museum`, `text-favorite`, etc.).

| CSS variable | Light | Dark |
|---|---|---|
| `--background` | canvas #faf9f5 | #181715 |
| `--foreground` | ink #141413 | #faf9f5 |
| `--card` / `--popover` | #ffffff | #252320 |
| `--primary` | #a9583e | #d98a6e |
| `--primary-foreground` | #ffffff | #141413 |
| `--secondary` | surface-card #efe9de | #252320 |
| `--secondary-foreground` | #141413 | #faf9f5 |
| `--muted` | surface-soft #f5f0e8 | #1f1e1b |
| `--muted-foreground` | #6c6a64 | #a09d96 |
| `--accent` | primary-soft #f6e4dc | #3a2a23 |
| `--accent-foreground` | #8c4630 | #f0b9a5 |
| `--destructive` | #b93a3a | #e06a6a |
| `--border` / `--input` | #e6dfd8 | #3a3833 |
| `--ring` | #a9583e | #d98a6e |
| `--radius` | 0.625rem | — |
| `--sidebar` (nav rail / side panel) | #faf9f5 | #181715 |
| `--chart-1..5` | cat-landmark, cat-museum, cat-nature, cat-viewpoint, cat-culture | same |

Custom tokens to add: `--surface-raised`, `--surface-strong`, `--primary-bright`, `--success`, `--warning`, `--info`, `--favorite`, `--user-location`, `--cat-*` (8), and `--font-serif` / `--font-sans` / `--font-mono`.
Category metadata (color token, icon, label, Google types) lives in **one** shared config, e.g. `src/config/categories.ts`, used by markers, chips, rows and the API filter mapping.

## Do's and Don'ts

### Do
- Keep the map visible and dominant. Chrome floats on top of it and stays small.
- Use category color + icon consistently across marker, row, chip and cluster.
- Put floating controls on `surface-raised` with `elevation.raised` so they read over any map tile.
- Use the serif for place names and AI summaries; the sans for everything you tap.
- Label AI text and show sources and attributions every time, even in compact views.
- Design the mobile layout first, then the desktop layout as its own arrangement (panel + rail), not a stretched phone.
- Provide hover states on desktop (row ↔ marker linking, button hover = 6% ink overlay). On touch, everything hover does must also work on tap.

### Don't
- Don't use `primary-bright` coral for text or as a background under text.
- Don't introduce blue as an accent. Blue means "you are here" and nothing else.
- Don't show Google's own POI icons on the base map. They compete with TripMe markers.
- Don't use color alone for status (open/closed, visited, health).
- Don't put body text under 16px on mobile, or tap targets under 44px.
- Don't open place details in a centered modal. Use the bottom sheet on mobile and the side panel on desktop.
- Don't use heavy shadows on flat content. Shadows are for things floating over the map.
- Don't paint large areas in coral. Brand color is an accent; the map supplies the color.

## Responsive Behavior

| Name | Width | Layout |
|---|---|---|
| Mobile | < 768px | Full-screen map, top search, FABs bottom-right, bottom sheet (peek/half/full), bottom tab bar. Filters in a bottom sheet. |
| Tablet | 768–1023px | Desktop arrangement with collapsible side panel; nav rail stays. |
| Desktop | 1024–1439px | Nav rail 72px + side panel 400px + map. Hover linking, keyboard shortcuts, zoom controls. |
| Wide | ≥ 1440px | Same; side panel may grow to 440px. Content pages cap at 720px (settings) / 1200px (admin). |

Acceptance checks at 375px (no horizontal scroll, all primary controls within thumb reach), 768px and 1280px.

## PWA & Brand Assets

- **Logo**: a rounded map-pin mark in `primary-bright` with a small cream compass star cut-out, next to a "TripMe" wordmark in Source Serif 4 600. Provide SVG, a 512px maskable icon on `primary-bright`, and a monochrome variant.
- **Manifest**: `theme_color` #faf9f5 (light) / #181715 (dark via `media` meta), `background_color` #faf9f5, display `standalone`.
- **Splash**: cream background with the centered logo.

## Iteration Guide

1. Reference tokens (`{colors.cat-museum}`, `{component.poi-list-row}`). Never inline hex in components.
2. New variants go into `components:` as `<name>-<state>` entries.
3. Check every new color pairing against AA (text 4.5:1, UI 3:1) in **both** themes.
4. Test new map-overlay UI on both a busy city tile and a plain countryside tile, in light and dark.
5. When in doubt, make it bigger and calmer rather than bolder and busier.

## Known Gaps

- The custom Google map style JSON (light/dark) needs to be authored and tuned on device; only the intent is specified here.
- Illustrations for onboarding, pre-permission and empty states are not yet drawn. Style: simple line art in coral and ink on cream.
- Final logo artwork is still to be produced.
- Translations may lengthen UI strings (e.g. German). Chip and button widths must flex, so verify them once more languages ship.
