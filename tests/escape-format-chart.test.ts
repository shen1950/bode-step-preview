import assert from "node:assert/strict";
import test from "node:test";
import {
  buildLogTicks,
  buildSeriesPath,
  inLinearRange,
  inLogRange,
  linearY,
  logX,
  niceScale,
  padLogDomain,
  valueAtFreq,
} from "../src/core/chart.ts";
import { escapeHtml } from "../src/core/escape.ts";
import {
  fmtAxis,
  fmtBytes,
  fmtDb,
  fmtDeg,
  fmtHz,
  fmtSec,
  fmtWithUnit,
  toFiniteNumber,
  trimNumber,
} from "../src/core/format.ts";

test("escapeHtml 转义 HTML 特殊字符并空值安全", () => {
  assert.equal(escapeHtml(`<script>alert("x&'y')</script>`), "&lt;script&gt;alert(&quot;x&amp;&#39;y&#39;)&lt;/script&gt;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(42), "42");
  assert.equal(escapeHtml("<img src=x onerror=alert(1)>"), "&lt;img src=x onerror=alert(1)&gt;");
});

test("toFiniteNumber 只接受有限数字", () => {
  assert.equal(toFiniteNumber(1.5), 1.5);
  assert.equal(toFiniteNumber(0), 0);
  assert.equal(toFiniteNumber(Number.NaN), undefined);
  assert.equal(toFiniteNumber(Number.POSITIVE_INFINITY), undefined);
  assert.equal(toFiniteNumber("1.5"), undefined);
  assert.equal(toFiniteNumber(null), undefined);
});

test("trimNumber 去尾零、-0 归零、非有限返回破折号", () => {
  assert.equal(trimNumber(0.125119878, 5), "0.12512");
  assert.equal(trimNumber(-0.00001234, 6), "-0.000012");
  assert.equal(trimNumber(-0, 4), "0");
  assert.equal(trimNumber(51.82729237, 3), "51.827");
  assert.equal(trimNumber(Number.NaN), "—");
  assert.equal(trimNumber(Number.POSITIVE_INFINITY), "—");
  assert.equal(trimNumber(1e17, 4).length > 0, true);
});

test("单位格式化函数与 fmtBytes / fmtAxis", () => {
  assert.equal(fmtWithUnit(12.3456, "dB", 2), "12.35 dB");
  assert.equal(fmtWithUnit(null, "dB"), "—");
  assert.equal(fmtHz(0.125119878, 5), "0.12512 Hz");
  assert.equal(fmtDb(-12.57025627, 2), "-12.57 dB");
  assert.equal(fmtDeg(51.82729237, 2), "51.83 °");
  assert.equal(fmtSec(1.150614144, 4), "1.1506 s");
  assert.equal(fmtAxis(0.0001), "0.0001");
  assert.equal(fmtAxis(1000), "1000");
  assert.equal(fmtAxis(1000000), "1.0e6");
  assert.equal(fmtBytes(0), "0 B");
  assert.equal(fmtBytes(23852), "23.3 KiB");
  assert.equal(fmtBytes(2 * 1024 * 1024), "2.00 MiB");
  assert.equal(fmtBytes("x"), "");
});

test("padLogDomain 处理常规范围、等值频率与非法输入", () => {
  assert.deepEqual(padLogDomain(0.001591549, 15.915494309), { min: 0.001591549, max: 15.915494309 });
  assert.deepEqual(padLogDomain(2, 2), { min: 1, max: 4 });
  assert.deepEqual(padLogDomain(10, 1), { min: 1, max: 10 });
  assert.deepEqual(padLogDomain(0, 10), { min: 0.1, max: 10 });
  assert.deepEqual(padLogDomain(Number.NaN, 10), { min: 0.1, max: 10 });
});

test("logX 对数频率映射：十倍频程等距、越界与非法返回 null", () => {
  const domain = { min: 0.01, max: 100 };
  assert.equal(Math.round(logX(0.01, domain, 62, 720)!), 62);
  assert.equal(Math.round(logX(1, domain, 62, 720)!), 62 + 360);
  assert.equal(Math.round(logX(100, domain, 62, 720)!), 62 + 720);
  assert.equal(logX(0, domain, 62, 720), null);
  assert.equal(logX(-1, domain, 62, 720), null);
  assert.equal(logX(Number.NaN, domain, 62, 720), null);
  assert.equal(logX(1, { min: 1, max: 1 }, 0, 100), null);
});

test("inLogRange / inLinearRange 判断范围", () => {
  const d = { min: 0.01, max: 100 };
  assert.equal(inLogRange(0.01, d), true);
  assert.equal(inLogRange(100, d), true);
  assert.equal(inLogRange(0.0099, d), false);
  assert.equal(inLogRange(0, d), false);
  assert.equal(inLinearRange(0, { min: -50, max: 10 }), true);
  assert.equal(inLinearRange(10.001, { min: -50, max: 10 }), false);
  assert.equal(inLinearRange(Number.NaN, { min: -50, max: 10 }), false);
});

test("buildLogTicks 宽范围退化为十进位主刻度", () => {
  const ticks = buildLogTicks(0.001591549, 15.915494309);
  assert.deepEqual(
    ticks.map((t) => t.value),
    [0.01, 0.1, 1, 10],
  );
  assert.deepEqual(
    ticks.map((t) => t.label),
    ["0.01", "0.1", "1", "10"],
  );
  assert.equal(ticks.every((t) => t.major), true);
});

test("buildLogTicks 窄范围使用 1-2-5 刻度，极窄范围回退到端点", () => {
  const twoDecades = buildLogTicks(0.5, 60);
  const values = twoDecades.map((t) => t.value);
  assert.deepEqual(values, [0.5, 1, 2, 5, 10, 20, 50]);
  assert.equal(twoDecades.some((t) => !t.major), true);

  const narrow = buildLogTicks(1.1, 1.9);
  assert.deepEqual(
    narrow.map((t) => t.value),
    [1.1, 1.9],
  );
});

test("buildLogTicks 单点频率域也能生成至少两个刻度", () => {
  const ticks = buildLogTicks(2, 2);
  assert.ok(ticks.length >= 2);
  assert.deepEqual(
    ticks.map((t) => t.value),
    [1, 2],
  );
});

test("linearY 线性映射：上小下大并处理退化域", () => {
  const domain = { min: -60, max: 40 };
  assert.equal(linearY(-60, domain, 30, 190), 220);
  assert.equal(linearY(40, domain, 30, 190), 30);
  assert.equal(linearY(-10, domain, 30, 190), 30 + 0.5 * 190);
  assert.equal(linearY(0, { min: 0, max: 0 }, 10, 100), 60);
  assert.equal(linearY(Number.NaN, domain, 30, 190), null);
});

test("niceScale 生成覆盖数据的整刻度域", () => {
  const scale = niceScale(-47, 23, 5, 10);
  assert.equal(scale.domain.min <= -47, true);
  assert.equal(scale.domain.max >= 23, true);
  assert.ok(scale.ticks.length >= 4 && scale.ticks.length <= 10);
  assert.ok(scale.ticks.some((t) => t.value === 0));
  assert.deepEqual(
    scale.ticks.map((t) => t.label).slice(0, 3),
    ["-60", "-40", "-20"],
  );
  const step = scale.ticks[1].value - scale.ticks[0].value;
  assert.equal(step, scale.step);
});

test("niceScale 等值数据按 minSpan 扩展，极端相位范围限制刻度数量", () => {
  const flat = niceScale(0, 0, 5, 10);
  assert.equal(flat.domain.min < 0 && flat.domain.max > 0, true);
  assert.ok(flat.ticks.length >= 3);

  const wide = niceScale(-3600, 0, 5, 30);
  assert.equal(wide.domain.min <= -3600, true);
  assert.equal(wide.domain.max >= 0, true);
  assert.ok(wide.ticks.length <= 24);
  assert.ok(wide.ticks.some((t) => t.value === -1800 || t.value === -2000 || t.value === -1000));
});

test("buildSeriesPath 在 null 处断开折线，单点只输出 M，坐标保留两位小数", () => {
  const xOf = (v: number): number => v;
  const yOf = (v: number): number => v;
  const path = buildSeriesPath(
    [
      { x: 1, y: 2 },
      { x: 2, y: 3.33333 },
      { x: 3, y: null },
      { x: 4, y: 5 },
      { x: null, y: 6 },
      { x: 5, y: 6 },
    ],
    xOf,
    yOf,
  );
  assert.equal(path, "M1 2 L2 3.33 M4 5 M5 6");
  const single = buildSeriesPath([{ x: 1, y: 1 }], xOf, yOf);
  assert.equal(single, "M1 1");
  const broken = buildSeriesPath([{ x: 1, y: 1 }, { x: 2, y: 2 }], () => null, yOf);
  assert.equal(broken, "");
});

test("valueAtFreq 精确命中、相邻插值与 null 间隙不插值", () => {
  const series = [
    { f: 0.01, mag: 40, phase: -90 },
    { f: 0.1, mag: 20, phase: -95 },
    { f: 1, mag: null, phase: null },
    { f: 10, mag: -20, phase: -174 },
  ];
  const exact = valueAtFreq(series, 0.1, "mag");
  assert.deepEqual(exact, { value: 20, exact: true, interpolated: false });
  const interp = valueAtFreq(series, Math.sqrt(0.01 * 0.1), "phase");
  assert.equal(interp.interpolated, true);
  assert.ok(interp.value !== null && Math.abs(interp.value - -92.5) < 1e-6);
  const acrossNull = valueAtFreq(series, 0.5, "mag");
  assert.deepEqual(acrossNull, { value: null, exact: false, interpolated: false });
  const atNull = valueAtFreq(series, 1, "phase");
  assert.deepEqual(atNull, { value: null, exact: true, interpolated: false });
  const outside = valueAtFreq(series, 100, "mag");
  assert.equal(outside.value, null);
  const unsorted = valueAtFreq([...series].reverse(), 0.1, "mag");
  assert.equal(unsorted.value, 20);
});
