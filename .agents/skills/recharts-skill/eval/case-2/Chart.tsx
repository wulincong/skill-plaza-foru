/**
 * 各渠道下载量占比：渠道 → iOS / Android 两层
 *
 * 选型来自 recharts-skill 配方 `sunburst-simple`（基础旭日图）。
 * 8 个渠道超过了饼图 6 片的上限，而且数据是“渠道 → 平台”的嵌套层级，
 * 所以用旭日图：内环是各渠道的占比，外环把每个渠道再拆成 iOS 和 Android。
 */
import type { ReactElement } from 'react';
import { SunburstChart, Tooltip, type LabelProps, type SunburstData } from 'recharts';

interface ChannelDownloads {
  /** 渠道名 */
  channel: string;
  ios: number;
  android: number;
  /** 渠道主色；同一渠道的 Android 扇区用它的浅色版本 */
  color: string;
}

/** 样例数据：各渠道下载量（次），按渠道总量从大到小排列 */
const downloads: ChannelDownloads[] = [
  { channel: '应用商店', ios: 48600, android: 39200, color: '#264653' },
  { channel: '官网', ios: 9800, android: 22400, color: '#2a9d8f' },
  { channel: '微信', ios: 12100, android: 10500, color: '#e76f51' },
  { channel: '抖音', ios: 8900, android: 13600, color: '#8e44ad' },
  { channel: 'B站', ios: 7400, android: 9100, color: '#e9c46a' },
  { channel: '微博', ios: 4200, android: 3300, color: '#2a6f97' },
  { channel: '知乎', ios: 3900, android: 1600, color: '#f4a261' },
  { channel: '线下活动', ios: 1200, android: 1500, color: '#6c757d' },
];

/** Android 扇区相对渠道主色的变浅程度 */
const ANDROID_TINT = 0.55;
/** 图例用的中性色，只用来示意“深色 / 浅色”的对应关系 */
const LEGEND_BASE_COLOR = '#6b7280';

const TOTAL = downloads.reduce((sum, item) => sum + item.ios + item.android, 0);

/**
 * 旭日图直接用节点自己的 value 画角度，不会用子节点求和，
 * 所以父节点的 value 必须等于子节点之和，这里由同一份样例数据算出来。
 * 节点上的 `label` 是扇区里要显示的文字（LabelList 通过 dataKey="label" 读取它）。
 */
const hierarchy: SunburstData = {
  name: '全部渠道',
  value: TOTAL,
  children: downloads.map((item) => {
    const channelTotal = item.ios + item.android;
    return {
      name: item.channel,
      value: channelTotal,
      fill: item.color,
      label: `${item.channel} ${toPercent(channelTotal, TOTAL)}`,
      children: [
        {
          name: 'iOS',
          value: item.ios,
          fill: item.color,
          channel: item.channel,
          label: `iOS ${toPercent(item.ios, TOTAL)}`,
        },
        {
          name: 'Android',
          value: item.android,
          fill: lighten(item.color, ANDROID_TINT),
          channel: item.channel,
          label: `Android ${toPercent(item.android, TOTAL)}`,
        },
      ],
    };
  }),
};

function toPercent(part: number, whole: number): string {
  return `${whole > 0 ? ((part / whole) * 100).toFixed(1) : '0.0'}%`;
}

/** 把十六进制颜色向白色混合：amount 为 0 是原色，为 1 是纯白 */
function lighten(hex: string, amount: number): string {
  const value = parseInt(hex.slice(1), 16);
  const mix = (shift: number) => {
    const channel = (value >> shift) & 0xff;
    return Math.round(channel + (255 - channel) * amount);
  };
  const toHex = (channel: number) => channel.toString(16).padStart(2, '0');
  return `#${toHex(mix(16))}${toHex(mix(8))}${toHex(mix(0))}`;
}

const LABEL_FONT_SIZE = 12;

/** 扇区标签的 content 函数必须返回元素或文本，“不显示”用一个空片段表示 */
const NO_LABEL: ReactElement = <></>;

interface SectorBox {
  cx: number;
  cy: number;
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
}

function isSectorBox(box: unknown): box is SectorBox {
  if (typeof box !== 'object' || box === null) return false;
  const candidate = box as Record<string, unknown>;
  return (['cx', 'cy', 'innerRadius', 'outerRadius', 'startAngle', 'endAngle'] as const).every(
    (key) => typeof candidate[key] === 'number',
  );
}

/** 粗估文字宽度（px）：中日韩字符按一个字号宽，其他字符按 0.56 个字号宽 */
function estimateTextWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    width += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(char) ? LABEL_FONT_SIZE : LABEL_FONT_SIZE * 0.56;
  }
  return width;
}

/**
 * 以 (x, y) 为中心、宽 width 高 height 的文字框是否完全落在扇区内，四周留出分隔线的位置。
 * 旭日图默认会给每个扇区都画标签，长尾的小扇区会叠在一起，所以要自己判断。
 */
function fitsInSector(box: SectorBox, x: number, y: number, width: number, height: number): boolean {
  const span = Math.abs(box.endAngle - box.startAngle);
  const direction = box.endAngle >= box.startAngle ? 1 : -1;
  for (const offsetX of [-width / 2 - 2, width / 2 + 2]) {
    for (const offsetY of [-height / 2 - 1, height / 2 + 1]) {
      const dx = x + offsetX - box.cx;
      const dy = y + offsetY - box.cy;
      const radius = Math.hypot(dx, dy);
      if (radius < box.innerRadius + 3 || radius > box.outerRadius - 3) return false;
      // 与 Recharts 的极坐标约定一致：x = cx + r·cos(a)，y = cy − r·sin(a)
      const angle = (Math.atan2(-dy, dx) * 180) / Math.PI;
      const sweep = ((((angle - box.startAngle) * direction) % 360) + 360) % 360;
      const margin = (3 / radius) * (180 / Math.PI);
      if (sweep < margin || sweep > span - margin) return false;
    }
  }
  return true;
}

/** 扇区标签：文案放得下才画，放不下就不画（悬停提示里有完整信息） */
function renderSectorLabel(props: LabelProps) {
  const text = props.value;
  const box = props.viewBox;
  if (typeof text !== 'string' || !isSectorBox(box)) return NO_LABEL;

  const midAngle = ((box.startAngle + box.endAngle) / 2) * (Math.PI / 180);
  const midRadius = (box.innerRadius + box.outerRadius) / 2;
  const x = box.cx + midRadius * Math.cos(midAngle);
  const y = box.cy - midRadius * Math.sin(midAngle);

  // 先试“名称 百分比”，放不下再退回到只写名称
  const shortText = text.replace(/ \d+(\.\d+)?%$/, '');
  const visible = [text, shortText].find((candidate) =>
    fitsInSector(box, x, y, estimateTextWidth(candidate), LABEL_FONT_SIZE),
  );
  if (visible === undefined) return NO_LABEL;

  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={LABEL_FONT_SIZE}
      fontWeight={600}
      fill="#111827"
      stroke="#ffffff"
      strokeWidth={3}
      strokeLinejoin="round"
      paintOrder="stroke fill"
      style={{ pointerEvents: 'none' }}
    >
      {visible}
    </text>
  );
}

/** 同色的深 / 浅两个色块，示意“深色 = iOS、浅色 = Android” */
function LegendKey({ color, children }: { color: string; children: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <span style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
      {children}
    </span>
  );
}

export default function ChannelDownloadShare() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', minHeight: 0 }}>
      <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}>
        <SunburstChart
          responsive
          style={{ width: '100%', height: '100%' }}
          data={hierarchy}
          // 从 12 点钟方向起、屏幕上顺时针排列
          startAngle={90}
          endAngle={-270}
          innerRadius={56}
          // 默认标签显示的是数值而不是名称，这里指定用 `label` 字段，并自己判断放不放得下
          label={{ dataKey: 'label', content: renderSectorLabel }}
        >
          <Tooltip
            formatter={(value, name, item) => {
              const count = Number(value);
              const countText = `${count.toLocaleString('zh-CN')} 次 · 占全部 ${toPercent(count, TOTAL)}`;
              const channel = typeof item.payload?.channel === 'string' ? item.payload.channel : undefined;
              if (channel === undefined) return [countText, name];
              const channelTotal = hierarchy.children?.find((node) => node.name === channel)?.value ?? 0;
              return [`${countText} · 占本渠道 ${toPercent(count, channelTotal)}`, `${channel} · ${name}`];
            }}
          />
          {/* 圆心留白处放总量，作为 100% 的参照 */}
          <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" style={{ pointerEvents: 'none' }}>
            <tspan x="50%" dy="-0.7em" fontSize={12} fill="#6b7280">
              全部渠道下载量
            </tspan>
            <tspan x="50%" dy="1.25em" fontSize={18} fontWeight={700} fill="#111827">
              {TOTAL.toLocaleString('zh-CN')}
            </tspan>
          </text>
        </SunburstChart>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 16,
          flex: 'none',
          height: 24,
          fontSize: 12,
          color: '#4b5563',
        }}
      >
        <LegendKey color={LEGEND_BASE_COLOR}>iOS（深色）</LegendKey>
        <LegendKey color={lighten(LEGEND_BASE_COLOR, ANDROID_TINT)}>Android（浅色）</LegendKey>
      </div>
    </div>
  );
}
