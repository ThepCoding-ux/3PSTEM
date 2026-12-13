# 3PSTEM (`stem.tpwork.site`) — Product Specification

## Mission & Role in TPWork
3PSTEM is the interactive STEM learning playground, visual textbook studio, and multi-format problem workbench of the TPWork ecosystem (`tpwork.site`), serving Thai secondary/olympiad learners and teachers across **Mathematics**, **Physics**, **Chemistry**, and **Biology**.

### Ecosystem Boundaries (Single Source of Truth)
- **Nexus Portal (`tpwork.site`)**: Central SSO authority, 4-Key AI Vault, Study Goals/Schedule, and the universal "น้องก้อนๆ" Copilot widget.
- **3PMock (`mock.tpwork.site`)**: Single SQLite source of truth (`3pmock_v5.db`) for question banks, multi-format uploads/scanning, AI Engine 4-key routing/budgeting, error logs, and exam rooms.
- **NET-LINK (`net-link.tpwork.site`)**: Encrypted PDF/slide/handwritten note storage, LaTeX OCR extraction, MathLaTeX textbook drafts, and Obsidian sync.
- **3PApply (`apply.tpwork.site`)**: High-speed kinetic runner focused on objective MCQ/text practice.
- **3PSTEM (`stem.tpwork.site`)**: Stateless frontend & BFF dedicated to visual intuition, 2D/3D labs, interactive drawing/circuit simulation canvases, multi-format mock papers, LaTeX split textbooks, and sandboxed AI-generated interactive widgets.

## Core Capabilities
1. **Orbital Knowledge Galaxy (`01 ภาพรวม`)**: Interactive node-and-orbit map visualizing chapter mastery, active textbooks, unsolved questions, and unresolved error logs across Math, Physics, Chemistry, and Biology — paired with an instant toggle to a fast index sidebar.
2. **MathLaTeX Textbook Studio (`02 ตำรา`)**: Side-by-side original PDF/handwriting page viewer with structured KaTeX/mhchem textbook blocks, XeLaTeX/Overleaf `.tex` export, and Obsidian `.md` sync.
3. **Hybrid Interactive Labs & Sandboxed AI Widgets (`03 Lab ทดลอง`)**:
   - **Built-in Labs**: 3D Surface & Geometry Explorer (`surface_3d` via Three.js), 2D Parametric Graph & Calculus Explorer (`graph_2d`), Interactive DC Circuit Simulator (`circuit_sim` with nodal physics solver), Optics/Waves/Mechanics Lab (`optics_wave`), and Zoomable Biology/Chemistry Pathway Canvas (`pathway_canvas`).
   - **Per-Question Sandboxed HTML Widgets (`interactive_html`)**: Prompt-to-Widget bridge enabling external Frontier AI models (Claude, Gemini, ChatGPT) to output self-contained interactive models/animations embedded per question inside strict `<iframe sandbox="allow-scripts">` sandboxes with local `/sandbox-libs/*`.
   - **Visibility Gating**: Each model supports `always` (visible during problem solving), `solution_only` (unlocked after answer verification), or `hint` (on-demand toggle).
4. **Multi-Preset Canvas & Multi-Format Mock Papers (`04 โจทย์ & Mock`)**:
   - **12 STEM Formats**: `mcq`, `short`, `true_false`, `matching`, `freehand`, `canvas_draw`, `circuit_sim`, `geometry_board`, `coordinate_plot`, `fbd_physics`, `chem_sketch`, `pathway_annotate`.
   - **11 Canvas Presets**: Blank, Lined Proof, Dot Grid, Square Grid, Coordinate Plane ($x$-$y$), Geometry Board, Interactive DC Circuit Board, Physics FBD & Vectors, Chemistry Sketch & Lab, Biology Pathway Canvas, and Question Figure Overlay.
   - **Dual Paper Modes**: Full scrollable Mock Paper sheet with inline scratchpad/circuit board alongside Focus one-question-at-a-time mode.
5. **4-Key STEM Copilot & Error Review (`05 ทบทวน` + Side Drawer)**:
   - Persistent 4-Key AI chat with chapter context and 1-click mixed-format Mock Paper generation.
   - Step-by-step freehand & interactive telemetry grading with first-wrong-line diagnostics and deduplicated Error Logs.
