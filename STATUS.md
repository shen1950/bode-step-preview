# STATUS — bode-step-preview

## 目标

开发并发布玻尔 `file-preview` Widget「伯德图与阶跃响应预览」（`bode-step-preview`）：打开 `test-control-calc` 技能 `control-frequency` 产出的控制频域 JSON（`schema: test-control-calc/control-frequency/v1`）时，渲染中文伯德图（幅值 dB + 连续相位 °、对数频率轴）、增益/相位裕度与穿越频率标记、−3 dB 带宽标记、闭环阶跃响应 SVG、裕度/带宽/延迟裕度/稳定性指标卡、PID 初值表（ZN/IMC 可用项与不可用原因）、系统与输入参数摘要、假设/警告/未评估项/免责声明；对 margins null/∞、阶跃长度不一致、缺字段、畸形、非本 schema（含 acquisition-plan、普通 JSON）与空文件友好降级；全文本转义、不联网。

## 当前状态（2026-12-18）

- 本地工程完成：`src/core/*` 纯逻辑（escape/format/chart/file-reader/model/render）与 `src/widget.ts` 胶水分离；10 个样例（2 个真实主样例复制 + 2 个真实生成的不稳定系统 + 1 个手写边界样例 + 5 个降级样例）；`preview/fixtures.json` 与 `manifest.json` 的 `samples` 由 `npm run samples:sync` 生成。
- 本地验证全部通过：
  - `npm test`：60/60 通过（`output/tests.log`）
  - `tsc --noEmit`：通过
  - `npm run build`：`dist/widget.js` 138,911 B
  - `bohr-widget check . --json`：`ok=true`，6 项全过，10 个 sample fixtures 全覆盖（`output/check.json`）
  - `bohr-widget doctor . --json`：`ok=true, ready=true, hostCompatibility=unknown`（`output/doctor.json`）
  - `bohr-widget pack`：`ok=true`，ZIP 154,501 B，12 个资源，sha256 `b244fd3d303b376f8152db39d8cafcaaf6a3a464fbfbde59f5f6e39c2a669ee4`（`output/pack.json`）
  - 离线渲染快照：10 个 HTML + `summary.json`（`output/render-snapshots/`）；另做 NaN/原始标签/SVG 越界坐标自检全部 OK
- 平台发布（`bohr` CLI 3.2.0，个人账号 AccessKey 已登录，未启动任何浏览器）：
  - 查重：`bohr widgets list --query bode` 0 条（`output/widgets-list-before.json`）。
  - `+publish --visibility private --dry-run`：4 步计划，digest 一致（`output/publish-dryrun.json`）。
  - private 真实发布：**成功**。`widgetId = KVVfLV1ftb8_kZsS`，`mode = created`，`versionId = d33e876c546009047ef1d4bf1c38e95c`（v1，`status = active`，`visibility = private`），4 步完成（upload/commit/release-checks/publish）；`releaseChecks.publishable = true`，package/manifest/bundle/package_limits/entry passed（12 个资源，解压后约 0.1MB），security 为 SDK 自带 `network-api` warning（`output/publish-private.json`、`output/release-checks.json`）。
  - 送审：`bohr widgets versions submit-review d33e876c546009047ef1d4bf1c38e95c` **成功**，返回 `data.version.status = pending_review`、`visibility = public`（`output/submit-review.json`）。送审后复核：versions list 显示 v1 `pending_review` / `public`；`widgets get` 的 widget 级 `visibility` 仍为 `private`、`package.status = preview`（`output/versions-list-after-review.json`、`output/widget-get-after-review.json`）。
- 回执与离线渲染快照在 `output/`（索引见 `output/VERIFICATION.md`）。

## 发布标识

| 项 | 值 |
|---|---|
| widgetId | `KVVfLV1ftb8_kZsS` |
| versionId（v1） | `d33e876c546009047ef1d4bf1c38e95c` |
| visibility（当前） | 版本 `pending_review` / `public`；Widget 级仍 `private` |
| vault digest / ZIP sha256 | `sha256:b244fd3d303b376f8152db39d8cafcaaf6a3a464fbfbde59f5f6e39c2a669ee4` |
| rollback | `bohr widgets versions unpublish d33e876c546009047ef1d4bf1c38e95c`（未执行，仅备查） |

## 下一步（待用户）

1. 在玻尔客户端/网页实际打开 10 个 sample 目检渲染（重点：长相位轴 FOPDT/大延时曲线的可读性、穿越点密集时的标签重叠、窄面板下 SVG 滚动）；本机严禁启动浏览器/`bohr-widget dev`，未做真实 UI 目检。
2. 等待平台公开审核结果：`pending_review` 期间未调用 `set-visibility public`（需要审核通过的版本才允许）。通过后如需公开执行 `bohr widgets set-visibility KVVfLV1ftb8_kZsS public`；若想撤回送审/恢复私有活跃版本用 `bohr widgets versions ...` 处理（本次未擅自动作）。
3. 如需绑定 Agent：`bohr agents dev widget-bindings available --agent <agent-id>` 后按手册 set。
4. 若后续要更新版本：改代码 → `npm test` → `npm run build` → `npm run snapshots` → `bohr-widget pack` → `bohr widgets +publish --file ... --widget KVVfLV1ftb8_kZsS --visibility private`。

## 已知坑

- `file-preview` 只能按扩展名匹配；`extensions:["json"]` 会接管工作区全部 `.json` 预览，非控制频域 JSON 依赖本 Widget 的降级页。
- `context.files.read` 统一用 base64 分块 + 字节拼接 + TextDecoder；首块 `resource-limit` 自动减半；旧 Host 无游标字段时按单次完整响应兼容；可重试失败自动重试 1 次。
- 裕度点定位：优先取穿越列表里与标量频率匹配的条目；回退插值只允许相邻采样点都有限，**不跨 null 间隙插值**；绘图频率范围外的穿越/带宽点不画并写入图下说明，不夹到边界画假点。
- 相位图纵轴范围按数据自适应（含 −180° 参考线条件纳入）：大延时系统相位到数千度时曲线被纵向压扁，属真实数据；未做分图或缩放交互。
- 阶跃超调量/调节时间只在 JSON 显式给出时才显示，不从 `final_value`/`max_value` 自行推算；采样峰值点是 JSON 采样数组的最大值点，文案已区分「采样峰值」。
- 无浏览器环境下 SVG 布局只验证了坐标范围与标记数量/位置公式（`buildLogTicks`/`logX`/`linearY`/`buildSeriesPath`/`valueAtFreq` 单测），视觉重叠需真实客户端确认。
- `security` 扫描 warning `network-api` 来自 SDK 运行时，不阻断发布，本 Widget 不调用 `context.network`（`src/` grep 无 fetch/XMLHttpRequest/WebSocket）。
- `wsweep` 会把根目录必需的 `manifest.json`、`widget-toolchain.json`、`tsdown.config.ts`、`.widget-build-receipt.json` 当散落文件；已在 `.wsproject` 登记 `keep_in_root`，不要移除。
- 送审后版本状态由 `active/private` 变为 `pending_review/public`，widget 级 visibility 仍是 `private`；public 切换必须等审核通过。
