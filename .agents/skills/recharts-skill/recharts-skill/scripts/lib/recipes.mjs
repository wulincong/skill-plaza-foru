// Loads recipes from references/recipes/ and keeps SKILL.md in sync with them.
//
// Shared by scripts/sync-recipe-index.mjs (writes the index) and scripts/check-skill.mjs
// (verifies it), so both agree on what a valid recipe is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAMILIES, GROUPS, GROUP_NAMES, SUPPLEMENT_SOURCE } from './groups.mjs';
import { parseRecipeHeader } from './parse-recipe-header.mjs';

export const SKILL_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const RECIPES_DIR = path.join(SKILL_ROOT, 'references', 'recipes');
export const SKILL_MD = path.join(SKILL_ROOT, 'SKILL.md');

export const INDEX_BEGIN = '<!-- BEGIN:RECIPE_INDEX -->';
export const INDEX_END = '<!-- END:RECIPE_INDEX -->';

/** A recipe file must default-export a component named after its id: line-simple → LineSimple. */
export function componentNameOf(id) {
  return id
    .split('-')
    .map(part => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join('');
}

export function listRecipeIds() {
  return fs
    .readdirSync(RECIPES_DIR)
    .filter(file => file.endsWith('.tsx'))
    .map(file => file.replace(/\.tsx$/, ''))
    .sort();
}

/** @returns {{ id: string, source: string, header: RecipeHeader | null }[]} */
export function loadRecipes() {
  return listRecipeIds().map(id => {
    const source = fs.readFileSync(path.join(RECIPES_DIR, `${id}.tsx`), 'utf8');
    return { id, source, header: parseRecipeHeader(source) };
  });
}

const ALLOWED_IMPORTS = new Set(['react', 'recharts']);
const EXTRA_IMPORTS = { 'd3-shape': ['area-cardinal'] };

/** Removes // and /* *\/ comments so that a note like "已移除 <Cell>" is not mistaken for code. */
export function stripComments(source) {
  let out = '';
  let state = 'code';
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (state === 'code') {
      if (char === '/' && next === '/') {
        state = 'line';
        i++;
      } else if (char === '/' && next === '*') {
        state = 'block';
        i++;
      } else if (char === "'" || char === '"' || char === '`') {
        state = char;
        out += char;
      } else if (char === '\\' && next !== undefined) {
        // Escape inside a regex literal.
        out += char + next;
        i++;
      } else {
        out += char;
      }
    } else if (state === 'line') {
      if (char === '\n') {
        state = 'code';
        out += char;
      }
    } else if (state === 'block') {
      if (char === '*' && next === '/') {
        state = 'code';
        i++;
        out += ' ';
      }
    } else {
      out += char;
      if (char === '\\') {
        out += next ?? '';
        i++;
      } else if (char === state) {
        state = 'code';
      }
    }
  }
  return out;
}

/** Returns the problems that make a recipe unusable or off-convention. Empty when fine. */
export function validateRecipe({ id, source, header }) {
  const problems = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) problems.push('文件名必须是 kebab-case');

  if (!header) {
    problems.push('缺少头部注释（文件开头的 /** ... */）');
    return problems;
  }
  if (!header.title) problems.push('头部缺少 `# 标题`');
  if (!FAMILIES.includes(header.family)) problems.push(`@family 必须是以下之一：${FAMILIES.join(' / ')}`);
  if (!GROUP_NAMES.includes(header.group)) problems.push(`@group 必须是以下之一：${GROUP_NAMES.join(' / ')}`);
  if (header.scenarios.length === 0) problems.push('@scenarios 缺少关键词');
  if (header.scenarios.length > 8) problems.push('@scenarios 关键词过多（建议 3–6 个）');
  if (!header.source) problems.push('头部缺少 @source');
  if (!header.summary) problems.push('头部缺少「一句话」说明');
  if (!/^- /m.test(header.description)) problems.push('头部说明缺少「要点」列表（用 `- ` 开头）');
  if (header.source !== SUPPLEMENT_SOURCE && /补充/.test(header.source)) {
    problems.push(`补充配方的 @source 应写「${SUPPLEMENT_SOURCE}」`);
  }

  const code = stripComments(source);

  const exportMatch = /export default (?:function|const) ([A-Za-z0-9_$]+)/.exec(code);
  if (!exportMatch) problems.push('缺少默认导出的组件');
  else if (exportMatch[1] !== componentNameOf(id)) {
    problems.push(`默认导出的组件名应为 ${componentNameOf(id)}，实际是 ${exportMatch[1]}`);
  }

  for (const match of code.matchAll(/import\s+(?:type\s+)?[^'"`]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)) {
    const specifier = match[1] ?? match[2];
    if (ALLOWED_IMPORTS.has(specifier)) continue;
    if (EXTRA_IMPORTS[specifier]?.includes(id)) continue;
    problems.push(`不允许的导入 '${specifier}'（配方只能依赖 react 与 recharts）`);
  }

  const forbidden = [
    [/@recharts\/devtools|<RechartsDevtools\b/, '残留 @recharts/devtools（仅开发期调试用，应删除）'],
    [/\bLevers?\b/, '残留文档站 levers 控件'],
    [/LinkToApi/, '残留 LinkToApi'],
    [/react-router/, '残留 react-router'],
    [/var\(--/, '使用了 CSS 变量（应写具体色值）'],
    [/Math\.random/, '使用了 Math.random（样例数据必须确定）'],
    [/<Cell\b|\bCell\b(?=\s*[,}])/, '使用了已废弃的 Cell 组件（改用 shape）'],
    [/@ts-ignore/, '使用了 @ts-ignore'],
  ];
  for (const [pattern, message] of forbidden) {
    if (pattern.test(code)) problems.push(message);
  }
  return problems;
}

const cell = text =>
  String(text)
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, ' ')
    .trim();

/** The recipe index block for SKILL.md: one table per scenario group. No trailing newline,
 * so that what gets written compares equal to what extractIndexBlock reads back. */
export function renderRecipeIndex(recipes) {
  const byGroup = new Map(GROUPS.map(group => [group.name, []]));
  for (const recipe of recipes) byGroup.get(recipe.header.group)?.push(recipe);

  const out = [INDEX_BEGIN];
  for (const group of GROUPS) {
    const rows = byGroup.get(group.name);
    if (!rows?.length) continue;
    out.push('', `### ${group.name}｜${group.hint}`, '', '| 配方 | 名称 | 场景关键词 | 说明 |', '|---|---|---|---|');
    for (const { id, header } of rows) {
      const name = header.source === SUPPLEMENT_SOURCE ? `补充 · ${header.title}` : header.title;
      out.push(`| \`${id}\` | ${cell(name)} | ${cell(header.scenarios.join('、'))} | ${cell(header.summary)} |`);
    }
  }
  out.push(INDEX_END);
  return out.join('\n');
}

export function readSkillMd() {
  return fs.readFileSync(SKILL_MD, 'utf8');
}

/** The current index block inside SKILL.md, or null when the markers are missing or malformed. */
export function extractIndexBlock(markdown) {
  const begin = markdown.indexOf(INDEX_BEGIN);
  const end = markdown.indexOf(INDEX_END);
  if (begin === -1 || end === -1 || end < begin) return null;
  return markdown.slice(begin, end + INDEX_END.length);
}

export function writeSkillMd(markdown) {
  fs.writeFileSync(SKILL_MD, markdown);
}
