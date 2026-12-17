#!/usr/bin/env node
// Bundles one chart into a single self-contained HTML file.
//
//   node scripts/build-standalone-html.mjs <chart.tsx> [-o out.html] [--title 标题]
//                                          [--width 600 --height 360] [--modules <node_modules dir>] [--dev]
//
// <chart.tsx> is any file whose default export is a React component — a recipe from
// references/recipes/, or a chart written after one. React, ReactDOM and Recharts are inlined,
// so the result opens by double-click, works offline and needs no build step from the reader.
//
// Needs a node_modules that contains react, react-dom, recharts and esbuild (any Vite project
// has all four). It is found next to this skill, in the current directory, or via --modules.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const NEEDED = ['react', 'react-dom', 'recharts', 'esbuild'];

const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
// Positional arguments are the ones not consumed by an option that takes a value.
const VALUE_OPTIONS = new Set(['-o', '--title', '--width', '--height', '--modules']);
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (VALUE_OPTIONS.has(args[i])) {
    i++;
  } else if (!args[i].startsWith('-')) {
    positional.push(args[i]);
  }
}
const USAGE = '用法：node build-standalone-html.mjs <chart.tsx | 配方ID> [-o out.html] [--title 标题] [--width 600 --height 360] [--modules <node_modules>] [--dev]';
if (args.includes('-h') || args.includes('--help')) {
  console.log(USAGE);
  process.exit(0);
}
if (positional.length !== 1) {
  console.error(USAGE);
  process.exit(1);
}
// A bare recipe id ("line-simple") means that recipe in this skill.
const chartArg = /\.[a-z]+$/i.test(positional[0])
  ? positional[0]
  : path.join(SKILL_ROOT, 'references', 'recipes', `${positional[0]}.tsx`);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const chartPath = path.resolve(chartArg);
if (!fs.existsSync(chartPath)) fail(`找不到图表文件：${chartPath}（配方 ID 见 SKILL.md 的场景速查表）`);

function findNodeModules() {
  const candidates = [
    option('--modules'),
    path.join(SKILL_ROOT, '..', 'node_modules'),
    path.join(process.cwd(), 'node_modules'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (NEEDED.every(name => fs.existsSync(path.join(dir, name, 'package.json')))) return path.resolve(dir);
  }
  return null;
}

const nodeModules = findNodeModules();
if (!nodeModules) {
  fail(
    [
      `找不到包含 ${NEEDED.join(' / ')} 的 node_modules。`,
      '当前目录没有、技能旁边也没有时，在一个空目录里装一次即可，再用 --modules 指向那个目录的 node_modules：',
      '  npm init -y && npm install react react-dom recharts esbuild',
      '国内网络可以在命令末尾加 --registry=https://registry.npmmirror.com',
    ].join('\n'),
  );
}
const require = createRequire(path.join(nodeModules, 'package.json'));
const esbuild = require('esbuild');

const dev = args.includes('--dev');
const width = Number(option('--width') ?? 0) || null;
const height = Number(option('--height') ?? 0) || null;
const outPath = path.resolve(option('-o') ?? `${path.basename(chartPath).replace(/\.[a-z]+$/, '')}.html`);
const title = option('--title') ?? path.basename(chartPath).replace(/\.[a-z]+$/, '');

// The entry mounts the chart into #root. Imports resolve from the chart's own directory
// first (so a recipe inside a project uses that project's packages), then from nodePaths.
const entry = `
import { createRoot } from 'react-dom/client';
import Chart from './${path.basename(chartPath)}';

createRoot(document.getElementById('root')).render(<Chart />);
`;

const result = await esbuild.build({
  stdin: { contents: entry, resolveDir: path.dirname(chartPath), loader: 'jsx' },
  nodePaths: [nodeModules],
  bundle: true,
  minify: !dev,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' },
  legalComments: 'inline',
  write: false,
  logLevel: 'silent',
});
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const box = width && height ? `width: ${width}px; height: ${height}px;` : 'width: 100%; height: 100%;';
const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      html, body { height: 100%; margin: 0; background: #fff; }
      #root { ${box} }
${width && height ? '      body { display: grid; place-items: center; }' : ''}
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script>
${script}
    </script>
  </body>
</html>
`;

fs.writeFileSync(outPath, html);
const bytes = Buffer.byteLength(html);
const gzipped = zlib.gzipSync(Buffer.from(html)).length;
const rechartsVersion = JSON.parse(fs.readFileSync(path.join(nodeModules, 'recharts', 'package.json'), 'utf8')).version;
console.log(`${outPath}`);
console.log(`  ${(bytes / 1024).toFixed(0)} KB（gzip 后 ${(gzipped / 1024).toFixed(0)} KB）· recharts ${rechartsVersion} 已内联 · ${dev ? '开发版（含 React 警告）' : '生产版'}`);
