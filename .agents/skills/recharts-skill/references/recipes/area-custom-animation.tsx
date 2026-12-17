/**
 * # 自定义动画面积图
 * @family AreaChart
 * @group 视觉与动画
 * @scenarios 自定义动画, 入场动画, 从下往上生长, animationInterpolateFn
 * @source Custom Animation Example
 *
 * 用 `animationInterpolateFn` 和自定义 `shape` 让面积从底部生长。
 *
 * 要点：
 * - `animationInterpolateFn`（3.9+）接管“每个数据点从哪到哪”的插值。它收到一个条目数组和一个 0–1 的进度：
 *   每个条目带 `status`（`matched` / `added` / `removed`）以及 `prev`、`next` 两套坐标，函数返回当前帧要画的点。
 *   这里用 `interpolate(绘图区底边, 目标 y, 进度)` 让每个点从底部升起；进度等于 1 时直接返回 `next`，并把 `removed` 的点丢掉。
 * - 起点要用 `usePlotArea()` 取绘图区的底边（`y + height`），不能用图表高度，否则会从 X 轴下面开始。这个 hook 只能在图表内部调用，
 *   所以把插值函数写成一个自定义 hook，在一个子组件 `MyAnimatedArea` 里调用。
 * - 默认的 `AreaRevealShape` 在入场时用裁剪路径从左到右揭示，会把“从底部升起”的效果遮掉大半。所以 `shape` 换成
 *   `<AreaRevealShape {...props} isEntrance={false} />`：复用默认外形，但跳过入场的裁剪动画。
 * - 工具条里可以分别关掉这两项，和默认效果对比；切换选项后会自动重播一次。「重播」的写法是给 `<Area />` 加 `key={replayKey}`：
 *   `key` 变化会重新挂载，动画从头开始。「切换数据集」触发的是更新动画：`matched` 的点在旧位置和新位置之间过渡。
 * - 官方示例还有 `animationDuration` 滑块（100–3000ms），这里固定为默认的 900ms。
 */
import { useState } from 'react';
import {
  Area,
  AreaChart,
  AreaPointItem,
  AreaRevealShape,
  AreaRevealShapeProps,
  CartesianGrid,
  interpolate,
  Tooltip,
  usePlotArea,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnimationInterpolateFn, CartesianLayout } from 'recharts';

const dataA = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', pv: 3908, amt: 2000 }, // uv 缺失
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const dataB = [
  { name: 'Page A', uv: 1800, pv: 2500, amt: 2100 },
  { name: 'Page B', uv: 4600, pv: 1900, amt: 2400 },
  { name: 'Page C', uv: 3200, pv: 7000, amt: 2600 },
  { name: 'Page D', uv: 1100, pv: 3400, amt: 2300 },
  { name: 'Page E', pv: 5200, amt: 2000 }, // uv 缺失
  { name: 'Page F', uv: 2900, pv: 2700, amt: 2400 },
  { name: 'Page G', uv: 4100, pv: 3900, amt: 2200 },
];

/**
 * 自定义插值：让每个点从绘图区底边升到目标位置。
 * 必须在图表内部调用（usePlotArea 依赖图表上下文）。
 */
const useAnimateFromBottom = (): AnimationInterpolateFn<AreaPointItem, CartesianLayout> => {
  const plotArea = usePlotArea();
  const zero = plotArea ? plotArea.y + plotArea.height : 0;

  return (items, animationElapsedTime) => {
    if (items == null) {
      return [];
    }
    if (animationElapsedTime === 1) {
      return items.flatMap(item => (item.status === 'removed' ? [] : [item.next]));
    }
    return items.flatMap(item => {
      if (item.status === 'removed') {
        return [];
      }
      const { next } = item;
      return [{ ...next, y: interpolate(zero, next.y, animationElapsedTime) }];
    });
  };
};

/** 复用默认外形，但关掉入场的裁剪揭示动画。 */
function GrowFromBottomShape(props: AreaRevealShapeProps) {
  return <AreaRevealShape {...props} isEntrance={false} />;
}

function MyAnimatedArea({
  useCustomInterpolation,
  useCustomShape,
}: {
  useCustomInterpolation: boolean;
  useCustomShape: boolean;
}) {
  const growFromBottom = useAnimateFromBottom();

  return (
    <Area
      type="monotone"
      dataKey="uv"
      stroke="#8884d8"
      fillOpacity={1}
      fill="url(#colorUv)"
      animationDuration={900}
      animationInterpolateFn={useCustomInterpolation ? growFromBottom : undefined}
      shape={useCustomShape ? GrowFromBottomShape : undefined}
    />
  );
}

const toolbarStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  fontSize: 13,
  paddingBottom: 8,
} as const;

export default function AreaCustomAnimation() {
  const [dataSet, setDataSet] = useState<'a' | 'b'>('a');
  const [replayKey, setReplayKey] = useState(0);
  const [useCustomInterpolation, setUseCustomInterpolation] = useState(true);
  const [useCustomShape, setUseCustomShape] = useState(true);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" onClick={() => setReplayKey(key => key + 1)}>
          ▶ 重播入场动画
        </button>
        <button type="button" onClick={() => setDataSet(current => (current === 'a' ? 'b' : 'a'))}>
          ⇄ 切换数据集（{dataSet === 'a' ? 'A → B' : 'B → A'}）
        </button>
        <label>
          animationInterpolateFn{' '}
          <select
            value={useCustomInterpolation ? 'growFromBottom' : 'default'}
            onChange={event => {
              setUseCustomInterpolation(event.target.value === 'growFromBottom');
              setReplayKey(key => key + 1);
            }}
          >
            <option value="growFromBottom">从底部生长（自定义）</option>
            <option value="default">默认</option>
          </select>
        </label>
        <label>
          shape{' '}
          <select
            value={useCustomShape ? 'growFromBottom' : 'default'}
            onChange={event => {
              setUseCustomShape(event.target.value === 'growFromBottom');
              setReplayKey(key => key + 1);
            }}
          >
            <option value="growFromBottom">GrowFromBottomShape（不裁剪）</option>
            <option value="default">默认</option>
          </select>
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <AreaChart
          responsive
          data={dataSet === 'a' ? dataA : dataB}
          margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id="colorUv" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#8884d8" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#8884d8" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="name" stroke="#52525b" />
          <YAxis width="auto" stroke="#52525b" />
          <Tooltip />
          <MyAnimatedArea
            key={replayKey}
            useCustomInterpolation={useCustomInterpolation}
            useCustomShape={useCustomShape}
          />
        </AreaChart>
      </div>
    </div>
  );
}
