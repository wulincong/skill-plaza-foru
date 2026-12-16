/**
 * # 自定义动画散点图
 * @family ScatterChart
 * @group 视觉与动画
 * @scenarios 自定义动画, 入场动画, 散点动画, animationInterpolateFn
 * @source Custom Animation
 *
 * 用 `animationInterpolateFn` 实现散点的自定义动画。
 *
 * 要点：
 * - `animationInterpolateFn(items, t)`（Recharts ≥ 3.9）替换默认插值。`items` 是带状态的差分列表：`matched` 同时有 `prev` 和 `next`，`added` 只有 `next`，`removed` 只有 `prev`；首次渲染（入场动画）时为 `null`。
 * - `t` 是 0→1 的归一化进度。函数返回“这一帧要画的点”：可以把一个点拆成旧点淡出 + 新点淡入，也可以往点上附加 `opacity`、改 `size`，默认的符号渲染会把这些字段当成 SVG 属性用掉。
 * - `t === 1` 时必须把 `removed` 的点剔除，否则动画结束后被删除的点还会留在图上。
 * - 三种策略对比：`crossfade` 原地交叉淡入淡出；`staggeredCrossfade` 按下标逐个错开；`popCrossfade` 再叠加 `size` 的平方缩放，像“弹出”。
 * - 上方工具条对应官方示例的控件：给图表换 `key` 让它重新挂载，即可重播入场动画；切换数据集触发的是“数据更新动画”，只有这时才能看到新旧点的匹配过程。`animationDuration` 取官方默认值 1500ms。
 */
import { useState } from 'react';
import { CartesianGrid, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { AnimationInterpolateFn, CartesianLayout, ScatterPointItem } from 'recharts';

const dataA = [
  { label: 'Iter: 0', x: 124, y: 463, z: 1412 },
  { label: 'Iter: 1', x: 191, y: 498, z: 1333 },
  { label: 'Iter: 2', x: 179, y: 612, z: 1141 },
  { label: 'Iter: 3', x: 181, y: 683, z: 1060 },
  { label: 'Iter: 4', x: 279, y: 419, z: 1909 },
  { label: 'Iter: 5', x: 148, y: 504, z: 1912 },
  { label: 'Iter: 6', x: 124, y: 471, z: 1862 },
  { label: 'Iter: 7', x: 108, y: 668, z: 1174 },
  { label: 'Iter: 8', x: 273, y: 627, z: 1934 },
  { label: 'Iter: 9', x: 133, y: 639, z: 1409 },
];

const dataB = [
  { label: 'Iter: 0', x: 199, y: 603, z: 1208 },
  { label: 'Iter: 1', x: 176, y: 637, z: 1333 },
  { label: 'Iter: 2', x: 159, y: 581, z: 1446 },
  { label: 'Iter: 3', x: 240, y: 557, z: 1221 },
  { label: 'Iter: 4', x: 116, y: 764, z: 1987 },
  { label: 'Iter: 5', x: 212, y: 742, z: 1447 },
  { label: 'Iter: 6', x: 183, y: 425, z: 1913 },
  { label: 'Iter: 7', x: 144, y: 541, z: 1207 },
  { label: 'Iter: 8', x: 161, y: 747, z: 1490 },
  { label: 'Iter: 9', x: 280, y: 574, z: 1940 },
];

const ANIMATION_DURATION = 1500;

type AnimatedScatterPoint = ScatterPointItem & { opacity?: number };

const crossfade: AnimationInterpolateFn<ScatterPointItem, CartesianLayout> = (items, animationElapsedTime) => {
  if (items == null) return [];
  if (animationElapsedTime === 1) return items.flatMap(item => (item.status === 'removed' ? [] : [item.next]));
  const result: AnimatedScatterPoint[] = [];
  for (const item of items) {
    if (item.status === 'matched') {
      result.push({ ...item.prev, opacity: 1 - animationElapsedTime });
      result.push({ ...item.next, opacity: animationElapsedTime });
    } else if (item.status === 'added') {
      result.push({ ...item.next, opacity: animationElapsedTime });
    } else {
      result.push({ ...item.prev, opacity: 1 - animationElapsedTime });
    }
  }
  return result;
};

const staggeredCrossfade: AnimationInterpolateFn<ScatterPointItem, CartesianLayout> = (items, animationElapsedTime) => {
  if (items == null) return [];
  if (animationElapsedTime === 1) return items.flatMap(item => (item.status === 'removed' ? [] : [item.next]));
  const count = items.length;
  const result: AnimatedScatterPoint[] = [];
  items.forEach((item, index) => {
    if (item.status === 'matched' || item.status === 'added') {
      const delay = index / count;
      const progress = Math.max(0, Math.min(1, (animationElapsedTime - delay) / (1 - delay)));
      result.push({ ...item.next, opacity: progress });
    }
    if (item.status === 'matched' || item.status === 'removed') {
      const reverseIndex = count - 1 - index;
      const delay = reverseIndex / count;
      const progress = Math.max(0, Math.min(1, (animationElapsedTime - delay) / (1 - delay)));
      result.push({ ...item.prev, opacity: 1 - progress });
    }
  });
  return result;
};

const popCrossfade: AnimationInterpolateFn<ScatterPointItem, CartesianLayout> = (items, animationElapsedTime) => {
  if (items == null) return [];
  if (animationElapsedTime === 1) return items.flatMap(item => (item.status === 'removed' ? [] : [item.next]));
  const result: AnimatedScatterPoint[] = [];
  for (const item of items) {
    if (item.status === 'matched' || item.status === 'added') {
      const { next } = item;
      result.push({
        ...next,
        opacity: animationElapsedTime,
        size: next.size * animationElapsedTime * animationElapsedTime,
      });
    }
    if (item.status === 'matched' || item.status === 'removed') {
      const { prev } = item;
      result.push({
        ...prev,
        opacity: 1 - animationElapsedTime,
        size: prev.size * (1 - animationElapsedTime) * (1 - animationElapsedTime),
      });
    }
  }
  return result;
};

const animationOptions = {
  crossfade: { label: '交叉淡入淡出', fn: crossfade },
  staggered: { label: '逐点错开', fn: staggeredCrossfade },
  pop: { label: '缩放 + 淡入淡出', fn: popCrossfade },
} as const;

type AnimationStyle = keyof typeof animationOptions;

export default function ScatterCustomAnimation() {
  // 官方示例控件的默认状态：crossfade、1500ms、数据集 A
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>('crossfade');
  const [dataSet, setDataSet] = useState<'a' | 'b'>('a');
  const [replayKey, setReplayKey] = useState(0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingBottom: 8, fontSize: 13 }}>
        <button type="button" onClick={() => setReplayKey(key => key + 1)}>
          重播入场动画
        </button>
        <button type="button" onClick={() => setDataSet(current => (current === 'a' ? 'b' : 'a'))}>
          切换数据集（当前：{dataSet.toUpperCase()}）
        </button>
        <label>
          动画策略{' '}
          <select value={animationStyle} onChange={event => setAnimationStyle(event.target.value as AnimationStyle)}>
            {Object.entries(animationOptions).map(([value, option]) => (
              <option key={value} value={value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ScatterChart
          key={replayKey}
          responsive
          style={{ width: '100%', height: '100%' }}
          margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="x" name="x" type="number" stroke="#52525b" />
          <YAxis dataKey="y" name="y" type="number" stroke="#52525b" />
          <ZAxis dataKey="z" range={[1, 1000]} domain={['dataMin', 'dataMax']} />
          <Tooltip cursor={{ strokeDasharray: '3 3' }} />
          <Scatter
            name="Data"
            data={dataSet === 'a' ? dataA : dataB}
            fill="#8884d8"
            fillOpacity={0.85}
            animationDuration={ANIMATION_DURATION}
            animationInterpolateFn={animationOptions[animationStyle].fn}
          />
        </ScatterChart>
      </div>
    </div>
  );
}
