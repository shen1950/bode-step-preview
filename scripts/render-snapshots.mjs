import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isBodeStep, parseContent } from "../src/core/model.ts";
import { renderParsedHtml, WIDGET_CSS } from "../src/core/render.ts";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "output", "render-snapshots");
const samples = [
  { id: "default", data: "samples/data/default.json", fileName: "example_control_frequency.json" },
  { id: "fopdt-pid", data: "samples/data/fopdt-pid.json", fileName: "example_control_frequency_fopdt_pid.json" },
  { id: "unstable", data: "samples/data/unstable.json", fileName: "control_frequency_unstable_delay.json" },
  { id: "unstable-rhp", data: "samples/data/unstable-rhp.json", fileName: "control_frequency_unstable_rhp.json" },
  { id: "edge-mismatch", data: "samples/data/edge-mismatch.json", fileName: "control_frequency_edge.json" },
  { id: "missing-fields", data: "samples/data/missing-fields.json", fileName: "control_frequency_missing.json" },
  { id: "malformed", data: "samples/data/malformed.json", fileName: "malformed_control.json" },
  { id: "other-json", data: "samples/data/other-json.json", fileName: "example_acquisition_plan.json" },
  { id: "plain-json", data: "samples/data/plain-json.json", fileName: "plain_config.json" },
  { id: "empty", data: "samples/data/empty.json", fileName: "empty.json" },
];
const varStyle =
  "--bs-bg:#ffffff;--bs-fg:#17212b;--bs-muted:#f3f5f8;--bs-muted-fg:#5b6673;--bs-border:#dbe1e8;--bs-primary:#0b6bcb;--bs-danger:#c0392b;";

await mkdir(outDir, { recursive: true });
const summary = [];
for (const sample of samples) {
  const text = await readFile(path.join(root, sample.data), "utf8");
  const parsed = parseContent(text, { fileName: sample.fileName, byteSize: Buffer.byteLength(text, "utf8") });
  const body = renderParsedHtml(parsed);
  const titleText = sample.fileName;
  const doc =
    `<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${titleText} · 伯德图与阶跃响应预览</title><style>${WIDGET_CSS}</style></head>` +
    `<body><div class="bs-root" style="${varStyle}">${body}</div></body></html>\n`;
  await writeFile(path.join(outDir, `${sample.id}.html`), doc, "utf8");
  const entry = {
    id: sample.id,
    kind: parsed.kind,
    htmlBytes: Buffer.byteLength(doc, "utf8"),
    svgCount: (body.match(/<svg /g) ?? []).length,
    curveMag: (body.match(/class="bs-curve-mag"/g) ?? []).length,
    curvePhase: (body.match(/class="bs-curve-phase"/g) ?? []).length,
    curveStep: (body.match(/class="bs-curve-step"/g) ?? []).length,
    gmMarkers: (body.match(/class="bs-mark-gm"/g) ?? []).length,
    pmMarkers: (body.match(/class="bs-mark-pm"/g) ?? []).length,
    bwLines: (body.match(/class="bs-mark-bw"/g) ?? []).length,
    extraMarkers: (body.match(/class="bs-mark-extra"/g) ?? []).length,
  };
  if (isBodeStep(parsed)) {
    entry.freqPoints = parsed.series.length;
    entry.margins = {
      gmDb: parsed.margins.gainMarginDb,
      gmInfinite: parsed.margins.gainMarginInfinite,
      pmDeg: parsed.margins.phaseMarginDeg,
      gcHz: parsed.margins.gainCrossoverHz,
      pcHz: parsed.margins.phaseCrossoverHz,
      bwHz: parsed.margins.bandwidthHz,
    };
    entry.stepAvailable = parsed.step.available;
    entry.stepPoints = parsed.step.points.length;
    entry.pidRows = parsed.pid.rows.map((row) => ({ key: row.key, available: row.available }));
    entry.dataWarnings = parsed.dataWarnings.length;
    entry.missingFields = parsed.missingFields;
  }
  summary.push(entry);
}
await writeFile(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
console.log(
  JSON.stringify(
    summary.map((item) => ({
      id: item.id,
      kind: item.kind,
      svg: item.svgCount,
      mag: item.curveMag,
      phase: item.curvePhase,
      step: item.curveStep,
      gm: item.gmMarkers,
      pm: item.pmMarkers,
      bw: item.bwLines,
      extra: item.extraMarkers,
    })),
    null,
    2,
  ),
);
