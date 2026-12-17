/**
 * # 单点定制散点图
 * @family ScatterChart
 * @group 视觉与动画
 * @scenarios 单点颜色, 单点形状, Symbols, 个别点高亮
 * @source Scatter Chart With Cells
 *
 * 用 `shape` 给个别散点指定颜色或符号。
 *
 * 要点：
 * - `shape` 传一个函数时，每个点都会调用它一次，拿到该点的全部属性（`cx`、`cy`、`size`、`index`、`payload` 等）。在函数里渲染 `<Symbols />` 并按 `props.index` 取色、取形状，就能逐点定制。
 * - `Symbols` 是 Recharts 所有内置符号的底层组件：`type` 取 `circle` `cross` `diamond` `square` `star` `triangle` `wye`，`size` 是符号面积（px²）。
 * - 先写 `<Symbols {...props} />` 再写 `size={300}`、`fill`、`type`，后面的才会覆盖默认值；`stroke="none"` 去掉描边。
 * - 想按数据而不是下标上色：用 `props.payload` 读原始数据项（如 `payload.category`），或者直接在数据项上写 `fill` 字段。
 * - `Cell` 已废弃（4.0 移除），不要再用 `<Cell>` 去包单个散点。
 */
import { CartesianGrid, Scatter, ScatterChart, Symbols, Tooltip, XAxis, YAxis } from 'recharts';
import type { ScatterShapeProps, SymbolType } from 'recharts';

const data = [
  { x: 100, y: 200, z: 200 },
  { x: 120, y: 100, z: 260 },
  { x: 170, y: 300, z: 400 },
  { x: 140, y: 250, z: 280 },
  { x: 150, y: 400, z: 500 },
  { x: 110, y: 280, z: 200 },
];

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#ff0000', '#ffc0cb'];
const SYMBOLS: ReadonlyArray<SymbolType> = ['circle', 'cross', 'diamond', 'square', 'star', 'triangle', 'wye'];

const MyCustomSymbol = (props: ScatterShapeProps) => (
  <Symbols
    {...props}
    size={300}
    fill={COLORS[props.index % COLORS.length]}
    stroke="none"
    type={SYMBOLS[props.index % SYMBOLS.length]}
  />
);

export default function ScatterCells() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" />
      <XAxis type="number" dataKey="x" name="stature" unit="cm" stroke="#52525b" />
      <YAxis type="number" dataKey="y" name="weight" unit="kg" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Scatter name="A school" data={data} shape={MyCustomSymbol} />
    </ScatterChart>
  );
}
