# 3PSTEM (`stem.tpwork.site`)

Standalone interactive STEM playground, MathLaTeX textbook studio, and multi-format problem workbench for the TPWork ecosystem.

## Architecture
- **Stateless Express BFF (`server.js`)** authenticating via Nexus Portal SSO (`CENTRAL_PORTAL_INTERNAL_URL`) and proxying STEM APIs (`/bff/*`) to **3PMock** (`MOCK_API_INTERNAL_URL`).
- **Sandboxed Library Server (`/sandbox-libs/*`)** serving local vendored Three.js, KaTeX (with `mhchem`), and JSXGraph to `<iframe sandbox="allow-scripts">` widgets without exposing user cookies or upstream networks.
- **Universal Ecosystem Integration** supporting Nexus Portal's `nexus-noggon.js` widget (`Ctrl+K` / `⌘K`).

## Local Development & Tests
```bash
npm install
npm test
PORT=3096 MOCK_API_INTERNAL_URL=http://127.0.0.1:3090 CENTRAL_PORTAL_URL=https://tpwork.site npm start
```

## Versioning
- `v2.1.0-phase1`: Standalone repository split, BFF support for multi-STEM formats, Mock Papers, STEM Copilot chat, diagram visibility, and `/sandbox-libs/*`.
