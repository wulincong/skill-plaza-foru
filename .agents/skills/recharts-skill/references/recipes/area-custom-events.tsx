/**
 * # 自定义鼠标事件的面积图
 * @family AreaChart
 * @group 交互与探索
 * @scenarios 点击事件, 鼠标事件, 获取坐标, onClick, onMouseMove
 * @source Area Chart With Custom Events
 *
 * 给图表绑定 onClick / onMouseMove 等事件，并用 `getRelativeCoordinate` 拿到相对坐标。
 *
 * 要点：
 * - 事件绑在 `<AreaChart />` 上，也可以绑在 `<Area />`、`<XAxis />` 等子元素上。处理函数的签名一致：`(data, event) => void`，
 *   第一个参数是 Recharts 整理好的图表状态（`activeTooltipIndex`、`activeLabel`、`activeCoordinate` 等），第二个参数是 React 合成事件。
 * - 鼠标事件的 `event` 类型是 `MouseEvent<SVGGraphicsElement>`，触摸事件是 `TouchEvent<SVGGraphicsElement>`。显式标注参数类型后，
 *   `getRelativeCoordinate` 才能选对重载：鼠标返回一个坐标对象，触摸返回每个触点一个坐标的数组。
 * - `getRelativeCoordinate(event)` 返回相对图表左上角的 `{ relativeX, relativeY }`（已取整，并抵消了 CSS 缩放）。
 *   要再换算成数据值，可以在图表内部的子组件里用 `useXAxisInverseScale()` / `useYAxisInverseScale()`。
 * - `mousemove` / `touchmove` 默认是节流派发的（`throttleDelay="raf"`），在这些处理函数里不能同步调用 `event.preventDefault()`。
 *   需要阻止默认行为的事件（如右键菜单）不要放进 `throttledEvents`，见 `area-prevent-context-menu`。
 * - 示例把所有内容 `console.log` 出来，打开控制台移动鼠标或点击即可看到。实际项目里用它做点击选中、十字准星、点击添加标注等交互。
 */
import type { MouseEvent, TouchEvent } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  getRelativeCoordinate,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MouseHandlerDataParam, RelativePointer } from 'recharts';

// 官方示例用带种子的 generateMockData(20, 456) 生成，这里是它的确定结果（只保留用到的两列）。
const data = [
  { label: 'Iter: 0', x: 174 },
  { label: 'Iter: 1', x: 129 },
  { label: 'Iter: 2', x: 119 },
  { label: 'Iter: 3', x: 248 },
  { label: 'Iter: 4', x: 267 },
  { label: 'Iter: 5', x: 141 },
  { label: 'Iter: 6', x: 231 },
  { label: 'Iter: 7', x: 115 },
  { label: 'Iter: 8', x: 224 },
  { label: 'Iter: 9', x: 107 },
  { label: 'Iter: 10', x: 281 },
  { label: 'Iter: 11', x: 192 },
  { label: 'Iter: 12', x: 267 },
  { label: 'Iter: 13', x: 137 },
  { label: 'Iter: 14', x: 144 },
  { label: 'Iter: 15', x: 133 },
  { label: 'Iter: 16', x: 150 },
  { label: 'Iter: 17', x: 224 },
  { label: 'Iter: 18', x: 298 },
  { label: 'Iter: 19', x: 268 },
];

export default function AreaCustomEvents() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 0 }}
      onClick={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart clicked:', mouseEventData, event, chartPointer);
      }}
      onMouseEnter={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart mouse enter:', mouseEventData, event, chartPointer);
      }}
      onMouseMove={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart mouse move:', mouseEventData, event, chartPointer);
      }}
      onMouseLeave={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart mouse leave:', mouseEventData, event, chartPointer);
      }}
      onMouseDown={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart mouse down:', mouseEventData, event, chartPointer);
      }}
      onMouseUp={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart mouse up:', mouseEventData, event, chartPointer);
      }}
      onDoubleClick={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart double click:', mouseEventData, event, chartPointer);
      }}
      onContextMenu={(mouseEventData: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
        const chartPointer: RelativePointer = getRelativeCoordinate(event);
        console.log('AreaChart context menu:', mouseEventData, event, chartPointer);
      }}
      onTouchStart={(mouseEventData: MouseHandlerDataParam, event: TouchEvent<SVGGraphicsElement>) => {
        const chartPointer: ReadonlyArray<RelativePointer> = getRelativeCoordinate(event);
        console.log('AreaChart touch start:', mouseEventData, event, chartPointer);
      }}
      onTouchMove={(mouseEventData: MouseHandlerDataParam, event: TouchEvent<SVGGraphicsElement>) => {
        const chartPointer: ReadonlyArray<RelativePointer> = getRelativeCoordinate(event);
        console.log('AreaChart touch move:', mouseEventData, event, chartPointer);
      }}
      onTouchEnd={(mouseEventData: MouseHandlerDataParam, event: TouchEvent<SVGGraphicsElement>) => {
        const chartPointer: ReadonlyArray<RelativePointer> = getRelativeCoordinate(event);
        console.log('AreaChart touch end:', mouseEventData, event, chartPointer);
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="label" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip />
      <Area type="step" dataKey="x" stroke="#8884d8" fill="#8884d8" />
    </AreaChart>
  );
}
