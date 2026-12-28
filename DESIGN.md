---
name: 3PSTEM Scientific Lab
description: Editorial Ink-Dark scientific instrument workbench & Warm Parchment 3D minimalism inspired by 3PLibrary, with zero AI slop and tactile GPU-composited motion.
colors:
  ink-void: "#07080d"
  ink-canvas: "#0b0d14"
  ink-surface: "#11141c"
  ink-raised: "#1a1e28"
  ink-text: "#eef0f5"
  ink-secondary: "#a3a9b8"
  ink-muted: "#7a8296"
  teal-accent: "#2dd4bf"
  cyan-signal: "#38bdf8"
  terracotta-dark: "#e0804f"
  sage-dark: "#9db186"
  cream-canvas: "#f7f4ee"
  cream-surface: "#fdfbf7"
  cream-raised: "#efe9df"
  cream-text: "#1f1b16"
  cream-secondary: "#5e554a"
  cream-muted: "#7b7266"
  cream-accent: "#0f766e"
  terracotta-warm: "#b9562f"
  sage-warm: "#7c8a6b"
  semantic-positive: "#4cc38a"
  semantic-warning: "#e5a84b"
  semantic-negative: "#e5484d"
typography:
  display:
    fontFamily: "Georgia, 'Noto Serif Thai', 'Thonburi', serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Georgia, 'Noto Serif Thai', 'Thonburi', serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.28
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'IBM Plex Sans Thai', 'SF Pro Text', 'Leelawadee UI', system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  mono:
    fontFamily: "'JetBrains Mono', 'SF Mono', ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink-text}"
    textColor: "{colors.ink-canvas}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-secondary:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.ink-text}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  card-lab:
    backgroundColor: "{colors.ink-surface}"
    textColor: "{colors.ink-text}"
    rounded: "{rounded.lg}"
    padding: "20px"
  socratic-card:
    backgroundColor: "{colors.ink-surface}"
    textColor: "{colors.ink-text}"
    rounded: "{rounded.lg}"
    padding: "16px"
---

# Design System: 3PSTEM Scientific Lab

## Overview

**Creative North Star: "The Archival Lab Bench & Editorial Instrument Console"**

3PSTEM merges the quiet laboratory discipline of an optical instrument bench (`Ink Dark`) with the Warm Editorial 3D Minimalism of `3PLibrary` (`Warm Cream` parchment, editorial serif headlines, terracotta/sage accents, and calm spatial framing). Chrome stays deliberately neutral with crisp `1px` hairlines and zero decorative neon glows, zero side-tab stripes, and zero emoji — giving full visual prominence to the focal moments: 3D simulations, the Ptable-grade Periodic Table Orbital & Oxidation matrix, animated BKT mastery rings, and structured Socratic 2.0 reasoning cards.

### Design Direction (5-Line Commitment)
- **Product.** Interactive STEM learning workbench, MathLaTeX textbook studio, and Socratic problem lab for Thai secondary and olympiad students.
- **Character.** Calm, editorial, tactilely exact.
- **World.** Precision optical laboratory bench (`Ink Dark`) paired with archival library paper & terracotta accents (`Warm Cream`, inheriting `3PLibrary` DNA).
- **Moments.** Live 2D/3D simulations & Periodic Table Spin Orbital / Oxidation Matrix, plus animated BKT Mastery rings and structured Socratic 2.0 reasoning cards.
- **Signature.** Hairline-framed editorial headers with monospace tabular indices (`01`, `L1–L4`) and a precision sliding spring indicator on active navigation and filter rails.

**Key Characteristics:**
- 100% offline-first typography with zero external font CDN calls and zero overused AI default fonts.
- Neutral tonal stepping (`#07080d` -> `#0b0d14` -> `#11141c` -> `#1a1e28` on dark; `#f7f4ee` -> `#fdfbf7` -> `#efe9df` on warm cream) paired with `1px` hairlines.
- Expressive yet disciplined GPU-composited motion (`transform`, `opacity`, CSS custom properties) with complete `@media (prefers-reduced-motion: reduce)` fallbacks.

## Colors

One tinted neutral ramp per theme, three text roles (primary, secondary, muted), and disciplined accent usage reserved for active selection, primary actions, and focal data visualizations.

### Primary
- **Teal Instrument Accent** (`#2dd4bf` dark / `#0f766e` warm cream): Active navigation state, primary interactive handles, positive wave phase (`+`), and mastered BKT progression.
- **Editorial Terracotta** (`#e0804f` dark / `#b9562f` warm cream — from `3PLibrary` DNA): Contrasting negative orbital phase (`-`), editorial index callouts, and warm highlight accents.

### Secondary
- **Cyan Signal** (`#38bdf8`): Reserved strictly for secondary curves and 3D coordinate probes inside plots.
- **Editorial Sage** (`#9db186` dark / `#7c8a6b` warm cream — from `3PLibrary` DNA): Subtle archival status indicator and secondary biology/earth tags.

### Neutral
- **Ink Dark Ramp**: Deepest rail (`#07080d`), page canvas (`#0b0d14`), card surface (`#11141c`), raised controls (`#1a1e28`), hairlines (`rgba(238, 240, 245, 0.09)`), primary text (`#eef0f5`), secondary (`#a3a9b8`), muted (`#7a8296`).
- **Warm Cream Reading Ramp**: Page canvas (`#f7f4ee`), editorial paper card (`#fdfbf7`), raised surface (`#efe9df`), primary ink (`#1f1b16`), secondary (`#5e554a`), muted (`#7b7266`).
- **Semantic Status**: Positive (`#4cc38a`), Warning (`#e5a84b`), Negative (`#e5484d`).

### Named Rules
**The Quiet Chrome Rule.** Navigation, cards, and containers stay neutral; never paint multi-hue gradients or zero-offset colored glows onto routine chrome.

## Typography

**Display & Headline Font:** `Georgia, "Noto Serif Thai", "Thonburi", serif` (100% offline editorial voice inspired by `3PLibrary`).
**Body & UI Font:** `"IBM Plex Sans Thai", "SF Pro Text", "Leelawadee UI", system-ui, sans-serif`.
**Label / Data Mono Font:** `"JetBrains Mono", "SF Mono", ui-monospace, monospace` with `font-variant-numeric: tabular-nums`.
**Mathematics:** Local `KaTeX` (`0.16.x`) with `mhchem` (`\ce{...}`) and `trust: false`.

### Hierarchy
- **Display** (`500`, `clamp(1.75rem, 2.8vw, 2.25rem)`, `1.18`): Page titles and editorial hero headings.
- **Headline** (`500`, `1.25rem–1.375rem`, `1.28`): Section headers and chapter titles.
- **Title** (`500`, `1rem`, `1.4`): Card titles and Socratic block headings.
- **Body** (`400`, `0.9375rem` / `15px`, `1.65`, `65ch–75ch`): Question prose, textbook paragraphs, and explanations.
- **Label / Meta** (`400`, `0.75rem–0.8125rem` / `12–13px`, `1.4`): Counts, keycaps, oxidation state summaries, and timestamps.

### Named Rules
**The Weight-Restraint Rule.** Keep headings at weight `400–500` (`600` max on brand wordmark, element symbols, and bold common oxidation states). Never use `700–900` weights, gradient text, or italic Thai prose.

## Layout

- **4px Spatial Rhythm:** All spacing, padding, gaps, and control heights align to multiples of `4px` (`4, 8, 12, 16, 20, 24, 32`).
- **Asymmetric Overview Composition:** Home top row uses a `1.2fr : 0.8fr` editorial split (Resume Learning vs Quick Search) to avoid flat equal-box grids.
- **App Shell & Workbenches:** Top Masthead (`56px`), collapsible Taxonomy Rail, fluid main column (`max-width: 1240px` overview / `1520px` workbench), and split Practice/Textbook/Lab stages that stack cleanly below `760px`.
- **Chip & Button Anti-Reflow:** All filter chips maintain constant `1px solid` borders across active/inactive states with `flex-wrap: wrap`, `min-width: 0`, and `touch-action: manipulation`.

## Elevation & Depth

Surfaces communicate hierarchy through tonal stepping (`--canvas` -> `--surface` -> `--raised`) and crisp `1px` hairlines rather than blurred colored shadows. Only floating popovers, dialogs, and drawers carry neutral elevation (`0 12px 32px rgba(0, 0, 0, 0.36)`). Primary overview cards add subtle pointer-tracked `3D` perspective tilt (`<= 3deg`) and a quiet neutral hairline spotlight on fine pointers (`pointer: fine`).

### Named Rules
**The Full-Border Rule.** Never use one-sided `border-left` / `border-inline-start` accent bars or pseudo-element stripes on rounded containers; use a complete `1px` hairline border with a subtle semantic tint and leading label.

## Shapes

- **Nested Radius Discipline:** Inner radius = `outer radius - padding` (minimum `4px`).
- Keycaps, orbital boxes & small badges: `4px–6px` (`--radius-xs`, `--radius-sm`).
- Buttons, inputs & filter chips: `8px` (`--radius-md`).
- Cards, Socratic blocks & simulation frames: `12px` (`--radius-lg`).
- Dialogs & major panels: `16px` (`--radius-xl`).

## Components

### Sliding Spring Indicator Rail
- Mounted via `StemMotionUX.bindSlidingIndicator` on primary navigation, chapter tabs, and resource studio facet groups.
- Moves a single GPU-composited `.ux-sliding-pill` via `transform: translate3d(...)` backed by `ResizeObserver` with automatic teardown on rebind/destroy.

### OpenUI-Inspired Socratic 2.0 Response Card
- Declarative Vanilla JS card (`.soc-card`, zero `.innerHTML`) separating Header (Mode + Depth `L1–L4`), Concept Focus (`Feed Up`), Diagnostic & Next-Step Prompt (`Feed Back` + `Feed Forward`), Interactive Choice Chips (`scaffolded_choices`), and Worked Mini-Example (`worked_mini_example`).

### Animated SVG BKT Mastery Ring & Celebration Micro-Burst
- Precision SVG progress ring animating `stroke-dashoffset` with `cubic-bezier(0.22, 1, 0.36, 1)`.
- One-shot 6-ray SVG micro-burst (`480ms`, `transform` + `opacity`, auto-removed) on correct answers or mastery level-ups.

### Ptable-Grade Periodic Table (Electrons & Oxidation States)
- 18-column scrollable matrix supporting both Properties/Heatmap and Electrons/Oxidation States modes, live-hover Spin Orbital Box Diagram (`1s`–`7p`, `4f`, `5f`) with real Aufbau exceptions, and interactive `(n, l, m)` 3D Quantum Orbital stage with teal/terracotta phase contrast.

## Do's and Don'ts

### Do:
- **Do** keep all spacing on the `4px` grid and enforce `tabular-nums` on every counter, score, atomic number, and timer.
- **Do** clean up all event listeners, `ResizeObserver` instances, and Three.js geometries/materials (`disposeObject3D`) on every re-render or mode switch.
- **Do** provide complete `@media (prefers-reduced-motion: reduce)` fallbacks that preserve immediate color/border state feedback.

### Don't:
- **Don't** use emoji characters, external CDNs, Google Fonts, inline `<script>`/`on*=` attributes, or `.innerHTML` on untrusted/new UI.
- **Don't** use overused AI-default sans families, `border-left` side-tab stripes, colored `box-shadow` glows, `transition: all`, or looping decorative animations.
- **Don't** introduce React/Next.js or paid external gateways into `3PSTEM`'s Vanilla JS stack.
