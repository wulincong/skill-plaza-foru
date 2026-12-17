/**
 * # 大数据量散点图
 * @family ScatterChart
 * @group 数据缺失与性能
 * @scenarios 大数据量, 性能, 上千点, 密度
 * @source Scatter Chart with many points (performance test)
 *
 * 渲染上千个点，用于评估散点图性能。
 *
 * 要点：
 * - 100 个 `<Scatter>` × 10 个点 = 1000 个点，按 `passed` 分成红绿两色；想加压就把 `COUNT_OF_SCATTER_ELEMENTS` 或 `POINTS_PER_SCATTER` 调大。
 * - `isAnimationActive={false}`：点很多时入场动画是最大的性能开销，数据量大的图建议直接关掉。
 * - 数据用确定性的线性同余伪随机数生成，算法和种子（42）与官方示例一致，不调用 `Math.random`，每次渲染完全相同。
 * - `strokeWidth={4}` 只是压测用的额外绘制负担，实际项目按需删除。
 * - 坑：轴上写死的数字 `domain` 在没开 `allowDataOverflow` 时只会被数据范围撑大，不会裁掉数据。官方源码 X 轴的 `domain={[0, 1]}` 因此没有效果，这里已去掉。
 */
import { CartesianGrid, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';

const COUNT_OF_SCATTER_ELEMENTS = 100;
const POINTS_PER_SCATTER = 10;

/** 确定性伪随机数生成器（线性同余），每次调用返回一个 0–65536 的整数。 */
function createRandom(seed: number) {
  const modulus = 2 ** 16 + 1;
  let x = seed;
  return () => {
    x = (75 * x + 74) % modulus;
    return x;
  };
}

const between = (next: () => number, min: number, max: number) => next() % (max - min) + min;

const next = createRandom(42);

const datasets = Array.from({ length: COUNT_OF_SCATTER_ELEMENTS }, (_, i) => {
  const passed = between(next, 0, 10) > 5;
  return {
    name: `line-${i}`,
    passed,
    points: Array.from({ length: POINTS_PER_SCATTER }, () => ({
      x: between(next, 0, 100),
      y: between(next, 0, 100),
      z: between(next, 0, 100),
    })),
  };
});

export default function ScatterPerformance() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" />
      <XAxis dataKey="x" type="number" unit="m" stroke="#52525b" />
      <YAxis dataKey="y" type="number" unit="m" domain={[0, 100]} stroke="#52525b" />
      <ZAxis dataKey="z" range={[0, 100]} />
      <Tooltip />

      {datasets.map(line => (
        <Scatter
          key={line.name}
          data={line.points}
          fill={line.passed ? '#22c55e' : '#ef4444'}
          isAnimationActive={false}
          name={line.name}
          strokeWidth={4}
        />
      ))}
    </ScatterChart>
  );
}
