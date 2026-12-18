# 数据展示：Table / Pagination

> demo：`assets/data-table.html`（token 层构建，明暗双主题，交互全部程序断言验证）

## Table（技能管理列表示例）

### 结构与视觉

| 层 | 规格 |
|---|---|
| 容器 | 卡片体系：`--color-surface-card` 底 + `--color-ios-separator` 边 + `--radius-xl` + card 阴影；内层 `.table-scroll` `overflow:auto; max-height:560px` 兜底窄屏横滚 |
| 表头 | sticky（`top:0` + popover 底遮内容）；11.5px 大写、`.05em` 字距、`--text-faint`；排序图标 11px chevron，`aria-sort` 激活时变 primary |
| 行 | 13.5px；行高由 `11px 14px` 内边距撑起；分隔线 `--color-ios-separator`，末行无；hover `--color-surface-fill`（.15s） |
| 数字列 | **右对齐 + JetBrains Mono 12.5px**（`↓ 12.4k` / `♥ 842` 格式化），表头同步右对齐 |
| 状态徽章 | 24px 胶囊 + 前置 5px 圆点（`::before currentColor`）：已发布=绿 11% tint、审核中=橙 13%、草稿=surface-fill 灰 |
| 行操作 | hover 显现（`.18s` opacity，`focus-within` 保键盘可达）：28px 圆角 icon-btn（查看/删除，删除 hover 红化） |

**不采用斑马纹**——设计语言是"分隔线 + hover 填充"体系，斑马纹留给需要强行分隔的后台再开（`tbody tr:nth-child(even){background:var(--color-surface-fill)}` 即可）。

### 交互

- **排序三态循环**：点表头 升→降→取消（回原始序）；`aria-sort="ascending/descarding"`（取消时移除属性）；数据本地 `[...r].sort()`，数字/日期/字符串统一比较器
- **行勾选**：复用 Checkbox（22px/白勾弹簧/半选杠，规范见 forms-feedback.md 表单输入族）；表头全选只作用于**当前页**，跨页选中以 id Set 保留；全选态 = 本页全勾，半选 = 部分勾
- **批量操作条**：选中数 > 0 时 toolbar 右侧 `bubbleRise` 弹入（导出描边 + 删除红描边）；删除后回正页码、清选中、Toast 反馈
- **搜索**：120ms 防抖即时过滤（名称/分类 includes），**不走骨架**（即时反馈）；无结果 → 复用 Empty 空态（搜索图标 + 清空按钮，规范见 forms-feedback.md 状态反馈族）
- **加载态**：翻页/排序/改页大小 → 380–600ms 骨架行（行结构同构：22px 方块/胶囊徽章形状），首屏 1.1s

### 状态渲染函数骨架

```js
function renderBody() {
  if (state.loading)  return tbody.innerHTML = skeletonRows(state.size);
  if (!rows().length) return tbody.innerHTML = emptyRow();       // 复用 Empty 组件
  tbody.innerHTML = pageRows().map(rowHtml).join('');
}
```

## Pagination

| 项 | 规格 |
|---|---|
| 布局 | 底栏左右分置：左"共 N 条 · 已选 n 项"（mono 数字），右页码组；上边框分隔线 |
| 页码钮 | 32px 方圆 8px、mono 12.5px；hover surface-fill；**当前页 primary 蓝底 + primary-glow 辉光 + `aria-current="page"`**；首末禁用态 32% 透明 |
| 前后钮 | chevron 图标钮，`data-go` 直接给目标页（首页 prev=0 触发 disabled） |
| 省略号 | 算法：保留 首页/末页/当前±1，其余折叠为 `…`（见下），mono 淡色 |
| 每页条数 | 文本分段器（iOS 风，标准 30px 款，规格见 plaza-page.md「文本分段器变体」）8/16/24 切换；切换后页码回 1 |

```js
// 省略号页码（边界已验证：10页p1=[1,2,…,10]、p5=[1,…,4,5,6,…,10]、3页无省略号）
const pageList = (total, cur) => {
  const out = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - cur) <= 1) out.push(i);
    else if (out[out.length - 1] !== '…') out.push('…');
  }
  return out;
};
```

## 无障碍

- 排序列：`th[scope="col"]` + `aria-sort` 三态；点击目标整个 th（命中区大）
- 勾选：真实 input（opacity 移出视觉），行勾选 `aria-label="选择 <技能名>"`，全选 `aria-label="全选本页"`
- 分页：`nav[aria-label="分页"]`，页钮 `aria-label="第 n 页"` + 当前页 `aria-current="page"`
- 行操作：hover 显现但 **`focus-within` 保持可见**（键盘 Tab 进去不会隐身）；图标钮带 aria-label
- 表格本体 `table[aria-label]`；空态内按钮是真实可聚焦按钮
