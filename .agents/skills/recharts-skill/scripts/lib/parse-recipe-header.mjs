/**
 * Parsed metadata from the header comment of a recipe file.
 *
 * @typedef {Object} RecipeHeader
 * @property {string} title       中文名，来自 `# 标题` 行
 * @property {string} family      Recharts 图表家族，如 LineChart
 * @property {string} group       场景分组（意图分组），如 趋势与变化
 * @property {string[]} scenarios 场景关键词
 * @property {string} source      对应的官方示例名；补充配方为「补充（非官方示例）」
 * @property {number | null} height 可选的建议高度（px），来自 `@height`；未声明为 null
 * @property {string} description 标签之后的完整说明（markdown 子集）
 * @property {string} summary     说明的第一段，即「一句话」
 */

/**
 * Parses the header comment of a recipe file.
 *
 * Every recipe in references/recipes/*.tsx starts with a block comment that carries
 * its metadata. The same header is read by three consumers, so it is the single source
 * of truth for what a recipe is and when to use it:
 *   - an agent, when it opens the recipe file;
 *   - the gallery page, to render cards and scenario filters;
 *   - scripts/sync-recipe-index.mjs, to generate the recipe index in SKILL.md.
 *
 * Format:
 *
 *   /**
 *    * # 带参考线的趋势图
 *    * @family LineChart
 *    * @group 目标·阈值·进度
 *    * @scenarios 趋势, 目标线, 阈值
 *    * @source Line Chart With Reference Lines
 *    * @height 420                  ← optional
 *    *
 *    * 一句话说明这个配方解决什么问题。
 *    *
 *    * 要点：
 *    * - `<ReferenceLine y={9800} />` 画水平参考线
 *    *\/
 *
 * The first paragraph after the tags is the one-line summary shown in index tables.
 *
 * @param {string} source raw file content
 * @returns {RecipeHeader | null} parsed header, or null when no header block is found
 */
export function parseRecipeHeader(source) {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source);
  if (!match) return null;

  const lines = match[1]
    .split(/\r?\n/)
    .map(line => line.replace(/^\s*\*\s?/, '').trim())
    // Drop the decorative empty first/last lines of the block.
    .filter((line, index, all) => !(line === '' && (index === 0 || index === all.length - 1)));

  /** @type {Record<string, string>} */
  const tags = {};
  /** @type {string[]} */
  const bodyLines = [];
  let title = '';
  let inBody = false;

  for (const line of lines) {
    if (!inBody) {
      if (line.startsWith('#')) {
        title = line.replace(/^#\s+/, '').trim();
        continue;
      }
      const tag = /^@([A-Za-z]+)\s+(.*)$/.exec(line);
      if (tag) {
        tags[tag[1]] = tag[2].trim();
        continue;
      }
      if (line === '') {
        if (title) inBody = true;
        continue;
      }
      inBody = true;
    }
    bodyLines.push(line);
  }

  const description = bodyLines.join('\n').trim();
  const summary = description.split(/\n\s*\n/)[0]?.trim() ?? '';

  return {
    title,
    family: tags.family ?? '',
    group: tags.group ?? '',
    scenarios: (tags.scenarios ?? '')
      .split(/[,，、]/)
      .map(item => item.trim())
      .filter(Boolean),
    source: tags.source ?? '',
    height: tags.height != null && /^\d+$/.test(tags.height) ? Number(tags.height) : null,
    description,
    summary,
  };
}
