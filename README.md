# MeeDraw

Think It. Draw It. Build It. Explore It. A free, local first 2D and 3D diagramming, sketching and simulation workspace. No account, no backend, no watermark.

## What works today (v0.1)

- **Pencil to clean lines**: draw with pen, pencil, marker or highlighter. "Pencil to shapes" recognises lines, arrows, rectangles, diamonds, triangles and ellipses (pure geometry, no AI). "Make solid lines" straightens wobbly strokes. Originals are hidden, never deleted. "Trace a photo" turns a photo of a pencil sketch into vector lines.
- **2D diagram editor**: shapes, connectors (straight, curve, orthogonal), drag to connect, resize, multi select, copy/paste/duplicate, lock, snap to grid, pan and zoom (wheel, pinch, space drag), undo/redo, command palette (Ctrl+K), keyboard shortcuts (?).
- **Auto layout**: top to bottom, left to right, bottom to top, right to left (dagre), radial, circular, grid, force directed, plus Make beautiful.
- **Mermaid**: flowcharts round trip both ways (own parser, tested). The real Mermaid library validates and previews any diagram type live. Non flowchart sources are kept as source with a clear message.
- **Run flowcharts**: safe expression engine (no eval), variables, loops, decisions, print, breakpoints, step back/forward, step limit.
- **3D studio** (lazy loaded Three.js): diagram becomes a scene, height shows flow depth, exploded slider, perspective/ortho, iso/front/top/side, solid/wire/glass, hover labels, camera bookmarks, screenshot, GLB export, GLB import (view only). Falls back to 2D if WebGL is missing.
- **Review**: unconnected objects, loops, duplicate labels, decisions missing branches, unreachable steps.
- **Describe it**: offline sentence parser (steps, then, if/else) lists its assumptions. Optional AI through any OpenAI compatible endpoint or local Ollama; the key stays in your browser.
- **Versions**: checkpoints with restore, automatic snapshots every 2 minutes of editing.
- **Export**: PNG (1x/2x/4x, transparent, dark), SVG, PDF (print dialog), project JSON, Mermaid, Markdown documentation, CSV. Import project JSON.
- **Themes**: system/light/dark, custom accent and grid colour. Splash, home, templates (8).

- **Lanes** (frames) that carry the shapes inside them when moved, **Present** mode (camera glides step by step, speaker notes per object), **Agents** (critic, layout advisor, documentation writer; they only propose, apply is undoable, audit log kept), import of Graphviz DOT, PlantUML (subset), CSV edge list and Markdown with Mermaid, DOT export.
- Measured performance: see docs/PERFORMANCE.md.

## Not built yet (honest list)

Multi user collaboration and CRDT sync, plugin system and marketplace, AI based agents (the three agents are rule based), PDF/Excel import, class/sequence/ER visual editors (Mermaid text only), tables and nested groups, 2D from 3D sync (3D is a view of the 2D model), rulers and guides, 3D benchmarks beyond 150 nodes, Playwright tests in CI, Mee ecosystem adapters, GLB models are view only and not saved.

## Develop

```
npm ci
npm run dev        # http://localhost:5173
npm test           # engine unit tests
npm run build      # typecheck + production build
```

Deploy to Vercel as a static Vite app (`vercel.json` has SPA fallback and security headers). No environment variables are needed.

## Layout

`src/engine` pure logic (types, sketch recognition, layout, mermaid, simulation, lint, text to diagram, exporters, storage, ai). `src/ui` React UI. `src/three` the lazy 3D studio. `tests` unit tests.

Data lives in this browser's IndexedDB. It is not encrypted and never uploaded.

Licence: MIT. Dependencies are MIT/ISC style (react, zustand, three, mermaid, dagre).
