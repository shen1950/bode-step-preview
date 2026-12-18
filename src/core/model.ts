import { padLogDomain, valueAtFreq, type Domain, type SeriesLike } from "./chart.ts";
import { fmtDb, fmtDeg, fmtHz, toFiniteNumber, trimNumber } from "./format.ts";

export const EXPECTED_SCHEMA = "test-control-calc/control-frequency/v1";
export const DISCLAIMER_CORE = "经典频域公式与数值仿真估算，仅作教学、方案初筛与整定初值参考";
export const DEFAULT_DISCLAIMER =
  "本结果为基于经典教材简化公式的工程估算，仅作教学、方案初筛与整定初值参考，不能替代实测标定、闭环仿真与安全评审。";

export const MODEL_LABELS: Record<string, string> = {
  poly: "多项式传递函数（poly）",
  fopdt: "一阶惯性加纯滞后（FOPDT）",
  "integrator-lag": "积分 + 惯性环节（integrator-lag）",
};

const SYSTEM_MODEL_LABELS: Record<string, string> = {
  poly: "多项式传递函数（poly）",
  fopdt: "一阶惯性加纯滞后（FOPDT）",
  "integrator-lag": "积分 + 惯性环节（integrator-lag）",
};

type Rec = Record<string, unknown>;

export function isRecord(value: unknown): value is Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonTypeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function boundedExcerpt(text: string, max = 800): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…（内容过长，已截断显示前 ${max} 字符）`;
}

function boundedJsonPreview(value: unknown, max = 1200): string {
  try {
    const text = JSON.stringify(value, null, 2);
    if (typeof text !== "string") return "";
    return boundedExcerpt(text, max);
  } catch {
    return "";
  }
}

function readText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readNullableNumber(value: unknown): number | null {
  const n = toFiniteNumber(value);
  return n === undefined ? null : n;
}

function readNullableBool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function readStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((item) => {
    if (typeof item === "string") return item;
    if (item === null || item === undefined) return "";
    if (typeof item === "number" || typeof item === "boolean") return String(item);
    return boundedJsonPreview(item, 400);
  });
}

function formatParamValue(value: unknown): string {
  if (value === null || value === undefined) return "未提供";
  if (typeof value === "number") return Number.isFinite(value) ? trimNumber(value, 8) : "—";
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "number" && Number.isFinite(item) ? trimNumber(item, 4) : String(item)))
      .join(", ");
  }
  return boundedJsonPreview(value, 200);
}

function formatComplex(value: unknown): string | null {
  if (!isRecord(value)) return null;
  const re = readNullableNumber(value.re);
  const im = readNullableNumber(value.im);
  if (re === null && im === null) return null;
  const r = re ?? 0;
  const i = im ?? 0;
  if (Math.abs(i) < 1e-12) return trimNumber(r, 4);
  const sign = i >= 0 ? "+" : "−";
  return `${trimNumber(r, 4)} ${sign} ${trimNumber(Math.abs(i), 4)}j`;
}

export interface ParseMeta {
  fileName: string;
  byteSize?: number;
  truncated?: boolean;
}

export interface EmptyContent {
  kind: "empty";
  fileName: string;
  byteSize?: number;
}

export interface InvalidJsonContent {
  kind: "invalid-json";
  fileName: string;
  byteSize?: number;
  message: string;
  excerpt: string;
  truncated: boolean;
}

export interface NonBodeContent {
  kind: "non-bode";
  fileName: string;
  byteSize?: number;
  reason: "not-object" | "missing-schema" | "schema-mismatch";
  valueType: string;
  foundSchema: string | null;
  topKeys: string[];
  keyCount: number;
  excerpt: string;
}

export interface IncompleteContent {
  kind: "incomplete";
  fileName: string;
  byteSize?: number;
  schema: string;
  problems: string[];
  presentKeys: string[];
}

export interface ParamEntry {
  key: string;
  label: string;
  value: string;
  unit: string;
  missing: boolean;
}

export interface CrossoverEntry {
  freqHz: number | null;
  omegaRadS: number | null;
  magnitudeDb: number | null;
  phaseDeg: number | null;
  gainMarginDb: number | null;
  gainMarginLinear: number | null;
  phaseMarginDeg: number | null;
  delayMarginS: number | null;
}

export interface MarginsInfo {
  present: boolean;
  gainMarginDb: number | null;
  gainMarginLinear: number | null;
  gainMarginInfinite: boolean;
  phaseCrossoverHz: number | null;
  phaseMarginDeg: number | null;
  gainCrossoverHz: number | null;
  delayMarginS: number | null;
  bandwidthHz: number | null;
  bandwidthRadS: number | null;
  bandwidthReason: string | null;
  closedLoopDcGain: number | null;
  closedLoopDcGainDb: number | null;
  phaseMarginUndefinedReason: string | null;
  phaseCrossoverList: CrossoverEntry[];
  gainCrossoverList: CrossoverEntry[];
  definitions: Array<{ key: string; value: string }>;
}

export interface MarkerPoint {
  freqHz: number;
  magDb: number | null;
  phaseDeg: number | null;
}

export interface MarginMarkers {
  gainMargin: MarkerPoint | null;
  phaseMargin: MarkerPoint | null;
  bandwidthHz: number | null;
  extraPhaseCrossovers: MarkerPoint[];
  extraGainCrossovers: MarkerPoint[];
  notes: string[];
}

export interface StepPoint {
  t: number;
  y: number;
}

export interface StepInfo {
  present: boolean;
  available: boolean;
  reason: string | null;
  points: StepPoint[];
  lengthMismatch: { tLen: number; yLen: number } | null;
  skippedInvalid: number;
  tEndS: number | null;
  finalValue: number | null;
  maxValue: number | null;
  minValue: number | null;
  approximate: boolean | null;
  model: string;
  method: string;
  tUnit: string;
  yUnit: string;
  overshootPct: number | null;
  settlingTimeS: number | null;
  peakTimeS: number | null;
  riseTimeS: number | null;
  peakPoint: StepPoint | null;
}

export interface PidGain {
  Kp: number | null;
  Ki: number | null;
  Kd: number | null;
  Ti: number | null;
  Td: number | null;
}

export interface PidMethodRow {
  key: string;
  label: string;
  available: boolean | null;
  reason: string | null;
  gain: PidGain | null;
  params: Array<{ key: string; label: string; value: string }>;
  conditions: string[];
  formulas: Array<{ key: string; value: string }>;
}

export interface PidInfo {
  present: boolean;
  type: string;
  form: string;
  methodsRequested: string[];
  rows: PidMethodRow[];
  notes: string[];
  units: Array<{ key: string; value: string }>;
}

export interface SystemInfo {
  present: boolean;
  model: string;
  modelLabel: string;
  transferFunction: string;
  delayS: number | null;
  order: number | null;
  relativeDegree: number | null;
  integratorOrder: number | null;
  poleCount: number | null;
  zeroCount: number | null;
  poles: string[];
  zeros: string[];
  dcGain: number | null;
  dcGainDb: number | null;
  closedLoopStable: boolean | null;
  closedLoopMarginal: boolean | null;
  closedLoopNote: string;
  closedLoopDcGain: number | null;
  closedLoopDcGainNote: string;
  openLoopHasRhpPoles: boolean | null;
  openLoopHasRhpZeros: boolean | null;
  nearCancellations: number;
  rootsConverged: boolean | null;
  modelParameters: Array<{ key: string; label: string; value: string }>;
}

export interface BodeStepContent {
  kind: "bode-step";
  fileName: string;
  byteSize?: number;
  schema: string;
  tool: string;
  version: string;
  command: string;
  model: string;
  disclaimerFromSource: string | null;
  meta: {
    generatedAt: string;
    scanPoints: number | null;
    scanTruncated: boolean | null;
    scanMaxOmega: number | null;
  };
  system: SystemInfo;
  series: SeriesLike[];
  freqDomain: Domain;
  margins: MarginsInfo;
  markers: MarginMarkers;
  step: StepInfo;
  pid: PidInfo;
  params: ParamEntry[];
  paramsMissing: boolean;
  units: Array<{ key: string; value: string }>;
  assumptions: string[];
  warnings: string[];
  notEvaluated: string[];
  dataWarnings: string[];
  hints: string[];
  missingFields: string[];
}

export type ParsedContent =
  | BodeStepContent
  | EmptyContent
  | InvalidJsonContent
  | NonBodeContent
  | IncompleteContent;

export function isBodeStep(parsed: ParsedContent): parsed is BodeStepContent {
  return parsed.kind === "bode-step";
}

const INPUT_DEFS: Array<{ key: string; label: string; unit?: string }> = [
  { key: "model", label: "模型类型" },
  { key: "num_input", label: "分子系数输入" },
  { key: "den_input", label: "分母系数输入" },
  { key: "gain", label: "模型增益 K" },
  { key: "tau_s", label: "时间常数 τ", unit: "s" },
  { key: "lags_s", label: "惯性时间常数列表", unit: "s" },
  { key: "delay_s", label: "纯延时 θ", unit: "s" },
  { key: "freq_min_hz", label: "频率下限", unit: "Hz" },
  { key: "freq_max_hz", label: "频率上限", unit: "Hz" },
  { key: "freq_min_source", label: "频率下限来源" },
  { key: "freq_max_source", label: "频率上限来源" },
  { key: "points", label: "频率采样点数" },
  { key: "spacing", label: "频率间隔" },
  { key: "pid_methods", label: "请求的 PID 方法" },
  { key: "pid_type", label: "PID 类型" },
  { key: "imc_lambda_s", label: "IMC 期望闭环时间常数 λ", unit: "s" },
  { key: "step_points", label: "阶跃采样点数" },
  { key: "step_t_end_s_input", label: "阶跃仿真时长输入", unit: "s" },
];

function buildParams(inputs: Rec): ParamEntry[] {
  const entries: ParamEntry[] = [];
  const known = new Set<string>();
  for (const def of INPUT_DEFS) {
    if (!(def.key in inputs)) continue;
    known.add(def.key);
    const raw = inputs[def.key];
    entries.push({
      key: def.key,
      label: def.label,
      value: formatParamValue(raw),
      unit: raw === null || raw === undefined ? "" : (def.unit ?? ""),
      missing: raw === null || raw === undefined,
    });
  }
  for (const key of Object.keys(inputs)) {
    if (known.has(key)) continue;
    const raw = inputs[key];
    entries.push({
      key,
      label: key,
      value: formatParamValue(raw),
      unit: "",
      missing: raw === null || raw === undefined,
    });
  }
  return entries;
}

function readCrossoverList(value: unknown): CrossoverEntry[] {
  if (!Array.isArray(value)) return [];
  const out: CrossoverEntry[] = [];
  for (const item of value.slice(0, 50)) {
    if (!isRecord(item)) continue;
    out.push({
      freqHz: readNullableNumber(item.freq_hz),
      omegaRadS: readNullableNumber(item.omega_rad_s),
      magnitudeDb: readNullableNumber(item.magnitude_db),
      phaseDeg: readNullableNumber(item.phase_deg),
      gainMarginDb: readNullableNumber(item.gain_margin_db),
      gainMarginLinear: readNullableNumber(item.gain_margin_linear),
      phaseMarginDeg: readNullableNumber(item.phase_margin_deg),
      delayMarginS: readNullableNumber(item.delay_margin_s),
    });
  }
  return out;
}

function readMargins(value: unknown, missingFields: string[]): MarginsInfo {
  const empty: MarginsInfo = {
    present: false,
    gainMarginDb: null,
    gainMarginLinear: null,
    gainMarginInfinite: false,
    phaseCrossoverHz: null,
    phaseMarginDeg: null,
    gainCrossoverHz: null,
    delayMarginS: null,
    bandwidthHz: null,
    bandwidthRadS: null,
    bandwidthReason: null,
    closedLoopDcGain: null,
    closedLoopDcGainDb: null,
    phaseMarginUndefinedReason: null,
    phaseCrossoverList: [],
    gainCrossoverList: [],
    definitions: [],
  };
  if (!isRecord(value)) {
    missingFields.push("margins");
    return empty;
  }
  const definitions: Array<{ key: string; value: string }> = [];
  if (isRecord(value.definitions)) {
    for (const [key, def] of Object.entries(value.definitions)) {
      definitions.push({ key, value: typeof def === "string" ? def : formatParamValue(def) });
    }
  }
  const reason = value.bandwidth_reason;
  const pmReason = value.phase_margin_undefined_reason;
  return {
    present: true,
    gainMarginDb: readNullableNumber(value.gain_margin_db),
    gainMarginLinear: readNullableNumber(value.gain_margin_linear),
    gainMarginInfinite: value.gain_margin_infinite === true,
    phaseCrossoverHz: readNullableNumber(value.phase_crossover_hz),
    phaseMarginDeg: readNullableNumber(value.phase_margin_deg),
    gainCrossoverHz: readNullableNumber(value.gain_crossover_hz),
    delayMarginS: readNullableNumber(value.delay_margin_s),
    bandwidthHz: readNullableNumber(value.bandwidth_hz),
    bandwidthRadS: readNullableNumber(value.bandwidth_rad_s),
    bandwidthReason: typeof reason === "string" && reason !== "" ? reason : null,
    closedLoopDcGain: readNullableNumber(value.closed_loop_dc_gain),
    closedLoopDcGainDb: readNullableNumber(value.closed_loop_dc_gain_db),
    phaseMarginUndefinedReason: typeof pmReason === "string" && pmReason !== "" ? pmReason : null,
    phaseCrossoverList: readCrossoverList(value.phase_crossover_list),
    gainCrossoverList: readCrossoverList(value.gain_crossover_list),
    definitions,
  };
}

function sameFreq(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(1e-12, Math.abs(a) * 1e-6);
}

function insideFreq(f: number, domain: Domain): boolean {
  const eps = 1 + 1e-9;
  return Number.isFinite(f) && f > 0 && f >= domain.min / eps && f <= domain.max * eps;
}

function buildMarkers(
  margins: MarginsInfo,
  series: SeriesLike[],
  freqDomain: Domain,
  dataWarnings: string[],
): MarginMarkers {
  const notes: string[] = [];
  let gainMargin: MarkerPoint | null = null;
  let phaseMargin: MarkerPoint | null = null;
  let bandwidthHz: number | null = null;
  const extraPhaseCrossovers: MarkerPoint[] = [];
  const extraGainCrossovers: MarkerPoint[] = [];

  if (margins.gainMarginInfinite && margins.gainMarginDb !== null) {
    dataWarnings.push("margins.gain_margin_infinite=true 但 gain_margin_db 有数值，按“无相位穿越（∞）”处理，不绘制增益裕度点。");
  }

  if (!margins.gainMarginInfinite && margins.phaseCrossoverHz !== null) {
    const fPc = margins.phaseCrossoverHz;
    const entry = margins.phaseCrossoverList.find((item) => item.freqHz !== null && sameFreq(item.freqHz, fPc)) ?? null;
    let magDb = entry?.magnitudeDb ?? null;
    if (magDb === null) {
      const interp = valueAtFreq(series, fPc, "mag");
      magDb = interp.value;
    }
    let phaseDeg = entry?.phaseDeg ?? null;
    if (phaseDeg === null) phaseDeg = -180;
    if (insideFreq(fPc, freqDomain)) {
      gainMargin = { freqHz: fPc, magDb, phaseDeg };
      if (magDb === null) notes.push(`相位穿越频率 ${fmtHz(fPc)} 处缺少幅值（null），幅值图未标注 GM 点。`);
    } else {
      notes.push(`主相位穿越频率 ${fmtHz(fPc)} 位于绘图频率范围外，图中未标注增益裕度点。`);
    }
  } else if (margins.gainMarginDb !== null && !margins.gainMarginInfinite) {
    notes.push("gain_margin_db 有数值但缺少 phase_crossover_hz，无法定位增益裕度标记。");
  }

  if (margins.gainCrossoverHz !== null) {
    const fGc = margins.gainCrossoverHz;
    const entry = margins.gainCrossoverList.find((item) => item.freqHz !== null && sameFreq(item.freqHz, fGc)) ?? null;
    const magDb = entry?.magnitudeDb ?? 0;
    let phaseDeg = entry?.phaseDeg ?? null;
    if (phaseDeg === null) {
      const interp = valueAtFreq(series, fGc, "phase");
      phaseDeg = interp.value;
    }
    if (phaseDeg === null && margins.phaseMarginDeg !== null) phaseDeg = margins.phaseMarginDeg - 180;
    if (insideFreq(fGc, freqDomain)) {
      phaseMargin = { freqHz: fGc, magDb, phaseDeg };
    } else {
      notes.push(`主增益穿越频率 ${fmtHz(fGc)} 位于绘图频率范围外，图中未标注相位裕度点。`);
    }
  }

  if (margins.bandwidthHz !== null) {
    if (margins.bandwidthHz > 0 && insideFreq(margins.bandwidthHz, freqDomain)) {
      bandwidthHz = margins.bandwidthHz;
    } else if (margins.bandwidthHz > 0) {
      notes.push(`−3 dB 带宽 ${fmtHz(margins.bandwidthHz)} 位于绘图频率范围外，图中未画出带宽竖线。`);
    }
  }

  let skippedExtra = 0;
  for (const entry of margins.phaseCrossoverList) {
    if (entry.freqHz === null) continue;
    if (gainMargin !== null && sameFreq(entry.freqHz, gainMargin.freqHz)) continue;
    if (!insideFreq(entry.freqHz, freqDomain)) {
      skippedExtra += 1;
      continue;
    }
    const magDb = entry.magnitudeDb ?? valueAtFreq(series, entry.freqHz, "mag").value;
    extraPhaseCrossovers.push({ freqHz: entry.freqHz, magDb, phaseDeg: entry.phaseDeg ?? -180 });
  }
  for (const entry of margins.gainCrossoverList) {
    if (entry.freqHz === null) continue;
    if (phaseMargin !== null && sameFreq(entry.freqHz, phaseMargin.freqHz)) continue;
    if (!insideFreq(entry.freqHz, freqDomain)) {
      skippedExtra += 1;
      continue;
    }
    const magDb = entry.magnitudeDb ?? 0;
    let phaseDeg = entry.phaseDeg ?? valueAtFreq(series, entry.freqHz, "phase").value;
    if (phaseDeg === null && entry.phaseMarginDeg !== null) phaseDeg = entry.phaseMarginDeg - 180;
    extraGainCrossovers.push({ freqHz: entry.freqHz, magDb, phaseDeg });
  }
  if (skippedExtra > 0) notes.push(`有 ${skippedExtra} 个额外穿越点位于绘图频率范围外，未绘制。`);

  return { gainMargin, phaseMargin, bandwidthHz, extraPhaseCrossovers, extraGainCrossovers, notes };
}

function readSeriesArray(value: unknown): { arr: (number | null)[]; invalid: number } {
  const arr: (number | null)[] = [];
  let invalid = 0;
  if (!Array.isArray(value)) return { arr, invalid };
  for (const item of value) {
    if (item === null) {
      arr.push(null);
      continue;
    }
    const n = toFiniteNumber(item);
    if (n === undefined) {
      arr.push(null);
      invalid += 1;
    } else {
      arr.push(n);
    }
  }
  return { arr, invalid };
}

function readStepInfo(value: unknown, dataWarnings: string[], missingFields: string[]): StepInfo {
  const base: StepInfo = {
    present: false,
    available: false,
    reason: null,
    points: [],
    lengthMismatch: null,
    skippedInvalid: 0,
    tEndS: null,
    finalValue: null,
    maxValue: null,
    minValue: null,
    approximate: null,
    model: "",
    method: "",
    tUnit: "s",
    yUnit: "",
    overshootPct: null,
    settlingTimeS: null,
    peakTimeS: null,
    riseTimeS: null,
    peakPoint: null,
  };
  if (!isRecord(value)) {
    missingFields.push("step_response");
    return { ...base, reason: "JSON 未提供 step_response 对象，无法绘制阶跃响应。" };
  }
  const present = true;
  const declared = value.available;
  let available = typeof declared === "boolean" ? declared : null;
  if (available === null) {
    missingFields.push("step_response.available");
    available = Array.isArray(value.t) && Array.isArray(value.y) && value.t.length > 0 && value.y.length > 0;
  }
  const tArr = Array.isArray(value.t) ? value.t : null;
  const yArr = Array.isArray(value.y) ? value.y : null;
  if (tArr === null) missingFields.push("step_response.t");
  if (yArr === null) missingFields.push("step_response.y");

  const info: StepInfo = {
    ...base,
    present,
    available,
    reason: typeof value.reason === "string" && value.reason !== "" ? value.reason : null,
    tEndS: readNullableNumber(value.t_end_s),
    finalValue: readNullableNumber(value.final_value),
    maxValue: readNullableNumber(value.max_value),
    minValue: readNullableNumber(value.min_value),
    approximate: readNullableBool(value.approximate),
    model: readText(value.model),
    method: readText(value.method),
    tUnit: readText(value.t_unit) || "s",
    yUnit: readText(value.y_unit),
    overshootPct: readNullableNumber(value.overshoot_pct),
    settlingTimeS: readNullableNumber(value.settling_time_s),
    peakTimeS: readNullableNumber(value.peak_time_s),
    riseTimeS: readNullableNumber(value.rise_time_s),
  };

  if (!available) {
    if (info.reason === null) info.reason = "工具标记阶跃响应不可用（available=false），未提供原因。";
    return info;
  }
  if (tArr === null || yArr === null) {
    return { ...info, available: false, reason: "step_response 标记可用，但缺少 t 或 y 数组，无法绘制。" };
  }
  if (tArr.length !== yArr.length) {
    info.lengthMismatch = { tLen: tArr.length, yLen: yArr.length };
    dataWarnings.push(
      `step_response 的 t（${tArr.length} 点）与 y（${yArr.length} 点）长度不一致，已按共同前缀 ${Math.min(
        tArr.length,
        yArr.length,
      )} 点绘制。`,
    );
  }
  const n = Math.min(tArr.length, yArr.length);
  const points: StepPoint[] = [];
  let skipped = 0;
  let peak: StepPoint | null = null;
  for (let i = 0; i < n; i += 1) {
    const t = toFiniteNumber(tArr[i]);
    const y = toFiniteNumber(yArr[i]);
    if (t === undefined || y === undefined) {
      skipped += 1;
      continue;
    }
    const point = { t, y };
    points.push(point);
    if (peak === null || point.y > peak.y) peak = point;
  }
  if (skipped > 0) {
    dataWarnings.push(`step_response 中有 ${skipped} 个采样点含非有限数字，已跳过。`);
  }
  if (points.length < 2) {
    return {
      ...info,
      available: false,
      points,
      skippedInvalid: skipped,
      reason: "step_response 中有效采样点不足 2 个，无法绘制阶跃曲线。",
    };
  }
  return { ...info, available: true, points, skippedInvalid: skipped, peakPoint: peak };
}

const PID_METHOD_LABELS: Record<string, string> = {
  "zn.closed_loop": "Ziegler–Nichols 闭环法（临界比例度法）",
  "zn.reaction_curve": "Ziegler–Nichols 开环反应曲线法",
  imc: "IMC-PID（内模控制）",
};

const PID_PARAM_LABELS: Record<string, string> = {
  Ku: "临界增益 Ku",
  Tu_s: "临界振荡周期 Tu (s)",
  omega_u_rad_s: "临界角频率 ωu (rad/s)",
  phase_crossover_hz: "相位穿越频率 (Hz)",
  gain_margin_db_at_ultimate: "临界点增益裕度 (dB)",
  K: "模型增益 K",
  tau_s: "时间常数 τ (s)",
  theta_s: "纯延时 θ (s)",
  lambda_s: "IMC 时间常数 λ (s)",
  lambda_source: "λ 来源",
};

function readPidGain(value: unknown): PidGain | null {
  if (!isRecord(value)) return null;
  const gain: PidGain = {
    Kp: readNullableNumber(value.Kp),
    Ki: readNullableNumber(value.Ki),
    Kd: readNullableNumber(value.Kd),
    Ti: readNullableNumber(value.Ti_s),
    Td: readNullableNumber(value.Td_s),
  };
  if (gain.Kp === null && gain.Ki === null && gain.Kd === null && gain.Ti === null && gain.Td === null) return null;
  return gain;
}

function readPidParams(value: unknown): Array<{ key: string; label: string; value: string }> {
  if (!isRecord(value)) return [];
  const out: Array<{ key: string; label: string; value: string }> = [];
  const seen = new Set<string>();
  for (const [key, label] of Object.entries(PID_PARAM_LABELS)) {
    if (!(key in value)) continue;
    seen.add(key);
    out.push({ key, label, value: formatParamValue(value[key]) });
  }
  for (const key of Object.keys(value)) {
    if (seen.has(key)) continue;
    out.push({ key, label: key, value: formatParamValue(value[key]) });
  }
  return out;
}

function readPidFormulas(value: unknown): Array<{ key: string; value: string }> {
  if (!isRecord(value)) return [];
  return Object.entries(value).map(([key, item]) => ({
    key,
    value: typeof item === "string" ? item : formatParamValue(item),
  }));
}

function buildPidRow(key: string, block: unknown): PidMethodRow {
  const label = PID_METHOD_LABELS[key] ?? key;
  if (!isRecord(block)) {
    return {
      key,
      label,
      available: null,
      reason: `输出中缺少 ${key} 方法块。`,
      gain: null,
      params: [],
      conditions: [],
      formulas: [],
    };
  }
  const available = typeof block.available === "boolean" ? block.available : null;
  const reason = typeof block.reason === "string" && block.reason !== "" ? block.reason : null;
  const gain = readPidGain(block.controller_gain);
  if (available === false || gain === null) {
    return {
      key,
      label,
      available: false,
      reason: reason ?? "该方法未给出控制器增益（controller_gain 为 null）。",
      gain: null,
      params: readPidParams(block.parameters),
      conditions: readStringList(block.conditions) ?? [],
      formulas: readPidFormulas(block.formulas),
    };
  }
  return {
    key,
    label,
    available: available === true ? true : available,
    reason,
    gain,
    params: readPidParams(block.parameters),
    conditions: readStringList(block.conditions) ?? [],
    formulas: readPidFormulas(block.formulas),
  };
}

function readPid(value: unknown, missingFields: string[]): PidInfo {
  const base: PidInfo = {
    present: false,
    type: "",
    form: "",
    methodsRequested: [],
    rows: [],
    notes: [],
    units: [],
  };
  if (value === null || value === undefined) {
    if (value === undefined) missingFields.push("pid");
    return base;
  }
  if (!isRecord(value)) {
    missingFields.push("pid（形状不符）");
    return { ...base, present: true, notes: ["pid 字段不是对象，无法解析 PID 初值表。"] };
  }
  const methodsRequested = Array.isArray(value.methods_requested)
    ? value.methods_requested.filter((item): item is string => typeof item === "string")
    : [];
  const zn = isRecord(value.zn) ? value.zn : null;
  const imc = value.imc;
  const rows: PidMethodRow[] = [];
  const hasZn = methodsRequested.includes("zn") || zn !== null;
  const hasImc = methodsRequested.includes("imc") || imc !== undefined;
  if (hasZn) {
    rows.push(buildPidRow("zn.closed_loop", zn ? zn.closed_loop : undefined));
    rows.push(buildPidRow("zn.reaction_curve", zn ? zn.reaction_curve : undefined));
  }
  if (hasImc) {
    rows.push(buildPidRow("imc", imc));
  }
  const units: Array<{ key: string; value: string }> = [];
  if (isRecord(value.units)) {
    for (const [key, unit] of Object.entries(value.units)) {
      units.push({ key, value: typeof unit === "string" ? unit : formatParamValue(unit) });
    }
  }
  return {
    present: true,
    type: readText(value.type),
    form: readText(value.form),
    methodsRequested,
    rows,
    notes: readStringList(value.notes) ?? [],
    units,
  };
}

function readSystem(value: unknown, missingFields: string[]): SystemInfo {
  const base: SystemInfo = {
    present: false,
    model: "",
    modelLabel: "未注明",
    transferFunction: "",
    delayS: null,
    order: null,
    relativeDegree: null,
    integratorOrder: null,
    poleCount: null,
    zeroCount: null,
    poles: [],
    zeros: [],
    dcGain: null,
    dcGainDb: null,
    closedLoopStable: null,
    closedLoopMarginal: null,
    closedLoopNote: "",
    closedLoopDcGain: null,
    closedLoopDcGainNote: "",
    openLoopHasRhpPoles: null,
    openLoopHasRhpZeros: null,
    nearCancellations: 0,
    rootsConverged: null,
    modelParameters: [],
  };
  if (!isRecord(value)) {
    missingFields.push("system");
    return base;
  }
  const model = readText(value.model);
  const poles = Array.isArray(value.poles)
    ? value.poles.map((item) => formatComplex(item)).filter((item): item is string => item !== null)
    : [];
  const zeros = Array.isArray(value.zeros)
    ? value.zeros.map((item) => formatComplex(item)).filter((item): item is string => item !== null)
    : [];
  const modelParameters: Array<{ key: string; label: string; value: string }> = [];
  if (isRecord(value.model_parameters)) {
    for (const [key, item] of Object.entries(value.model_parameters)) {
      modelParameters.push({ key, label: key, value: formatParamValue(item) });
    }
  }
  return {
    present: true,
    model,
    modelLabel: model === "" ? "未注明" : (SYSTEM_MODEL_LABELS[model] ?? model),
    transferFunction: readText(value.transfer_function),
    delayS: readNullableNumber(value.delay_s),
    order: readNullableNumber(value.order),
    relativeDegree: readNullableNumber(value.relative_degree),
    integratorOrder: readNullableNumber(value.integrator_order),
    poleCount: Array.isArray(value.poles) ? value.poles.length : null,
    zeroCount: Array.isArray(value.zeros) ? value.zeros.length : null,
    poles,
    zeros,
    dcGain: readNullableNumber(value.dc_gain),
    dcGainDb: readNullableNumber(value.dc_gain_db),
    closedLoopStable: readNullableBool(value.closed_loop_stable),
    closedLoopMarginal: readNullableBool(value.closed_loop_marginal),
    closedLoopNote: readText(value.closed_loop_note),
    closedLoopDcGain: readNullableNumber(value.closed_loop_dc_gain),
    closedLoopDcGainNote: readText(value.closed_loop_dc_gain_note),
    openLoopHasRhpPoles: readNullableBool(value.open_loop_has_rhp_poles),
    openLoopHasRhpZeros: readNullableBool(value.open_loop_has_rhp_zeros),
    nearCancellations: Array.isArray(value.near_pole_zero_cancellations) ? value.near_pole_zero_cancellations.length : 0,
    rootsConverged: readNullableBool(value.roots_converged),
    modelParameters,
  };
}

export function parseContent(text: string, meta: ParseMeta): ParsedContent {
  const fileName = meta.fileName;
  const byteSize = meta.byteSize;

  if (text.trim() === "") {
    return { kind: "empty", fileName, ...(byteSize !== undefined ? { byteSize } : {}) };
  }

  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      kind: "invalid-json",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      message,
      excerpt: boundedExcerpt(text, 600),
      truncated: meta.truncated === true,
    };
  }

  if (!isRecord(root)) {
    return {
      kind: "non-bode",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "not-object",
      valueType: jsonTypeOf(root),
      foundSchema: null,
      topKeys: [],
      keyCount: 0,
      excerpt: boundedJsonPreview(root, 800),
    };
  }

  const schemaValue = root.schema;
  if (typeof schemaValue !== "string" || schemaValue === "") {
    const keys = Object.keys(root);
    return {
      kind: "non-bode",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "missing-schema",
      valueType: "object",
      foundSchema: null,
      topKeys: keys.slice(0, 30),
      keyCount: keys.length,
      excerpt: boundedJsonPreview(root),
    };
  }

  if (schemaValue !== EXPECTED_SCHEMA) {
    const keys = Object.keys(root);
    return {
      kind: "non-bode",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "schema-mismatch",
      valueType: "object",
      foundSchema: schemaValue,
      topKeys: keys.slice(0, 30),
      keyCount: keys.length,
      excerpt: boundedJsonPreview(root),
    };
  }

  const problems: string[] = [];
  const missingFields: string[] = [];
  const dataWarnings: string[] = [];
  const hints: string[] = [];

  if (meta.truncated) {
    dataWarnings.push("读取被截断：文件超过读取上限，仅解析了前部内容，结果可能不完整。");
  }

  let freqArr: (number | null)[] | null = null;
  let freqInvalid = 0;
  if (!("freq_hz" in root)) {
    problems.push("缺少字段 freq_hz（Bode 频率网格，Hz，升序）");
  } else if (!Array.isArray(root.freq_hz) || root.freq_hz.length === 0) {
    problems.push("freq_hz 应为非空数字数组（Hz）");
  } else {
    freqArr = root.freq_hz.map((item) => {
      const n = toFiniteNumber(item);
      if (n !== undefined && n > 0) return n;
      freqInvalid += 1;
      return null;
    });
  }

  let magArr: (number | null)[] | null = null;
  let magInvalid = 0;
  if (!("magnitude_db" in root)) {
    problems.push("缺少字段 magnitude_db（开环幅值 dB 数组，与 freq_hz 等长）");
  } else if (!Array.isArray(root.magnitude_db)) {
    problems.push("magnitude_db 应为数字或 null 数组（dB）");
  } else {
    const parsed = readSeriesArray(root.magnitude_db);
    magArr = parsed.arr;
    magInvalid = parsed.invalid;
  }

  let phaseArr: (number | null)[] | null = null;
  let phaseInvalid = 0;
  if (!("phase_deg" in root)) {
    problems.push("缺少字段 phase_deg（开环连续展开相位 ° 数组，与 freq_hz 等长）");
  } else if (!Array.isArray(root.phase_deg)) {
    problems.push("phase_deg 应为数字或 null 数组（°）");
  } else {
    const parsed = readSeriesArray(root.phase_deg);
    phaseArr = parsed.arr;
    phaseInvalid = parsed.invalid;
  }

  if (freqArr === null || magArr === null || phaseArr === null) {
    return {
      kind: "incomplete",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      schema: schemaValue,
      problems,
      presentKeys: Object.keys(root),
    };
  }

  const lengths = [freqArr.length, magArr.length, phaseArr.length];
  const minLen = Math.min(...lengths);
  if (new Set(lengths).size > 1) {
    dataWarnings.push(
      `数组长度不一致：freq_hz=${freqArr.length}、magnitude_db=${magArr.length}、phase_deg=${phaseArr.length}，已按共同前缀 ${minLen} 点绘制。`,
    );
  }
  if (freqInvalid > 0) {
    dataWarnings.push(`freq_hz 中有 ${freqInvalid} 个元素不是正的有限数字，已跳过对应采样点。`);
  }
  if (magInvalid > 0) {
    dataWarnings.push(`magnitude_db 中有 ${magInvalid} 个元素不是有限数字或 null，已按 null（不在曲线上绘制）处理。`);
  }
  if (phaseInvalid > 0) {
    dataWarnings.push(`phase_deg 中有 ${phaseInvalid} 个元素不是有限数字或 null，已按 null（不在曲线上绘制）处理。`);
  }

  const series: SeriesLike[] = [];
  for (let i = 0; i < minLen; i += 1) {
    const f = freqArr[i];
    if (f === null) continue;
    series.push({ f, mag: magArr[i], phase: phaseArr[i] });
  }
  if (series.length === 0) {
    return {
      kind: "incomplete",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      schema: schemaValue,
      problems: [...problems, "freq_hz 没有可用的正频率采样点，无法绘制伯德图"],
      presentKeys: Object.keys(root),
    };
  }
  if (series.length === 1) {
    dataWarnings.push("有效频率采样点只有 1 个，伯德图只能显示单点，无法形成曲线；请增大 --points。");
  }
  const finiteMagCount = series.filter((item) => item.mag !== null).length;
  const finitePhaseCount = series.filter((item) => item.phase !== null).length;
  if (finiteMagCount === 0) dataWarnings.push("magnitude_db 全部为 null，幅值图没有可绘制的数据点。");
  if (finitePhaseCount === 0) dataWarnings.push("phase_deg 全部为 null，相位图没有可绘制的数据点。");
  let ascending = true;
  for (let i = 1; i < series.length; i += 1) {
    if (!(series[i].f > series[i - 1].f)) {
      ascending = false;
      break;
    }
  }
  if (!ascending) {
    dataWarnings.push("freq_hz 不是严格升序，曲线可能回折；已按数组原顺序连线，裕度点按对数频率插值定位。");
  }

  const freqMin = series.reduce((acc, item) => Math.min(acc, item.f), Number.POSITIVE_INFINITY);
  const freqMax = series.reduce((acc, item) => Math.max(acc, item.f), Number.NEGATIVE_INFINITY);
  const freqDomain = padLogDomain(freqMin, freqMax);

  const margins = readMargins(root.margins, missingFields);
  const markers = buildMarkers(margins, series, freqDomain, dataWarnings);
  const step = readStepInfo(root.step_response, dataWarnings, missingFields);
  const pid = readPid(root.pid, missingFields);
  const system = readSystem(root.system, missingFields);

  const metaRaw = isRecord(root.metadata) ? root.metadata : null;
  if (metaRaw === null) missingFields.push("metadata");
  const scanRaw = metaRaw && isRecord(metaRaw.scan) ? metaRaw.scan : null;
  let scanTruncated: boolean | null = null;
  if (scanRaw !== null) {
    const truncatedGain = readNullableBool(scanRaw.truncated_gain_crossovers);
    const truncatedPhase = readNullableBool(scanRaw.truncated_phase_crossovers);
    if (truncatedGain !== null || truncatedPhase !== null) scanTruncated = truncatedGain === true || truncatedPhase === true;
  }

  const inputsRaw = isRecord(root.inputs) ? root.inputs : null;
  const paramsMissing = inputsRaw === null;
  if (paramsMissing) missingFields.push("inputs");
  const params = inputsRaw === null ? [] : buildParams(inputsRaw);

  const units: Array<{ key: string; value: string }> = [];
  if (isRecord(root.units)) {
    for (const [key, value] of Object.entries(root.units)) {
      units.push({ key, value: typeof value === "string" ? value : formatParamValue(value) });
    }
  } else {
    missingFields.push("units");
  }

  const assumptions = readStringList(root.assumptions);
  if (assumptions === null) missingFields.push("assumptions");
  const warnings = readStringList(root.warnings);
  if (warnings === null) missingFields.push("warnings");
  const notEvaluated = readStringList(root.not_evaluated);
  if (notEvaluated === null) missingFields.push("not_evaluated");

  const disclaimerSource = typeof root.disclaimer === "string" && root.disclaimer.trim() !== "" ? root.disclaimer.trim() : null;
  if (disclaimerSource === null) missingFields.push("disclaimer");

  if (system.closedLoopStable === false) {
    hints.push("闭环特征根判定为单位负反馈闭环不稳定：裕度与 PID 初值不应直接用于稳定运行的系统。");
  } else if (system.closedLoopMarginal === true) {
    hints.push("闭环特征根判定为临界稳定：需谨慎对待裕度与阶跃响应结论。");
  }
  if (margins.phaseMarginDeg !== null && margins.phaseMarginDeg < 0) {
    hints.push("相位裕度为负（PM < 0）：当前增益下闭环按频域判据不稳定。");
  }
  if (margins.gainMarginDb !== null && margins.gainMarginDb < 0) {
    hints.push("增益裕度为负（GM < 0 dB）：当前开环增益已超过相位穿越处的临界增益。");
  }

  return {
    kind: "bode-step",
    fileName,
    ...(byteSize !== undefined ? { byteSize } : {}),
    schema: schemaValue,
    tool: readText(root.tool),
    version: readText(root.version),
    command: readText(root.command),
    model: readText(root.model),
    disclaimerFromSource: disclaimerSource,
    meta: {
      generatedAt: metaRaw ? readText(metaRaw.generated_at) : "",
      scanPoints: scanRaw ? readNullableNumber(scanRaw.grid_points) : null,
      scanTruncated,
      scanMaxOmega: scanRaw ? readNullableNumber(scanRaw.grid_max_omega_rad_s) : null,
    },
    system,
    series,
    freqDomain,
    margins,
    markers,
    step,
    pid,
    params,
    paramsMissing,
    units,
    assumptions: assumptions ?? [],
    warnings: warnings ?? [],
    notEvaluated: notEvaluated ?? [],
    dataWarnings,
    hints,
    missingFields,
  };
}

export function describeGainMargin(margins: MarginsInfo): { value: string; hint: string; tone: string } {
  if (margins.gainMarginInfinite) {
    return {
      value: "∞（无相位穿越）",
      hint: "gain_margin_infinite=true：开环相位不穿越 −180°，不存在有限相位穿越点，图中不绘制 GM 标记。",
      tone: "",
    };
  }
  if (margins.gainMarginDb !== null) {
    const value = fmtDb(margins.gainMarginDb, 3);
    const parts: string[] = [];
    if (margins.gainMarginLinear !== null) parts.push(`线性 ${trimNumber(margins.gainMarginLinear, 4)}`);
    if (margins.phaseCrossoverHz !== null) parts.push(`相位穿越 ${fmtHz(margins.phaseCrossoverHz, 5)}`);
    const tone = margins.gainMarginDb < 0 ? "bs-stat-warn" : margins.gainMarginDb < 6 ? "bs-stat-warn" : "bs-stat-good";
    return { value, hint: parts.join(" · ") || "相位穿越处幅值裕度", tone };
  }
  return {
    value: "不适用 / 未提供",
    hint: margins.present ? "gain_margin_db 为 null 且未标记 gain_margin_infinite=true。" : "JSON 缺少 margins 对象。",
    tone: "bs-stat-warn",
  };
}

export function describePhaseMargin(margins: MarginsInfo): { value: string; hint: string; tone: string } {
  if (margins.phaseMarginDeg !== null) {
    const value = fmtDeg(margins.phaseMarginDeg, 3);
    const parts: string[] = [];
    if (margins.gainCrossoverHz !== null) parts.push(`增益穿越 ${fmtHz(margins.gainCrossoverHz, 5)}`);
    const tone = margins.phaseMarginDeg < 0 ? "bs-stat-warn" : margins.phaseMarginDeg < 30 ? "bs-stat-warn" : "bs-stat-good";
    return { value, hint: parts.join(" · ") || "增益穿越处相位裕度", tone };
  }
  return {
    value: "不适用 / 未提供",
    hint: margins.phaseMarginUndefinedReason ?? (margins.present ? "无增益穿越（|G|=1）或未提供相位裕度。" : "JSON 缺少 margins 对象。"),
    tone: "bs-stat-warn",
  };
}

export function describeBandwidth(margins: MarginsInfo): { value: string; hint: string; tone: string } {
  if (margins.bandwidthHz !== null) {
    const value = fmtHz(margins.bandwidthHz, 5);
    const parts: string[] = [];
    if (margins.bandwidthRadS !== null) parts.push(`ω_bw = ${trimNumber(margins.bandwidthRadS, 5)} rad/s`);
    if (margins.closedLoopDcGain !== null) parts.push(`闭环直流增益 ${trimNumber(margins.closedLoopDcGain, 5)}`);
    return { value, hint: parts.join(" · ") || "闭环 −3 dB 带宽（相对 |T(0)|）", tone: "" };
  }
  return {
    value: "未确定",
    hint: margins.bandwidthReason ?? (margins.present ? "bandwidth_hz 为 null，未提供原因。" : "JSON 缺少 margins 对象。"),
    tone: "bs-stat-warn",
  };
}
