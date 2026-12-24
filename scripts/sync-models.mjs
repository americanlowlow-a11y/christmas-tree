import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const wasmSrcDir = path.join(projectRoot, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const targetRoot = path.join(projectRoot, 'public', 'mediapipe');
const targetWasmDir = path.join(targetRoot, 'wasm');
const modelFile = path.join(targetRoot, 'hand_landmarker.task');
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function syncWasm() {
  if (!fs.existsSync(wasmSrcDir)) {
    throw new Error(`未找到 MediaPipe WASM 目录: ${wasmSrcDir}，请先运行 npm install`);
  }
  ensureDir(targetWasmDir);
  const files = fs.readdirSync(wasmSrcDir);
  let copied = 0;
  for (const name of files) {
    const src = path.join(wasmSrcDir, name);
    const dst = path.join(targetWasmDir, name);
    if (!fs.statSync(src).isFile()) continue;
    const srcSize = fs.statSync(src).size;
    if (fs.existsSync(dst) && fs.statSync(dst).size === srcSize) continue;
    fs.copyFileSync(src, dst);
    copied += 1;
  }
  console.log(`[sync-models] WASM 文件就绪 (${files.length} 个，本次同步 ${copied} 个)`);
}

async function syncHandModel() {
  ensureDir(targetRoot);
  if (fs.existsSync(modelFile) && fs.statSync(modelFile).size > 7_000_000) {
    const mb = (fs.statSync(modelFile).size / (1024 * 1024)).toFixed(2);
    console.log(`[sync-models] hand_landmarker.task 已存在 (${mb} MB)，跳过下载`);
    return;
  }

  console.log(`[sync-models] 正在下载 21 点手部骨骼模型: ${modelUrl}`);
  const resp = await fetch(modelUrl, { signal: AbortSignal.timeout(60_000) });
  if (!resp.ok) {
    throw new Error(`下载 hand_landmarker.task 失败: HTTP ${resp.status}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.byteLength < 7_000_000) {
    throw new Error(`下载的 hand_landmarker.task 体积异常: ${buf.byteLength} bytes`);
  }
  const tmpFile = `${modelFile}.tmp`;
  fs.writeFileSync(tmpFile, buf);
  fs.renameSync(tmpFile, modelFile);
  console.log(`[sync-models] hand_landmarker.task 下载完成 (${(buf.byteLength / (1024 * 1024)).toFixed(2)} MB)`);
}

async function main() {
  syncWasm();
  await syncHandModel();
}

main().catch((err) => {
  console.error('[sync-models] 失败:', err);
  process.exit(1);
});
