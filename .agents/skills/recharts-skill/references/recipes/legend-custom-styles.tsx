/**
 * # 自定义图例样式
 * @family BarChart
 * @group 视觉与动画
 * @scenarios 自定义图例, 图例图标, 图例样式, iconType
 * @source Custom Legend Styles
 *
 * 自定义图例的图标形状与字体样式。
 *
 * 要点：
 * - `iconType` 换图标（示例换成 `line`），`iconSize` 调大小，`wrapperStyle` 和 `labelStyle` 分别管图例容器和图例文字。
 * - `iconType` 默认跟随系列类型（柱状图是 `rect`、折线图是 `line`）；可选 `line` / `plainline` / `square` / `rect` / `circle` / `cross` / `diamond` / `star` / `triangle` / `wye`。要完全自定义图标，用 `content` 传自己的图例组件，从 `payload[i].color` 取系列颜色自己画。
 * - `iconSize`（默认 14）只是图标外框的边长，文字不会跟着变大；想让图标和文字一起放大，要同时改 `labelStyle.fontSize`。
 * - `wrapperStyle` 作用于图例的外层 `div`，示例的底色、边框、圆角、内边距都画在这一层；`labelStyle` 作用于每个图例项的文字，不写颜色时默认取系列颜色，示例统一改成了 `#333`。
 * - `inactiveColor` 是系列被隐藏（`hide`）时图标和文字的颜色，默认 `#ccc`。
 * - 定位用 `position="bottom"`（3.10+）；上游示例写的是 3.10 之前的 `align="center" verticalAlign="bottom"`，其中 `align` 已废弃（见 `legend-position`）。
 */
import type { CSSProperties } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis } from 'recharts';

const customWrapperStyle: CSSProperties = {
  backgroundColor: '#f7f8fa',
  border: '2px solid #4a90d9',
  borderRadius: 8,
  paddingTop: '10px',
  paddingBottom: '10px',
  paddingLeft: '16px',
  paddingRight: '16px',
};

const customLabelStyles: CSSProperties = {
  color: '#333',
  fontWeight: 'bold',
  fontSize: 14,
  textTransform: 'capitalize',
};

// 与官方示例 generateMockData(6, 99) 的输出相同（种子固定，结果确定）
const data = [
  { label: 'Iter: 0', x: 199, y: 603 },
  { label: 'Iter: 1', x: 176, y: 637 },
  { label: 'Iter: 2', x: 159, y: 581 },
  { label: 'Iter: 3', x: 240, y: 557 },
  { label: 'Iter: 4', x: 116, y: 764 },
  { label: 'Iter: 5', x: 212, y: 742 },
];

export default function LegendCustomStyles() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 10, right: 10, left: 10, bottom: 30 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="label" />
      <YAxis domain={[0, 'dataMax + 20']} />
      <Legend
        wrapperStyle={customWrapperStyle}
        iconSize={20}
        iconType="line"
        inactiveColor="#aaa"
        labelStyle={customLabelStyles}
        position="bottom"
      />
      <Bar dataKey="x" fill="#8884d8" name="Series A" />
      <Bar dataKey="y" fill="#82ca9d" name="Series B" />
    </BarChart>
  );
}
