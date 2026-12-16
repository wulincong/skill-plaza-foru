/**
 * # 指定量程的雷达图
 * @family RadarChart
 * @group 多维画像
 * @scenarios 指定量程, domain, 固定满分
 * @source Specified Domain Radar Chart
 *
 * 用 `domain` 固定径向轴的量程，例如把满分固定成 150，让得分和满分直接可比。
 *
 * 要点：
 * - `<PolarRadiusAxis domain={[0, 150]} />` 把径向轴钉死在 0–150：量程不随数据变化，不同对象、不同次测评的图可以直接叠在一起比较。
 *   不写 `domain` 则按数据的最大值自动定量程，每张图的最外圈含义可能不同。
 * - 量程固定后，最外圈网格就是满分，一眼看出每个维度离满分还差多少。
 * - `angle={30}` 让刻度数字沿着 30° 方向的那条轴线摆放，避开维度名；不写则贴在 0° 方向（正右方）。
 * - 多个对象各写一个 `<Radar />`，`name` 会显示在 `<Legend />` 和 Tooltip 里。
 * - 数据里的 `fullMark` 列只是给人看的元信息，Recharts 不会自动使用它，量程要手动写进 `domain`。
 */
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts';

const data = [
  { subject: 'Math', A: 120, B: 110, fullMark: 150 },
  { subject: 'Chinese', A: 98, B: 130, fullMark: 150 },
  { subject: 'English', A: 86, B: 130, fullMark: 150 },
  { subject: 'Geography', A: 99, B: 100, fullMark: 150 },
  { subject: 'Physics', A: 85, B: 90, fullMark: 150 },
  { subject: 'History', A: 65, B: 85, fullMark: 150 },
];

export default function RadarDomain() {
  return (
    <RadarChart
      responsive
      outerRadius="80%"
      data={data}
      style={{ width: '100%', height: '100%' }}
    >
      <PolarGrid />
      <PolarAngleAxis dataKey="subject" />
      <PolarRadiusAxis angle={30} domain={[0, 150]} />
      <Radar name="Mike" dataKey="A" stroke="#8884d8" fill="#8884d8" fillOpacity={0.6} />
      <Radar name="Lily" dataKey="B" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.6} />
      <Legend />
    </RadarChart>
  );
}
