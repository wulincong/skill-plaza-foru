/**
 * # 点击柱子事件
 * @family BarChart
 * @group 交互与探索
 * @scenarios 点击柱子, onClick, 柱子点击回调
 * @source Bar Chart With Customized Event
 *
 * 给柱子绑定点击事件并拿到被点击的数据。
 *
 * 要点：
 * - `<Bar onClick={(data, index, event) => ...} />`：`data` 的类型是 `BarRectangleItem`，原始数据行在 `data.payload` 里，`index` 是数据下标，`event` 是 React 鼠标事件。
 * - 想让柱子自己响应点击（这里是点击后变色），用 `shape` 渲染 `<Rectangle {...props} />` 并覆盖 `fill`；每根柱子是独立的组件实例，state 互不影响。
 * - `shape` 传函数时 Recharts 是直接调用它，不会当作组件渲染，所以带 Hook 的形状要写成 `shape={props => <MyCustomShape {...props} />}`，让它真正被挂载成组件。
 * - 柱子内部 `Rectangle` 上的 `onClick` 先触发，事件再冒泡到外层，`<Bar onClick>` 也会触发，两者互不覆盖。
 * - 同样支持 `onMouseEnter` / `onMouseLeave` / `onMouseDown` 等；整张图表级别的事件写在 `<BarChart onClick={(nextState, event) => ...} />` 上，`nextState.activeTooltipIndex` 是当前悬停的下标。
 */
import { useState } from 'react';
import { Bar, BarChart, BarRectangleItem, BarShapeProps, Rectangle } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const MyCustomShape = (props: BarShapeProps) => {
  const [isActive, setIsActive] = useState(false);
  const handleMouseClick = () => {
    setIsActive(curr => !curr);
  };
  const fill = isActive ? '#82ca9d' : '#8884d8';
  return <Rectangle {...props} onClick={handleMouseClick} fill={fill} />;
};

export default function BarCustomEvent() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <p style={{ margin: '0 0 8px', fontSize: 12, color: '#52525b' }}>
        点击任意柱子：柱子变色，并在控制台打印被点击的数据
      </p>
      <div style={{ flex: 1, minHeight: 0 }}>
        <BarChart responsive data={data} style={{ width: '100%', height: '100%' }}>
          <Bar
            dataKey="uv"
            onClick={(barItem: BarRectangleItem, index, event) => {
              console.log('clicked on', barItem, index, event);
            }}
            shape={props => <MyCustomShape {...props} />}
          />
        </BarChart>
      </div>
    </div>
  );
}
