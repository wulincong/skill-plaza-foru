#!/usr/bin/env node
// Rebuilds the vendored scripts used by the no-build HTML template (assets/standalone/).
//
//   node scripts/build-standalone-assets.mjs [--modules <node_modules dir>]
//
// Why these files exist: Recharts ships a UMD build that needs three globals (React, ReactDOM,
// ReactIs) on the page, but React 19 no longer ships UMD builds. So React + ReactDOM + react-is
// are bundled here from the installed packages into one classic script that defines those
// globals. Recharts' own UMD file and htm are copied as published.
//
// Run this after bumping react / recharts so the standalone template matches the recipes.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT_DIR = path.join(SKILL_ROOT, 'assets', 'standalone', 'vendor');
const NEEDED = ['react', 'react-dom', 'react-is', 'recharts', 'htm', 'esbuild'];

const flagIndex = process.argv.indexOf('--modules');
const explicit = flagIndex === -1 ? null : process.argv[flagIndex + 1];

function findNodeModules() {
  const candidates = [
    explicit,
    path.join(SKILL_ROOT, '..', 'node_modules'),
    path.join(process.cwd(), 'node_modules'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (NEEDED.every(name => fs.existsSync(path.join(dir, name, 'package.json')))) return path.resolve(dir);
  }
  console.error(
    `找不到包含 ${NEEDED.join(' / ')} 的 node_modules。请在装了这些依赖的目录下运行，或用 --modules 指定 node_modules 的路径。`,
  );
  process.exit(1);
}

const nodeModules = findNodeModules();
// Resolve packages from that node_modules, wherever this script happens to live.
const require = createRequire(path.join(nodeModules, 'package.json'));
const esbuild = require('esbuild');
// Read package.json from disk: some packages (htm) do not export it through their "exports" map.
const version = name => JSON.parse(fs.readFileSync(path.join(nodeModules, name, 'package.json'), 'utf8')).version;

fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. React globals: what a UMD build of React would have given the page.
const globalsEntry = `
import * as React from 'react';
import * as ReactDOMBase from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import * as ReactIs from 'react-is';

const ReactDOM = Object.assign({}, ReactDOMBase, ReactDOMClient);
Object.assign(window, { React, ReactDOM, ReactIs });
`;
const banner = `/*! react ${version('react')} + react-dom ${version('react-dom')} + react-is ${version('react-is')}
 * bundled with esbuild for pages that load scripts with a plain <script> tag (React 19 ships no UMD build).
 * MIT License — Copyright (c) Meta Platforms, Inc. and affiliates.
 * Regenerate with: node scripts/build-standalone-assets.mjs
 */`;
const built = await esbuild.build({
  stdin: { contents: globalsEntry, resolveDir: nodeModules, loader: 'js' },
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline',
  write: false,
});
fs.writeFileSync(path.join(OUT_DIR, 'react-globals.min.js'), `${banner}\n${built.outputFiles[0].text}`);

// 2. Recharts UMD: copied as published, minus the sourcemap pointer (the .map is not shipped).
const rechartsUmd = fs.readFileSync(path.join(nodeModules, 'recharts', 'umd', 'Recharts.js'), 'utf8');
if (!rechartsUmd.startsWith('/*! For license information')) throw new Error('recharts/umd/Recharts.js 的格式与预期不符');
fs.writeFileSync(path.join(OUT_DIR, 'Recharts.js'), rechartsUmd.replace(/\n?\/\/# sourceMappingURL=Recharts\.js\.map\s*$/, '\n'));
fs.copyFileSync(path.join(nodeModules, 'recharts', 'umd', 'Recharts.js.LICENSE.txt'), path.join(OUT_DIR, 'Recharts.js.LICENSE.txt'));

// 3. htm: tagged-template JSX, so a page can describe elements without a build step.
fs.copyFileSync(path.join(nodeModules, 'htm', 'dist', 'htm.umd.js'), path.join(OUT_DIR, 'htm.js'));

const kb = file => `${(fs.statSync(path.join(OUT_DIR, file)).size / 1024).toFixed(0)} KB`;
console.log(`react ${version('react')} · react-dom ${version('react-dom')} · react-is ${version('react-is')} · recharts ${version('recharts')} · htm ${version('htm')}`);
console.log(`已写入 ${path.relative(process.cwd(), OUT_DIR)}${path.sep}`);
for (const file of fs.readdirSync(OUT_DIR).sort()) console.log(`  ${file.padEnd(26)} ${kb(file)}`);
