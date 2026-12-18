export function toFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function trimNumber(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1e15) return value.toPrecision(6).replace(/\.?0+(?:e|$)/, "e");
  const d = Math.min(10, Math.max(0, digits));
  const rounded = Number(value.toFixed(d));
  if (Object.is(rounded, -0) || rounded === 0) return "0";
  return String(rounded);
}

export function fmtWithUnit(value: number | null, unit: string, digits = 4): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${trimNumber(value, digits)} ${unit}`;
}

export function fmtHz(value: number | null, digits = 5): string {
  return fmtWithUnit(value, "Hz", digits);
}

export function fmtDb(value: number | null, digits = 3): string {
  return fmtWithUnit(value, "dB", digits);
}

export function fmtDeg(value: number | null, digits = 3): string {
  return fmtWithUnit(value, "°", digits);
}

export function fmtSec(value: number | null, digits = 4): string {
  return fmtWithUnit(value, "s", digits);
}

export function fmtAxis(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e6 || abs < 1e-4) return value.toExponential(1).replace("e+", "e");
  return trimNumber(value, 4);
}

export function fmtBytes(size: unknown): string {
  const n = toFiniteNumber(size);
  if (n === undefined) return "";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}
