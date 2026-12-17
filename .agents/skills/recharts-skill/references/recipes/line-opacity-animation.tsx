/**
 * # 透明度渐显动画折线图
 * @family LineChart
 * @group 视觉与动画
 * @scenarios 入场动画, 自定义动画, 渐显, opacity, shape 动画
 * @source Line that animates opacity
 *
 * 自定义 `shape` 实现折线入场时的透明度渐显动画。
 *
 * 要点：
 * - `<Line shape={OpacityFadeShape} />`：Recharts 把算好的路径参数（`points`、`type`、`stroke`…）连同动画进度传给这个组件。
 * - 组件里用 `<Curve {...props} />` 原样画出折线，只额外加一个 `strokeOpacity`；参数类型是 `LineDrawShapeProps`。
 * - 动画进度是 `animationElapsedTime`（0→1，已含缓动），`isEntrance` 表示这次是不是入场动画。
 * - 只在 `isEntrance` 时把不透明度设为进度，所以**更新动画**（切换数据）仍是默认的形变动画。
 * - 传了自定义 `shape`，默认的“描边生长”入场动画就被替换掉了。
 * - 想重看入场动画，给 `<Line>` 换一个 `key` 强制重新挂载（“重播”按钮就是这么做的）；`animationDuration={500}` 控制时长。
 */
import { useState, type CSSProperties } from 'react';
import { CartesianGrid, Curve, Line, LineChart, Tooltip, XAxis, YAxis, type LineDrawShapeProps } from 'recharts';

const data1 = [
  { label: 'Iter: 0', y: 628 },
  { label: 'Iter: 1', y: 742 },
  { label: 'Iter: 2', y: 726 },
  { label: 'Iter: 3', y: 660 },
  { label: 'Iter: 4', y: 524 },
  { label: 'Iter: 5', y: 511 },
  { label: 'Iter: 6', y: 788 },
];

const data2 = [
  { label: 'Iter: 0', y: 495 },
  { label: 'Iter: 1', y: 643 },
  { label: 'Iter: 2', y: 508 },
  { label: 'Iter: 3', y: 418 },
  { label: 'Iter: 4', y: 489 },
  { label: 'Iter: 5', y: 517 },
  { label: 'Iter: 6', y: 414 },
];

const toolbarStyle: CSSProperties = { display: 'flex', flexShrink: 0, gap: 8, alignItems: 'center' };

const buttonStyle: CSSProperties = {
  padding: '2px 10px',
  border: '1px solid #d6d3d1',
  borderRadius: 6,
  background: '#fff',
  color: '#18181b',
  fontSize: 12,
  cursor: 'pointer',
};

/**
 * 自定义 shape：入场动画期间用透明度渐显，其余时间照常渲染。
 */
function OpacityFadeShape(props: LineDrawShapeProps) {
  const { animationElapsedTime = 1, isEntrance = false } = props;
  const opacity = isEntrance ? animationElapsedTime : 1;
  return <Curve {...props} strokeOpacity={opacity} />;
}

export default function LineOpacityAnimation() {
  const [replayKey, setReplayKey] = useState(0);
  const [dataSet, setDataSet] = useState<'a' | 'b'>('a');
  const data = dataSet === 'a' ? data1 : data2;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" style={buttonStyle} onClick={() => setReplayKey(key => key + 1)}>
          重播入场动画
        </button>
        <button type="button" style={buttonStyle} onClick={() => setDataSet(set => (set === 'a' ? 'b' : 'a'))}>
          切换数据（更新动画）
        </button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <LineChart
          responsive
          data={data}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="label" stroke="#52525b" />
          <YAxis width="auto" stroke="#52525b" />
          <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Line
            key={replayKey}
            type="monotone"
            dataKey="y"
            stroke="#8884d8"
            strokeWidth={3}
            shape={OpacityFadeShape}
            animationDuration={500}
          />
        </LineChart>
      </div>
    </div>
  );
}
