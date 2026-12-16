/**
 * 数据看板小卡片（240 × 140）
 *
 * 左上角：本月完成率 + 圆环进度；下半部分：最近 7 天订单量的迷你趋势（无坐标轴）。
 *
 * 选型（recharts-skill）：
 * - 圆环进度 → `radial-bar-simple`：RadialBarChart + 固定 0–100 的角度轴 + `background` 底轨
 * - 小趋势   → `line-tiny`：不写可见坐标轴 / 网格 / 图例 / Tooltip 的普通 LineChart
 */
import type { CSSProperties } from 'react';
import { Line, LineChart, PolarAngleAxis, RadialBar, RadialBarChart, YAxis } from 'recharts';

/** 配色取自项目 styles.css 的主题变量（--surface / --border / --text / --muted / --accent） */
const palette = {
  surface: '#ffffff',
  border: '#e6e6ee',
  text: '#1b1b26',
  muted: '#6b6b7b',
  accent: '#4f46c8',
};

/* ---------- 样例数据 ---------- */

const COMPLETION_RATE = 87;

interface CompletionRate {
  name: string;
  /** 完成率（%）。角度轴固定为 0–100，所以数值本身就是百分比 */
  rate: number;
  fill: string;
}

const completionData: CompletionRate[] = [{ name: '本月完成率', rate: COMPLETION_RATE, fill: palette.accent }];

interface DailyOrders {
  date: string;
  orders: number;
}

const ordersData: DailyOrders[] = [
  { date: '11-24', orders: 1086 },
  { date: '11-25', orders: 1142 },
  { date: '11-26', orders: 986 },
  { date: '11-27', orders: 1254 },
  { date: '11-28', orders: 1198 },
  { date: '11-29', orders: 1376 },
  { date: '11-30', orders: 1286 },
];

/* ---------- 布局 ---------- */

// 卡片纵向：内边距 12×2 + 边框 1×2 = 26，剩下 114 = 指标区 54 + 间隔 8 + 说明 16 + 趋势 36。
const stageStyle: CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const cardStyle: CSSProperties = {
  boxSizing: 'border-box',
  width: 240,
  height: 140,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  color: palette.text,
  background: palette.surface,
  border: `1px solid ${palette.border}`,
  borderRadius: 10,
  boxShadow: '0 1px 2px rgba(27, 27, 38, 0.06)',
  overflow: 'hidden',
};

const headerStyle: CSSProperties = {
  height: 54,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
};

const rateLabelStyle: CSSProperties = { fontSize: 12, lineHeight: '16px', color: palette.muted };
const rateValueStyle: CSSProperties = { fontSize: 24, lineHeight: '32px', fontWeight: 600 };

/** 圆环盒子是 52×52，margin 为 0 时最大半径 26；下面的内外半径都按这个尺寸取值 */
const ringStyle: CSSProperties = { width: 52, height: 52 };

const trendCaptionStyle: CSSProperties = { fontSize: 12, lineHeight: '16px', color: palette.muted };
const sparklineStyle: CSSProperties = { width: '100%', height: 36 };

/* ---------- 组件 ---------- */

export default function Chart() {
  return (
    <div style={stageStyle}>
      <section style={cardStyle}>
        <div style={headerStyle}>
          <div>
            <div style={rateLabelStyle}>本月完成率</div>
            <div style={rateValueStyle}>{COMPLETION_RATE}%</div>
          </div>
          <div style={ringStyle}>
            <RadialBarChart<CompletionRate>
              responsive
              data={completionData}
              style={{ width: '100%', height: '100%' }}
              margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
              // 从 12 点方向顺时针画满一圈
              startAngle={90}
              endAngle={-270}
              // 条带在 [innerRadius, outerRadius] 的径向带里居中、厚度为 barSize：
              // 带宽 7、barSize 6，条带正好落在 19 → 25（带宽等于 barSize 会被 Recharts 缩到 90%），
              // 离盒子边缘留 1px 防止被裁切
              innerRadius={18}
              outerRadius={25}
              barSize={6}
            >
              {/* 只当 0–100% 的比例尺用；轴线和刻度默认都会画出来，这里全部关掉 */}
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} tickLine={false} axisLine={false} />
              <RadialBar dataKey="rate" background={{ fill: palette.border }} cornerRadius={3} />
            </RadialBarChart>
          </div>
        </div>

        <div style={trendCaptionStyle}>最近 7 天订单量</div>
        <div style={sparklineStyle}>
          <LineChart<DailyOrders>
            responsive
            data={ordersData}
            style={{ width: '100%', height: '100%' }}
            margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
          >
            {/*
              不可见，只用来把纵向量程收进数据范围。不写 YAxis 时隐式量程是 [0, 'auto']，
              订单量这类基数大、波动小的数据会被压成贴着顶部的扁线，看不出趋势。
            */}
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Line
              type="monotone"
              dataKey="orders"
              stroke={palette.accent}
              strokeWidth={2}
              dot={{ fill: palette.surface, r: 2.5, strokeWidth: 1 }}
            />
          </LineChart>
        </div>
      </section>
    </div>
  );
}
