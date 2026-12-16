// Discovers every recipe shipped in the skill and reads its header.
//
// The list of charts on the page is derived entirely from the contents of
// recharts-skill/references/recipes/, so the gallery can never drift from the skill:
// drop a recipe file in and it shows up, with the same scenario keywords an agent sees.
import type { ComponentType } from 'react';
import { GROUP_NAMES } from '../recharts-skill/scripts/lib/groups.mjs';
import { parseRecipeHeader } from '../recharts-skill/scripts/lib/parse-recipe-header.mjs';
import { OFFICIAL_ORDER } from './official-order';

export type RecipeHeader = NonNullable<ReturnType<typeof parseRecipeHeader>>;

export type Section = {
  /** Recipe id prefix that belongs to this section. */
  prefix: string;
  /** Recharts component or feature name; matches the groups on the official examples page. */
  name: string;
  label: string;
  blurb: string;
};

export const SECTIONS: Section[] = [
  { prefix: 'line', name: 'LineChart', label: '折线图', blurb: '看趋势与走势，以及随有序轴变化的规律。' },
  { prefix: 'area', name: 'AreaChart', label: '面积图', blurb: '强调体量的积累，以及堆叠后的总量与构成。' },
  {
    prefix: 'bar',
    name: 'BarChart',
    label: '柱状图',
    blurb: '类别比较的主力；配合区间数据与自定义 shape 可做条形图、甘特图、K 线、箱线图、瀑布图。',
  },
  { prefix: 'composed', name: 'ComposedChart', label: '组合图', blurb: '柱、线、面积、散点同图，表达量与率、实际与区间。' },
  { prefix: 'scatter', name: 'ScatterChart', label: '散点图', blurb: '两个数值变量的关系、分布与离群点。' },
  { prefix: 'pie', name: 'PieChart', label: '饼图', blurb: '部分与整体的占比，以及环形、双层、半圆、仪表盘等变体。' },
  { prefix: 'radar', name: 'RadarChart', label: '雷达图', blurb: '多维度的能力画像与综合评分对比。' },
  { prefix: 'radial-bar', name: 'RadialBarChart', label: '径向柱图', blurb: '用圆弧表示完成率、评分等百分比指标。' },
  { prefix: 'treemap', name: 'TreeMap', label: '矩形树图', blurb: '用面积表示层级占比，类别多时替代饼图。' },
  { prefix: 'sunburst', name: 'SunburstChart', label: '旭日图', blurb: '用同心环表示径向的层级占比。' },
  { prefix: 'tooltip', name: 'Tooltip', label: '提示框', blurb: '通用特性：自定义悬停提示的内容与样式。' },
  { prefix: 'legend', name: 'Legend', label: '图例', blurb: '通用特性：图例的交互、位置与样式。' },
  {
    prefix: 'responsive',
    name: 'ResponsiveContainer',
    label: '响应式容器',
    blurb: '通用特性：3.3 之前版本的自适应写法，新项目请用 responsive prop。',
  },
  { prefix: 'xaxis', name: 'XAxis', label: 'X 轴', blurb: '通用特性：在同一张图上叠加多条 X 轴。' },
];

/** Scenario groups, in the order they appear in SKILL.md's 场景速查表 (shared with the skill scripts). */
const GROUP_ORDER = GROUP_NAMES;

export const DEFAULT_HEIGHT = 300;

// import.meta.glob only accepts literals, so the pattern is repeated below.
const loaders = import.meta.glob<{ default: ComponentType }>('../recharts-skill/references/recipes/*.tsx');
const sources = import.meta.glob<string>('../recharts-skill/references/recipes/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export type Recipe = {
  id: string;
  header: RecipeHeader;
  /** Raw file content, shown in the code panel. */
  source: string;
  section: Section;
  /** Chart box height in px: the header's @height, or the default. */
  height: number;
  load: () => Promise<{ default: ComponentType }>;
};

function sectionOf(id: string): Section {
  const section = SECTIONS.find(s => id.startsWith(`${s.prefix}-`));
  if (!section) throw new Error(`Recipe "${id}" has an unknown section prefix.`);
  return section;
}

function toRecipe(path: string): Recipe {
  const id = path.split('/').pop()?.replace(/\.tsx$/, '') ?? '';
  const source = sources[path];
  const load = loaders[path];
  if (!source || !load) throw new Error(`Recipe "${id}" is missing its source or loader.`);

  const header = parseRecipeHeader(source);
  if (!header?.title || !header.family || !header.group || !header.source) {
    throw new Error(`Recipe "${id}" has an incomplete header.`);
  }
  return { id, header, source, section: sectionOf(id), height: header.height ?? DEFAULT_HEIGHT, load };
}

const OFFICIAL_POSITION = new Map(OFFICIAL_ORDER.map((id, index) => [id, index]));
/** Recipes in the order of the official examples page; ones missing from that list go last. */
function byOfficialOrder(a: Recipe, b: Recipe): number {
  const posA = OFFICIAL_POSITION.get(a.id) ?? Number.MAX_SAFE_INTEGER;
  const posB = OFFICIAL_POSITION.get(b.id) ?? Number.MAX_SAFE_INTEGER;
  return posA - posB || a.id.localeCompare(b.id);
}

export const RECIPES: Recipe[] = Object.keys(loaders)
  .map(toRecipe)
  .sort(byOfficialOrder);

/** Scenario groups that actually have recipes, in display order. */
export const GROUPS: string[] = GROUP_ORDER.filter(group => RECIPES.some(r => r.header.group === group));

export function matchesQuery(recipe: Recipe, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = [
    recipe.id,
    recipe.header.title,
    recipe.header.family,
    recipe.header.source,
    recipe.header.description,
    ...recipe.header.scenarios,
  ]
    .join('\n')
    .toLowerCase();
  return terms.every(term => haystack.includes(term));
}
