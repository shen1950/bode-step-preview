import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  describeBandwidth,
  describeGainMargin,
  describePhaseMargin,
  EXPECTED_SCHEMA,
  isBodeStep,
  parseContent,
} from "../src/core/model.ts";
import type { BodeStepContent, ParsedContent } from "../src/core/model.ts";

async function loadSample(name: string): Promise<ParsedContent> {
  const text = await readFile(new URL(`../samples/data/${name}.json`, import.meta.url), "utf8");
  return parseContent(text, { fileName: `${name}.json`, byteSize: Buffer.byteLength(text, "utf8") });
}

async function loadBode(name: string): Promise<BodeStepContent> {
  const parsed = await loadSample(name);
  assert.equal(parsed.kind, "bode-step");
  return parsed as BodeStepContent;
}

function parseText(text: string): ParsedContent {
  return parseContent(text, { fileName: "synthetic.json", byteSize: Buffer.byteLength(text, "utf8") });
}

test("真实样例 default 解析：无相位穿越（GM=∞）、PM/带宽/阶跃/PID 不可用原因", async () => {
  const p = await loadBode("default");
  assert.equal(p.schema, EXPECTED_SCHEMA);
  assert.equal(p.series.length, 200);
  assert.deepEqual(p.freqDomain, { min: 0.0015915494, max: 15.9154943092 });
  assert.equal(p.margins.gainMarginDb, null);
  assert.equal(p.margins.gainMarginInfinite, true);
  assert.equal(p.margins.phaseCrossoverHz, null);
  assert.equal(p.margins.phaseCrossoverList.length, 0);
  assert.equal(p.margins.phaseMarginDeg, 51.82729237);
  assert.equal(p.margins.gainCrossoverHz, 0.125119878);
  assert.equal(p.margins.delayMarginS, 1.150614144);
  assert.equal(p.margins.bandwidthHz, 0.202448215);
  assert.equal(p.markers.gainMargin, null);
  assert.equal(p.markers.phaseMargin?.freqHz, 0.125119878);
  assert.equal(p.markers.phaseMargin?.magDb, 0);
  assert.equal(p.markers.phaseMargin?.phaseDeg, -128.17270763);
  assert.equal(p.markers.bandwidthHz, 0.202448215);
  assert.equal(p.step.available, true);
  assert.equal(p.step.points.length, 101);
  assert.equal(p.step.finalValue, 0.999999501);
  assert.equal(p.step.maxValue, 1.161400118);
  assert.equal(p.step.approximate, false);
  assert.equal(p.pid.present, true);
  assert.equal(p.pid.rows.length, 3);
  assert.deepEqual(
    p.pid.rows.map((r) => [r.key, r.available]),
    [
      ["zn.closed_loop", false],
      ["zn.reaction_curve", false],
      ["imc", false],
    ],
  );
  assert.ok(p.pid.rows[0].reason?.includes("不穿越 −180°"));
  assert.equal(p.system.model, "poly");
  assert.equal(p.system.modelLabel, "多项式传递函数（poly）");
  assert.equal(p.system.closedLoopStable, true);
  assert.deepEqual(p.system.poles, ["-1", "0"]);
  assert.equal(p.params.length, 18);
  assert.equal(p.units.length, 15);
  assert.equal(p.assumptions.length, 8);
  assert.equal(p.warnings.length, 2);
  assert.equal(p.notEvaluated.length, 5);
  assert.ok(p.disclaimerFromSource?.startsWith("本工具输出为基于经典教材简化公式"));
  assert.deepEqual(p.dataWarnings, []);
  assert.deepEqual(p.missingFields, []);
  assert.deepEqual(p.hints, []);
});

test("真实样例 fopdt-pid 解析：GM/PM 标记、20 个相位穿越取主穿越 + 19 额外点、PID 三项可用", async () => {
  const p = await loadBode("fopdt-pid");
  assert.equal(p.margins.gainMarginDb, 12.57025627);
  assert.equal(p.margins.gainMarginInfinite, false);
  assert.equal(p.margins.phaseCrossoverHz, 0.268762197);
  assert.equal(p.margins.phaseMarginDeg, 100.15215976);
  assert.equal(p.margins.gainCrossoverHz, 0.05513289);
  assert.equal(p.margins.phaseCrossoverList.length, 20);
  assert.equal(p.margins.gainCrossoverList.length, 1);
  assert.deepEqual(p.markers.gainMargin, {
    freqHz: 0.268762197,
    magDb: -12.57025627,
    phaseDeg: -180,
  });
  assert.equal(p.markers.phaseMargin?.freqHz, 0.05513289);
  assert.equal(p.markers.phaseMargin?.magDb, 0);
  assert.equal(p.markers.phaseMargin?.phaseDeg, -79.84784024);
  assert.equal(p.markers.extraPhaseCrossovers.length, 19);
  assert.equal(p.markers.extraGainCrossovers.length, 0);
  assert.equal(p.markers.bandwidthHz, 0.178637058);
  assert.equal(p.meta.scanTruncated, true);
  assert.equal(p.pid.rows.every((r) => r.available === true), true);
  assert.equal(p.pid.rows[0].gain?.Kp, 2.550727496);
  assert.equal(p.pid.rows[1].gain?.Kp, 3);
  assert.equal(p.pid.rows[2].gain?.Kp, 1.833333333);
  assert.ok(p.pid.rows[2].params.some((x) => x.key === "lambda_s" && x.value === "1"));
  assert.equal(p.system.model, "fopdt");
  assert.equal(p.system.closedLoopStable, null);
  assert.equal(p.system.delayS, 1);
  assert.equal(p.step.approximate, true);
  assert.deepEqual(p.step.points.length, 101);
});

test("真实样例 unstable（大延时负裕度）解析：负 GM/PM 产生稳定性提示", async () => {
  const p = await loadBode("unstable");
  assert.equal(p.margins.gainMarginDb, -2.38485647);
  assert.equal(p.margins.phaseMarginDeg, -78.47840235);
  assert.equal(p.margins.delayMarginS, 0);
  assert.equal(p.markers.gainMargin?.magDb, 2.38485647);
  assert.equal(p.markers.phaseMargin?.phaseDeg, -258.47840235);
  assert.equal(p.hints.length, 2);
  assert.ok(p.hints[0].includes("相位裕度为负"));
  assert.ok(p.hints[1].includes("增益裕度为负"));
  assert.equal(p.system.closedLoopStable, null);
  assert.equal(p.step.maxValue, 4.05597929);
  assert.equal(p.step.minValue, -1.862281234);
  assert.equal(p.pid.rows.every((r) => r.available === true), true);
});

test("真实样例 unstable-rhp 解析：闭环不稳定、无穿越、PM 不适用原因", async () => {
  const p = await loadBode("unstable-rhp");
  assert.equal(p.system.closedLoopStable, false);
  assert.equal(p.margins.gainMarginInfinite, true);
  assert.equal(p.margins.gainMarginDb, null);
  assert.equal(p.margins.phaseMarginDeg, null);
  assert.equal(p.margins.gainCrossoverHz, null);
  assert.ok(p.margins.phaseMarginUndefinedReason?.includes("单位增益不穿越"));
  assert.equal(p.markers.gainMargin, null);
  assert.equal(p.markers.phaseMargin, null);
  assert.equal(p.hints.length, 1);
  assert.ok(p.hints[0].includes("闭环不稳定"));
  assert.ok(p.pid.rows.every((r) => r.available === false));
  assert.ok(p.pid.rows[0].reason?.includes("右半平面极点"));
});

test("边界样例 edge-mismatch：阶跃长度不一致按共同前缀、null 裕度不画假点、带宽原因保留原文", async () => {
  const p = await loadBode("edge-mismatch");
  assert.equal(p.series.length, 4);
  assert.equal(p.series[2].phase, null);
  assert.equal(p.step.lengthMismatch?.tLen, 5);
  assert.equal(p.step.lengthMismatch?.yLen, 3);
  assert.equal(p.step.points.length, 3);
  assert.equal(p.dataWarnings.length, 1);
  assert.ok(p.dataWarnings[0].includes("t（5 点）与 y（3 点）长度不一致"));
  assert.equal(p.margins.gainMarginInfinite, false);
  assert.equal(p.markers.gainMargin, null);
  assert.equal(p.markers.phaseMargin?.freqHz, 0.5);
  assert.equal(p.markers.phaseMargin?.magDb, 0);
  assert.equal(p.markers.phaseMargin?.phaseDeg, null, "跨越 null 采样点不插值，不构造虚假相位点");
  assert.equal(p.markers.bandwidthHz, null);
  assert.ok(p.margins.bandwidthReason?.includes("script"));
  assert.equal(p.pid.present, false);
  assert.equal(p.params.some((x) => x.key === "note_custom" && x.value.includes("<script>")), true);
});

test("降级样例分类：missing-fields / malformed / other-json / plain-json / empty", async () => {
  const missing = await loadSample("missing-fields");
  assert.equal(missing.kind, "incomplete");
  if (missing.kind === "incomplete") {
    assert.ok(missing.problems.some((x) => x.includes("freq_hz")));
    assert.ok(missing.presentKeys.includes("magnitude_db"));
  }

  const malformed = await loadSample("malformed");
  assert.equal(malformed.kind, "invalid-json");
  if (malformed.kind === "invalid-json") {
    assert.ok(malformed.message.length > 0);
    assert.ok(malformed.excerpt.includes("<script>alert('xss')</script>"));
    assert.equal(malformed.truncated, false);
  }

  const other = await loadSample("other-json");
  assert.equal(other.kind, "non-bode");
  if (other.kind === "non-bode") {
    assert.equal(other.reason, "schema-mismatch");
    assert.equal(other.foundSchema, "test-control-calc/acquisition-plan/v1");
    assert.ok(other.topKeys.includes("sampling"));
    assert.ok(other.excerpt.includes("acquisition"));
  }

  const plain = await loadSample("plain-json");
  assert.equal(plain.kind, "non-bode");
  if (plain.kind === "non-bode") {
    assert.equal(plain.reason, "missing-schema");
    assert.equal(plain.foundSchema, null);
    assert.deepEqual(plain.topKeys, ["title", "owner", "sample_rate_hz", "channels", "nested"]);
  }

  assert.equal((await loadSample("empty")).kind, "empty");
  assert.equal(parseText("   \n\t ").kind, "empty");
});

test("非对象顶层 JSON 与缺 schema 分类", () => {
  const arr = parseText("[1,2,3]");
  assert.equal(arr.kind, "non-bode");
  if (arr.kind === "non-bode") {
    assert.equal(arr.reason, "not-object");
    assert.equal(arr.valueType, "array");
    assert.equal(arr.keyCount, 0);
  }
  const str = parseText("\"just a string\"");
  assert.equal(str.kind, "non-bode");
  if (str.kind === "non-bode") assert.equal(str.valueType, "string");

  const noSchema = parseText(JSON.stringify({ hello: "world" }));
  assert.equal(noSchema.kind, "non-bode");
  if (noSchema.kind === "non-bode") {
    assert.equal(noSchema.reason, "missing-schema");
    assert.deepEqual(noSchema.topKeys, ["hello"]);
  }
});

test("不完整样例：非数组核心字段与缺失字段全部列出", () => {
  const p = parseText(
    JSON.stringify({
      schema: EXPECTED_SCHEMA,
      freq_hz: [],
      magnitude_db: "oops",
      phase_deg: 3,
    }),
  );
  assert.equal(p.kind, "incomplete");
  if (p.kind === "incomplete") {
    assert.equal(p.problems.length, 3);
    assert.ok(p.problems[0].includes("freq_hz"));
    assert.ok(p.problems[1].includes("magnitude_db"));
    assert.ok(p.problems[2].includes("phase_deg"));
  }
});

function minimalBode(overrides: Record<string, unknown> = {}): string {
  const base: Record<string, unknown> = {
    schema: EXPECTED_SCHEMA,
    tool: "test-control-calc",
    version: "1.0.0",
    command: "control-frequency",
    model: "classic-frequency-response-margins-step-response-pid-initial",
    disclaimer: "测试用固定声明",
    metadata: { generated_at: "2026-12-18T00:00:00Z" },
    inputs: { model: "poly" },
    units: { frequency: "Hz" },
    system: { model: "poly" },
    freq_hz: [0.01, 0.1, 1, 10],
    magnitude_db: [40, 20, 0, -20],
    phase_deg: [-90, -100, -135, -170],
    margins: {
      gain_margin_db: 10,
      gain_margin_linear: 3.1623,
      gain_margin_infinite: false,
      phase_crossover_hz: 1,
      phase_margin_deg: 45,
      gain_crossover_hz: 0.1,
      delay_margin_s: 0.5,
      bandwidth_hz: 0.2,
      bandwidth_rad_s: 1.2566,
      bandwidth_reason: null,
      closed_loop_dc_gain: 1,
      closed_loop_dc_gain_db: 0,
      phase_margin_undefined_reason: null,
      phase_crossover_list: [{ freq_hz: 1, magnitude_db: -10, phase_deg: -180 }],
      gain_crossover_list: [{ freq_hz: 0.1, magnitude_db: 0, phase_deg: -135, phase_margin_deg: 45 }],
      definitions: { gain_margin_db: "20·log10(1/|G|)" },
    },
    step_response: {
      available: true,
      t: [0, 1, 2],
      y: [0, 0.8, 1.0],
      t_unit: "s",
      final_value: 1,
      max_value: 1,
      min_value: 0,
      points: 3,
    },
    pid: null,
    assumptions: ["a"],
    warnings: [],
    not_evaluated: [],
  };
  return JSON.stringify({ ...base, ...overrides });
}

test("合成最小合法 JSON：标记定位、缺省字段与 describe* 输出", () => {
  const p = parseText(minimalBode());
  assert.equal(isBodeStep(p), true);
  const b = p as BodeStepContent;
  assert.equal(b.markers.gainMargin?.freqHz, 1);
  assert.equal(b.markers.gainMargin?.magDb, -10);
  assert.equal(b.markers.gainMargin?.phaseDeg, -180);
  assert.equal(b.markers.phaseMargin?.freqHz, 0.1);
  assert.equal(b.markers.phaseMargin?.magDb, 0);
  assert.equal(b.markers.phaseMargin?.phaseDeg, -135);
  assert.equal(b.markers.bandwidthHz, 0.2);
  assert.equal(b.markers.extraPhaseCrossovers.length, 0);
  assert.equal(b.markers.extraGainCrossovers.length, 0);
  assert.equal(b.missingFields.length, 0);
  assert.equal(b.pid.present, false);
  assert.equal(describeGainMargin(b.margins).value, "10 dB");
  assert.equal(describeGainMargin(b.margins).tone, "bs-stat-good");
  assert.equal(describePhaseMargin(b.margins).value, "45 °");
  assert.equal(describeBandwidth(b.margins).value, "0.2 Hz");
  assert.equal(describeBandwidth(b.margins).hint.includes("1.2566"), true);
});

test("合成：margins/step_response/inputs 缺失时逐项登记 missingFields 并降级", () => {
  const p = parseText(
    JSON.stringify({
      schema: EXPECTED_SCHEMA,
      freq_hz: [1, 2, 3],
      magnitude_db: [0, -1, -2],
      phase_deg: [-90, -100, -110],
      margins: null,
      step_response: null,
      pid: null,
    }),
  );
  const b = p as BodeStepContent;
  assert.equal(b.kind, "bode-step");
  assert.equal(b.margins.present, false);
  assert.equal(b.step.present, false);
  assert.equal(b.step.available, false);
  assert.ok(b.step.reason?.includes("未提供 step_response"));
  assert.ok(b.missingFields.includes("margins"));
  assert.ok(b.missingFields.includes("step_response"));
  assert.ok(b.missingFields.includes("inputs"));
  assert.ok(b.missingFields.includes("units"));
  assert.ok(b.missingFields.includes("metadata"));
  assert.ok(b.missingFields.includes("assumptions"));
  assert.ok(b.missingFields.includes("warnings"));
  assert.ok(b.missingFields.includes("not_evaluated"));
  assert.ok(b.missingFields.includes("disclaimer"));
  assert.equal(b.disclaimerFromSource, null);
  assert.equal(describeGainMargin(b.margins).value, "不适用 / 未提供");
  assert.equal(describePhaseMargin(b.margins).value, "不适用 / 未提供");
  assert.equal(describeBandwidth(b.margins).value, "未确定");
  assert.equal(b.paramsMissing, true);
});

test("合成：数组长度不等按共同前缀、null/非法元素与非正频率处理", () => {
  const p = parseText(
    minimalBode({
      freq_hz: [0.1, 0, 1, "x", 100],
      magnitude_db: [10, "bad", null],
      phase_deg: [-90, -100, 0, null, -170],
    }),
  );
  const b = p as BodeStepContent;
  assert.equal(b.kind, "bode-step");
  assert.equal(b.series.length, 2);
  assert.deepEqual(b.series, [
    { f: 0.1, mag: 10, phase: -90 },
    { f: 1, mag: null, phase: 0 },
  ]);
  assert.ok(b.dataWarnings.some((w) => w.includes("数组长度不一致")));
  assert.ok(b.dataWarnings.some((w) => w.includes("freq_hz 中有 2 个元素")));
  assert.ok(b.dataWarnings.some((w) => w.includes("magnitude_db 中有 1 个元素")));
});

test("合成：全部频率非法归为 incomplete；单点频率可降级并告警", () => {
  const bad = parseText(minimalBode({ freq_hz: [0, -1], magnitude_db: [1, 2], phase_deg: [3, 4] }));
  assert.equal(bad.kind, "incomplete");
  if (bad.kind === "incomplete") assert.ok(bad.problems.some((x) => x.includes("没有可用的正频率")));

  const single = parseText(minimalBode({ freq_hz: [1], magnitude_db: [0], phase_deg: [-90] }));
  const b = single as BodeStepContent;
  assert.equal(b.kind, "bode-step");
  assert.equal(b.series.length, 1);
  assert.ok(b.dataWarnings.some((w) => w.includes("只有 1 个")));
  assert.deepEqual(b.freqDomain, { min: 0.5, max: 2 });
});

test("合成：非升序频率、全 null 曲线、gain_margin_infinite 与数值冲突告警", () => {
  const p = parseText(
    minimalBode({
      freq_hz: [10, 1, 0.1],
      magnitude_db: [null, null, null],
      phase_deg: [null, null, null],
      margins: {
        gain_margin_db: 5,
        gain_margin_infinite: true,
        phase_crossover_hz: 1,
        phase_margin_deg: null,
        gain_crossover_hz: null,
      },
    }),
  );
  const b = p as BodeStepContent;
  assert.equal(b.kind, "bode-step");
  assert.ok(b.dataWarnings.some((w) => w.includes("不是严格升序")));
  assert.ok(b.dataWarnings.some((w) => w.includes("magnitude_db 全部为 null")));
  assert.ok(b.dataWarnings.some((w) => w.includes("phase_deg 全部为 null")));
  assert.ok(b.dataWarnings.some((w) => w.includes("gain_margin_infinite=true 但 gain_margin_db 有数值")));
  assert.equal(b.markers.gainMargin, null);
  assert.equal(describeGainMargin(b.margins).value, "∞（无相位穿越）");
});

test("合成：增益/相位穿越点位于频率范围外时不画点并给出说明；缺 phase_crossover_hz 时说明", () => {
  const out = parseText(
    minimalBode({
      margins: {
        gain_margin_db: 8,
        gain_margin_infinite: false,
        phase_crossover_hz: 99,
        phase_margin_deg: 30,
        gain_crossover_hz: 0.00001,
        bandwidth_hz: 999,
        phase_crossover_list: [{ freq_hz: 500, magnitude_db: -8, phase_deg: -180 }],
        gain_crossover_list: [{ freq_hz: 0.00002, magnitude_db: 0, phase_deg: -150 }],
      },
    }),
  );
  const b = out as BodeStepContent;
  assert.equal(b.markers.gainMargin, null);
  assert.equal(b.markers.phaseMargin, null);
  assert.equal(b.markers.bandwidthHz, null);
  assert.ok(b.markers.notes.some((n) => n.includes("主相位穿越频率")));
  assert.ok(b.markers.notes.some((n) => n.includes("主增益穿越频率")));
  assert.ok(b.markers.notes.some((n) => n.includes("−3 dB 带宽")));
  assert.ok(b.markers.notes.some((n) => n.includes("额外穿越点位于绘图频率范围外")));

  const noPc = parseText(
    minimalBode({
      margins: {
        gain_margin_db: 8,
        gain_margin_infinite: false,
        phase_crossover_hz: null,
        phase_margin_deg: null,
        gain_crossover_hz: null,
      },
    }),
  );
  const b2 = noPc as BodeStepContent;
  assert.equal(b2.markers.gainMargin, null);
  assert.ok(b2.markers.notes.some((n) => n.includes("缺少 phase_crossover_hz")));
});

test("合成：阶跃响应 available=false / 缺数组 / 全非法点 / 可选显式字段", () => {
  const unavailable = parseText(
    minimalBode({
      step_response: { available: false, reason: "闭环不稳定，未仿真", t: [], y: [], final_value: 1 },
    }),
  );
  const s1 = (unavailable as BodeStepContent).step;
  assert.equal(s1.available, false);
  assert.equal(s1.reason, "闭环不稳定，未仿真");
  assert.equal(s1.points.length, 0);

  const noArrays = parseText(
    minimalBode({
      step_response: { available: true, t: "nope", y: null },
    }),
  );
  const s2 = (noArrays as BodeStepContent).step;
  assert.equal(s2.available, false);
  assert.ok(s2.reason?.includes("缺少 t 或 y 数组"));
  assert.ok((noArrays as BodeStepContent).missingFields.includes("step_response.t"));

  const allBad = parseText(
    minimalBode({
      step_response: { available: true, t: [0, 1, "x"], y: [0, null, 1] },
    }),
  );
  const s3 = (allBad as BodeStepContent).step;
  assert.equal(s3.available, false);
  assert.ok(s3.reason?.includes("有效采样点不足 2 个"));
  assert.ok((allBad as BodeStepContent).dataWarnings.some((w) => w.includes("跳过")));

  const explicit = parseText(
    minimalBode({
      step_response: {
        available: true,
        t: [0, 1, 2, 3],
        y: [0, 1.2, 0.9, 1.01],
        final_value: 1,
        max_value: 1.2,
        min_value: 0,
        overshoot_pct: 20,
        settling_time_s: 2.5,
        peak_time_s: 1,
        rise_time_s: 0.4,
      },
    }),
  );
  const s4 = (explicit as BodeStepContent).step;
  assert.equal(s4.available, true);
  assert.equal(s4.overshootPct, 20);
  assert.equal(s4.settlingTimeS, 2.5);
  assert.equal(s4.peakTimeS, 1);
  assert.equal(s4.riseTimeS, 0.4);
  assert.deepEqual(s4.peakPoint, { t: 1, y: 1.2 });
});

test("合成：PID 结构缺方法块 / 误形状时的降级行与说明", () => {
  const weird = parseText(minimalBode({ pid: "not-an-object" }));
  const p1 = (weird as BodeStepContent).pid;
  assert.equal(p1.present, true);
  assert.equal(p1.rows.length, 0);
  assert.ok(p1.notes[0].includes("不是对象"));
  assert.ok((weird as BodeStepContent).missingFields.includes("pid（形状不符）"));

  const partial = parseText(
    minimalBode({
      pid: { type: "pi", methods_requested: ["zn", "imc"], zn: { closed_loop: { available: false, reason: "无穿越" } } },
    }),
  );
  const p2 = (partial as BodeStepContent).pid;
  assert.deepEqual(
    p2.rows.map((r) => [r.key, r.available]),
    [
      ["zn.closed_loop", false],
      ["zn.reaction_curve", null],
      ["imc", null],
    ],
  );
  assert.equal(p2.rows[1].reason, "输出中缺少 zn.reaction_curve 方法块。");
});

test("合成：系统字段缺失/形状不符与 metadata.scan 缺省", () => {
  const p = parseText(
    minimalBode({
      metadata: { generated_at: "2026-12-18T00:00:00Z", scan: { grid_points: 100, truncated_phase_crossovers: false } },
      system: {
        model: "weird-model",
        poles: [{ re: 1, im: 2 }, "bad"],
        zeros: [{ re: 0, im: 0 }],
        open_loop_has_rhp_poles: false,
        near_pole_zero_cancellations: [{}, {}],
        roots_converged: true,
      },
    }),
  );
  const b = p as BodeStepContent;
  assert.equal(b.meta.scanPoints, 100);
  assert.equal(b.meta.scanTruncated, false);
  assert.equal(b.system.modelLabel, "weird-model");
  assert.deepEqual(b.system.poles, ["1 + 2j"]);
  assert.deepEqual(b.system.zeros, ["0"]);
  assert.equal(b.system.nearCancellations, 2);
  assert.equal(b.system.openLoopHasRhpPoles, false);

  const noSystem = parseText(minimalBode({ system: null }));
  assert.equal((noSystem as BodeStepContent).system.present, false);
  assert.ok((noSystem as BodeStepContent).missingFields.includes("system"));
});

test("解析元信息：truncated=true 时写入 dataWarnings", () => {
  const p = parseContent(minimalBode(), { fileName: "trunc.json", truncated: true });
  assert.ok((p as BodeStepContent).dataWarnings.some((w) => w.includes("读取被截断")));
});

test("边界样例转义载荷按原文保存（转义由渲染层负责）", async () => {
  const p = await loadBode("edge-mismatch");
  assert.ok(p.warnings.some((w) => w.includes("<script>alert('warning')</script>")));
  assert.ok(p.assumptions.some((a) => a.includes("<img src=x")));
  assert.ok(p.disclaimerFromSource?.includes("<b>不应作为 HTML 解析</b>"));
});
