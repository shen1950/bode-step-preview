import {
  buildLogTicks,
  buildSeriesPath,
  inLinearRange,
  inLogRange,
  linearY,
  logX,
  niceScale,
  type Domain,
  type SeriesLike,
} from "./chart.ts";
import { escapeHtml } from "./escape.ts";
import { fmtBytes, fmtDeg, fmtDb, fmtHz, fmtSec, trimNumber } from "./format.ts";
import {
  DEFAULT_DISCLAIMER,
  DISCLAIMER_CORE,
  MODEL_LABELS,
  describeBandwidth,
  describeGainMargin,
  describePhaseMargin,
  type BodeStepContent,
  type EmptyContent,
  type IncompleteContent,
  type InvalidJsonContent,
  type NonBodeContent,
  type ParsedContent,
  type PidInfo,
  type StepInfo,
  type SystemInfo,
} from "./model.ts";

export const WIDGET_VERSION = "0.1.0";

export function safeColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const text = value.trim();
  if (text === "" || text.length > 64) return fallback;
  if (/^#[0-9a-fA-F]{3,8}$/.test(text)) return text;
  if (/^[a-zA-Z]{3,24}$/.test(text)) return text;
  if (/^rgba?\(\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*){2,3}\)$/.test(text)) return text;
  if (/^hsla?\(\s*[\d.]+(?:deg)?\s*(,\s*[\d.]+%?\s*){2,3}\)$/.test(text)) return text;
  return fallback;
}

export function describeReadFailure(reason: string): string {
  switch (reason) {
    case "permission-denied":
      return "当前预览没有获得读取该文件的权限（files.read）。";
    case "resource-limit":
      return "读取请求超出宿主授予的额度或大小限制。";
    case "timeout":
      return "读取文件超时。";
    case "unsupported":
      return "当前宿主不支持读取该文件。";
    case "invalid-reference":
      return "文件引用无效或已失效，请重新打开该文件。";
    case "revision-conflict":
      return "文件在读取过程中发生了变化，请重新打开预览。";
    case "internal-error":
      return "宿主内部错误导致读取失败。";
    case "render-state-error":
      return "宿主未能准备该文件的预览请求。";
    case "invalid-encoding":
      return "文件内容编码异常，无法解码为文本。";
    case "exception":
      return "读取文件时发生异常。";
    default:
      return "无法读取文件内容。";
  }
}

export const WIDGET_CSS = `
* { box-sizing: border-box; }
html, body { height: 100%; min-height: 0; margin: 0; }
body { font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif; overflow: hidden; background: var(--bs-bg, #ffffff); color: var(--bs-fg, #17212b); }
.bs-root { position: relative; height: 100%; min-height: 0; min-width: 0; overflow: auto; -webkit-overflow-scrolling: touch; background: var(--bs-bg, #ffffff); color: var(--bs-fg, #17212b); }
.bs-root button { font: inherit; }
.bs { max-width: 980px; margin: 0 auto; padding: 16px 18px 28px; display: flex; flex-direction: column; gap: 14px; line-height: 1.55; font-size: 14px; }
.bs h1, .bs h2, .bs h3, .bs p { margin: 0; }
.bs code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: rgba(127, 127, 127, 0.14); border-radius: 4px; padding: 1px 5px; word-break: break-all; }
.bs-muted { color: var(--bs-muted-fg, #5b6673); font-size: 13px; }
.bs-head { display: flex; flex-direction: column; gap: 8px; }
.bs-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.bs-title-row h1 { font-size: 19px; font-weight: 650; word-break: break-all; }
.bs-file { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; color: var(--bs-muted-fg, #5b6673); word-break: break-all; }
.bs-badge { display: inline-block; font-size: 12px; font-weight: 600; padding: 2px 9px; border-radius: 999px; background: rgba(37, 99, 235, 0.13); border: 1px solid rgba(37, 99, 235, 0.35); white-space: nowrap; }
.bs-badge-warn { background: rgba(217, 119, 6, 0.14); border-color: rgba(217, 119, 6, 0.45); }
.bs-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--bs-muted-fg, #5b6673); }
.bs-meta span { word-break: break-word; }
.bs-disclaimer { border: 1px solid rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.12); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.bs-disclaimer strong { font-size: 14px; }
.bs-disclaimer p { color: var(--bs-fg, #17212b); }
.bs-card { border: 1px solid var(--bs-border, #dbe1e8); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.bs-card h2 { font-size: 15px; font-weight: 650; }
.bs-card h3 { font-size: 13px; font-weight: 650; }
.bs-card ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.bs-card li { overflow-wrap: anywhere; }
.bs-card-warn { border-color: rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.08); }
.bs-card-danger { border-color: rgba(192, 57, 43, 0.55); background: rgba(192, 57, 43, 0.08); }
.bs-card-soft { border-style: dashed; }
.bs-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.bs-chip { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; padding: 1px 7px; border-radius: 5px; background: rgba(127, 127, 127, 0.12); border: 1px solid var(--bs-border, #dbe1e8); overflow-wrap: anywhere; }
.bs-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.bs-stat { border: 1px solid var(--bs-border, #dbe1e8); border-radius: 10px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.bs-stat-label { font-size: 11.5px; color: var(--bs-muted-fg, #5b6673); }
.bs-stat-value { font-size: 17px; font-weight: 650; word-break: break-word; }
.bs-stat-hint { font-size: 11px; color: var(--bs-muted-fg, #5b6673); word-break: break-word; }
.bs-stat-good { border-color: rgba(22, 163, 74, 0.45); }
.bs-stat-warn { border-color: rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.08); }
.bs-chart-head { display: flex; flex-direction: column; gap: 2px; }
.bs-sub { font-size: 12px; color: var(--bs-muted-fg, #5b6673); }
.bs-chart-scroll { overflow-x: auto; border-radius: 8px; }
.bs-svg { display: block; width: 100%; height: auto; min-width: 560px; font-family: inherit; }
.bs-axis { fill: var(--bs-muted-fg, #5b6673); font-size: 10.5px; }
.bs-axis-title { fill: var(--bs-muted-fg, #5b6673); font-size: 11px; font-weight: 600; }
.bs-panel-title { fill: var(--bs-fg, #17212b); font-size: 12px; font-weight: 650; }
.bs-grid { stroke: var(--bs-border, #dbe1e8); stroke-width: 1; }
.bs-axis-line { stroke: var(--bs-border, #dbe1e8); stroke-width: 1; }
.bs-ref { stroke: #9ca3af; stroke-width: 1; stroke-dasharray: 4 4; }
.bs-ref-final { stroke: #9ca3af; stroke-width: 1.1; stroke-dasharray: 6 4; }
.bs-ref-label { fill: var(--bs-muted-fg, #5b6673); font-size: 10.5px; }
.bs-curve-mag { fill: none; stroke: var(--bs-primary, #0b6bcb); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.bs-curve-phase { fill: none; stroke: #0f9d76; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.bs-curve-step { fill: none; stroke: var(--bs-primary, #0b6bcb); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.bs-mark-gm { fill: var(--bs-danger, #c0392b); stroke: #ffffff; stroke-width: 1.4; }
.bs-mark-pm { fill: #7c3aed; stroke: #ffffff; stroke-width: 1.4; }
.bs-mark-peak { fill: #d97706; stroke: #ffffff; stroke-width: 1.4; }
.bs-mark-bw { stroke: #6b7280; stroke-width: 1.4; stroke-dasharray: 5 4; }
.bs-mark-extra { fill: var(--bs-bg, #ffffff); stroke: #6b7280; stroke-width: 1.3; }
.bs-mark-label { font-size: 10.5px; font-weight: 650; }
.bs-mark-label-gm { fill: var(--bs-danger, #c0392b); }
.bs-mark-label-pm { fill: #6d28d9; }
.bs-mark-label-bw { fill: #4b5563; }
.bs-mark-label-peak { fill: #b45309; }
.bs-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--bs-muted-fg, #5b6673); }
.bs-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.bs-swatch { display: inline-block; width: 18px; height: 0; border-top: 2.5px solid var(--bs-primary, #0b6bcb); }
.bs-swatch-phase { border-top-color: #0f9d76; }
.bs-swatch-gm { width: 9px; height: 9px; border: none; border-radius: 50%; background: var(--bs-danger, #c0392b); }
.bs-swatch-pm { width: 9px; height: 9px; border: none; border-radius: 50%; background: #7c3aed; }
.bs-swatch-bw { border-top: 2px dashed #6b7280; }
.bs-swatch-extra { width: 9px; height: 9px; border: 1.5px solid #6b7280; border-radius: 50%; background: transparent; }
.bs-chart-notes { font-size: 12px; color: var(--bs-muted-fg, #5b6673); display: flex; flex-direction: column; gap: 3px; }
.bs-details { border: 1px solid var(--bs-border, #dbe1e8); border-radius: 10px; padding: 8px 12px; font-size: 13px; }
.bs-details summary { cursor: pointer; font-weight: 600; }
.bs-details .bs-card { border: none; padding: 8px 0 0; }
.bs-table-wrap { overflow-x: auto; margin-top: 4px; }
.bs-table { border-collapse: collapse; width: 100%; font-size: 12.5px; }
.bs-table th, .bs-table td { border: 1px solid var(--bs-border, #dbe1e8); padding: 4px 8px; text-align: right; white-space: nowrap; vertical-align: top; }
.bs-table thead th { background: rgba(127, 127, 127, 0.1); font-weight: 600; }
.bs-table tbody th { background: rgba(127, 127, 127, 0.06); font-weight: 600; text-align: left; white-space: normal; min-width: 120px; }
.bs-table td.bs-left { text-align: left; white-space: normal; }
.bs-table td.bs-null { color: var(--bs-muted-fg, #6b7280); }
.bs-pid-unavailable { text-align: left; white-space: normal; color: var(--bs-muted-fg, #5b6673); }
.bs-pid-params { text-align: left; white-space: normal; }
.bs-param-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.bs-params { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 6px 14px; }
.bs-param { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; border-bottom: 1px dashed var(--bs-border, #dbe1e8); padding-bottom: 3px; min-width: 0; }
.bs-param dt { color: var(--bs-muted-fg, #5b6673); font-size: 12px; margin: 0; }
.bs-param dd { margin: 0; font-weight: 600; font-size: 12.5px; text-align: right; word-break: break-word; }
.bs-param-missing dd { color: var(--bs-muted-fg, #6b7280); font-weight: 400; }
.bs-unit { font-weight: 400; color: var(--bs-muted-fg, #5b6673); font-size: 11.5px; }
.bs-kv { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 6px 14px; }
.bs-kv .bs-param dt { min-width: 96px; }
.bs-empty-card { border: 1px dashed var(--bs-border, #dbe1e8); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 8px; background: rgba(127, 127, 127, 0.06); }
.bs-empty-card p { overflow-wrap: anywhere; }
.bs-warn-inline { color: #b45309; }
.bs-code { margin: 0; padding: 8px 10px; border-radius: 6px; background: rgba(127, 127, 127, 0.12); border: 1px solid var(--bs-border, #dbe1e8); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.bs-problem-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.bs-loading { display: flex; align-items: center; justify-content: center; min-height: 160px; padding: 24px; font-size: 14px; color: var(--bs-muted-fg, #5b6673); text-align: center; }
.bs-action { appearance: none; font-size: 13px; padding: 6px 14px; border-radius: 6px; border: 1px solid var(--bs-primary, #0b6bcb); background: var(--bs-primary, #0b6bcb); color: #ffffff; cursor: pointer; align-self: flex-start; }
.bs-foot { font-size: 12px; color: var(--bs-muted-fg, #5b6673); padding-top: 4px; }
@media (max-width: 560px) {
  .bs { padding: 12px 10px 20px; }
  .bs-title-row h1 { font-size: 17px; }
  .bs-stats { grid-template-columns: repeat(auto-fit, minmax(126px, 1fr)); }
  .bs-stat-value { font-size: 15px; }
  .bs-svg { min-width: 500px; }
}
`;

function page(kind: string, inner: string): string {
  return `<div class="bs" data-kind="${kind}">${inner}<footer class="bs-foot">bode-step-preview v${WIDGET_VERSION} · 离线渲染，不发起网络请求</footer></div>`;
}

function noticeHead(title: string, fileName: string): string {
  return `<header class="bs-head"><div class="bs-title-row"><h1>${escapeHtml(title)}</h1>${
    fileName ? `<span class="bs-file">${escapeHtml(fileName)}</span>` : ""
  }</div></header>`;
}

function statCard(value: string, label: string, hint: string, tone = ""): string {
  return `<div class="bs-stat${tone ? ` ${tone}` : ""}"><div class="bs-stat-value">${escapeHtml(
    value,
  )}</div><div class="bs-stat-label">${escapeHtml(label)}</div>${
    hint ? `<div class="bs-stat-hint">${escapeHtml(hint)}</div>` : ""
  }</div>`;
}

function svgText(x: number, y: number, text: string, cls: string, anchor: "start" | "middle" | "end" = "start"): string {
  const rx = Math.round(x * 100) / 100;
  const ry = Math.round(y * 100) / 100;
  return `<text class="${cls}" x="${rx}" y="${ry}" text-anchor="${anchor}">${escapeHtml(text)}</text>`;
}

function markerLabel(
  x: number,
  y: number,
  text: string,
  cls: string,
  boxLeft: number,
  boxRight: number,
  boxTop: number,
  boxBottom: number,
): string {
  const nearRight = x > boxRight - 170;
  const anchor: "start" | "end" = nearRight ? "end" : "start";
  const tx = nearRight ? x - 7 : x + 7;
  let ty = y - 7;
  if (ty < boxTop + 12) ty = y + 15;
  if (ty > boxBottom - 4) ty = y - 7;
  return svgText(tx, ty, text, cls, anchor);
}

export function renderBodeSvg(content: BodeStepContent): string {
  const W = 820;
  const LEFT = 62;
  const RIGHT = 22;
  const MAG_TOP = 30;
  const MAG_H = 190;
  const GAP = 46;
  const PHASE_TOP = MAG_TOP + MAG_H + GAP;
  const PHASE_H = 180;
  const H = PHASE_TOP + PHASE_H + 40;
  const plotW = W - LEFT - RIGHT;

  const magBox = { x: LEFT, y: MAG_TOP, w: plotW, h: MAG_H };
  const phaseBox = { x: LEFT, y: PHASE_TOP, w: plotW, h: PHASE_H };
  const freqDomain = content.freqDomain;

  const magValues: number[] = [0];
  for (const p of content.series) if (p.mag !== null) magValues.push(p.mag);
  const gm = content.markers.gainMargin;
  const pm = content.markers.phaseMargin;
  if (gm !== null && gm.magDb !== null) magValues.push(gm.magDb);
  const magScale = niceScale(Math.min(...magValues), Math.max(...magValues), 5, 10);

  const phaseValues: number[] = [];
  for (const p of content.series) if (p.phase !== null) phaseValues.push(p.phase);
  if (pm !== null && pm.phaseDeg !== null) phaseValues.push(pm.phaseDeg);
  if (gm !== null) phaseValues.push(gm.phaseDeg ?? -180);
  if (phaseValues.length === 0) phaseValues.push(-180, 0);
  {
    const rawMin = Math.min(...phaseValues);
    const rawMax = Math.max(...phaseValues);
    const span = Math.max(rawMax - rawMin, 30);
    if (rawMin <= -180 + span * 0.12) phaseValues.push(-180);
  }
  const phaseScale = niceScale(Math.min(...phaseValues), Math.max(...phaseValues), 5, 30);

  const xOf = (f: number): number | null => logX(f, freqDomain, LEFT, plotW);
  const yMag = (v: number): number | null => linearY(v, magScale.domain, MAG_TOP, MAG_H);
  const yPhase = (v: number): number | null => linearY(v, phaseScale.domain, PHASE_TOP, PHASE_H);

  const magPath = buildSeriesPath(
    content.series.map((p: SeriesLike) => ({ x: p.f, y: p.mag })),
    xOf,
    yMag,
  );
  const phasePath = buildSeriesPath(
    content.series.map((p: SeriesLike) => ({ x: p.f, y: p.phase })),
    xOf,
    yPhase,
  );

  const xTicks = buildLogTicks(freqDomain.min, freqDomain.max);

  const gridX = xTicks
    .map((tick) => {
      const px = xOf(tick.value);
      if (px === null) return "";
      const rx = Math.round(px * 100) / 100;
      return `<line class="bs-grid" x1="${rx}" y1="${MAG_TOP}" x2="${rx}" y2="${PHASE_TOP + PHASE_H}"/>`;
    })
    .join("");

  const magGrid = magScale.ticks
    .map((tick) => {
      const py = yMag(tick.value);
      if (py === null) return "";
      return `<line class="bs-grid" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>${svgText(
        LEFT - 8,
        py + 3.5,
        tick.label,
        "bs-axis",
        "end",
      )}`;
    })
    .join("");

  const phaseGrid = phaseScale.ticks
    .map((tick) => {
      const py = yPhase(tick.value);
      if (py === null) return "";
      return `<line class="bs-grid" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>${svgText(
        LEFT - 8,
        py + 3.5,
        tick.label,
        "bs-axis",
        "end",
      )}`;
    })
    .join("");

  const xTickLabels = xTicks
    .map((tick) => {
      const px = xOf(tick.value);
      if (px === null) return "";
      return svgText(px, PHASE_TOP + PHASE_H + 17, tick.label, "bs-axis", "middle");
    })
    .join("");

  const zeroLine = (() => {
    if (!inLinearRange(0, magScale.domain)) return "";
    const py = yMag(0);
    if (py === null) return "";
    return `<line class="bs-ref" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>${svgText(
      LEFT + plotW - 4,
      py - 4,
      "0 dB",
      "bs-ref-label",
      "end",
    )}`;
  })();

  const minus180Line = (() => {
    if (!inLinearRange(-180, phaseScale.domain)) return "";
    const py = yPhase(-180);
    if (py === null) return "";
    return `<line class="bs-ref" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>${svgText(
      LEFT + plotW - 4,
      py - 4,
      "−180°",
      "bs-ref-label",
      "end",
    )}`;
  })();

  const markParts: string[] = [];
  const extraParts: string[] = [];

  if (gm !== null && inLogRange(gm.freqHz, freqDomain)) {
    const px = xOf(gm.freqHz);
    if (px !== null) {
      const gmValue = content.margins.gainMarginDb;
      const label = gmValue !== null ? `GM ${fmtDb(gmValue, 2)}` : "相位穿越点";
      if (gm.magDb !== null && inLinearRange(gm.magDb, magScale.domain)) {
        const py = yMag(gm.magDb);
        if (py !== null) {
          markParts.push(
            `<circle class="bs-mark-gm" cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="5"><title>${escapeHtml(
              `增益裕度点：${label} @ ${fmtHz(gm.freqHz, 5)}`,
            )}</title></circle>`,
          );
          markParts.push(
            markerLabel(
              px,
              py,
              `${label} @ ${fmtHz(gm.freqHz, 4)}`,
              "bs-mark-label bs-mark-label-gm",
              LEFT,
              LEFT + plotW,
              MAG_TOP,
              MAG_TOP + MAG_H,
            ),
          );
        }
      }
      const gmPhase = gm.phaseDeg ?? -180;
      if (inLinearRange(gmPhase, phaseScale.domain)) {
        const ppy = yPhase(gmPhase);
        if (ppy !== null) {
          markParts.push(`<circle class="bs-mark-gm" cx="${px.toFixed(2)}" cy="${ppy.toFixed(2)}" r="5"/>`);
          markParts.push(
            markerLabel(
              px,
              ppy,
              `相位穿越 ${fmtHz(gm.freqHz, 4)}（∠G = ${trimNumber(gmPhase, 1)}°）`,
              "bs-mark-label bs-mark-label-gm",
              LEFT,
              LEFT + plotW,
              PHASE_TOP,
              PHASE_TOP + PHASE_H,
            ),
          );
        }
      }
    }
  }

  if (pm !== null && inLogRange(pm.freqHz, freqDomain)) {
    const px = xOf(pm.freqHz);
    if (px !== null) {
      const pmValue = content.margins.phaseMarginDeg;
      const magLabel = pmValue !== null ? `PM ${fmtDeg(pmValue, 2)}` : "增益穿越点";
      if (inLinearRange(pm.magDb ?? 0, magScale.domain)) {
        const py = yMag(pm.magDb ?? 0);
        if (py !== null) {
          markParts.push(
            `<circle class="bs-mark-pm" cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="5"><title>${escapeHtml(
              `相位裕度点：${magLabel} @ ${fmtHz(pm.freqHz, 5)}`,
            )}</title></circle>`,
          );
          markParts.push(
            markerLabel(
              px,
              py,
              `${magLabel} @ ${fmtHz(pm.freqHz, 4)}`,
              "bs-mark-label bs-mark-label-pm",
              LEFT,
              LEFT + plotW,
              MAG_TOP,
              MAG_TOP + MAG_H,
            ),
          );
        }
      }
      if (pm.phaseDeg !== null && inLinearRange(pm.phaseDeg, phaseScale.domain)) {
        const ppy = yPhase(pm.phaseDeg);
        if (ppy !== null) {
          markParts.push(`<circle class="bs-mark-pm" cx="${px.toFixed(2)}" cy="${ppy.toFixed(2)}" r="5"/>`);
          markParts.push(
            markerLabel(
              px,
              ppy,
              `∠G = ${trimNumber(pm.phaseDeg, 2)}° @ ${fmtHz(pm.freqHz, 4)}`,
              "bs-mark-label bs-mark-label-pm",
              LEFT,
              LEFT + plotW,
              PHASE_TOP,
              PHASE_TOP + PHASE_H,
            ),
          );
        }
      }
    }
  }

  if (content.markers.bandwidthHz !== null && inLogRange(content.markers.bandwidthHz, freqDomain)) {
    const px = xOf(content.markers.bandwidthHz);
    if (px !== null) {
      const rx = px.toFixed(2);
      markParts.push(
        `<line class="bs-mark-bw" x1="${rx}" y1="${MAG_TOP}" x2="${rx}" y2="${PHASE_TOP + PHASE_H}"/>`,
      );
      const bwLabel = `−3 dB 带宽 ${fmtHz(content.markers.bandwidthHz, 4)}`;
      const nearRight = px > LEFT + plotW - 180;
      markParts.push(
        svgText(
          nearRight ? px - 6 : px + 6,
          MAG_TOP + 13,
          bwLabel,
          "bs-mark-label bs-mark-label-bw",
          nearRight ? "end" : "start",
        ),
      );
    }
  }

  for (const extra of content.markers.extraPhaseCrossovers) {
    if (!inLogRange(extra.freqHz, freqDomain)) continue;
    const px = xOf(extra.freqHz);
    if (px === null) continue;
    const title = `额外相位穿越 @ ${fmtHz(extra.freqHz, 4)}${extra.magDb !== null ? `，${fmtDb(extra.magDb, 2)}` : ""}`;
    if (extra.magDb !== null && inLinearRange(extra.magDb, magScale.domain)) {
      const py = yMag(extra.magDb);
      if (py !== null) {
        extraParts.push(
          `<circle class="bs-mark-extra" cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="3.2"><title>${escapeHtml(
            title,
          )}</title></circle>`,
        );
      }
    }
    if (extra.phaseDeg !== null && inLinearRange(extra.phaseDeg, phaseScale.domain)) {
      const ppy = yPhase(extra.phaseDeg);
      if (ppy !== null) {
        extraParts.push(
          `<circle class="bs-mark-extra" cx="${px.toFixed(2)}" cy="${ppy.toFixed(2)}" r="3.2"><title>${escapeHtml(
            title,
          )}</title></circle>`,
        );
      }
    }
  }

  for (const extra of content.markers.extraGainCrossovers) {
    if (!inLogRange(extra.freqHz, freqDomain)) continue;
    const px = xOf(extra.freqHz);
    if (px === null) continue;
    const title = `额外增益穿越 @ ${fmtHz(extra.freqHz, 4)}${extra.phaseDeg !== null ? `，∠G ${fmtDeg(extra.phaseDeg, 2)}` : ""}`;
    if (extra.magDb !== null && inLinearRange(extra.magDb, magScale.domain)) {
      const py = yMag(extra.magDb);
      if (py !== null) {
        extraParts.push(
          `<circle class="bs-mark-extra" cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="3.2"><title>${escapeHtml(
            title,
          )}</title></circle>`,
        );
      }
    }
    if (extra.phaseDeg !== null && inLinearRange(extra.phaseDeg, phaseScale.domain)) {
      const ppy = yPhase(extra.phaseDeg);
      if (ppy !== null) {
        extraParts.push(
          `<circle class="bs-mark-extra" cx="${px.toFixed(2)}" cy="${ppy.toFixed(2)}" r="3.2"><title>${escapeHtml(
            title,
          )}</title></circle>`,
        );
      }
    }
  }

  const ariaLabel = `伯德图：${content.series.length} 个频率点，${fmtHz(freqDomain.min, 3)} 至 ${fmtHz(
    freqDomain.max,
    3,
  )} 对数频率轴${gm !== null ? "，含增益裕度标记" : ""}${pm !== null ? "，含相位裕度标记" : ""}`;

  return `<svg class="bs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ariaLabel)}" preserveAspectRatio="xMinYMin meet">
<g class="bs-grid-x">${gridX}</g>
<g class="bs-panel-mag">
<rect class="bs-axis-line" x="${magBox.x}" y="${magBox.y}" width="${magBox.w}" height="${magBox.h}" fill="none"/>
${magGrid}
${zeroLine}
${magPath !== "" ? `<path class="bs-curve-mag" d="${magPath}"/>` : svgText(LEFT + plotW / 2, MAG_TOP + MAG_H / 2, "无有效幅值数据", "bs-ref-label", "middle")}
${svgText(LEFT, MAG_TOP - 12, "幅值 |G| (dB)", "bs-panel-title")}
</g>
<g class="bs-panel-phase">
<rect class="bs-axis-line" x="${phaseBox.x}" y="${phaseBox.y}" width="${phaseBox.w}" height="${phaseBox.h}" fill="none"/>
${phaseGrid}
${minus180Line}
${phasePath !== "" ? `<path class="bs-curve-phase" d="${phasePath}"/>` : svgText(LEFT + plotW / 2, PHASE_TOP + PHASE_H / 2, "无有效相位数据", "bs-ref-label", "middle")}
${svgText(LEFT, PHASE_TOP - 12, "相位 ∠G (°，连续展开)", "bs-panel-title")}
</g>
<g class="bs-axis-x">${xTickLabels}</g>
<g class="bs-markers">${markParts.join("")}</g>
<g class="bs-extra-markers">${extraParts.join("")}</g>
${svgText(LEFT + plotW / 2, H - 8, "频率 (Hz，对数刻度)", "bs-axis-title", "middle")}
</svg>`;
}

export function stepYRange(step: StepInfo): { lo: number; hi: number } {
  const values: number[] = [0];
  for (const p of step.points) values.push(p.y);
  if (step.finalValue !== null) values.push(step.finalValue);
  if (step.maxValue !== null) values.push(step.maxValue);
  if (step.minValue !== null) values.push(step.minValue);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 1e-9) {
    const pad = Math.max(0.5, Math.abs(lo) * 0.2);
    lo -= pad;
    hi += pad;
  } else {
    const pad = (hi - lo) * 0.06;
    lo -= pad;
    hi += pad;
  }
  return { lo, hi };
}

export function renderStepSvg(step: StepInfo): string {
  const W = 820;
  const LEFT = 62;
  const RIGHT = 22;
  const TOP = 22;
  const PLOT_H = 220;
  const H = TOP + PLOT_H + 42;
  const plotW = W - LEFT - RIGHT;

  const points = step.points;
  if (points.length < 2) {
    return `<svg class="bs-svg" viewBox="0 0 ${W} 120" role="img" aria-label="阶跃响应数据不足"><rect class="bs-axis-line" x="${LEFT}" y="16" width="${plotW}" height="80" fill="none"/>${svgText(
      LEFT + plotW / 2,
      62,
      "无可用阶跃响应采样点",
      "bs-ref-label",
      "middle",
    )}</svg>`;
  }

  let tMin = points[0].t;
  let tMax = points[points.length - 1].t;
  if (tMax < tMin) [tMin, tMax] = [tMax, tMin];
  if (tMax - tMin < 1e-12) {
    const pad = Math.max(1e-6, Math.abs(tMin) * 0.1);
    tMin -= pad;
    tMax += pad;
  }
  const xScale = niceScale(tMin, tMax, 6, 1e-9);
  const yr = stepYRange(step);
  const yScale = niceScale(yr.lo, yr.hi, 5, 1e-9);

  const xPos = (t: number): number | null => {
    const span = xScale.domain.max - xScale.domain.min;
    if (!(span > 0) || !Number.isFinite(t)) return null;
    return LEFT + ((t - xScale.domain.min) / span) * plotW;
  };
  const yPos = (v: number): number | null => linearY(v, yScale.domain, TOP, PLOT_H);

  const path = buildSeriesPath(
    points.map((p) => ({ x: p.t, y: p.y })),
    xPos,
    yPos,
  );

  const gridY = yScale.ticks
    .map((tick) => {
      const py = yPos(tick.value);
      if (py === null) return "";
      return `<line class="bs-grid" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>${svgText(
        LEFT - 8,
        py + 3.5,
        tick.label,
        "bs-axis",
        "end",
      )}`;
    })
    .join("");

  const gridX = xScale.ticks
    .map((tick) => {
      const px = xPos(tick.value);
      if (px === null) return "";
      return `<line class="bs-grid" x1="${px.toFixed(2)}" y1="${TOP}" x2="${px.toFixed(2)}" y2="${TOP + PLOT_H}"/>${svgText(
        px,
        TOP + PLOT_H + 17,
        tick.label,
        "bs-axis",
        "middle",
      )}`;
    })
    .join("");

  const parts: string[] = [];
  if (step.finalValue !== null && inLinearRange(step.finalValue, yScale.domain)) {
    const py = yPos(step.finalValue);
    if (py !== null) {
      parts.push(
        `<line class="bs-ref-final" x1="${LEFT}" y1="${py.toFixed(2)}" x2="${LEFT + plotW}" y2="${py.toFixed(2)}"/>`,
      );
      parts.push(
        svgText(
          LEFT + plotW - 4,
          py - 4,
          `末值 final_value = ${trimNumber(step.finalValue, 5)}`,
          "bs-ref-label",
          "end",
        ),
      );
    }
  }
  if (step.peakPoint !== null) {
    const px = xPos(step.peakPoint.t);
    const py = yPos(step.peakPoint.y);
    if (px !== null && py !== null) {
      parts.push(`<circle class="bs-mark-peak" cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="4.5"/>`);
      parts.push(
        markerLabel(
          px,
          py,
          `采样峰值 ${trimNumber(step.peakPoint.y, 4)} @ t=${trimNumber(step.peakPoint.t, 4)} ${step.tUnit || "s"}`,
          "bs-mark-label bs-mark-label-peak",
          LEFT,
          LEFT + plotW,
          TOP,
          TOP + PLOT_H,
        ),
      );
    }
  }

  const aria = `阶跃响应曲线：${points.length} 个采样点，时间 ${trimNumber(points[0].t, 4)} 至 ${trimNumber(
    points[points.length - 1].t,
    4,
  )} ${step.tUnit || "s"}${step.finalValue !== null ? `，末值 ${trimNumber(step.finalValue, 5)}` : ""}`;

  return `<svg class="bs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(aria)}" preserveAspectRatio="xMinYMin meet">
<g class="bs-grid">${gridX}${gridY}</g>
<rect class="bs-axis-line" x="${LEFT}" y="${TOP}" width="${plotW}" height="${PLOT_H}" fill="none"/>
${path !== "" ? `<path class="bs-curve-step" d="${path}"/>` : svgText(LEFT + plotW / 2, TOP + PLOT_H / 2, "无有效阶跃响应数据", "bs-ref-label", "middle")}
<g class="bs-step-marks">${parts.join("")}</g>
${svgText(LEFT, TOP - 8, "输出 y(t)（单位阶跃输入）", "bs-panel-title")}
${svgText(LEFT + plotW / 2, H - 8, `时间 (${step.tUnit || "s"})`, "bs-axis-title", "middle")}
</svg>`;
}

function renderListCard(title: string, items: string[], cls: string, emptyText: string): string {
  return `<section class="bs-card${cls ? ` ${cls}` : ""}"><h2>${escapeHtml(title)}</h2>${
    items.length > 0
      ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
      : `<p class="bs-muted">${escapeHtml(emptyText)}</p>`
  }</section>`;
}

function renderPidCard(pid: PidInfo): string {
  if (!pid.present) {
    return `<section class="bs-card"><h2>PID 初值表</h2><p class="bs-muted">本次 JSON 未输出 PID 初值（<code>pid = null</code>）。运行 <code>test-control-calc control-frequency</code> 时加 <code>--pid-methods zn,imc</code> 可生成 PID 初值。</p></section>`;
  }
  const typeLabel = pid.type === "pi" ? "PI" : pid.type === "pid" ? "PID" : pid.type || "未注明";
  const metaParts: string[] = [`控制器类型：${typeLabel}`];
  if (pid.methodsRequested.length > 0) metaParts.push(`请求方法：${pid.methodsRequested.join("、")}`);
  const formBlock = pid.form ? `<p class="bs-muted">${escapeHtml(pid.form)}</p>` : "";
  if (pid.rows.length === 0) {
    return `<section class="bs-card"><h2>PID 初值表</h2><p class="bs-muted">${escapeHtml(
      metaParts.join(" · "),
    )}</p>${formBlock}<p class="bs-muted">pid 对象中没有可识别的方法块（zn / imc）。</p>${
      pid.notes.length > 0
        ? `<ul>${pid.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>`
        : ""
    }</section>`;
  }
  const rows = pid.rows
    .map((row) => {
      const paramsChips =
        row.params.length > 0
          ? `<div class="bs-param-chips">${row.params
              .map(
                (p) =>
                  `<span class="bs-chip">${escapeHtml(p.label)}=${escapeHtml(p.value)}</span>`,
              )
              .join("")}</div>`
          : `<span class="bs-muted">—</span>`;
      if (row.available === true && row.gain !== null) {
        const g = row.gain;
        const cell = (v: number | null): string =>
          v === null
            ? `<td class="bs-null">—</td>`
            : `<td>${escapeHtml(trimNumber(v, 5))}</td>`;
        return `<tr><th scope="row">${escapeHtml(row.label)}<div class="bs-sub">${escapeHtml(row.key)}</div></th>${cell(
          g.Kp,
        )}${cell(g.Ki)}${cell(g.Kd)}${cell(g.Ti)}${cell(g.Td)}<td class="bs-pid-params">${paramsChips}</td></tr>`;
      }
      const reason = row.reason ?? "该方法未给出可用初值。";
      return `<tr><th scope="row">${escapeHtml(row.label)}<div class="bs-sub">${escapeHtml(row.key)}</div></th><td class="bs-pid-unavailable" colspan="5">不可用：${escapeHtml(
        reason,
      )}</td><td class="bs-pid-params">${paramsChips}</td></tr>`;
    })
    .join("");

  const formulaRows = pid.rows.filter((row) => row.formulas.length > 0 || row.conditions.length > 0);
  const formulaBlock =
    formulaRows.length > 0
      ? `<details class="bs-details"><summary>PID 公式与适用条件（${formulaRows.length} 项方法）</summary>${formulaRows
          .map(
            (row) =>
              `<div class="bs-card"><h3>${escapeHtml(row.label)}（<code>${escapeHtml(row.key)}</code>）</h3>${
                row.formulas.length > 0
                  ? `<dl class="bs-params">${row.formulas
                      .map(
                        (f) =>
                          `<div class="bs-param"><dt>${escapeHtml(f.key)}</dt><dd>${escapeHtml(f.value)}</dd></div>`,
                      )
                      .join("")}</dl>`
                  : ""
              }${
                row.conditions.length > 0
                  ? `<ul>${row.conditions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
                  : ""
              }</div>`,
          )
          .join("")}</details>`
      : "";

  const notesBlock =
    pid.notes.length > 0
      ? `<div><p class="bs-muted">方法说明与注意：</p><ul>${pid.notes
          .map((note) => `<li>${escapeHtml(note)}</li>`)
          .join("")}</ul></div>`
      : "";
  const unitsBlock =
    pid.units.length > 0
      ? `<div><p class="bs-muted">PID 单位字典：</p><div class="bs-chips">${pid.units
          .map((u) => `<span class="bs-chip">${escapeHtml(u.key)}=${escapeHtml(u.value)}</span>`)
          .join("")}</div></div>`
      : "";

  return `<section class="bs-card"><h2>PID 初值表</h2><p class="bs-muted">${escapeHtml(
    metaParts.join(" · "),
  )}</p>${formBlock}<div class="bs-table-wrap"><table class="bs-table bs-pid-table"><thead><tr><th scope="col">方法</th><th scope="col">Kp</th><th scope="col">Ki</th><th scope="col">Kd</th><th scope="col">Ti (s)</th><th scope="col">Td (s)</th><th scope="col">方法参数</th></tr></thead><tbody>${rows}</tbody></table></div><p class="bs-muted">PID 初值为经验公式产物，未含限幅、采样、噪声滤波与抗积分饱和设计，必须经闭环仿真与试验修正后使用。</p>${formulaBlock}${notesBlock}${unitsBlock}</section>`;
}

function renderSystemCard(system: SystemInfo): string {
  if (!system.present) {
    return `<section class="bs-card"><h2>系统模型</h2><p class="bs-muted">JSON 缺少 system 对象，无法展示系统模型信息。</p></section>`;
  }
  const boolText = (v: boolean | null): string => (v === null ? "未提供" : v ? "是" : "否");
  const stableText =
    system.closedLoopStable === null
      ? "未判定（含延时或不可判定）"
      : system.closedLoopStable
        ? "稳定"
        : "不稳定";
  const rows: Array<{ label: string; value: string }> = [
    { label: "模型类型", value: system.modelLabel },
    { label: "传递函数", value: system.transferFunction || "未提供" },
    { label: "纯延时", value: system.delayS !== null ? fmtSec(system.delayS, 5) : "未提供" },
    {
      label: "阶数 / 相对阶 / 积分阶",
      value: `${system.order !== null ? trimNumber(system.order, 0) : "—"} / ${
        system.relativeDegree !== null ? trimNumber(system.relativeDegree, 0) : "—"
      } / ${system.integratorOrder !== null ? trimNumber(system.integratorOrder, 0) : "—"}`,
    },
    {
      label: "开环极点",
      value: system.poles.length > 0 ? system.poles.join("，") : system.poleCount === 0 ? "无" : "未提供",
    },
    {
      label: "开环零点",
      value: system.zeros.length > 0 ? system.zeros.join("，") : system.zeroCount === 0 ? "无" : "未提供",
    },
    {
      label: "开环直流增益",
      value:
        system.dcGain !== null || system.dcGainDb !== null
          ? `${system.dcGain !== null ? trimNumber(system.dcGain, 6) : "—"}${
              system.dcGainDb !== null ? `（${fmtDb(system.dcGainDb, 2)}）` : ""
            }`
          : "未提供（积分环节时为无穷）",
    },
    { label: "含右半平面极点", value: boolText(system.openLoopHasRhpPoles) },
    { label: "含右半平面零点", value: boolText(system.openLoopHasRhpZeros) },
    { label: "闭环稳定性", value: stableText },
    {
      label: "闭环直流增益",
      value: system.closedLoopDcGain !== null ? trimNumber(system.closedLoopDcGain, 6) : "未提供",
    },
    { label: "近似零极点对消", value: system.nearCancellations > 0 ? `${system.nearCancellations} 对` : "未发现/未提供" },
    { label: "求根收敛", value: boolText(system.rootsConverged) },
  ];
  const kv = rows
    .map(
      (row) =>
        `<div class="bs-param"><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`,
    )
    .join("");
  const modelParams =
    system.modelParameters.length > 0
      ? `<div><p class="bs-muted">模型参数（model_parameters）：</p><div class="bs-chips">${system.modelParameters
          .map((p) => `<span class="bs-chip">${escapeHtml(p.key)}=${escapeHtml(p.value)}</span>`)
          .join("")}</div></div>`
      : "";
  const noteBlock = system.closedLoopNote
    ? `<p class="bs-muted">闭环稳定性说明：${escapeHtml(system.closedLoopNote)}</p>`
    : "";
  const dcNoteBlock = system.closedLoopDcGainNote
    ? `<p class="bs-muted">闭环直流增益说明：${escapeHtml(system.closedLoopDcGainNote)}</p>`
    : "";
  return `<section class="bs-card"><h2>系统模型</h2><dl class="bs-kv">${kv}</dl>${modelParams}${noteBlock}${dcNoteBlock}</section>`;
}

function renderParamsCard(content: BodeStepContent): string {
  if (content.paramsMissing) {
    return `<section class="bs-card"><h2>输入参数摘要</h2><p class="bs-muted">JSON 缺少 inputs 字段，无法展示输入参数回显。</p></section>`;
  }
  if (content.params.length === 0) {
    return `<section class="bs-card"><h2>输入参数摘要</h2><p class="bs-muted">inputs 为空对象，没有可展示的参数。</p></section>`;
  }
  const params = content.params
    .map(
      (param) =>
        `<div class="bs-param${param.missing ? " bs-param-missing" : ""}"><dt>${escapeHtml(param.label)}</dt><dd>${escapeHtml(
          param.value,
        )}${param.unit ? ` <span class="bs-unit">${escapeHtml(param.unit)}</span>` : ""}</dd></div>`,
    )
    .join("");
  const units =
    content.units.length > 0
      ? `<div><p class="bs-muted">单位字典：</p><div class="bs-chips">${content.units
          .map((unit) => `<span class="bs-chip">${escapeHtml(unit.key)}=${escapeHtml(unit.value)}</span>`)
          .join("")}</div></div>`
      : "";
  return `<section class="bs-card"><h2>输入参数摘要</h2><dl class="bs-params">${params}</dl>${units}</section>`;
}

function renderStepCard(step: StepInfo): string {
  const head = `<div class="bs-chart-head"><h2>闭环单位阶跃响应</h2><span class="bs-sub">${escapeHtml(
    step.model || "单位负反馈闭环单位阶跃响应",
  )}${step.method ? ` · ${escapeHtml(step.method)}` : ""}</span></div>`;
  if (!step.available) {
    return `<section class="bs-card">${head}<p class="bs-muted">${escapeHtml(
      step.reason ?? "阶跃响应不可用。",
    )}</p><p class="bs-muted">若需要阶跃响应，请确认 JSON 中 <code>step_response.available = true</code> 且 <code>t</code> / <code>y</code> 数组等长。</p></section>`;
  }
  const svg = renderStepSvg(step);
  const info: string[] = [];
  if (step.finalValue !== null) info.push(`末值 final_value：${trimNumber(step.finalValue, 6)}`);
  if (step.maxValue !== null) info.push(`峰值 max_value：${trimNumber(step.maxValue, 6)}`);
  if (step.minValue !== null) info.push(`最小值 min_value：${trimNumber(step.minValue, 6)}`);
  info.push(`采样点数：${step.points.length}`);
  if (step.tEndS !== null) info.push(`仿真时长 t_end_s：${trimNumber(step.tEndS, 5)} s`);
  if (step.peakPoint !== null) {
    info.push(`采样峰值点：y = ${trimNumber(step.peakPoint.y, 6)} @ t = ${trimNumber(step.peakPoint.t, 5)} s`);
  }
  if (step.approximate === true) info.push("仿真近似：是（含延时 RK4 数值积分）");
  else if (step.approximate === false) info.push("仿真近似：否（精确 ZOH 离散化）");
  if (step.overshootPct !== null) info.push(`超调量（JSON 显式字段）：${trimNumber(step.overshootPct, 4)} %`);
  if (step.settlingTimeS !== null) info.push(`调节时间（JSON 显式字段）：${trimNumber(step.settlingTimeS, 5)} s`);
  if (step.peakTimeS !== null) info.push(`峰值时间（JSON 显式字段）：${trimNumber(step.peakTimeS, 5)} s`);
  if (step.riseTimeS !== null) info.push(`上升时间（JSON 显式字段）：${trimNumber(step.riseTimeS, 5)} s`);
  const note =
    step.overshootPct === null && step.settlingTimeS === null && step.peakTimeS === null && step.riseTimeS === null
      ? `<p class="bs-muted">JSON 未提供超调量、调节时间等字段，页面不推算、不编造这些指标；仅展示 JSON 给出的末值/峰值/最小值与采样峰值点。</p>`
      : "";
  const mismatch =
    step.lengthMismatch !== null
      ? `<p class="bs-warn-inline">注意：t（${step.lengthMismatch.tLen} 点）与 y（${step.lengthMismatch.yLen} 点）长度不一致，已按共同前缀绘制。</p>`
      : "";
  return `<section class="bs-card">${head}<div class="bs-chart-scroll">${svg}</div>${mismatch}<div class="bs-chips">${info
    .map((item) => `<span class="bs-chip">${escapeHtml(item)}</span>`)
    .join("")}</div>${note}</section>`;
}

export function renderBodeStepHtml(content: BodeStepContent): string {
  const margins = content.margins;
  const gmCard = describeGainMargin(margins);
  const pmCard = describePhaseMargin(margins);
  const bwCard = describeBandwidth(margins);

  const gcValue = margins.gainCrossoverHz !== null ? fmtHz(margins.gainCrossoverHz, 5) : "无 / 未提供";
  const pcValue = margins.gainMarginInfinite
    ? "无穿越（∞）"
    : margins.phaseCrossoverHz !== null
      ? fmtHz(margins.phaseCrossoverHz, 5)
      : "无 / 未提供";
  const delayValue = margins.delayMarginS !== null ? fmtSec(margins.delayMarginS, 5) : "不适用 / 未提供";
  const delayHint =
    margins.delayMarginS !== null
      ? "在现有延时基础上可额外附加的纯延时 = PM(rad)/ω_gc"
      : margins.phaseMarginDeg !== null
        ? "未能由相位裕度与增益穿越频率得到延迟裕度"
        : "无有效相位裕度或未提供";

  const stable = content.system.closedLoopStable;
  const stableValue = stable === null ? "未判定" : stable ? "稳定" : "不稳定";
  const stableHint =
    content.system.closedLoopNote ||
    (stable === null ? "含延时或不可判定，未用多项式特征根判定" : "由闭环特征根判定（den(s)+num(s)=0）");
  const stableTone = stable === false ? "bs-stat-warn" : stable === true ? "bs-stat-good" : "";

  const stats = `<div class="bs-stats">
${statCard(gmCard.value, "增益裕度 GM", gmCard.hint, gmCard.tone)}
${statCard(pmCard.value, "相位裕度 PM", pmCard.hint, pmCard.tone)}
${statCard(gcValue, "增益穿越频率 f_gc", "|G(jω)| = 1（0 dB）处频率")}
${statCard(pcValue, "相位穿越频率 f_pc", "∠G = −180° mod 360° 处频率（取最保守 GM）")}
${statCard(delayValue, "延迟裕度", delayHint)}
${statCard(bwCard.value, "闭环 −3 dB 带宽", bwCard.hint, bwCard.tone)}
${statCard(stableValue, "闭环稳定性", stableHint, stableTone)}
</div>`;

  const hintsBlock =
    content.hints.length > 0
      ? `<section class="bs-card bs-card-danger" role="alert"><h2>稳定性与裕度提示（${content.hints.length}）</h2><ul>${content.hints
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul></section>`
      : "";
  const warningsBlock =
    content.warnings.length > 0
      ? `<section class="bs-card bs-card-warn" role="alert"><h2>警告与提示（${content.warnings.length}）</h2><ul>${content.warnings
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul></section>`
      : "";
  const dataWarningsBlock =
    content.dataWarnings.length > 0
      ? `<section class="bs-card bs-card-soft"><h2>数据一致性提示（${content.dataWarnings.length}）</h2><ul>${content.dataWarnings
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul></section>`
      : "";
  const missingBlock =
    content.missingFields.length > 0
      ? `<section class="bs-card bs-card-soft"><h2>缺失字段（已按缺省处理）</h2><p class="bs-muted">以下契约字段未提供或形状不符，页面已降级展示可用内容：</p><div class="bs-chips">${content.missingFields
          .map((field) => `<span class="bs-chip">${escapeHtml(field)}</span>`)
          .join("")}</div></section>`
      : "";

  const modelLabel = MODEL_LABELS[content.system.model] ?? (content.model || "未注明");
  const generated = content.meta.generatedAt === "" ? "未提供" : `${content.meta.generatedAt}（UTC）`;
  const sizeText = content.byteSize !== undefined && content.byteSize > 0 ? ` · 文件大小 ${fmtBytes(content.byteSize)}` : "";
  const fMin = content.series.reduce((acc, p) => Math.min(acc, p.f), Number.POSITIVE_INFINITY);
  const fMax = content.series.reduce((acc, p) => Math.max(acc, p.f), Number.NEGATIVE_INFINITY);

  const chartNotes: string[] = [];
  chartNotes.push(
    `曲线：${content.series.length} 个频率点，${fmtHz(fMin, 4)} – ${fmtHz(fMax, 4)}；幅值 null 或相位 null 处断开不连线，不当作 0。`,
  );
  if (margins.gainMarginInfinite) {
    chartNotes.push("增益裕度：gain_margin_infinite=true（开环相位不穿越 −180°），按 ∞ 处理，图中不绘制 GM 点。");
  } else if (content.markers.gainMargin === null) {
    chartNotes.push("增益裕度：未在图中标注 GM 点（无有效相位穿越频率或幅值为 null）。");
  }
  if (margins.phaseMarginDeg === null) {
    chartNotes.push(`相位裕度：不适用（${margins.phaseMarginUndefinedReason ?? "无增益穿越或未提供"}）。`);
  }
  if (margins.bandwidthHz === null && margins.bandwidthReason !== null) {
    chartNotes.push(`带宽未给出原因：${margins.bandwidthReason}`);
  }
  for (const note of content.markers.notes) chartNotes.push(note);

  const bodeSvg = renderBodeSvg(content);
  const legend = `<div class="bs-legend">
<span class="bs-legend-item"><span class="bs-swatch"></span>幅值 |G|（dB）</span>
<span class="bs-legend-item"><span class="bs-swatch bs-swatch-phase"></span>相位 ∠G（°，连续展开）</span>
<span class="bs-legend-item"><span class="bs-swatch bs-swatch-gm"></span>增益裕度点（相位穿越）</span>
<span class="bs-legend-item"><span class="bs-swatch bs-swatch-pm"></span>相位裕度点（增益穿越）</span>
<span class="bs-legend-item"><span class="bs-swatch bs-swatch-bw"></span>−3 dB 带宽竖线</span>
<span class="bs-legend-item"><span class="bs-swatch bs-swatch-extra"></span>额外穿越点（悬停看数值）</span>
</div>`;

  const definitions =
    margins.definitions.length > 0
      ? `<details class="bs-details"><summary>裕度与带宽定义（${margins.definitions.length} 条）</summary><div class="bs-card"><dl class="bs-params">${margins.definitions
          .map(
            (d) =>
              `<div class="bs-param"><dt>${escapeHtml(d.key)}</dt><dd>${escapeHtml(d.value)}</dd></div>`,
          )
          .join("")}</dl></div></details>`
      : "";

  const disclaimerParagraphs: string[] = [];
  if (content.disclaimerFromSource !== null) {
    disclaimerParagraphs.push(`<p>来源声明：${escapeHtml(content.disclaimerFromSource)}</p>`);
  } else {
    disclaimerParagraphs.push(`<p class="bs-muted">JSON 缺少 disclaimer 字段，已显示固定声明：${escapeHtml(DEFAULT_DISCLAIMER)}</p>`);
  }

  const inner = `<header class="bs-head">
<div class="bs-title-row"><h1>伯德图与阶跃响应预览</h1><span class="bs-badge">${escapeHtml(modelLabel)}</span>${
    margins.gainMarginInfinite ? `<span class="bs-badge">GM = ∞（无相位穿越）</span>` : ""
  }<span class="bs-file">${escapeHtml(content.fileName || "未命名.json")}</span></div>
<div class="bs-meta">
<span>schema：<code>${escapeHtml(content.schema)}</code></span>
<span>生成时间：${escapeHtml(generated)}</span>
<span>工具：${escapeHtml(content.tool || "—")} ${escapeHtml(content.version)}</span>
<span>命令：${escapeHtml(content.command || "—")}</span>
<span>模型：${escapeHtml(content.model || "—")}</span>
<span>频率网格：${content.series.length} 点（${escapeHtml(fmtHz(fMin, 4))} – ${escapeHtml(fmtHz(fMax, 4))}）${escapeHtml(sizeText)}</span>
${
  content.meta.scanPoints !== null
    ? `<span>内部穿越扫描：${escapeHtml(trimNumber(content.meta.scanPoints, 0))} 点${
        content.meta.scanTruncated === true ? "（穿越列表已截断）" : ""
      }</span>`
    : ""
}
</div>
</header>
<section class="bs-disclaimer" role="note"><strong>${escapeHtml(DISCLAIMER_CORE)}</strong>${disclaimerParagraphs.join("")}</section>
${hintsBlock}${warningsBlock}${dataWarningsBlock}${missingBlock}
${stats}
<section class="bs-card bs-bode-card">
<div class="bs-chart-head"><h2>伯德图（开环频率响应）</h2><span class="bs-sub">上：幅值 (dB) · 下：相位 (°，连续展开) · 横轴：对数频率 (Hz) · 跳过 null 奇点</span></div>
<div class="bs-chart-scroll">${bodeSvg}</div>
${legend}
<div class="bs-chart-notes">${chartNotes.map((note) => `<div>${escapeHtml(note)}</div>`).join("")}</div>
</section>
${definitions}
${renderStepCard(content.step)}
${renderPidCard(content.pid)}
${renderSystemCard(content.system)}
${renderParamsCard(content)}
${renderListCard("模型假设", content.assumptions, "", "未提供模型假设列表。")}
${renderListCard("未评估项", content.notEvaluated, "", "未列出未评估项。")}`;
  return page("bode-step", inner);
}

function renderEmptyHtml(content: EmptyContent): string {
  return page(
    "empty",
    `${noticeHead("文件为空", content.fileName)}<section class="bs-empty-card"><p>当前 JSON 文件没有内容（0 字节或仅空白字符），无法绘制伯德图与阶跃响应。</p><p class="bs-muted">请确认文件已完整写出，或重新运行 test-control-calc 的 <code>control-frequency</code> 命令并加 <code>--out-json</code> 生成 JSON。</p></section>`,
  );
}

function renderInvalidJsonHtml(content: InvalidJsonContent): string {
  const truncatedNote = content.truncated
    ? `<p class="bs-warn-inline">读取被截断：文件超过读取上限，只读到前部内容，JSON 未能闭合。</p>`
    : "";
  return page(
    "invalid-json",
    `${noticeHead("JSON 解析失败", content.fileName)}<section class="bs-empty-card"><p>无法解析该 JSON 文件：${escapeHtml(
      content.message,
    )}</p>${truncatedNote}<p class="bs-muted">这通常是文件被截断、手工编辑出错或写入未完成导致。期望的有效内容是 schema 为 <code>test-control-calc/control-frequency/v1</code> 的控制频域 JSON。</p><pre class="bs-code">${escapeHtml(
      content.excerpt,
    )}</pre></section>`,
  );
}

function renderNonBodeHtml(content: NonBodeContent): string {
  let title = "该文件不是 JSON 对象";
  let detail = `<p>顶层 JSON 的类型是 <code>${escapeHtml(content.valueType)}</code>，而控制频域结果应为 JSON 对象。</p>`;
  if (content.reason === "missing-schema") {
    title = "该 JSON 不是控制频域结果";
    detail = `<p>顶层对象缺少 <code>schema</code> 字段，无法识别为 test-control-calc 的 control-frequency JSON。</p>`;
  } else if (content.reason === "schema-mismatch") {
    title = "该 JSON 的 schema 不是控制频域结果";
    const found = content.foundSchema ?? "";
    const extra = found.startsWith("test-control-calc/")
      ? `<p class="bs-muted">检测到这是 test-control-calc 的另一种输出（${escapeHtml(
          found,
        )}），不是 control-frequency 的伯德图/阶跃响应结果（例如 acquisition-plan 是采样与误差预算方案）；请查看原始 JSON 或对应的预览。</p>`
      : "";
    detail = `<p>检测到的 schema：<code>${escapeHtml(found)}</code>；本预览只识别 <code>${escapeHtml(
      "test-control-calc/control-frequency/v1",
    )}</code>。</p>${extra}`;
  }
  const keysBlock =
    content.topKeys.length > 0
      ? `<p class="bs-muted">顶层字段（共 ${content.keyCount} 个${
          content.keyCount > content.topKeys.length ? `，显示前 ${content.topKeys.length} 个` : ""
        }）：</p><div class="bs-chips">${content.topKeys
          .map((key) => `<span class="bs-chip">${escapeHtml(key)}</span>`)
          .join("")}</div>`
      : "";
  return page(
    "non-bode",
    `${noticeHead(title, content.fileName)}<section class="bs-empty-card">${detail}${keysBlock}<p class="bs-muted">预览只识别 schema 为 <code>test-control-calc/control-frequency/v1</code> 的控制频域 JSON（test-control-calc control-frequency 输出）。以下为文件内容节选：</p><pre class="bs-code">${escapeHtml(
      content.excerpt,
    )}</pre></section>`,
  );
}

function renderIncompleteHtml(content: IncompleteContent): string {
  const problems = content.problems.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const keys =
    content.presentKeys.length > 0
      ? `<p class="bs-muted">文件中已有的顶层字段：</p><div class="bs-chips">${content.presentKeys
          .map((key) => `<span class="bs-chip">${escapeHtml(key)}</span>`)
          .join("")}</div>`
      : "";
  return page(
    "incomplete",
    `${noticeHead("控制频域 JSON 结构不完整", content.fileName)}<section class="bs-empty-card"><p>schema 匹配 <code>${escapeHtml(
      content.schema,
    )}</code>，但核心绘图字段缺失或形状不一致，无法绘制伯德图。问题清单：</p><ul class="bs-problem-list">${problems}</ul><p class="bs-muted">核心字段要求：<code>freq_hz</code>（正频率数组，Hz，升序）、<code>magnitude_db</code>（幅值 dB 数组，元素为有限数字或 null）、<code>phase_deg</code>（连续展开相位 ° 数组，元素为有限数字或 null），三者等长。完整契约见 test-control-calc/references/json_contract.md。</p>${keys}</section>`,
  );
}

export function renderParsedHtml(parsed: ParsedContent): string {
  switch (parsed.kind) {
    case "bode-step":
      return renderBodeStepHtml(parsed);
    case "empty":
      return renderEmptyHtml(parsed);
    case "invalid-json":
      return renderInvalidJsonHtml(parsed);
    case "non-bode":
      return renderNonBodeHtml(parsed);
    case "incomplete":
      return renderIncompleteHtml(parsed);
    default: {
      const never: never = parsed;
      return String(never);
    }
  }
}

export function renderLoadingHtml(fileName: string): string {
  return page("loading", `<div class="bs-loading">正在读取 ${escapeHtml(fileName || "JSON 文件")} …</div>`);
}

export interface ReadErrorInfo {
  fileName?: string;
  reason: string;
  message?: string;
  retryable?: boolean;
  canRetry?: boolean;
}

export function renderReadErrorHtml(info: ReadErrorInfo): string {
  const retry =
    info.canRetry === true
      ? `<button type="button" class="bs-action" data-bs-action="retry">重试读取</button>`
      : "";
  return page(
    "read-error",
    `${noticeHead("无法读取 JSON 文件", info.fileName ?? "")}<section class="bs-empty-card"><p>${escapeHtml(
      describeReadFailure(info.reason),
    )}</p><p class="bs-muted">错误原因：${escapeHtml(info.reason)}${
      info.message ? ` · ${escapeHtml(info.message)}` : ""
    }</p>${retry}</section>`,
  );
}

export function renderUnsupportedRequestHtml(message: string): string {
  return page("unsupported", `${noticeHead("无法预览该内容", "")}<section class="bs-empty-card"><p>${escapeHtml(message)}</p></section>`);
}
