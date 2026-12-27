# Performance (measured, not estimated)

Machine: the build sandbox (headless Chromium, software rendering, no GPU). A normal laptop or phone with a GPU will be faster for 3D; treat these as a floor.

## Engine (Node, `BENCH=1 npx vitest run tests/bench.test.ts`, writes docs/bench-output.md)

See `docs/bench-output.md` for the latest table (dagre layout, force layout, lint, Mermaid parse/export, 3D scene build, simulation at 100, 500, 1000 and 5000 nodes).

## 2D canvas in the browser (paste Mermaid in Code, press Apply, then pan with wheel events)

| nodes | apply + first paint | pan frames per second |
|---|---|---|
| 1,000 | about 0.35 s | 61 |
| 5,000 | about 2.1 s | 15 |

Only objects on screen are drawn (culling). When more than 400 objects exist and you are zoomed far out, labels and arrowheads are dropped (level of detail). At 5,000 nodes with the whole diagram in view, panning is usable but not smooth. Not done: canvas or WebGL rendering for the 2D view, workers for layout.

## 3D

Measured only with 150 nodes: about 22 frames per second on software rendering. 1,000 and 5,000 node 3D scenes were not measured. Labels skip the overlap check above 250 objects.

## Known limits

Force layout is O(n squared) on the main thread: it falls back to top to bottom above 1,500 nodes. Mermaid live preview and syntax check turn off above 20,000 characters.
