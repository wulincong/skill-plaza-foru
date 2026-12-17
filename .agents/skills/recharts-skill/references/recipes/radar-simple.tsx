/**
 * # 基础雷达图
 * @family RadarChart
 * @group 多维画像
 * @scenarios 雷达图, 多维对比, 能力模型, 综合评分
 * @source Simple Radar Chart
 *
 * 把多个维度的得分画成一张雷达图，一眼看出对象在各维度上的强弱。
 *
 * 要点：
 * - 数据是“每个维度一行”：`subject` 是维度名，`A`、`B` 是各对象在这一维的得分。`<PolarAngleAxis dataKey="subject" />` 把维度名摆在圆周上，
 *   每个 `<Radar dataKey="A" />` 用同一列的数值画一个多边形。
 * - 想对比多个对象就多写几个 `<Radar />`，并加 `<Legend />` 区分，见 `radar-domain`；数据里已经留了 `B` 列。
 * - 径向轴默认从 0 到数据的最大值（自动取整）。评分制场景要把量程固定成满分，用 `<PolarRadiusAxis domain={[0, 满分]} />`。
 * - `outerRadius="80%"` 是雷达半径占图表短边的比例，`cx` / `cy` 默认居中。父容器是扁长矩形时雷达受高度限制会偏小，给它接近正方形的父容器效果最好。
 * - `fillOpacity={0.6}` 让多个多边形叠在一起时能互相看见。
 */
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts';

const data = [
  { subject: 'Math', A: 120, B: 110, fullMark: 150 },
  { subject: 'Chinese', A: 98, B: 130, fullMark: 150 },
  { subject: 'English', A: 86, B: 130, fullMark: 150 },
  { subject: 'Geography', A: 99, B: 100, fullMark: 150 },
  { subject: 'Physics', A: 85, B: 90, fullMark: 150 },
  { subject: 'History', A: 65, B: 85, fullMark: 150 },
];

export default function RadarSimple() {
  return (
    <RadarChart
      responsive
      outerRadius="80%"
      data={data}
      margin={{ top: 20, left: 20, right: 20, bottom: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <PolarGrid />
      <PolarAngleAxis dataKey="subject" />
      <PolarRadiusAxis />
      <Radar name="Mike" dataKey="A" stroke="#8884d8" fill="#8884d8" fillOpacity={0.6} />
    </RadarChart>
  );
}
