/**
 * # Tooltip 样式定制
 * @family BarChart
 * @group 视觉与动画
 * @scenarios 提示框样式, contentStyle, itemStyle, labelStyle
 * @source Tooltip Style
 *
 * 用 `contentStyle` / `itemStyle` / `labelStyle` 分别定制提示框、数据行和标题的样式。
 *
 * 要点：
 * - 三者都是普通的 CSS 属性对象（`CSSProperties`），直接写内联样式，不用写 CSS 文件。
 * - 命名陷阱：在 Tooltip 里 `labelStyle` 管的是**标题**、`itemStyle` 管的是每个数据项；而在 Legend 里 `labelStyle` 管的是每个图例项（见 `legend-custom-styles`）。
 * - 三个属性都是普通的 CSS 属性对象（`CSSProperties`），直接写内联样式；想改外层定位、加 `box-shadow` 用 `wrapperStyle`，想彻底接管结构用 `content`（见 `tooltip-custom-content`）。
 * - 只改文本不用动样式：`labelFormatter` 改标题，`formatter` 改每个数据项的值（返回 `[值, 名称]` 可以连名称一起改），`separator` 是名称和值之间的分隔符。
 * - `active` 让提示框在鼠标移开后保持显示，`defaultIndex={3}` 让它一打开就停在第 4 个类目上——示例是为了方便看清样式才这么写的，项目里按需删除。
 * - `<YAxis domain={[0, 'dataMax + 20']} />` 在柱子上方留出空间，提示框不容易超出图表。
 */
import type { CSSProperties } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const customContentStyles: CSSProperties = {
  backgroundColor: '#2d2d2d',
  border: '2px solid #ff6b35',
  borderRadius: 8,
  color: '#fff',
};

const customItemStyles: CSSProperties = {
  color: '#ff6b35',
  fontWeight: 'bold',
  fontSize: 14,
  paddingTop: 6,
  paddingBottom: 6,
  borderBottom: '1px dashed #555',
};

const customLabelStyles: CSSProperties = {
  color: '#6bff35',
  fontWeight: 'bold',
  fontSize: 16,
  textTransform: 'uppercase',
};

// 与官方示例 generateMockData(5, 42) 的输出相同（种子固定，结果确定）
const data = [
  { label: 'Iter: 0', x: 124, y: 463 },
  { label: 'Iter: 1', x: 191, y: 498 },
  { label: 'Iter: 2', x: 179, y: 612 },
  { label: 'Iter: 3', x: 181, y: 683 },
  { label: 'Iter: 4', x: 279, y: 419 },
];

export default function TooltipStyles() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 10, right: 10, left: 10, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="label" />
      <YAxis domain={[0, 'dataMax + 20']} />
      <Tooltip
        // Keep tooltip visible after mouseOut to make it easy to inspect
        active
        defaultIndex={3}
        labelFormatter={label => `Label: ${label}`}
        contentStyle={customContentStyles}
        itemStyle={customItemStyles}
        labelStyle={customLabelStyles}
      />
      <Bar dataKey="x" fill="#8884d8" name="Series A" />
      <Bar dataKey="y" fill="#82ca9d" name="Series B" />
    </BarChart>
  );
}
