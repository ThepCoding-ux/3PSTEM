---
name: 3PSTEM Scientific Lab
description: Quiet Ink-Dark scientific instrument workbench with focused interactive mathematical and physical simulation moments, plus a Warm Cream reading surface.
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
  cream-canvas: "#f7f4ee"
  cream-surface: "#fdfbf7"
  cream-raised: "#efe9df"
  cream-text: "#1f1b16"
  cream-secondary: "#5e554a"
  cream-muted: "#7b7266"
  cream-accent: "#0f766e"
  semantic-positive: "#4cc38a"
  semantic-warning: "#e5a84b"
  semantic-negative: "#e5484d"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, IBM Plex Sans Thai, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Plus Jakarta Sans, IBM Plex Sans Thai, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "IBM Plex Sans Thai, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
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
---

# Design System: 3PSTEM Scientific Lab

## Overview

**Creative North Star: "The Precision Lab Notebook & Instrument Console"**

3PSTEM combines the calm discipline of a scientific instrument console with the clarity of a typeset mathematical notebook. Guided by **Unslop** and **Impeccable** craft principles, the chrome stays deliberately quiet — neutral ink-tinted surfaces, 1px hairline dividers, crisp Thai/Latin sans + monospace figures — so color and luminous geometry live inside the **focal moments**: the Orbital Knowledge Galaxy, the 3D Surface Explorer, interactive physics circuits, and pathway canvases.

### Design Direction (5-Line Commitment)
- **Product.** Interactive STEM learning playground, MathLaTeX textbook studio, and multi-format problem workbench for Thai competition and high-school learners.
- **Character.** Calm, exact, quietly luminous.
- **World.** Dark optical laboratory bench (`Ink`) paired with warm archival paper (`Warm Cream`) for long-form LaTeX textbook reading.
- **Moments.** Two places carry rich visual energy: the Orbital Knowledge Galaxy on the overview, and live 2D/3D simulations (3D calculus surfaces, DC circuits with real current particles, pathway graphs).
- **Signature.** Numbered lab tabs (`01..05`) with a sliding glass-lens indicator and live KaTeX formula readouts synchronized directly with interactive parameters.

**Key Characteristics:**
- Quiet ink-tinted surfaces (`#0b0d14` canvas, `#11141c` card) with zero decorative neon glows, zero purple-to-blue gradients, and zero emoji icons in navigation or labels.
- Single emerald-teal accent (`#2dd4bf` dark / `#0f766e` cream) reserved for active selection, primary toggles, and live simulation state.
- Dual-mode theme switching: **Dark Lab** default for exploration/problem-solving, **Warm Cream Paper** for textbook reading and XeLaTeX drafting.

## Colors

### Primary
- **Teal Instrument Accent** (`#2dd4bf` on Dark Lab / `#0f766e` on Warm Cream): Active tab underline/lens, selected chapter state, primary simulation handles, and active current/vector highlights. Always keeps >= 4.5:1 contrast with dark/white foreground text.
- **Cyan Signal** (`#38bdf8`): Reserved strictly for secondary chart/surface curves and probe coordinates (`P(x, y, z)`) inside data visualizations.

### Neutral
- **Ink Dark Ramp**: Deepest sidebar/rail (`#07080d`), page background (`#0b0d14`), card/panel (`#11141c`), raised controls/inputs (`#1a1e28`), hairlines (`rgba(238, 240, 245, 0.08)`), primary text (`#eef0f5`), secondary text (`#a3a9b8`), muted text (`#7a8296`).
- **Warm Cream Reading Ramp**: Page background (`#f7f4ee`), textbook card (`#fdfbf7`), raised surface (`#efe9df`), primary text (`#1f1b16`), secondary text (`#5e554a`), muted text (`#7b7266`).
- **Semantic Status**: Positive (`#4cc38a` dark / `#16a34a` cream), Warning (`#e5a84b`), Negative (`#e5484d` dark / `#dc2626` cream).

### Named Rules
**The One-Moment Rule.** Chrome stays neutral; only the active simulation, data plot, or galaxy node carries rich multi-hue luminance. Never apply colored box-shadows or gradients to navigation shells or routine cards.

## Typography

- **Interface & Display:** `Plus Jakarta Sans` paired with `IBM Plex Sans Thai` for seamless Thai/English kerning and diacritic clearance.
- **Mathematics:** Local `KaTeX` (`0.16.x`) with `mhchem` chemistry extension (`\ce{...}`) and `trust: false`.
- **Numbers & Code:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` for coordinates, token budgets, prices, timer clocks, and circuit meter readings.

### Hierarchy
- **Page / Chapter Title:** `2rem` (32px), weight `500`, line-height `1.15`, tracking `-0.02em`.
- **Section Heading:** `1.375rem` (22px), weight `500`, line-height `1.25`.
- **Card / Callout Title:** `1rem` (16px), weight `500`, line-height `1.4`.
- **Body / Question Content:** `0.9375rem` (15px), weight `400`, line-height `1.65`, measure `65ch–75ch` in reading mode.
- **Meta / Counts / Keycaps:** `0.75rem–0.8125rem` (12–13px), weight `400`, zero uppercase tracking distortion, zero negative letter-spacing on small text.

### Named Rules
**The Weight-Restraint Rule.** Keep headings between `400` and `500` (`600` max on brand wordmark). Never use `700–900` weights, gradient text fills, or italic emphasis in Thai prose.

## Layout

- **4px Spatial Rhythm:** All spacing, padding, gaps, and control heights use multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 48`).
- **App Shell:** Top Instrument Bar (`56px` height) with centered Glass Navigation Dock (`01..05`), collapsible `264px` Taxonomy Index Sidebar, fluid Workbench Canvas (`max-width: 1520px`), and slide-over 4-Key STEM Copilot Chat Drawer.
- **Split Workbenches:** Textbook Studio (`1fr : 1.4fr` original PDF page vs editable KaTeX blocks), Interactive Lab (`1.5fr` interactive canvas left vs `1fr` Inspector right), Mock Paper (`scrollable exam sheet` alongside `docked canvas/circuit scratchpad`).
- **Responsive Breakpoints:** Sidebar collapses to drawer under `960px`; split workbenches stack vertically in reading order under `760px`; all touch targets >= `40px` for iPad Apple Pencil use.

## Elevation & Depth

Surfaces use tonal steps (`#0b0d14` -> `#11141c` -> `#1a1e28`) and crisp `1px` hairlines (`8%` primary ink opacity) instead of blurry colored shadows. Only floating glass docks, command dialogs, and drawers use subtle neutral elevation (`0 12px 32px rgba(0, 0, 0, 0.36)`) with `backdrop-filter: blur(14px)` strictly scoped to floating overlays.

## Shapes

- **Nested Radius Discipline:** Inner radius = `outer radius - padding` (floor `4px`).
- Keycaps & badges: `4px–6px` (`--radius-xs` / `--radius-sm`).
- Buttons, inputs & nav items: `8px` (`--radius-md`).
- Cards & simulation frames: `12px` (`--radius-lg`).
- Floating Glass Dock & modals: `16px` (`--radius-xl`).

## Components

### Glass Navigation Dock (Sliding Lens)
- Compact horizontal dock containing `01 ภาพรวม`, `02 ตำรา`, `03 Lab`, `04 โจทย์ & Mock`, `05 ทบทวน`.
- Active lens indicator glides via `transform: translateX(...)` using the unified easing curve (`cubic-bezier(0.22, 1, 0.36, 1)`, `240ms`), zero bounce.

### Interactive Simulation Frame & Sandboxed Widget
- Header bar with mode badge, visibility badge (`always` / `solution_only` / `hint`), fullscreen toggle, and "แก้ไข / Prompt Bridge" trigger.
- Sandboxed HTML widgets render inside `<iframe sandbox="allow-scripts">` with strict CSP (`connect-src 'none'`), loading only local `/sandbox-libs/*`.

### Smart Multi-Preset Answer Canvas & DC Circuit Board
- Toolbar with inline Lucide SVG icons (`16px`, `stroke-width: 1.5`), Apple Pencil palm-rejection (`pointerType === 'pen'`), `touch-action: none`, preset selector (`coordinate_plane`, `geometry_board`, `circuit_sim`, `fbd_physics`, `chem_sketch`, `pathway_canvas`, `diagram_overlay`, etc.), and live Physics MNA simulator toggle for circuits.

### Motion Language (Impeccable Spec)
- **Single Easing Curve:** `cubic-bezier(0.22, 1, 0.36, 1)` across all CSS and Web Animations.
- **Durations:** `140ms` hover/press (`transform: scale(0.98)`), `220ms` menus/popovers/sliding lens, `340ms` drawer/view transitions.
- **Properties:** Animate strictly `transform` and `opacity` (plus `background-color`/`border-color`). Never animate `width`, `height`, `top`, or `left`.
- **Accessibility:** Mandatory `@media (prefers-reduced-motion: reduce)` path disabling spatial translations while keeping instant opacity/color state feedback. No decorative `animate-pulse` or `hover:scale` on cards.

### Cross-STEM Discipline Coverage Matrix
| Subject | Default Built-in Labs | Answer Canvas Presets | Frontier AI Widget Targets |
|---|---|---|---|
| **Mathematics** | `surface_3d` (Multivariable), `graph_2d` (Calculus/Functions), `jsxgraph` (Geometry) | `geometry_board`, `coordinate_plane`, `lined` | 3D solids, loci, combinatorics tree visualizers |
| **Physics** | `circuit_sim` (MNA DC Circuits), `optics_wave` (Waves/Optics/SHM/Projectile), PhET | `circuit_sim`, `fbd_physics`, `coordinate_plane`, `diagram_overlay` | Electromagnetic field 3D, ray tracing, pulley dynamics |
| **Chemistry** | `graph_2d` (Titration/Kinetics curves), `pathway_canvas` (Reaction maps), PhET | `chem_sketch`, `grid`, `lined` | 3D orbital/VSEPR geometry, equilibrium Le Chatelier |
| **Biology** | `pathway_canvas` (Metabolism/Cell/Physiology zoom map), `mermaid` | `pathway_canvas`, `diagram_overlay`, `blank` | Interactive Punnett/Pedigree explorer, action potential sim |

## Do's and Don'ts

### Do:
- **Do** align every spacing token to the `4px` grid and keep icon boxes fixed at `16px`/`18px` Lucide SVG strokes (`1.5px`).
- **Do** use `tabular-nums` on every KPI counter, timer, voltage/current readout, and THB budget display.
- **Do** keep navigation chrome calm so the active Galaxy, 3D Surface, or Circuit Simulation owns the visual spotlight.

### Don't:
- **Don't** use emoji characters as UI icons, badges, or nav markers (`🏠`, `🚀`, `✨`, `🔥`).
- **Don't** use purple-to-blue gradients, gradient text fills, glowing pill halos, or `animate-pulse` on static metrics.
- **Don't** use uppercase wide-tracked eyebrow labels above headings or `font-weight: 700–900` everywhere.
- **Don't** add unrequested modal popups when an inline drawer or collapsible inspector works smoothly.
