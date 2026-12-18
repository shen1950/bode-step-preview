import { fmtAxis, trimNumber } from "./format.ts";

export interface Domain {
  min: number;
  max: number;
}

export interface LogTick {
  value: number;
  label: string;
  major: boolean;
}

export interface LinearTick {
  value: number;
  label: string;
}

export interface NiceScale {
  domain: Domain;
  step: number;
  ticks: LinearTick[];
}

export interface SeriesLike {
  f: number;
  mag: number | null;
  phase: number | null;
}

export interface InterpResult {
  value: number | null;
  exact: boolean;
  interpolated: boolean;
}

function cleanFloat(value: number): number {
  return Number.parseFloat(value.toPrecision(12));
}

export function padLogDomain(fMin: number, fMax: number): Domain {
  if (!Number.isFinite(fMin) || !Number.isFinite(fMax) || fMin <= 0) return { min: 0.1, max: 10 };
  const lo = Math.min(fMin, fMax);
  const hi = Math.max(fMin, fMax);
  if (hi <= lo * (1 + 1e-9)) {
    return { min: lo / 2, max: hi * 2 };
  }
  return { min: lo, max: hi };
}

export function logX(f: number, domain: Domain, left: number, width: number): number | null {
  if (!Number.isFinite(f) || f <= 0 || domain.min <= 0 || domain.max <= 0) return null;
  const lMin = Math.log10(domain.min);
  const lMax = Math.log10(domain.max);
  if (!(lMax > lMin)) return null;
  return left + ((Math.log10(f) - lMin) / (lMax - lMin)) * width;
}

export function inLogRange(f: number, domain: Domain): boolean {
  if (!Number.isFinite(f) || f <= 0) return false;
  const eps = 1 + 1e-9;
  return f >= domain.min / eps && f <= domain.max * eps;
}

export function linearY(value: number, domain: Domain, top: number, height: number): number | null {
  if (!Number.isFinite(value)) return null;
  const span = domain.max - domain.min;
  if (!(span > 0)) return top + height / 2;
  return top + (1 - (value - domain.min) / span) * height;
}

export function inLinearRange(value: number, domain: Domain): boolean {
  if (!Number.isFinite(value)) return false;
  const pad = (domain.max - domain.min) * 1e-9;
  return value >= domain.min - pad && value <= domain.max + pad;
}

export function buildLogTicks(fMin: number, fMax: number): LogTick[] {
  const domain = padLogDomain(fMin, fMax);
  const lo = domain.min;
  const hi = domain.max;
  const kMin = Math.floor(Math.log10(lo)) - 1;
  const kMax = Math.ceil(Math.log10(hi)) + 1;
  const eps = 1e-9;

  const collect = (multipliers: number[]): number[] => {
    const values: number[] = [];
    for (let k = kMin; k <= kMax; k += 1) {
      for (const m of multipliers) {
        const v = cleanFloat(m * 10 ** k);
        if (v >= lo * (1 - eps) && v <= hi * (1 + eps)) values.push(v);
      }
    }
    return values;
  };

  let values = collect([1, 2, 5]);
  if (values.length > 9) values = collect([1]);
  if (values.length < 2) {
    const fine = collect([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    if (fine.length >= 2) values = fine;
  }
  if (values.length < 2) values = [lo, hi];
  const unique = Array.from(new Set(values)).sort((a, b) => a - b);
  return unique.map((value) => ({
    value,
    label: fmtAxis(value),
    major: Math.abs(Math.log10(value) - Math.round(Math.log10(value))) < 1e-9,
  }));
}

function niceStep(rawStep: number): number {
  if (!(rawStep > 0) || !Number.isFinite(rawStep)) return 1;
  const exp = Math.floor(Math.log10(rawStep));
  const frac = rawStep / 10 ** exp;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10;
  return cleanFloat(nice * 10 ** exp);
}

export function niceScale(minVal: number, maxVal: number, targetTicks = 5, minSpan = 1): NiceScale {
  let lo = Number.isFinite(minVal) ? minVal : 0;
  let hi = Number.isFinite(maxVal) ? maxVal : 1;
  if (lo > hi) [lo, hi] = [hi, lo];
  const minWidth = minSpan > 0 ? minSpan : 1;
  if (hi - lo < minWidth) {
    const mid = (lo + hi) / 2;
    lo = mid - minWidth / 2;
    hi = mid + minWidth / 2;
  }
  const target = Math.max(1, Math.trunc(targetTicks));
  let step = niceStep((hi - lo) / target);
  let nMin = Math.floor(lo / step) * step;
  let nMax = Math.ceil(hi / step) * step;
  // 防止浮点误差导致刻度少一格
  if (nMax < hi - step * 1e-9) nMax += step;
  if (nMin > lo + step * 1e-9) nMin -= step;
  let count = Math.round((nMax - nMin) / step);
  if (count > 24) {
    step = niceStep(step * 2);
    nMin = Math.floor(lo / step) * step;
    nMax = Math.ceil(hi / step) * step;
    count = Math.round((nMax - nMin) / step);
  }
  const ticks: LinearTick[] = [];
  for (let i = 0; i <= count; i += 1) {
    const value = cleanFloat(nMin + i * step);
    ticks.push({ value, label: trimNumber(value, 6) });
  }
  return { domain: { min: cleanFloat(nMin), max: cleanFloat(nMax) }, step, ticks };
}

export function buildSeriesPath(
  points: Array<{ x: number | null; y: number | null }>,
  xOf: (value: number) => number | null,
  yOf: (value: number) => number | null,
): string {
  const parts: string[] = [];
  let penDown = false;
  for (const point of points) {
    if (point.x === null || point.y === null) {
      penDown = false;
      continue;
    }
    const px = xOf(point.x);
    const py = yOf(point.y);
    if (px === null || py === null || !Number.isFinite(px) || !Number.isFinite(py)) {
      penDown = false;
      continue;
    }
    const rx = Math.round(px * 100) / 100;
    const ry = Math.round(py * 100) / 100;
    parts.push(`${penDown ? "L" : "M"}${rx} ${ry}`);
    penDown = true;
  }
  return parts.join(" ");
}

export function valueAtFreq(series: SeriesLike[], freq: number, field: "mag" | "phase"): InterpResult {
  if (!Number.isFinite(freq) || series.length === 0) return { value: null, exact: false, interpolated: false };
  const sorted = series
    .filter((item) => Number.isFinite(item.f) && item.f > 0)
    .slice()
    .sort((a, b) => a.f - b.f);
  if (sorted.length === 0) return { value: null, exact: false, interpolated: false };

  const tol = Math.max(1e-12, Math.abs(freq) * 1e-9);
  const exactHit = sorted.find((item) => Math.abs(item.f - freq) <= tol);
  if (exactHit) {
    const value = exactHit[field];
    return { value: value !== null && Number.isFinite(value) ? value : null, exact: true, interpolated: false };
  }

  let prev: SeriesLike | null = null;
  let next: SeriesLike | null = null;
  for (const item of sorted) {
    if (item.f < freq) prev = item;
    else if (item.f > freq) {
      next = item;
      break;
    }
  }
  if (prev === null || next === null) return { value: null, exact: false, interpolated: false };
  const v1 = prev[field];
  const v2 = next[field];
  if (v1 === null || v2 === null || !Number.isFinite(v1) || !Number.isFinite(v2)) {
    // 相邻采样点为 null（奇点）时不跨过间隙插值，避免制造虚假标记。
    return { value: null, exact: false, interpolated: false };
  }
  const l1 = Math.log10(prev.f);
  const l2 = Math.log10(next.f);
  const t = (Math.log10(freq) - l1) / (l2 - l1);
  return { value: v1 + t * (v2 - v1), exact: false, interpolated: true };
}
