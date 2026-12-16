/**
 * # 多层嵌套旭日图
 * @family SunburstChart
 * @group 构成与占比
 * @scenarios 旭日图, 多层嵌套, 套环图, 径向层级占比
 * @source Bundle Size Sunburst
 * @height 480
 *
 * 把多层级数据画成套环旭日图：内环是上一层，往外每一环是下一层，扇区角度就是占比。
 *
 * 要点：
 * - 示例用打包体积做数据：内环是依赖库，往外是目录和文件，同一依赖库整条分支同色，悬停显示可读的体积。
 * - 所有层级是一次铺开的：3.11.3 的 `SunburstChart` 没有内置下钻，需要点击下钻用 `treemap-bundle-size`。
 * - 数据已精简：上游从生成的 JSON 读取完整打包数据、再按文件路径归类到依赖库，这里换成写死的树（依赖库 → 目录 → 文件），只有叶子写字节数，`sumSize` 负责求和。
 * - 旭日图的 `data` 是单个根对象，根的 `value` 必须是总量；每个扇区的角度取自它自己的 `value`（不会由子节点求和），所以父节点的 `value` 要等于子节点之和，这一步在 `finalizeDisplayNode` 里完成。
 * - `toSunburstData` 把树整理成 `{ name, value, fill, children }`；每个节点的 `fill` 由 `getNodeFill` 按“依赖库色相 + 层级 + 同级排名”算出，层级越往外越亮，子节点先按体积降序排好再上色。
 * - `innerRadius={65} outerRadius={190}` 是像素值，容器不到 380px 见方时图会被裁掉；删掉 `outerRadius` 就自动用容器内切圆的半径。每一环的厚度 = (`outerRadius` − `innerRadius`) ÷ 层数。
 * - `label={false}`（3.11+）关掉默认的扇区名称；上游写的 `textOptions={{ fill: 'none' }}` 做的是同一件事，但 `textOptions` 已废弃。`<Tooltip formatter={getHumanReadableSize} />` 把提示框里的字节数格式化成 `1.50 KB`，函数参数要能接收 `formatter` 传来的 `number | string | 数组`，所以写成 `unknown`。
 * - `SunburstChart` 支持 `responsive`，配 `style={{ width: '100%', height: '100%' }}` 撑满父容器。
 */
import type { CSSProperties } from 'react';
import { SunburstChart, type SunburstData, Tooltip } from 'recharts';

type RawBundleNode = {
  name: string;
  // 叶子的字节数；分组不写，由子节点求和
  value?: number;
  children?: RawBundleNode[];
};

type SunburstDisplayNode = {
  name: string;
  value: number;
  fill: string;
  children?: SunburstDisplayNode[];
};

type ColorSeed = {
  hue: number;
  saturation: number;
  lightness: number;
};

// 一个入口文件打包后的体积构成（字节）。数据已精简：只保留 6 个顶层依赖和部分文件。
const bundleTree: RawBundleNode = {
  name: 'bundle',
  children: [
    {
      name: 'recharts',
      children: [
        {
          name: 'chart',
          children: [
            { name: 'generateCategoricalChart.tsx', value: 1310 },
            { name: 'Treemap.tsx', value: 1536 },
            { name: 'LineChart.tsx', value: 1105 },
            { name: 'PieChart.tsx', value: 812 },
          ],
        },
        {
          name: 'component',
          children: [
            { name: 'DefaultTooltipContent.tsx', value: 704 },
            { name: 'Tooltip.tsx', value: 1152 },
            { name: 'Legend.tsx', value: 640 },
          ],
        },
        {
          name: 'util',
          children: [
            { name: 'CartesianUtils.ts', value: 1433 },
            { name: 'DataUtils.ts', value: 1280 },
            { name: 'ChartUtils.ts', value: 1287 },
            { name: 'scale.ts', value: 1024 },
          ],
        },
      ],
    },
    {
      name: 'd3',
      children: [
        {
          name: 'd3-scale',
          children: [
            {
              name: 'src',
              children: [
                { name: 'linear.js', value: 704 },
                { name: 'band.js', value: 512 },
              ],
            },
          ],
        },
        {
          name: 'd3-shape',
          children: [
            {
              name: 'src',
              children: [
                {
                  name: 'curve',
                  children: [
                    { name: 'curveMonotoneX.js', value: 768 },
                    { name: 'curveLinear.js', value: 512 },
                  ],
                },
                { name: 'line.js', value: 384 },
                { name: 'arc.js', value: 640 },
              ],
            },
          ],
        },
        {
          name: 'd3-array',
          children: [
            { name: 'ticks.js', value: 896 },
            { name: 'bisect.js', value: 256 },
          ],
        },
      ],
    },
    {
      name: 'react',
      children: [
        { name: 'react-dom', value: 2048 },
        { name: 'scheduler', value: 1024 },
        { name: 'use-sync-external-store', value: 512 },
      ],
    },
    {
      name: 'redux',
      children: [
        { name: '@reduxjs/toolkit', value: 1792 },
        { name: 'react-redux', value: 1152 },
      ],
    },
    {
      name: 'es-toolkit',
      children: [
        { name: 'compat/get.js', value: 640 },
        { name: 'compat/isEqual.js', value: 896 },
      ],
    },
    {
      name: 'example',
      children: [{ name: 'IndexLineChart.tsx', value: 1024 }],
    },
  ],
};

// 每个依赖库一个色相（HSL）
const libraryColorSeeds: Record<string, ColorSeed> = {
  recharts: { hue: 145, saturation: 46, lightness: 40 },
  d3: { hue: 210, saturation: 66, lightness: 45 },
  redux: { hue: 270, saturation: 46, lightness: 50 },
  react: { hue: 194, saturation: 70, lightness: 47 },
  example: { hue: 32, saturation: 78, lightness: 52 },
  'es-toolkit': { hue: 18, saturation: 70, lightness: 49 },
};

const bundleInfo = {
  examplePath: 'www/src/views/IndexView/IndexLineChart.tsx',
  minifiedGzipBytes: 7168,
};

const containerStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
};

const summaryGridStyle: CSSProperties = {
  display: 'grid',
  gap: '0.75rem',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
};

const summaryCardStyle: CSSProperties = {
  border: '1px solid #d0d7de',
  borderRadius: '0.75rem',
  padding: '0.75rem 1rem',
  backgroundColor: '#fafafa',
};

const detailTextStyle: CSSProperties = {
  display: 'block',
  opacity: 0.8,
  wordBreak: 'break-word',
};

const chartBoxStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function hashString(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash);
}

function getLibraryColorSeed(libraryFamily: string): ColorSeed {
  const predefinedColor = libraryColorSeeds[libraryFamily];
  if (predefinedColor != null) {
    return predefinedColor;
  }

  return {
    hue: hashString(libraryFamily) % 360,
    saturation: 44 + (hashString(`${libraryFamily}-s`) % 18),
    lightness: 42 + (hashString(`${libraryFamily}-l`) % 8),
  };
}

// 同一个库共用色相；层级越深越亮，同级按排名微调明度，再加一点哈希抖动让相邻扇区不完全同色
function getNodeFill(
  libraryFamily: string,
  name: string,
  depth: number,
  siblingIndex: number,
  siblingCount: number,
): string {
  const baseColor = getLibraryColorSeed(libraryFamily);
  const siblingPosition = siblingCount > 1 ? siblingIndex / (siblingCount - 1) - 0.5 : 0;
  const lightnessOffset = siblingPosition * 16 + depth * 6 + ((hashString(name) % 5) - 2);
  const saturationOffset = -depth * 4 + ((hashString(`${name}-sat`) % 5) - 2);

  return `hsl(${baseColor.hue} ${clamp(baseColor.saturation + saturationOffset, 28, 82)}% ${clamp(baseColor.lightness + lightnessOffset, 24, 78)}%)`;
}

// 叶子写字节数，分组的体积由子节点求和
function sumSize(node: RawBundleNode): number {
  return node.children?.reduce((total, child) => total + sumSize(child), 0) ?? node.value ?? 0;
}

// 子节点按体积降序排列，并给每个节点算好颜色
function finalizeDisplayNode(
  node: RawBundleNode,
  libraryFamily: string,
  depth: number,
  siblingIndex: number,
  siblingCount: number,
): SunburstDisplayNode {
  const sortedChildren = [...(node.children ?? [])].sort((left, right) => sumSize(right) - sumSize(left));

  return {
    name: node.name,
    value: sumSize(node),
    fill: getNodeFill(libraryFamily, node.name, depth, siblingIndex, siblingCount),
    children:
      sortedChildren.length > 0
        ? sortedChildren.map((child, index) =>
            finalizeDisplayNode(child, libraryFamily, depth + 1, index, sortedChildren.length),
          )
        : undefined,
  };
}

// 根节点的 value 是总量；第一环是各个依赖库，按体积降序排列，每个库用自己的名字查色相
function buildSunburstDisplayData(tree: RawBundleNode): SunburstDisplayNode {
  const topLevelLibraries = [...(tree.children ?? [])].sort((left, right) => sumSize(right) - sumSize(left));

  return {
    name: tree.name,
    value: sumSize(tree),
    fill: 'hsl(210 20% 92%)',
    children: topLevelLibraries.map((libraryNode, index) =>
      finalizeDisplayNode(libraryNode, libraryNode.name, 0, index, topLevelLibraries.length),
    ),
  };
}

// SunburstChart 只读取 name / value / fill / children
function toSunburstData(node: SunburstDisplayNode): SunburstData {
  return {
    name: node.name,
    value: node.value,
    fill: node.fill,
    children: node.children?.map(child => toSunburstData(child)),
  };
}

// formatter 收到的值类型是 number | string | readonly array，所以参数写成 unknown
function getHumanReadableSize(sizeInBytesVal: unknown): string {
  if (sizeInBytesVal == null) {
    return '';
  }
  const sizeInBytes = Number(sizeInBytesVal);
  if (sizeInBytes < 1024) {
    return `${sizeInBytes} B`;
  }

  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = sizeInBytes;
  let unitIndex = -1;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(2)} ${units[unitIndex]}`;
}

const sunburstData = toSunburstData(buildSunburstDisplayData(bundleTree));

export default function SunburstBundleSize() {
  return (
    <div style={containerStyle}>
      <div style={summaryGridStyle}>
        <div style={summaryCardStyle}>
          <strong>Measured entry</strong>
          <span style={detailTextStyle}>
            <code>{bundleInfo.examplePath}</code>
          </span>
        </div>
        <div style={summaryCardStyle}>
          <strong>Tree-shaken total</strong>
          <span style={detailTextStyle}>{getHumanReadableSize(sumSize(bundleTree))}</span>
        </div>
        <div style={summaryCardStyle}>
          <strong>Minified + gzip</strong>
          <span style={detailTextStyle}>{getHumanReadableSize(bundleInfo.minifiedGzipBytes)}</span>
        </div>
      </div>
      <div style={chartBoxStyle}>
        <SunburstChart
          responsive
          style={{ width: '100%', height: '100%' }}
          data={sunburstData}
          innerRadius={65}
          outerRadius={190}
          label={false}
          stroke="#ffffff"
        >
          <Tooltip formatter={getHumanReadableSize} />
        </SunburstChart>
      </div>
    </div>
  );
}
