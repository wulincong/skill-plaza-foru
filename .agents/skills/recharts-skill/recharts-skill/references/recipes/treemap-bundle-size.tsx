/**
 * # 可点击下钻的矩形树图
 * @family TreeMap
 * @group 构成与占比
 * @scenarios 下钻, 点击展开, 层级钻取, 面包屑
 * @source Bundle Size Treemap
 * @height 420
 *
 * 点击矩形逐级下钻查看子层级，底部的面包屑可以回到任意上级。
 *
 * 要点：
 * - 下钻靠 `type="nest"`：先只铺开第一层，点哪个分组就放大到它的子节点。示例用打包体积做数据，每个矩形显示名称和可读的体积。
 * - 数据已精简：上游从生成的 JSON 读取完整打包数据、再按文件路径归类到依赖库，这里换成写死的树（依赖库 → 目录 → 文件），只有叶子写字节数。
 * - 下钻和面包屑是 `type="nest"` 内置的，不用自己写状态：点击带 `children` 的矩形，它就成为新的根并重新布局，底部留 30px 放可点击的面包屑。下钻状态存在组件内部，`data` 的引用一变（或容器尺寸变化）就退回第一层，所以数据要用模块级常量或 `useMemo` 保持稳定。
 * - `content` 收到每个矩形的 `x / y / width / height / depth / name / value` 等信息并返回 SVG 元素：`value` 是子节点面积之和，`fill` 取自数据节点上的 `fill` 字段（没有则退回 `<Treemap fill>`）。示例按矩形大小决定画不画名称和数值，避免文字溢出。
 * - 颜色由 `finalizeDisplayNode` 生成：同一个顶层分组共用一个色相（`libraryColorSeeds`），层级越深越亮，同级按大小排名微调明度；子节点先按体积降序排好再上色。
 * - `getHumanReadableSize` 把字节数格式化成 `1.50 KB` 这样的文本，用在矩形里的数值上；`<Tooltip />` 显示的是原始数值，想统一成可读体积给它加 `formatter`（见 `sunburst-bundle-size`）。
 */
import type { CSSProperties } from 'react';
import { Treemap, type TreemapNode, Tooltip } from 'recharts';

type RawBundleNode = {
  name: string;
  // 叶子的字节数；分组不写，由子节点求和
  value?: number;
  children?: RawBundleNode[];
};

type TreemapDisplayNode = {
  name: string;
  value: number;
  fill: string;
  children?: TreemapDisplayNode[];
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

// 同一个库共用色相；层级越深越亮，同级按排名微调明度，再加一点哈希抖动让相邻矩形不完全同色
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
): TreemapDisplayNode {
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

// 顶层是各个依赖库，按体积降序排列；每个库用自己的名字查色相
function buildTreemapDisplayData(tree: RawBundleNode): TreemapDisplayNode[] {
  const topLevelLibraries = [...(tree.children ?? [])].sort((left, right) => sumSize(right) - sumSize(left));

  return topLevelLibraries.map((libraryNode, index) =>
    finalizeDisplayNode(libraryNode, libraryNode.name, 0, index, topLevelLibraries.length),
  );
}

function getHumanReadableSize(sizeInBytes: number): string {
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

type CustomizedTreemapNode = TreemapNode & {
  readonly fill?: string;
};

function renderCustomizedTreemapNode(props: CustomizedTreemapNode) {
  const { x = 0, y = 0, width = 0, height = 0, depth = 0, name, fill = '#8884d8' } = props;

  if (width <= 1 || height <= 1) {
    return <g />;
  }

  const canRenderLabel = width > 72 && height > 26;
  const canRenderValue = width > 112 && height > 42;
  const fontSize = depth === 0 ? 15 : 12;
  const strokeWidth = depth === 0 ? 2 : 1;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        stroke="#ffffff"
        strokeWidth={strokeWidth}
        rx={4}
      />
      {canRenderLabel ? (
        <text x={x + 8} y={y + 18} fill="#fff" fontSize={fontSize} fontWeight={depth === 0 ? 700 : 500}>
          {name}
        </text>
      ) : null}
      {canRenderValue ? (
        <text x={x + 8} y={y + 34} fill="rgba(255, 255, 255, 0.85)" fontSize={11}>
          {getHumanReadableSize(props.value)}
        </text>
      ) : null}
    </g>
  );
}

// 模块级常量：引用稳定，不会让 Treemap 的下钻状态重置
const treemapData = buildTreemapDisplayData(bundleTree);

export default function TreemapBundleSize() {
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
        <Treemap
          style={{ width: '100%', height: '100%' }}
          data={treemapData}
          dataKey="value"
          nameKey="name"
          aspectRatio={4 / 3}
          stroke="#fff"
          fill="#2f855a"
          type="nest"
          content={renderCustomizedTreemapNode}
        >
          <Tooltip />
        </Treemap>
      </div>
    </div>
  );
}
