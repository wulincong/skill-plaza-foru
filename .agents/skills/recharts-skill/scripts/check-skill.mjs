#!/usr/bin/env node
// Consistency check for the skill. Fails when a recipe is unusable or off-convention,
// or when SKILL.md no longer matches the recipe files.
//
//   node scripts/check-skill.mjs
import fs from 'node:fs';
import path from 'node:path';
import { SKILL_ROOT } from './lib/recipes.mjs';
import { extractIndexBlock, listRecipeIds, loadRecipes, readSkillMd, renderRecipeIndex, validateRecipe } from './lib/recipes.mjs';

const RECIPE_PREFIX =
  /^(line|area|bar|composed|scatter|pie|radar|radial-bar|treemap|sunburst|tooltip|legend|responsive|xaxis)-/;

let failed = false;
const fail = message => {
  failed = true;
  console.error(`✗ ${message}`);
};

const recipes = loadRecipes();
if (recipes.length === 0) fail('references/recipes/ 下没有配方');

for (const recipe of recipes) {
  for (const problem of validateRecipe(recipe)) fail(`${recipe.id}.tsx：${problem}`);
}

const markdown = readSkillMd();
const current = extractIndexBlock(markdown);
if (!current) fail('SKILL.md 缺少配方索引标记 <!-- BEGIN:RECIPE_INDEX --> … <!-- END:RECIPE_INDEX -->');
else if (current !== renderRecipeIndex(recipes)) {
  fail('SKILL.md 的配方索引与配方文件不一致，运行 node scripts/sync-recipe-index.mjs 更新');
}

// Every recipe id mentioned anywhere in SKILL.md must exist, so an agent never follows a
// reference to a file that is not there. (The generated index is covered by the check above.)
const known = new Set(recipes.map(recipe => recipe.id));
const missing = new Set();
const body = current ? markdown.replace(current, '') : markdown;
for (const match of body.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)`/g)) {
  if (RECIPE_PREFIX.test(match[1]) && !known.has(match[1])) missing.add(match[1]);
}
for (const id of missing) fail(`SKILL.md 引用了不存在的配方 "${id}"`);

// Files SKILL.md points to must exist: reference docs, scripts and the standalone template.
const STANDALONE = path.join(SKILL_ROOT, 'assets', 'standalone');
const mentioned = new Set();
for (const match of markdown.matchAll(/`((?:references|scripts|assets)\/[A-Za-z0-9_./-]+)`/g)) mentioned.add(match[1]);
for (const match of markdown.matchAll(/\b([a-z0-9-]+\.md)\b/g)) mentioned.add(`references/${match[1]}`);
for (const match of markdown.matchAll(/\b[a-z0-9]+-[a-z-]+\.mjs\b/g)) mentioned.add(`scripts/${match[0]}`);
for (const relative of mentioned) {
  if (!fs.existsSync(path.join(SKILL_ROOT, relative))) fail(`SKILL.md 提到的 ${relative} 不存在`);
}

// The no-build template is only usable if the scripts it references are shipped next to it.
const template = path.join(STANDALONE, 'template.html');
if (!fs.existsSync(template)) {
  fail('缺少 assets/standalone/template.html（纯 HTML 免构建模板）');
} else {
  const html = fs.readFileSync(template, 'utf8');
  const sources = [...html.matchAll(/<script src="\.\/(vendor\/[^"]+)"><\/script>/g)].map(match => match[1]);
  if (sources.length === 0) fail('template.html 没有引用任何 vendor/ 脚本');
  for (const source of sources) {
    const file = path.join(STANDALONE, source);
    if (!fs.existsSync(file)) fail(`template.html 引用的 ${source} 不存在，运行 node scripts/build-standalone-assets.mjs 生成`);
    else if (fs.statSync(file).size === 0) fail(`${source} 是空文件`);
  }
}

if (failed) {
  console.error(`\n检查未通过：${listRecipeIds().length} 个配方`);
  process.exit(1);
}
console.log(`✓ ${recipes.length} 个配方全部通过检查，SKILL.md 索引一致，纯 HTML 素材齐全`);
