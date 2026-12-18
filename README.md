# bode-step-preview — 伯德图与阶跃响应预览

玻尔（Bohrium / 科学空间）的 `file-preview` 类型 Widget：在玻尔里点开 `test-control-calc` 技能 `control-frequency` 命令产出的控制频域 JSON（`schema = "test-control-calc/control-frequency/v1"`）时，直接渲染中文的伯德图、阶跃响应与 PID 初值表。

- Widget 名称：`bode-step-preview`，显示名「伯德图与阶跃响应预览」，版本 `0.1.0`
- 已发布 widgetId：`KVVfLV1ftb8_kZsS`（v1 `d33e876c546009047ef1d4bf1c38e95c`，先 private 发布，后送审 `pending_review`，见 [STATUS.md](./STATUS.md)）
- SDK：`@dp-bohrium/widget-sdk@0.11.1`，工具链锁 `widget-toolchain.json`（CLI 0.7.2）

## 界面功能

打开符合契约的 JSON 时：

1. **标题与元信息**：`schema`、`generated_at`（UTC）、工具/版本、命令、模型、频率网格点数与范围、内部穿越扫描点数（截断时标注）、文件大小。
2. **伯德图（SVG）**：上下双面板共用对数频率横轴（Hz）——上为开环幅值 `magnitude_db`（dB），下为连续展开相位 `phase_deg`（°）；对数轴按 1-2-5 / 十进位自动取刻度；`null` 采样点断开不连线；带 0 dB 与 −180° 参考虚线；`magnitude_db`/`phase_deg` 全空时显示「无有效数据」占位。
3. **裕度与穿越标记**：
   - **增益裕度 GM**：画在相位穿越频率处（幅值图给 GM 点，相位图 −180° 给同频率点）；`gain_margin_infinite=true`（无相位穿越）时显示「∞（无相位穿越）」，**不画假点**。
   - **相位裕度 PM**：画在增益穿越频率处（幅值图 0 dB 点 + 相位图对应相位点）。
   - **−3 dB 带宽**：在 `bandwidth_hz` 处画贯穿两面板的虚线竖线。
   - 穿越列表里的额外穿越点（如大延时系统最多 20 个相位穿越）画成小空心圆，`<title>` 悬停可看数值；位于绘图频率范围外的点不画并在图下说明。
4. **闭环单位阶跃响应（SVG）**：线性时间轴与输出轴；仅当 `step_response.available=true` 且有效采样点 ≥ 2 时绘制；`t`/`y` 长度不一致按共同前缀绘制并提示；标出采样峰值点与 `final_value` 参考线；展示 `final_value` / `max_value` / `min_value` / `t_end_s` / 采样点数 / 近似标记（RK4 或 ZOH）；JSON 里若显式有 `overshoot_pct`、`settling_time_s`、`peak_time_s`、`rise_time_s` 才显示，**不推算、不编造**超调量与调节时间。
5. **指标卡片**：增益裕度 dB、相位裕度 °、增益穿越频率、相位穿越频率、延迟裕度 s、闭环 −3 dB 带宽、闭环稳定性；null/∞/不适用按 JSON 字段与原因文本如实显示（如 `bandwidth_reason`、`phase_margin_undefined_reason`）。
6. **PID 初值表**：按 `pid.zn.closed_loop`、`pid.zn.reaction_curve`、`pid.imc` 列行；可用项展示 `Kp/Ki/Kd/Ti/Td` 与方法参数（Ku/Tu、K/τ/θ、λ 等）；不可用项显示 `reason` 原文；`pid=null` 说明可用 `--pid-methods zn,imc` 生成；公式与适用条件、notes、单位字典折叠展示。
7. **系统模型与输入参数摘要**：`system`（模型标签、传递函数、延时、阶数、极点/零点、直流增益、RHP 极点/零点、闭环稳定性与说明、`model_parameters` 等）；`inputs` 按契约标签展示（null 显示「未提供」），未知键追加展示；`units` 单位字典 chips。
8. **假设 / 警告 / 未评估项 / 数据一致性 / 缺失字段 / 声明**：
   - 顶部固定声明「经典频域公式与数值仿真估算，仅作教学、方案初筛与整定初值参考」+ JSON 顶层 `disclaimer` 原文（缺失时说明已用固定声明兜底）。
   - `warnings` 警告卡；`assumptions`、`not_evaluated` 各一张卡。
   - 派生提示卡：`closed_loop_stable=false`、PM<0、GM<0 dB 时给出稳定性/裕度提示。
   - 数据一致性提示（读取截断、数组长度不一致、非正/非法频率、非数字元素、全 null 曲线、非升序频率、`gain_margin_infinite` 与数值冲突等）与缺失字段清单单独列出，不静默吞掉。

## 降级行为（不白屏、不误报）

| 输入情形 | `data-kind` | 页面 |
|---|---|---|
| JSON 解析失败 / 截断 | `invalid-json` | 「JSON 解析失败」+ 错误信息 + 转义后的原文节选 |
| 空文件 / 纯空白 | `empty` | 「文件为空」+ 重新生成命令提示 |
| 顶层不是对象（数组/字符串/数字/布尔/null） | `non-bode` | 「该文件不是 JSON 对象」+ 实际类型 |
| 对象缺少 `schema` | `non-bode` | 「该 JSON 不是控制频域结果」+ 顶层字段 chips + 节选 |
| `schema` 不是 `test-control-calc/control-frequency/v1` | `non-bode` | 列出检测到的 schema；同为 `test-control-calc/*`（如 `acquisition-plan`）时提示这是该工具另一种输出 |
| `schema` 匹配但 `freq_hz`/`magnitude_db`/`phase_deg` 缺失或类型不符 | `incomplete` | 「控制频域 JSON 结构不完整」+ 问题清单 + 核心字段要求 |
| 核心数组可用但长度不一致 / 非正频率 / 非法元素 | `bode-step` | 按共同前缀绘制并顶部/图下给出数据一致性提示 |
| `margins` 为 null/缺字段或各裕度为 null/∞ | `bode-step` | 卡片显示「不适用 / 未提供」「∞（无相位穿越）」「未确定」，不画错误标记 |
| `step_response` 缺失/`available=false`/长度不一致/有效点不足 | `bode-step`（或 `incomplete`） | 阶跃卡显示原因或按共同前缀绘制并提示 |
| `pid=null` / 方法不可用 / 结构异常 | `bode-step` | PID 卡显示说明或不可用原因 |
| 读取失败 | `read-error` | 中文原因映射 + 错误信息；可重试错误提供「重试读取」按钮 |
| 非 `file-preview` 请求或缺文件引用 | `unsupported` | 说明无法预览 |

安全：所有来自 JSON 与文件名的文本经 `escapeHtml` 转义后输出（含 SVG 标签、`<title>`、aria-label）；主题色经 `safeColor` 白名单校验；Widget 不调用 `context.network`、不做任何网络请求。

## 输入数据契约

只读参考：`../test-control-calc/references/json_contract.md` §A、`../test-control-calc/scripts/test_control_calc.py` 的 `control-frequency` 输出、`../test-control-calc/output/example_control_frequency*.json`。

实际消费字段：

- 核心：`schema`、`tool`、`version`、`command`、`model`、`disclaimer`、`metadata.generated_at`、`metadata.scan.{grid_points,grid_max_omega_rad_s,truncated_*}`、`inputs`、`units`、`system`、`freq_hz[]`、`magnitude_db[]`（number|null）、`phase_deg[]`（number|null，已连续展开，无需 unwrap）、`assumptions[]`、`warnings[]`、`not_evaluated[]`。
- 裕度：`margins.{gain_margin_db,gain_margin_linear,gain_margin_infinite,phase_crossover_hz,phase_margin_deg,gain_crossover_hz,delay_margin_s,bandwidth_hz,bandwidth_rad_s,bandwidth_reason,closed_loop_dc_gain,closed_loop_dc_gain_db,phase_margin_undefined_reason,phase_crossover_list[],gain_crossover_list[],definitions}`。
- 阶跃：`step_response.{available,reason,t[],y[],t_unit,y_unit,model,method,t_end_s,final_value,max_value,min_value,approx...（approximate）,points}`；可选显式 `overshoot_pct`、`settling_time_s`、`peak_time_s`、`rise_time_s`。
- PID：`pid.{type,form,methods_requested,units,notes,zn.closed_loop,zn.reaction_curve,imc}`，各方法 `{available,reason,controller_gain:{Kp,Ki,Kd,Ti_s,Td_s},parameters,formulas,conditions}`。

样例（`samples/data/`，10 个）：

| id | 数据来源 | 用途 |
|---|---|---|
| `default` | 逐字节复制 `test-control-calc/output/example_control_frequency.json`（二阶积分对象） | 真实主样例：无相位穿越 GM=∞、PM/带宽/阶跃正常、PID 三项不可用 |
| `fopdt-pid` | 逐字节复制 `example_control_frequency_fopdt_pid.json`（FOPDT 延时） | 真实样例：GM/PM/带宽标记、20 个相位穿越取最保守、ZN/IMC 全可用 |
| `unstable` | 用 `test_control_calc.py control-frequency --model fopdt --gain 2 --tau 5 --delay 10 --pid-methods zn,imc` 真实生成 | 大延时不稳定系统：GM −2.38 dB、PM −78.5°、阶跃发散 |
| `unstable-rhp` | 真实生成：`--num 1 --den 1,-1 --pid-methods zn,imc` | 右半平面极点：`closed_loop_stable=false`、无穿越、PM 不适用原因 |
| `edge-mismatch` | 手写边界样例 | 阶跃 `t`/`y` 长度不一致（5 vs 3）、null 相位/裕度、`<script>`/`<img>` 转义载荷 |
| `missing-fields` | 手写：schema 匹配但缺 `freq_hz` 等 | 缺字段降级页（incomplete） |
| `malformed` | 手写：截断 JSON，内含 `<script>` 载荷 | 畸形 JSON 降级 + 转义 |
| `other-json` | 逐字节复制 `test-control-calc/output/example_acquisition_plan.json` | 非本 schema（acquisition-plan）降级 |
| `plain-json` | 手写：普通配置 JSON，内含 `<img>` 载荷 | 缺 schema 普通 JSON 降级 + 转义 |
| `empty` | 0 字节 | 空文件降级 |

`npm run samples:sync` 由 `samples/data/*.json` 生成 `samples/<id>.json`（RenderRequest）、`preview/fixtures.json` 夹具并回写 `manifest.json` 的 `samples`。

## 工程结构

```
bode-step-preview/
├── manifest.json                  Widget 声明（displayName/版本/extensions/capabilities/samples）
├── package.json / package-lock.json
├── tsconfig.json / tsdown.config.ts / widget-toolchain.json
├── src/
│   ├── widget.ts                  胶水：主题、文件分块读取、重试、重试按钮事件委托
│   ├── widget-host.ts             入口：runWidgetHost
│   └── core/
│       ├── escape.ts              HTML 转义
│       ├── format.ts              数值/频率/单位/字节格式化
│       ├── chart.ts               对数轴刻度与映射、nice 线性刻度、折线路径、裕度插值（纯函数）
│       ├── file-reader.ts         context.files.read 分块（base64）+ revision 防拼接 + 截断 + 有限重试
│       ├── model.ts               契约解析、降级分类、裕度标记定位、一致性校验（纯函数）
│       └── render.ts              伯德图/阶跃 SVG、卡片/表格/降级/错误/加载页与 CSS（纯函数）
├── samples/                       样例 RenderRequest（data/ 为样例原文）
├── preview/fixtures.json          check 用的样例文件内容夹具（不随上传 ZIP 打包）
├── scripts/                       rename-iife / sync-samples / render-snapshots
├── tests/                         4 个 node --test 测试文件，共 60 项
└── output/                        发布回执、测试日志、离线渲染快照（索引见 output/VERIFICATION.md）
```

## 命令

```bash
npm test               # 60 项单元测试（escape/format/chart、file-reader、model、render）
npm run build          # tsc --noEmit && tsdown（IIFE，minify）&& 改名 dist/widget.js
npm run check          # bohr-widget check .
npx bohr-widget doctor . --json
npm run snapshots      # 生成 output/render-snapshots/*.html 与 summary.json（不启动浏览器）
npx bohr-widget pack . --out output/bode-step-preview-0.1.0.zip --json
npm run samples:sync   # 改样例数据后重新生成 RenderRequest/fixtures/manifest.samples
```

## 验证结果（2026-12-18）

- `npm test`：60 通过 / 0 失败（日志 `output/tests.log`）。
- `npm run build`：通过，`dist/widget.js` 138,911 B（< 1 MiB 单资源上限）。
- `bohr-widget check . --json`：`ok=true`，6 项全过，10 个 sample 的 fixtures 全覆盖（`output/check.json`）。
- `bohr-widget doctor . --json`：`ok=true, ready=true, hostCompatibility=unknown`（`output/doctor.json`）。
- `bohr-widget pack`：`ok=true`，ZIP 154,501 B，sha256 `b244fd3d303b376f8152db39d8cafcaaf6a3a464fbfbde59f5f6e39c2a669ee4`，12 个资源（`dist/widget.js` + `manifest.json` + 10 个 `samples/*.json`）；唯一 warning 是 `preview/fixtures.json` 不随上传包（预期，`output/pack.json`）。
- 离线渲染快照：10 个样例（`output/render-snapshots/`，`summary.json` 记录曲线/标记数量/裕度数值/PID 行状态；另做过 NaN、原始标签、SVG 越界坐标自检，全部 OK）。

## 读取与重试

沿用 `context.files.read` 分块读取：每块 64 KiB、以 base64 请求并按字节拼接（避免 utf8 分块切断多字节字符）、首块返回的 `revision` 作为后续块 `expectedRevision`、首块遇 `resource-limit` 自动减半块长、文件超过 4 MiB 只嗅探首块并标记截断。`exception` 或 `retryable` 失败自动重试 1 次（间隔 150 ms）；`permission-denied`、`invalid-encoding` 不重试；最终失败显示原因并提供手动「重试读取」按钮。旧 Host 只返回 `{content, encoding}` 时按整份文件兼容。

## 限制与待用户事项

- 本机禁止启动浏览器/Playwright/CDP 与 `bohr-widget dev`，**没有做真实玻尔客户端 UI 目检**；图表几何、标记与 HTML 由 Node 单测与离线快照验证，实际面板宽度下的缩放/滚动手感与悬停 `<title>` 需在玻尔客户端打开样例确认。
- `contributes.widget.extensions = ["json"]` 会接管工作区全部 `.json` 预览，非控制频域 JSON 依赖本 Widget 的降级页。
- 大延时系统相位可低至数千度（如 −3600°），相位图纵轴按数据范围自适应，曲线在纵向被压扁属真实数据表现；未做相位展开/局部放大交互。
- 探索性悬停浮层（数值十字光标）、图片导出、多结果对比未做；额外穿越点仅用 SVG 原生 `<title>` 提示。
- 公开上架尚未完成：`versions submit-review` 已成功，版本 v1 处于 `pending_review` / `public`；需等平台审核通过后再 `bohr widgets set-visibility KVVfLV1ftb8_kZsS public`（本次未执行，待用户决定）。
- 服务端 `release-checks` 的 `security` warning 来自打包进 `dist/widget.js` 的 SDK 运行时（`network-api` 特征），本 Widget 自身不发起网络请求（源码已 grep 确认）。

## 已知坑

- `wsweep` 会把工程根必需的 `manifest.json`、`widget-toolchain.json`、`tsdown.config.ts`、`.widget-build-receipt.json` 当散落文件，已在 `.wsproject` 的 `keep_in_root` 登记，不要移除。
- 改样例数据后必须 `npm run samples:sync`，否则 `check` 的 fixtures 覆盖检查会失败；`manifest.json` 的 `samples` 也由该脚本回写。
- `preview/fixtures.json` 只供本地 `check` 使用，不进上传包；`pack` 的 warning 属预期。
- 测试直接跑 `.ts`（Node v24 原生类型剥离），只使用可擦除的 TS 语法（无 enum/namespace），类型导入需带 `type` 关键字。
- 裕度点定位优先用 `phase_crossover_list` / `gain_crossover_list` 中与标量频率匹配的条目；无条目时才在对数频率上对相邻有限采样点线性插值，**相邻点为 null 时不跨 null 插值**（避免在奇点间隙里造出假点）。

## 开源许可与仓库

- GitHub：https://github.com/shen1950/bode-step-preview
- 许可证：MIT（见 [LICENSE](./LICENSE)）
