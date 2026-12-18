import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseContent } from "../src/core/model.ts";
import type { ParsedContent } from "../src/core/model.ts";
import {
  describeReadFailure,
  renderBodeStepHtml,
  renderLoadingHtml,
  renderParsedHtml,
  renderReadErrorHtml,
  renderUnsupportedRequestHtml,
  safeColor,
} from "../src/core/render.ts";
import type { BodeStepContent } from "../src/core/model.ts";

async function renderSample(name: string, fileName = `${name}.json`): Promise<{ html: string; parsed: ParsedContent }> {
  const text = await readFile(new URL(`../samples/data/${name}.json`, import.meta.url), "utf8");
  const parsed = parseContent(text, { fileName, byteSize: Buffer.byteLength(text, "utf8") });
  return { html: renderParsedHtml(parsed), parsed };
}

function count(html: string, needle: string): number {
  return html.split(needle).length - 1;
}

test("真实样例 default 渲染：标题/元信息/双 SVG/裕度卡/PID 不可用表/参数/假设/免责声明", async () => {
  const { html } = await renderSample("default", "example_control_frequency.json");
  assert.ok(html.includes('data-kind="bode-step"'));
  assert.ok(html.includes("<h1>伯德图与阶跃响应预览</h1>"));
  assert.ok(html.includes("example_control_frequency.json"));
  assert.ok(html.includes("test-control-calc/control-frequency/v1"));
  assert.ok(html.includes("生成时间：2026-12-17T18:51:31Z（UTC）"));
  assert.ok(html.includes("工具：test-control-calc 1.0.0"));
  assert.ok(html.includes("命令：control-frequency"));
  assert.ok(html.includes("频率网格：200 点（0.0016 Hz – 15.9155 Hz）"));
  assert.ok(html.includes("多项式传递函数（poly）"));
  assert.ok(html.includes("GM = ∞（无相位穿越）"));
  assert.ok(html.includes("<strong>经典频域公式与数值仿真估算，仅作教学、方案初筛与整定初值参考</strong>"));
  assert.ok(html.includes("来源声明：本工具输出为基于经典教材简化公式的工程估算"));

  assert.equal(count(html, "<svg "), 2);
  assert.equal(count(html, 'class="bs-curve-mag"'), 1);
  assert.equal(count(html, 'class="bs-curve-phase"'), 1);
  assert.equal(count(html, 'class="bs-curve-step"'), 1);
  assert.ok(html.includes("幅值 |G| (dB)"));
  assert.ok(html.includes("相位 ∠G (°，连续展开)"));
  assert.ok(html.includes("频率 (Hz，对数刻度)"));
  assert.ok(html.includes(">0.01</text>"));
  assert.ok(html.includes(">0.1</text>"));
  assert.ok(html.includes(">10</text>"));
  assert.ok(html.includes(">0 dB</text>"));
  assert.ok(html.includes(">−180°</text>"));

  assert.equal(count(html, 'class="bs-mark-gm"'), 0, "无相位穿越不应绘制赝品 GM 标记");
  assert.equal(count(html, 'class="bs-mark-pm"'), 2, "相位裕度在幅值图与相位图各一个点");
  assert.equal(count(html, 'class="bs-mark-bw"'), 1);
  assert.ok(html.includes("PM 51.83 ° @ 0.1251 Hz"));
  assert.ok(html.includes("−3 dB 带宽 0.2024 Hz"));
  assert.ok(html.includes("gain_margin_infinite=true（开环相位不穿越 −180°），按 ∞ 处理，图中不绘制 GM 点。"));

  assert.ok(html.includes("∞（无相位穿越）"));
  assert.ok(html.includes("51.827 °"));
  assert.ok(html.includes("0.12512 Hz"));
  assert.ok(html.includes("无穿越（∞）"));
  assert.ok(html.includes("1.15061 s"));
  assert.ok(html.includes("0.20245 Hz"));
  assert.ok(html.includes("稳定"));

  assert.ok(html.includes("PID 初值表"));
  assert.equal(count(html, "不可用："), 3);
  assert.ok(html.includes("开环相位不穿越 −180°"));
  assert.ok(html.includes("ZN 开环反应曲线法需要一阶惯性加纯滞后"));
  assert.ok(html.includes("IMC-PID 初值需要 FOPDT 模型"));
  assert.ok(html.includes("控制器类型：PID"));
  assert.ok(html.includes("请求方法：zn、imc"));

  assert.ok(html.includes("系统模型"));
  assert.ok(html.includes("多项式传递函数（poly）"));
  assert.ok(html.includes("输入参数摘要"));
  assert.ok(html.includes("频率采样点数"));
  assert.ok(html.includes("单位字典："));
  assert.ok(html.includes("传递函数采用升幂系数约定"));
  assert.ok(html.includes("开环含 s=0 极点"));
  assert.ok(html.includes("未做闭环时域稳定性"));
  assert.ok(html.includes("采样峰值"));
  assert.ok(html.includes("末值 final_value"));
  assert.ok(html.includes("超调量、调节时间等字段，页面不推算、不编造"));
  assert.ok(html.includes("离线渲染，不发起网络请求"));
});

test("真实样例 fopdt-pid 渲染：GM/PM/带宽标记、额外穿越点、PID 数值表与公式", async () => {
  const { html } = await renderSample("fopdt-pid", "example_control_frequency_fopdt_pid.json");
  assert.equal(count(html, "<svg "), 2);
  assert.equal(count(html, '<circle class="bs-mark-gm"'), 2);
  assert.equal(count(html, '<circle class="bs-mark-pm"'), 2);
  assert.equal(count(html, 'class="bs-mark-bw"'), 1);
  assert.equal(count(html, '<circle class="bs-mark-extra"'), 38);
  assert.ok(html.includes("GM 12.57 dB @ 0.2688 Hz"));
  assert.ok(html.includes("PM 100.15 ° @ 0.05513 Hz"));
  assert.ok(html.includes("−3 dB 带宽 0.1786 Hz"));
  assert.ok(html.includes("12.57 dB"));
  assert.ok(html.includes("100.152 °"));
  assert.ok(html.includes("0.05513 Hz"));
  assert.ok(html.includes("0.26876 Hz"));
  assert.ok(html.includes("5.046 s"));
  assert.ok(html.includes("0.17864 Hz"));
  assert.ok(html.includes("一阶惯性加纯滞后（FOPDT）"));
  assert.ok(html.includes("未判定（含延时或不可判定）"));
  assert.ok(html.includes("穿越列表已截断"));
  assert.equal(count(html, "不可用："), 0);
  assert.ok(html.includes("2.55073"));
  assert.ok(html.includes(">3<"));
  assert.ok(html.includes("1.83333"));
  assert.ok(html.includes("IMC 时间常数 λ (s)=1"));
  assert.ok(html.includes("以上 PID 参数均为经验公式/模型近似给出的初值"));
  assert.ok(html.includes("PID 公式与适用条件（3 项方法）"));
  assert.ok(html.includes("仿真近似：是（含延时 RK4 数值积分）"));
  assert.ok(html.includes("峰值 max_value：0.676306"));
});

test("真实样例 unstable 渲染：负裕度告警卡与警示配色", async () => {
  const { html } = await renderSample("unstable", "control_frequency_unstable_delay.json");
  assert.ok(html.includes("稳定性与裕度提示（2）"));
  assert.ok(html.includes("相位裕度为负（PM &lt; 0）"));
  assert.ok(html.includes("增益裕度为负（GM &lt; 0 dB）"));
  assert.ok(html.includes("-2.385 dB"));
  assert.ok(html.includes("-78.478 °"));
  assert.ok(html.includes("0 s"));
  assert.ok(html.includes("bs-stat-warn"));
  assert.equal(count(html, '<circle class="bs-mark-gm"'), 2);
  assert.equal(count(html, '<circle class="bs-mark-pm"'), 2);
  assert.ok(html.includes("采样峰值 4.056 @ t=73.6 s"));
});

test("真实样例 unstable-rhp 渲染：闭环不稳定、无穿越原因与不画标记", async () => {
  const { html } = await renderSample("unstable-rhp", "control_frequency_unstable_rhp.json");
  assert.ok(html.includes("闭环特征根判定为单位负反馈闭环不稳定"));
  assert.ok(html.includes("不稳定"));
  assert.ok(html.includes("不适用 / 未提供"));
  assert.ok(html.includes("单位增益不穿越"));
  assert.equal(count(html, 'class="bs-mark-gm"'), 0);
  assert.equal(count(html, 'class="bs-mark-pm"'), 0);
  assert.ok(html.includes("增益裕度：gain_margin_infinite=true"));
  assert.ok(html.includes("PID 初值表"));
  assert.ok(html.includes("开环含右半平面极点"));
});

test("边界样例 edge-mismatch 渲染：长度不一致提示、null 裕度不画假点、XSS 全转义", async () => {
  const { html } = await renderSample("edge-mismatch", "control_frequency_edge.json");
  assert.equal(count(html, "<svg "), 2);
  assert.ok(html.includes("长度不一致"));
  assert.ok(html.includes("t（5 点）与 y（3 点）长度不一致"));
  assert.equal(count(html, '<circle class="bs-mark-gm"'), 0);
  assert.equal(count(html, '<circle class="bs-mark-pm"'), 1, "只有幅值图 0 dB 点，相位为 null 不画相位点");
  assert.equal(count(html, 'class="bs-mark-bw"'), 0);
  assert.ok(html.includes("不适用 / 未提供"));
  assert.ok(html.includes("未确定"));
  assert.ok(html.includes("本次 JSON 未输出 PID 初值"));

  assert.equal(html.includes("<script>alert('xss')</script>"), false);
  assert.equal(html.includes("<script>alert('bw')</script>"), false);
  assert.equal(html.includes("<script>alert('warning')</script>"), false);
  assert.equal(html.includes("<script>alert('input')</script>"), false);
  assert.equal(html.includes("<script>alert('assumption')</script>"), false);
  assert.equal(html.includes("<img src=x onerror=alert('assumption')>"), false);
  assert.equal(html.includes("<b>不应作为 HTML 解析</b>"), false);
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("<img"), false);
  assert.ok(html.includes("&lt;script&gt;alert(&#39;bw&#39;)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(&#39;assumption&#39;)&gt;"));
  assert.ok(html.includes("&lt;b&gt;不应作为 HTML 解析&lt;/b&gt;"));
  assert.ok(html.includes("note_custom"));
});

test("降级页：缺字段 → incomplete 列出问题与核心字段要求", async () => {
  const { html } = await renderSample("missing-fields", "control_frequency_missing.json");
  assert.ok(html.includes('data-kind="incomplete"'));
  assert.ok(html.includes("控制频域 JSON 结构不完整"));
  assert.ok(html.includes("缺少字段 freq_hz"));
  assert.ok(html.includes("freq_hz"));
  assert.ok(html.includes("magnitude_db"));
  assert.ok(html.includes("phase_deg"));
  assert.ok(html.includes("文件中已有的顶层字段"));
});

test("降级页：畸形 JSON → invalid-json 展示错误与转义节选", async () => {
  const { html } = await renderSample("malformed", "malformed_control.json");
  assert.ok(html.includes('data-kind="invalid-json"'));
  assert.ok(html.includes("JSON 解析失败"));
  assert.ok(html.includes("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;"));
  assert.equal(html.includes("<script>alert"), false);
  assert.equal(html.includes("<img src=x"), false);
  assert.ok(html.includes("test-control-calc/control-frequency/v1"));
});

test("降级页：acquisition-plan 非本 schema → non-bode 指出同工具另一种输出", async () => {
  const { html } = await renderSample("other-json", "example_acquisition_plan.json");
  assert.ok(html.includes('data-kind="non-bode"'));
  assert.ok(html.includes("该 JSON 的 schema 不是控制频域结果"));
  assert.ok(html.includes("test-control-calc/acquisition-plan/v1"));
  assert.ok(html.includes("acquisition-plan 是采样与误差预算方案"));
  assert.ok(html.includes("顶层字段"));
  assert.ok(html.includes("sampling"));
  assert.ok(html.includes("bs-code"));
});

test("降级页：普通 JSON 与顶层数组 → non-bode 安全降级", async () => {
  const { html } = await renderSample("plain-json", "plain_config.json");
  assert.ok(html.includes('data-kind="non-bode"'));
  assert.ok(html.includes("该 JSON 不是控制频域结果"));
  assert.ok(html.includes("缺少 <code>schema</code> 字段"));
  assert.equal(html.includes("<img src=x"), false);
  assert.ok(html.includes("&lt;img src=x onerror=alert(&#39;plain-json&#39;)&gt;"));
  assert.equal(html.includes("<script>alert"), false);
  assert.ok(html.includes("sample_rate_hz"));

  const arrParsed = parseContent("[1,2]", { fileName: "arr.json" });
  const arrHtml = renderParsedHtml(arrParsed);
  assert.ok(arrHtml.includes('data-kind="non-bode"'));
  assert.ok(arrHtml.includes("该文件不是 JSON 对象"));
  assert.ok(arrHtml.includes("<code>array</code>"));
});

test("降级页：空文件 → empty 给出重新生成提示", async () => {
  const { html } = await renderSample("empty", "empty.json");
  assert.ok(html.includes('data-kind="empty"'));
  assert.ok(html.includes("文件为空"));
  assert.ok(html.includes("control-frequency"));
  assert.ok(html.includes("--out-json"));
});

test("加载页、读取失败页、不支持内容页与重试按钮", () => {
  const loading = renderLoadingHtml("a<b>.json");
  assert.ok(loading.includes('data-kind="loading"'));
  assert.ok(loading.includes("正在读取 a&lt;b&gt;.json"));

  const retry = renderReadErrorHtml({
    fileName: "x.json",
    reason: "timeout",
    message: "<script>alert('r')</script>",
    retryable: true,
    canRetry: true,
  });
  assert.ok(retry.includes('data-kind="read-error"'));
  assert.ok(retry.includes("读取文件超时"));
  assert.ok(retry.includes('data-bs-action="retry"'));
  assert.ok(retry.includes("重试读取"));
  assert.equal(retry.includes("<script>alert"), false);

  const noRetry = renderReadErrorHtml({ fileName: "x.json", reason: "permission-denied" });
  assert.ok(noRetry.includes("权限"));
  assert.equal(noRetry.includes("data-bs-action"), false);

  const unsupported = renderUnsupportedRequestHtml("不是 file-preview <b>");
  assert.ok(unsupported.includes('data-kind="unsupported"'));
  assert.ok(unsupported.includes("不是 file-preview &lt;b&gt;"));

  assert.equal(describeReadFailure("invalid-reference").includes("文件引用"), true);
  assert.equal(describeReadFailure("unknown-thing").includes("无法读取"), true);
});

test("safeColor 白名单校验主题色，拒绝注入型值", () => {
  assert.equal(safeColor("#ffffff", "#000000"), "#ffffff");
  assert.equal(safeColor("#0b6bcb", "#000000"), "#0b6bcb");
  assert.equal(safeColor("rebeccapurple", "#000000"), "rebeccapurple");
  assert.equal(safeColor("rgb(12, 34, 56)", "#000000"), "rgb(12, 34, 56)");
  assert.equal(safeColor("rgba(12, 34, 56, 0.5)", "#000000"), "rgba(12, 34, 56, 0.5)");
  assert.equal(safeColor("hsl(210, 50%, 40%)", "#000000"), "hsl(210, 50%, 40%)");
  assert.equal(safeColor("red; background: url(http://evil)", "#000000"), "#000000");
  assert.equal(safeColor("url(javascript:alert(1))", "#000000"), "#000000");
  assert.equal(safeColor("#fff}", "#000000"), "#000000");
  assert.equal(safeColor("", "#000000"), "#000000");
  assert.equal(safeColor(null, "#000000"), "#000000");
  assert.equal(safeColor("a".repeat(80), "#000000"), "#000000");
});

test("渲染与解析解耦：renderBodeStepHtml 可直接接收模型对象并输出稳定结构", async () => {
  const { parsed } = await renderSample("default", "example_control_frequency.json");
  const html = renderBodeStepHtml(parsed as BodeStepContent);
  assert.equal(html, renderParsedHtml(parsed));
  assert.ok(html.startsWith('<div class="bs" data-kind="bode-step">'));
});
