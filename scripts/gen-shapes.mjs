#!/usr/bin/env node
/**
 * 从实验田真源导出 MDC-Android 1.14.0 官方几何底板的 SVG path → www/shapes.js。
 *
 * 生成（需实验田 checkout，仅本地/维护时用）：
 *   node scripts/gen-shapes.mjs --source /path/to/md3e-try/src/aosp/materialShapes.ts
 *     （用仓库已有 esbuild 把 TS 转译到临时 ESM 再 import，零新增依赖）
 *
 * 校验（CI 用，不依赖实验田、不依赖 esbuild）：
 *   node scripts/gen-shapes.mjs --check
 *     → 比对 www/shapes.js 里每条 path 的 sha256 与内嵌清单，防止手改漂移。
 *
 * 来源：MaterialShapes.java (MDC-Android 1.14.0, L58-497) 的 35 个公开常量，
 * 经实验田 src/aosp/materialShapes.ts 逐顶点逐圆角值移植（RoundedPolygon /
 * Cubic.circularArc / normalizeToRect），再由 cubicsToSvgPath(cubics,50,50,50)
 * 把归一化域 [-1,1] 映射到 0..100 viewBox。
 * 本页只取 5 个用于「底板」，不是加载指示器，也不跑 Morph 逐帧形变。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'www/shapes.js');
const CHOOSE = [
  ['SQUARE',      'Square · 圆角方',    '基础几何'],
  ['COOKIE_9',    'Cookie 9 · 九瓣',    '徽章饼干'],
  ['SOFT_BURST',  'SoftBurst · 柔星芒', '星芒花瓣'],
  ['COOKIE_4',    'Cookie 4 · 四瓣',    '徽章饼干'],
  ['CLAM_SHELL',  'ClamShell · 贝壳',   '徽章饼干'],
];
const SOURCE = 'MDC-Android 1.14.0 MaterialShapes.java L58-497 → md3e-try/src/aosp/materialShapes.ts → cubicsToSvgPath(cubics,50,50,50)';

const sha = s => createHash('sha256').update(s).digest('hex');

function emit(entries) {
  const manifest = {};
  for (const [id, , , d] of entries) manifest[id] = sha(d);
  const body = entries.map(([id, label, cat, d]) =>
    `  ${JSON.stringify(id)}: { label: ${JSON.stringify(label)}, category: ${JSON.stringify(cat)}, d: ${JSON.stringify(d)} }`
  ).join(',\n');
  const txt = `/**
 * 官方几何底板（构建期导出，零运行时依赖）。${SOURCE}
 * 归一化域 [-1,1] 映射为 0..100 viewBox；仅作底板/容器，非加载指示器。
 * 由 scripts/gen-shapes.mjs 生成；sha256 清单供 --check 防漂移。
 */
(function () {
  'use strict';
  const SHAPES = {
${body}
  };
  const MANIFEST = ${JSON.stringify(manifest, null, 2).replace(/\n/g, '\n  ')};
  window.DailyMazeShapes = Object.freeze({
    source: ${JSON.stringify(SOURCE)},
    path: id => (SHAPES[id] || {}).d || null,
    entry: id => SHAPES[id] || null,
    ids: Object.keys(SHAPES),
    manifest: MANIFEST,
    /* 生成 svg 元素：SVG 才能忠实地画三次贝塞尔圆润多边形，CSS clip-path 不便缩放 */
    svg: (id, cls, extra = {}) => {
      const d = (SHAPES[id] || {}).d;
      if (!d) return null;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('aria-hidden', 'true');
      if (cls) svg.setAttribute('class', cls);
      for (const [k, v] of Object.entries(extra)) svg.setAttribute(k, v);
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
      return svg;
    },
  });
})();
`;
  writeFileSync(OUT, txt);
  return manifest;
}

function check() {
  const txt = readFileSync(OUT, 'utf8');
  const m = txt.match(/const MANIFEST = (\{[\s\S]*?\n  \});/);
  if (!m) throw new Error('shapes.js 缺 MANIFEST');
  let manifest;
  try { manifest = JSON.parse(m[1]); } catch { throw new Error('MANIFEST 非合法 JSON'); }
  const ids = CHOOSE.map(c => c[0]);
  if (Object.keys(manifest).length !== ids.length) throw new Error('形状数量与清单不符');
  for (const id of ids) {
    const re = new RegExp(`"${id}": \\{ label: .*?d: "((?:[^"\\\\]|\\\\.)*)" \\}`);
    const hit = txt.match(re);
    if (!hit) throw new Error(`缺形状 ${id}`);
    // JSON 字符串还原（生成时用 JSON.stringify）
    const d = JSON.parse('"' + hit[1] + '"');
    if (!d.startsWith('M ') || !d.endsWith(' Z')) throw new Error(`${id} 不是闭合 path`);
    if (sha(d) !== manifest[id]) throw new Error(`${id} sha256 漂移`);
  }
  console.log(`  ✓ shapes.js --check：${ids.length} 个官方形状，sha256 全量一致`);
}

const args = process.argv.slice(2);
if (args.includes('--check')) { check(); process.exit(0); }

const si = args.indexOf('--source');
if (si < 0 || !args[si + 1]) {
  console.error('用法: gen-shapes.mjs --source <materialShapes.ts> | --check');
  process.exit(2);
}
const src = resolve(args[si + 1]);
if (!existsSync(src)) throw new Error(`找不到实验田源码: ${src}`);
const tmp = join(tmpdir(), `daily-maze-shapes-${process.pid}.mjs`);
execFileSync(process.execPath, [
  join(ROOT, 'node_modules/esbuild/bin/esbuild'), src,
  '--bundle', '--format=esm', '--platform=node', `--outfile=${tmp}`, '--log-level=error',
], { stdio: 'inherit' });
const { MATERIAL_SHAPES_35, cubicsToSvgPath } = await import('file://' + tmp);
const entries = CHOOSE.map(([id, label, cat]) => {
  const e = MATERIAL_SHAPES_35.find(s => s.constantName === id);
  if (!e) throw new Error(`实验田缺形状常量 ${id}`);
  return [id, label, cat, cubicsToSvgPath(e.polygon.cubics, 50, 50, 50), e.polygon.cubics.length];
});
const manifest = emit(entries);
check();
for (const [id, , , , n] of entries) console.log(`  ${id.padEnd(11)} cubics=${String(n).padStart(2)}  sha=${manifest[id].slice(0, 12)}`);
console.log(`  ✓ 已写 ${OUT}`);
