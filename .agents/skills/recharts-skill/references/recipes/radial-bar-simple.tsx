/**
 * # 径向柱状图（进度 / 评分）
 * @family RadialBarChart
 * @group 目标·阈值·进度
 * @scenarios 完成率, 进度, 评分, 百分比圆环, gauge
 * @source Simple Radial Bar Chart
 *
 * 用圆弧柱表示完成率、得分等百分比指标。
 *
 * 要点：
 * - 数据里每个对象是一根同心圆弧：`uv` 是数值（这里本身就是百分比），`name` 显示在图例里。数值轴默认从 0 开始、上限按数据自动取整，
 *   所以数值最大的一根接近占满一圈。要严格按 0–100% 画，就加 `<PolarAngleAxis domain={[0, 100]} />`。
 * - `startAngle` / `endAngle` 决定弧的总角度，默认 0 → 360 是整圈；做成仪表盘的半圆用 `<RadialBarChart startAngle={180} endAngle={-180} />`。
 * - `cx="30%"` 把圆心移到左侧，右边留给图例；`barSize={14}` 是每根弧的粗细；`innerRadius` 可以把中间掏空成环。
 * - `<RadialBar background />` 给每根弧画一圈满长的浅色底轨；`label={{ position: 'insideStart', fill: '#fff' }}` 把数值写在弧的起点内侧。
 * - 每根弧的颜色来自数据项上的 `fill` 字段（Recharts 允许把 SVG 属性写在数据里），图例会自动用同样的颜色。
 */
import { Legend, RadialBar, RadialBarChart, Tooltip } from 'recharts';

const data = [
  { name: '18-24', uv: 31.47, pv: 2400, fill: '#8884d8' },
  { name: '25-29', uv: 26.69, pv: 4567, fill: '#83a6ed' },
  { name: '30-34', uv: 15.69, pv: 1398, fill: '#8dd1e1' },
  { name: '35-39', uv: 8.22, pv: 9800, fill: '#82ca9d' },
  { name: '40-49', uv: 8.63, pv: 3908, fill: '#a4de6c' },
  { name: '50+', uv: 2.63, pv: 4800, fill: '#d0ed57' },
  { name: 'unknown', uv: 6.67, pv: 4800, fill: '#ffc658' },
];

const legendStyle = {
  top: '50%',
  right: 0,
  transform: 'translate(0, -50%)',
  lineHeight: '24px',
};

export default function RadialBarSimple() {
  return (
    <RadialBarChart
      responsive
      cx="30%"
      barSize={14}
      data={data}
      style={{ width: '100%', height: '100%' }}
    >
      <RadialBar label={{ position: 'insideStart', fill: '#fff' }} background dataKey="uv" />
      <Legend iconSize={10} layout="vertical" verticalAlign="middle" wrapperStyle={legendStyle} />
      <Tooltip />
    </RadialBarChart>
  );
}
