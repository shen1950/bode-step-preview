# scripts

- `rename-iife.mjs`：构建后把 `dist/widget.iife.js` 改名为 `dist/widget.js`（`npm run build` 调用）。
- `sync-samples.mjs`：由 `samples/data/*.json` 生成 `samples/<id>.json`（RenderRequest）、`preview/fixtures.json` 夹具，并回写 `manifest.json` 的 `samples`。改样例数据后必须重跑（`npm run samples:sync`）。
- `render-snapshots.mjs`：不启动浏览器，用同一套 `src/core` 纯逻辑把 10 个样例渲染为 `output/render-snapshots/*.html` 与 `summary.json`（`npm run snapshots`）。
