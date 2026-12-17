#!/usr/bin/env node
// Regenerates the recipe index inside SKILL.md from the recipe headers.
//
//   node scripts/sync-recipe-index.mjs          write the index
//   node scripts/sync-recipe-index.mjs --check  exit 1 if SKILL.md is out of date
//
// Run this after adding, removing or re-headering a recipe so SKILL.md's 场景速查表
// always lists exactly what references/recipes/ contains.
import { extractIndexBlock, INDEX_BEGIN, INDEX_END, loadRecipes, readSkillMd, renderRecipeIndex, SKILL_MD, writeSkillMd } from './lib/recipes.mjs';

const check = process.argv.includes('--check');
const markdown = readSkillMd();
const current = extractIndexBlock(markdown);
if (!current) {
  console.error(`SKILL.md 缺少索引标记 ${INDEX_BEGIN} … ${INDEX_END}`);
  process.exit(1);
}

const index = renderRecipeIndex(loadRecipes());
if (current === index) {
  console.log(`SKILL.md 的配方索引已是最新（${path0(index)}）`);
  process.exit(0);
}
if (check) {
  console.error('SKILL.md 的配方索引已过期，运行 node scripts/sync-recipe-index.mjs 更新');
  process.exit(1);
}

writeSkillMd(markdown.replace(current, index));
console.log(`已更新 ${SKILL_MD} 的配方索引（${path0(index)}）`);

function path0(text) {
  const count = (text.match(/^\| `/gm) ?? []).length;
  return `${count} 个配方`;
}
