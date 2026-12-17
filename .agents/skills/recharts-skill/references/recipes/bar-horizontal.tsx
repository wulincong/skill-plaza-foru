/**
 * # 条形图（横向柱状图）
 * @family BarChart
 * @group 类别比较与排名
 * @scenarios 条形图, 横向柱状图, 排名榜, 长标签, 类别对比
 * @source 补充（非官方示例）
 *
 * 柱子横向排列的柱状图，适合排名榜和类别名较长的场景。
 *
 * 要点：
 * - 官方示例页没有横向柱状图，此配方按官方 3.x 写法补齐。
 * - `layout="vertical"` 表示“类目轴竖直放置”：此时 `<XAxis type="number" />`、`<YAxis type="category" dataKey="..." />`，两个轴的角色互换。
 * - 排名榜要控制顺序：类目轴自下而上排列，示例把数据按升序排好，让最大值显示在最上面；想反过来就把数据降序排，或给 YAxis 设 `reversed`。
 * - `<YAxis type="category" width="auto" />` 让左侧类目标签的宽度自适应。
 * - `radius={[0, 6, 6, 0]}` 只圆角右端；`<LabelList position="right" />` 在柱子末尾显示数值。
 */
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Direct', visits: 4000 },
  { name: 'Organic Search', visits: 3000 },
  { name: 'Referral', visits: 2000 },
  { name: 'Social', visits: 2780 },
  { name: 'Email', visits: 1890 },
].sort((a, b) => a.visits - b.visits); // 自下而上排列，所以升序让最大值在最上面

export default function BarHorizontal() {
  return (
    <BarChart
      responsive
      layout="vertical"
      data={data}
      margin={{ top: 5, right: 40, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis type="number" stroke="#52525b" />
      <YAxis type="category" dataKey="name" width="auto" stroke="#52525b" />
      <Bar dataKey="visits" fill="#8884d8" radius={[0, 6, 6, 0]} barSize={22}>
        <LabelList dataKey="visits" position="right" fill="#3f3f46" fontSize={12} />
      </Bar>
    </BarChart>
  );
}
