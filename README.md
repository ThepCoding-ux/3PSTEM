# 3PSTEM (`stem.tpwork.site`)

Standalone interactive STEM playground, MathLaTeX textbook studio, Level-2 DC circuit simulator, and multi-format problem workbench for the TPWork ecosystem.

## Architecture
- **Stateless Express BFF (`server.js`)** authenticating via Nexus Portal SSO (`CENTRAL_PORTAL_INTERNAL_URL`) and proxying STEM APIs (`/bff/*`) to **3PMock** (`MOCK_API_INTERNAL_URL`).
- **Sandboxed Library Server (`/sandbox-libs/*`)** serving local vendored Three.js, KaTeX (with `mhchem`), and JSXGraph to `<iframe sandbox="allow-scripts">` widgets without exposing user cookies or upstream networks.
- **Universal Ecosystem Integration** embedding Nexus Portal's `nexus-noggon.js` widget (`Ctrl+K` / `⌘K`) while auto-suppressing during fullscreen Mock Paper exams and interactive circuit labs.

## Local Development & Tests
```bash
npm install
npm test
PORT=3096 MOCK_API_INTERNAL_URL=http://127.0.0.1:3090 CENTRAL_PORTAL_URL=https://tpwork.site npm start
```

## Proxmox Production Deployment
See [DEPLOY.md](./DEPLOY.md) for the exact Proxmox `cd` paths (`/opt/nexus-portal`, `/opt/3pmock`, `/opt/3pstem`, `/root/edge-obsidian-hub`), SQLite backup scripts, legacy container teardown, and post-deploy verification.

## Versioning
- `v2.1.0-phase1`: Standalone repository split, BFF support for multi-STEM formats, Mock Papers, STEM Copilot chat, diagram visibility, and `/sandbox-libs/*`.
- `v2.2.0-phase2`: Scientific Lab UI, Ink Dark & Warm Cream themes, Orbital Knowledge Galaxy, CSP-safe 3D Surface Explorer, 2D Graph/Physics/Pathway labs, isolated widget sandbox, visibility gating, and 4-Key STEM Copilot drawer.
- `v2.3.0-phase3`: Level-2 MNA DC Circuit Simulator (`circuit_sim`), 11-Preset Smart Answer Canvas with Apple Pencil palm rejection, and Multi-Format Mock Paper Builder & Dual-Mode Runner.
- `v2.4.0-phase4`: 3PMock multi-format scanner/bulk classification (`12` formats / `11` canvas presets), Nexus Portal 3PSTEM registry + `get_3pstem_summary` tool + น้องก้อนๆ integration, and `DEPLOY.md`.
- `v3.0.0`: Production fix (Nexus Buddhist-Era date `500` prevention + `.dockerignore`), dynamic taxonomy CRUD, 10,000+ CSV/JSON/JSONL chunked bulk importer & 3PMock collection auto-sync, 4-Key AI Vertex/AI Studio fallback + lenient JSON parsing, single-row Liquid Glass masthead, CALYSTRIA 10-preset 3D Surface Explorer, auto-mount diagrams, `#040507` auto-fit Constellation Filament Graph, and zoomable Bio Pathway.
- `v3.1.0`: Full OneClickMath-inspired UX/UI overhaul (OneClick Light white/cobalt theme + 3-theme cycle, vertical Quest Learning Path with `เรียนต่อ` CTA, sticky Lesson TOC + floating bar, Exam Arena PDF Booklets with auto-extract into active question bank and Dual-Tab Reader, 1.0–10.0 5-tier Difficulty scale), SQLite FTS5 active question search, 2-tier NuminaMath-CoT (859,594 rows) + Hendrycks MATH archive with `math.number_theory` taxonomy & streaming Python importer, and CALYSTRIA 10-preset fix.
- `v3.2.0`: 3PApply-grade fullscreen Focus Exam Runner (`จัดชุดฝึกทำ (Focus)` with 1-Click Smart Sets, Error Log drills, side-by-side persistent per-question Scratchpad, keyboard shortcuts `1–4` / `←→` / `S` / `N`, `/questions/:id/self-grade`, and LaTeX fraction/numeric equivalence grading) plus Constellation HUD de-duplication, wider chapter spacing, and nowrap checkbox alignment.
