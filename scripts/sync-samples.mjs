import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const sampleDefs = [
  {
    id: "default",
    title: "二阶积分对象（真实样例：无相位穿越，GM=∞，PID 不适用）",
    fileName: "example_control_frequency.json",
    data: "samples/data/default.json",
  },
  {
    id: "fopdt-pid",
    title: "FOPDT 延时对象（真实样例：ZN/IMC 初值全部可用）",
    fileName: "example_control_frequency_fopdt_pid.json",
    data: "samples/data/fopdt-pid.json",
  },
  {
    id: "unstable",
    title: "大延时不稳定系统（真实样例：GM/PM 为负，阶跃发散）",
    fileName: "control_frequency_unstable_delay.json",
    data: "samples/data/unstable.json",
  },
  {
    id: "unstable-rhp",
    title: "右半平面极点对象（真实样例：闭环不稳定、无穿越）",
    fileName: "control_frequency_unstable_rhp.json",
    data: "samples/data/unstable-rhp.json",
  },
  {
    id: "edge-mismatch",
    title: "边界样例：阶跃 t/y 长度不一致、null 裕度、转义载荷",
    fileName: "control_frequency_edge.json",
    data: "samples/data/edge-mismatch.json",
  },
  {
    id: "missing-fields",
    title: "缺字段降级（缺少 freq_hz）",
    fileName: "control_frequency_missing.json",
    data: "samples/data/missing-fields.json",
  },
  {
    id: "malformed",
    title: "畸形/截断 JSON 降级（含转义载荷）",
    fileName: "malformed_control.json",
    data: "samples/data/malformed.json",
  },
  {
    id: "other-json",
    title: "非本 schema：acquisition-plan 降级",
    fileName: "example_acquisition_plan.json",
    data: "samples/data/other-json.json",
  },
  {
    id: "plain-json",
    title: "普通 JSON 降级（含转义载荷）",
    fileName: "plain_config.json",
    data: "samples/data/plain-json.json",
  },
  {
    id: "empty",
    title: "空文件降级",
    fileName: "empty.json",
    data: "samples/data/empty.json",
  },
];

const theme = {
  mode: "light",
  tokens: {
    background: "#ffffff",
    foreground: "#17212b",
    muted: "#f3f5f8",
    mutedForeground: "#5b6673",
    border: "#dbe1e8",
    primary: "#0b6bcb",
    danger: "#c0392b",
  },
};

const capabilities = [
  { name: "files.metadata", limits: { callsPerMinute: 30 } },
  { name: "files.read", limits: { bytesPerRequest: 65536, callsPerMinute: 120 } },
];

const fixtures = { schemaVersion: 1, files: { read: {} } };
const manifestSamples = [];

for (const def of sampleDefs) {
  const dataPath = path.join(root, def.data);
  const content = await readFile(dataPath, "utf8");
  const size = (await stat(dataPath)).size;
  const fileId = `sample-${def.id}`;
  const request = {
    schemaVersion: 1,
    requestId: fileId,
    instanceId: fileId,
    revision: 1,
    contribution: "file-preview",
    state: "complete",
    content: {
      contribution: "file-preview",
      file: {
        id: fileId,
        kind: "file",
        name: def.fileName,
        extension: "json",
        mimeType: "application/json",
        size,
      },
      preview: { format: "text" },
    },
    context: {
      locale: "zh-CN",
      theme,
      viewport: { width: 720, height: 640 },
      capabilities,
      correlationId: fileId,
    },
  };
  await writeFile(path.join(root, "samples", `${def.id}.json`), JSON.stringify(request, null, 2) + "\n", "utf8");
  fixtures.files.read[fileId] = { content, encoding: "utf8" };
  manifestSamples.push({ id: def.id, title: def.title, request: `samples/${def.id}.json` });
}

await mkdir(path.join(root, "preview"), { recursive: true });
await writeFile(path.join(root, "preview", "fixtures.json"), JSON.stringify(fixtures, null, 2) + "\n", "utf8");

const manifestPath = path.join(root, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.samples = manifestSamples;
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ ok: true, samples: manifestSamples.length, fixtures: Object.keys(fixtures.files.read) }, null, 2));
