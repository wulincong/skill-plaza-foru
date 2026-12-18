// build-tokens.mjs —— design-tokens.json 单一来源 → tokens.css + tailwind.preset.js
// 用法：node build-tokens.mjs（在本目录执行，产物写回本目录）
// 暗色：JSON 的 dark 段做深合并覆盖，输出「跟随系统 + [data-theme=dark] 手动」双通道
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const T = JSON.parse(readFileSync(join(dir, 'design-tokens.json'), 'utf8'));
const kebab = s => s.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
const J = x => JSON.stringify(x);

// ---------- 校验 ----------
if (!T.color?.primary?.DEFAULT) throw new Error('design-tokens.json 结构不完整：缺少 color.primary');
if (T.color.chart.length !== 5) throw new Error('color.chart 应为 iOS 五色');

const deepMerge = (base, over) => {
  if (Array.isArray(base) || Array.isArray(over)) return over ?? base;
  if (typeof base === 'object' && base && typeof over === 'object' && over) {
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = deepMerge(base[k], over[k]);
    return out;
  }
  return over ?? base;
};

// ---------- 变量族（浅色全集 / dark 深合并全集）----------
function familyVars(color, glass, shadow, gradient) {
  const lines = [];
  lines.push('  /* —— 颜色 —— */');
  lines.push(`  --color-background: ${color.background};`);
  lines.push(`  --color-foreground: ${color.foreground};`);
  lines.push(`  --color-primary: ${color.primary.DEFAULT};`);
  lines.push(`  --color-primary-hover: ${color.primary.hover};`);
  lines.push(`  --color-primary-foreground: ${color.primary.foreground};`);
  lines.push(`  --color-primary-soft: ${color.primary.soft};`);
  lines.push(`  --color-primary-tint: ${color.primary.tint};`);
  for (const [k, val] of Object.entries(color.ios)) lines.push(`  --color-ios-${kebab(k)}: ${val};`);
  lines.push(`  --color-ink: ${color.ink.DEFAULT};`);
  lines.push(`  --color-ink-hover: ${color.ink.hover};`);
  lines.push(`  --color-ink-disabled: ${color.ink.disabled};`);
  lines.push(`  --color-ink-dark-card: ${color.ink.darkCard};`);
  for (const [k, val] of Object.entries(color.surface)) lines.push(`  --color-surface-${kebab(k)}: ${val};`);
  color.chart.forEach((val, i) => lines.push(`  --color-chart-${i + 1}: ${val};`));
  for (const [k, val] of Object.entries(color.text)) lines.push(`  --text-${kebab(k)}: ${val};`);
  lines.push('  /* —— 玻璃拟态 —— */');
  for (const [k, val] of Object.entries(glass)) lines.push(`  --glass-${kebab(k)}: ${val};`);
  lines.push('  /* —— 阴影 —— */');
  for (const [k, val] of Object.entries(shadow)) lines.push(`  --shadow-${kebab(k)}: ${val};`);
  if (gradient) {
    lines.push('  /* —— 渐变 —— */');
    for (const [k, val] of Object.entries(gradient)) lines.push(`  --gradient-${kebab(k)}: ${val};`);
  }
  return lines;
}
const lightVars = familyVars(T.color, T.glass, T.shadow, T.gradient);
const D = T.dark || {};
const darkColor = deepMerge(T.color, D.color || {});
const darkGlass = deepMerge(T.glass, D.glass || {});
const darkShadow = deepMerge(T.shadow, D.shadow || {});
const darkGradient = deepMerge(T.gradient, D.gradient || {});
const darkVars = familyVars(darkColor, darkGlass, darkShadow, darkGradient);

// ---------- tokens.css ----------
const css = [];
css.push('/* ============================================================');
css.push(' * Zero4-UI Design Tokens（生成物，勿手改）');
css.push(' * 来源：design-tokens.json —— 改 token 请改 JSON 后跑 node build-tokens.mjs');
css.push(' * 用法：<link rel="stylesheet" href="tokens.css">，然后使用 var(--color-primary) 等');
css.push(' * 暗色：默认跟随系统；手动切换给 <html> 设 data-theme="dark" / "light"');
css.push(' * ============================================================ */');
css.push(':root {');
css.push('  color-scheme: light;');
css.push(...lightVars);
css.push('  /* —— 字体 —— */');
for (const [k, val] of Object.entries(T.font)) css.push(`  --font-${kebab(k)}: ${val};`);
css.push('  /* —— 字号阶梯（size / line-height / tracking / weight）—— */');
for (const [k, s] of Object.entries(T.fontSize))
  css.push(`  --text-${kebab(k)}: ${s.size}; --text-${kebab(k)}-lh: ${s.lineHeight}; --text-${kebab(k)}-ls: ${s.tracking};`);
css.push('  /* —— 圆角 —— */');
for (const [k, val] of Object.entries(T.radius)) css.push(`  --radius-${kebab(k)}: ${val};`);
css.push('  /* —— 动效：缓动 / 时长 —— */');
for (const [k, val] of Object.entries(T.motion.ease)) css.push(`  --ease-${kebab(k)}: ${val};`);
for (const [k, val] of Object.entries(T.motion.duration)) css.push(`  --duration-${kebab(k)}: ${val};`);
css.push('  /* —— 布局 —— */');
for (const [k, val] of Object.entries(T.layout)) {
  if (k === 'breakpoints') continue;
  css.push(`  --layout-${kebab(k)}: ${val};`);
}
for (const [k, val] of Object.entries(T.layout.breakpoints)) css.push(`  --bp-${kebab(k)}: ${val};`);
css.push('}');
css.push('');
css.push('/* —— 暗色（跟随系统；data-theme="light" 可强制浅色）—— */');
css.push('@media (prefers-color-scheme: dark) {');
css.push('  :root:not([data-theme="light"]) {');
css.push('    color-scheme: dark;');
css.push(...darkVars.map(l => '  ' + l));
css.push('  }');
css.push('}');
css.push('');
css.push('/* —— 暗色（手动：html data-theme="dark"）—— */');
css.push(':root[data-theme="dark"] {');
css.push('  color-scheme: dark;');
css.push(...darkVars.map(l => '  ' + l));
css.push('}');
css.push('');

css.push('/* —— keyframes（token 原值 + 组合方案关键帧）—— */');
for (const [name, def] of Object.entries(T.motion.keyframes))
  css.push(`@keyframes ${name} { ${def} }`);
css.push('');

css.push('/* —— 便利类（字体族 / 渐变文字，纯 CSS 项目直接可用）—— */');
css.push('.font-body { font-family: var(--font-body); }');
css.push('.font-heading { font-family: var(--font-heading); }');
css.push('.font-mono { font-family: var(--font-mono); }');
css.push('.text-gradient-blue { background: var(--gradient-blue); -webkit-background-clip: text; background-clip: text; color: transparent; }');
css.push('.text-gradient-purple { background: var(--gradient-purple); -webkit-background-clip: text; background-clip: text; color: transparent; }');
css.push('');
writeFileSync(join(dir, 'tokens.css'), css.join('\n'), 'utf8');

// ---------- tailwind.preset.js ----------
// 颜色/阴影指向 var()（随 tokens.css 主题翻转，需与 tokens.css 同用）；
// 字号/圆角/缓动等不随主题变的保持字面值。
const subEase = s => s
  .replace(/var\(--ease-standard\)/g, T.motion.ease.standard)
  .replace(/var\(--ease-spring\)/g, T.motion.ease.spring)
  .replace(/var\(--ease-sheet\)/g, T.motion.ease.sheet);
const V = name => `var(--${name})`;

const colors = {
  primary: {
    DEFAULT: V('color-primary'), hover: V('color-primary-hover'), foreground: V('color-primary-foreground'),
    soft: V('color-primary-soft'), tint: V('color-primary-tint'),
  },
  ios: Object.fromEntries(Object.entries(T.color.ios).map(([k]) => [kebab(k), V('color-ios-' + kebab(k))])),
  ink: {
    DEFAULT: V('color-ink'), hover: V('color-ink-hover'),
    disabled: V('color-ink-disabled'), 'dark-card': V('color-ink-dark-card'),
  },
  surface: Object.fromEntries(Object.entries(T.color.surface).map(([k]) => [kebab(k), V('color-surface-' + kebab(k))])),
  chart: Object.fromEntries(T.color.chart.map((_, i) => [String(i + 1), V('color-chart-' + (i + 1))])),
  fg: Object.fromEntries(Object.entries(T.color.text).map(([k]) => [kebab(k), V('text-' + kebab(k))])),
};
const fontSize = Object.fromEntries(Object.entries(T.fontSize).map(([k, s]) => [
  kebab(k), [s.size, { lineHeight: s.lineHeight, letterSpacing: s.tracking, fontWeight: String(s.weight) }],
]));
const radius = Object.fromEntries(Object.entries(T.radius).map(([k, v]) => [kebab(k), v]));
const shadow = Object.fromEntries(Object.entries(T.shadow).map(([k]) => [kebab(k), V('shadow-' + kebab(k))]));
const animation = Object.fromEntries(Object.entries(T.motion.animation).map(([k, v]) => [k, subEase(v)]));
const keyframes = T.motion.keyframes;

const preset = `/* tailwind.preset.js（生成物，勿手改）—— 来源：design-tokens.json
 * 用法（tailwind.config.js）：
 *   module.exports = { presets: [require('./tailwind.preset.js')], content: [...] };
 * 之后即可写 bg-primary rounded-card shadow-glass font-heading ease-spring animate-caret-blink 等语义类名。
 * ⚠ 颜色与阴影指向 var(--*)，需与 tokens.css 一起引入——这样暗色模式（跟随系统或 data-theme）
 *   对所有类名自动生效；darkMode 采用 [data-theme="dark"] 选择器策略，也可用 dark: 前缀写差异样式。
 * Tailwind v4 项目可不用本文件，直接在 CSS 里 @theme 引 design-tokens.json 的值。
 */
module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: ${J(colors)},
      fontFamily: {
        body: ${J(T.font.body)},
        heading: ${J(T.font.heading)},
        mono: ${J(T.font.mono)},
      },
      fontSize: ${J(fontSize)},
      borderRadius: ${J(radius)},
      boxShadow: ${J(shadow)},
      transitionTimingFunction: {
        standard: ${J(T.motion.ease.standard)},
        spring: ${J(T.motion.ease.spring)},
        sheet: ${J(T.motion.ease.sheet)},
      },
      maxWidth: {
        container: ${J(T.layout.container)},
        reading: ${J(T.layout.reading)},
      },
      screens: {
        nav: ${J(T.layout.breakpoints.nav)},
        wide: ${J(T.layout.breakpoints.wide)},
      },
      keyframes: ${J(keyframes)},
      animation: ${J(animation)},
    },
  },
};
`;
writeFileSync(join(dir, 'tailwind.preset.js'), preset, 'utf8');

const varCount = css.join('\n').split('\n').filter(l => l.trim().startsWith('--')).length;
console.log('✔ tokens.css        ', css.join('\n').length, 'bytes，浅色', countVars(lightVars), '变量 + 暗色覆盖', countVars(darkVars), '变量（双通道）');
console.log('✔ tailwind.preset.js', preset.length, 'bytes，颜色/阴影 = var() 引用 + darkMode selector');
function countVars(lines) { return lines.filter(l => l.trim().startsWith('--')).length; }
