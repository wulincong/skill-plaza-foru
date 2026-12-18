# 表单族与反馈族组件（Zero4-UI 风格组合方案）

> **来源说明**：本文件共 11 个组件，分三族：**表单输入族**（Switch / Checkbox / Radio / Select）、**弹层反馈族**（Toast / Modal / Sheet / Tooltip）、**状态反馈族**（Skeleton / Empty / Progress）。视觉语言全部取自 token 层实测值（标注〔提取〕）或直接构建在 token 层上（标注〔token〕，暗色自动翻转）；**控件尺寸遵循 Apple HIG**（标注〔HIG〕）。
>
> demo 对照：Switch / Select / Toast / Sheet / Tooltip → `assets/form-feedback-demo.html`；Modal / Checkbox / Radio / Skeleton / Empty / Progress → `assets/components-extra.html`（明暗双主题，全部交互已程序断言验证）。

## 总览

| 族 | 组件 | 一句话配方 | 关键 token |
|---|---|---|---|
| 表单输入 | Switch | iOS 尺寸开关，绿色轨 + 白钮弹簧过冲 | `#34c759` / `#e9e9ea`，spring 曲线 |
| 表单输入 | Checkbox | 22px 方框，primary 底白勾弹簧；半选白杠由 `:indeterminate` 驱动 | primary + spring 曲线 |
| 表单输入 | Radio | 22px 圆环，内点弹簧弹入；同名组原生键盘 | primary + spring 曲线 |
| 表单输入 | Select | 自绘触发器 + 白卡浮层菜单，蓝选中 + 对勾 | 菜单阴影 `0 12px 40px #0000001f` |
| 弹层反馈 | Toast | 玻璃胶囊从导航下弹出，语义色图标 | glass-pill 语言 blur(18px) saturate(180%) |
| 弹层反馈 | Modal | 居中卡 420px + blur 遮罩，Promise 化确认（危险变体红） | popover 卡 + menu 阴影 + spring 入场 |
| 弹层反馈 | Sheet | 底部抽屉，iOS Sheet 曲线 + 抓手拖拽关 | `cubic-bezier(.32,.72,.25,1)` |
| 弹层反馈 | Tooltip | 墨色气泡，延迟出现 + 上下自动翻转 | `#1c1c1e` @92%（呼应黑胶囊按钮） |
| 状态反馈 | Skeleton | shimmer 渐变扫过，与真实内容同构占位 | surface-fill + 7% 前景，1.6s 循环 |
| 状态反馈 | Empty | 56px 图标底 + 标题 + 说明 + 行动按钮（tint / red 双语义） | primary-soft / 红 10% |
| 状态反馈 | Progress | 线性 6px 轨 + 44px 圆环，不确定态滑块 | `--p` 变量，完成转 ios-green |

---

## 表单输入族（Switch / Checkbox / Radio / Select）

### 1. Switch 开关〔HIG 尺寸 + 提取色彩/曲线〕

```css
.switch { position:relative; flex:none; width:44px; height:26px; border:none; border-radius:999px;
  background:#e9e9ea; cursor:pointer; padding:0;
  transition:background-color .25s cubic-bezier(.25,1,.5,1); }
.switch::after { content:""; position:absolute; top:2px; left:2px; width:22px; height:22px;
  border-radius:999px; background:#fff;
  box-shadow:0 3px 6px rgba(0,0,0,.18), 0 0 1px rgba(0,0,0,.12);
  transition:transform .3s cubic-bezier(.34,1.56,.64,1); }   /* 弹簧回弹 = iOS 手感 */
.switch[aria-checked="true"] { background:#34c759; }          /* iOS 绿 */
.switch[aria-checked="true"]::after { transform:translateX(18px); }
.switch:disabled { opacity:.6; cursor:not-allowed; }
.switch:disabled:not([aria-checked="true"]) { background:#e4e4e7; }  /* 禁用关态轨道加深防融底 */
.switch:focus-visible { outline:none; box-shadow:0 0 0 3px rgba(0,122,255,.2); }
```

```html
<button class="switch" role="switch" aria-checked="true" aria-label="新技能审核提醒"></button>
```

JS 只做一件事：点击取反 `aria-checked`（样式全部挂在属性上，禁用态天然不可点）。

**设置分组卡**（iOS 分组列表语言：白卡 + 细分隔线 + 48px 行）：

```css
.group-card { border:1px solid rgba(60,60,67,.1); border-radius:14px; background:#fff;
  box-shadow:0 1px 2px rgba(0,0,0,.04); overflow:hidden; }
.setting-row { display:flex; align-items:center; gap:12px; min-height:48px; padding:9px 14px; }
.setting-row + .setting-row { border-top:1px solid rgba(60,60,67,.06); }
.setting-name { font-size:14px; color:rgba(0,0,0,.85); }
.setting-desc { font-size:12px; color:rgba(0,0,0,.45); margin-top:1px; }
.setting-row.is-disabled .setting-name, .setting-row.is-disabled .setting-desc { opacity:.45; }
```

**状态矩阵**：开（绿）/ 关（灰）/ 禁用·开 / 禁用·关（轨道 #e4e4e7 + 行文字 45%）。禁用只压开关自身与文字，不再整行降透明度（避免轨道融进白底）。

### 2. Checkbox 复选框〔token〕

22×22 方框 radius 7、border 1.5 `--color-surface-input-border`、底 `--color-surface-input`；**选中** = primary 底 + 白勾（14px、stroke 3.2、弹簧 scale 弹入）；**半选** = primary 底 + 10×2 白杠，由原生 `input.indeterminate` 驱动 CSS `:indeterminate`（JS 只设属性，视觉全自动）；**禁用** 40% 透明。真实 input 移出视觉（opacity 0 但占位可聚焦），`focus-visible` 环打在 `.mark` 上。父子联动：父 `checked = 全选`、`indeterminate = 部分`。

### 3. Radio 单选组〔token〕

22×22 圆环同边框体系；选中 = border-primary + **11px 内点弹簧弹入**（与 Checkbox 勾同一根 spring 曲线，家族感）。同名原生 radio 组天然获得方向键切换，无需 JS；外层 `role="radiogroup"` + `aria-label`。

### 4. Select 下拉选择〔组合：白卡浮层 + 蓝选中〕

原生 `<select>` 无法承载圆角/动效/玻璃语言，用触发器 + 浮层菜单自绘：

```css
.select { position:relative; display:inline-block; }
.select-trigger { display:inline-flex; align-items:center; justify-content:space-between; gap:8px;
  height:40px; min-width:200px; padding:0 12px 0 14px; border:1px solid rgba(0,0,0,.12);
  border-radius:11px; background:#fff; font-size:14px; color:rgba(0,0,0,.9); cursor:pointer;
  transition:border-color .2s, box-shadow .2s; }
.select-trigger:hover { border-color:rgba(0,0,0,.24); }
.select-trigger .placeholder { color:rgba(0,0,0,.35); }
.select-trigger:disabled { background:#fafafa; color:rgba(0,0,0,.3); cursor:not-allowed; }
.select.open .select-trigger { border-color:#007aff; box-shadow:0 0 0 3px rgba(0,122,255,.15); }
.select.open .chev { transform:rotate(180deg); }               /* chevron 过渡 .25s 标准曲线 */

.select-menu { position:absolute; top:calc(100% + 6px); left:0; min-width:100%; max-height:264px;
  overflow-y:auto; z-index:40; border:1px solid rgba(60,60,67,.1); border-radius:13px;
  background:#fff; padding:5px;
  box-shadow:0 12px 40px rgba(0,0,0,.12), 0 1px 3px rgba(0,0,0,.06);
  transform-origin:top; animation:menuIn .18s cubic-bezier(.25,1,.5,1); }
@keyframes menuIn { from { opacity:0; transform:scale(.97) translateY(-4px); } to { opacity:1; transform:none; } }
.select-option { display:flex; align-items:center; gap:8px; height:34px; padding:0 10px;
  border-radius:8px; font-size:13.5px; color:rgba(0,0,0,.8); cursor:pointer; transition:background-color .12s; }
.select-option:hover, .select-option.active { background:rgba(0,0,0,.04); }   /* active = 键盘游标 */
.select-option[aria-selected="true"] { color:#007aff; font-weight:500; }
.select-option .check { margin-left:auto; color:#007aff; opacity:0; }
.select-option[aria-selected="true"] .check { opacity:1; }
.select-option .opt-meta { margin-left:auto; font-family:var(--font-mono); font-size:11px; color:rgba(0,0,0,.4); }
.select-option[aria-selected="true"] .opt-meta { display:none; }  /* 选中时元信息让位给对勾 */
```

行为规范（demo 内有完整实现）：

- **打开/关闭**：点触发器切换；点击组件外任意处关闭；菜单限高 264px 内滚动
- **键盘**：未开时 ↑↓/Enter/空格 打开；打开后 ↑↓ 移动游标（`.active` 与鼠标 hover 同款底色）、Enter/空格 选中、Esc 关闭、Tab 关闭
- **ARIA**：触发器 `aria-haspopup="listbox" aria-expanded`，菜单 `role="listbox"`，选项 `role="option" aria-selected`
- 字段用法：`.field-label`（13px/55% 黑）在上，`.field-hint`（12px/45%）在下
- ⚠ 菜单依赖 `.demo-card` 不设 `overflow:hidden`（否则浮层被裁）；如必须裁剪，改用 body 级挂载 + 定位

---

## 弹层反馈族（Toast / Modal / Sheet / Tooltip）

弹层四件按**停留时长**分工：Toast 自动消失（3s）、Modal / Sheet 等用户决策（前者居中决策、后者底部表单/筛选）、Tooltip 悬停跟随。

### 5. Toast 轻提示〔组合：glass-pill 语言〕

```css
.toast-wrap { position:fixed; top:76px; left:50%; transform:translateX(-50%); z-index:80;
  display:flex; flex-direction:column; align-items:center; gap:10px; pointer-events:none; }
.toast { pointer-events:auto; display:flex; align-items:center; gap:10px; max-width:min(92vw,440px);
  padding:10px 10px 10px 15px; border-radius:999px; font-size:13.5px; color:rgba(0,0,0,.85);
  background:rgba(255,255,255,.85); backdrop-filter:blur(18px) saturate(180%);
  border:1px solid rgba(255,255,255,.9);
  box-shadow:inset 0 1px rgba(255,255,255,.9), 0 4px 16px rgba(0,0,0,.07), 0 12px 40px rgba(0,0,0,.1);
  animation:toastIn .42s cubic-bezier(.34,1.56,.64,1) both; }   /* 弹簧入场 */
@keyframes toastIn { from { opacity:0; transform:translateY(-12px) scale(.94); } to { opacity:1; transform:none; } }
.toast.hide { animation:toastOut .22s ease-in forwards; }
@keyframes toastOut { to { opacity:0; transform:translateY(-6px) scale(.97); } }
```

语义色图标（15px lucide，stroke 取 iOS 系统色）：成功 `#34c759` 勾 / 错误 `#ff3b30` 感叹圈 / 信息 `#007aff` i 圈 / 警告 `#ff9500` 三角。

行为：3s 自动消失（退场动画后移除 DOM）；**悬停暂停计时**（mouseenter 清除、mouseleave 续 1.5s）；叠放最多 4 条（超出淘汰最旧）；`role="status"`，容器 `aria-live="polite"`。出现位置在玻璃导航正下方（top 76px），与导航同宽节奏居中。

### 6. Modal 居中模态〔token〕（含确认 / 危险变体）

| 项 | 值 |
|---|---|
| 遮罩 | ink 40% 黑 + `backdrop-filter: blur(6px)`，`fadeIn .22s` |
| 卡片 | max-width 420px / `--radius-xl` / `--color-surface-popover` / menu 阴影 + `0 24px 64px rgba(0,0,0,.2)` |
| 入场 / 退场 | 卡片 `scaleIn .3s spring`（.94→1 带过冲）；退场 .18s 淡出 + 缩至 .96 |
| 结构 | 44px 圆角图标底（info=primary-soft，danger=红 12% tint）+ 标题 17/600 + 正文 13.5/1.65 + 右对齐动作行 |
| 危险变体 | 确认钮红底白字 + 红 30% 辉光（与主按钮蓝辉光同构） |

行为四件套：Esc / 遮罩点击 / 右上关闭钮（`dismissable` 可关掉全部）；**Promise 化** `dialog({title,body,icon,danger,confirmText}) → boolean`；打开时焦点初置确认钮、Tab **圈禁**（在模态内循环）、关闭后**归位**到 opener；`body.locked` 滚动锁。与 Sheet 分工：决策/信息确认用 Modal，临时表单/筛选/移动端用 Sheet。

```js
// 页面调用（demo 内为完整实现，此处是接口）
const ok = await dialog({
  title: '删除技能 zcode-core？', icon: 'danger', danger: true,
  body: '该操作不可撤销，12,400 次安装记录与评论将一并删除。',
  confirmText: '删除', cancelText: '取消',
});
```

### 7. Sheet 底部抽屉〔组合：iOS Sheet〕

```css
.sheet-backdrop { position:fixed; inset:0; z-index:60; background:rgba(0,0,0,.32);
  opacity:0; pointer-events:none; transition:opacity .3s ease; }
.sheet-backdrop.show { opacity:1; pointer-events:auto; }
.sheet { position:fixed; z-index:61; left:50%; bottom:0; width:min(560px,100vw);
  background:#fff; border-radius:20px 20px 0 0; box-shadow:0 -8px 40px rgba(0,0,0,.14);
  transform:translate(-50%,102%); transition:transform .45s cubic-bezier(.32,.72,.25,1); } /* iOS Sheet 减速曲线 */
.sheet.open { transform:translate(-50%,0); }
.sheet-grabber { width:36px; height:5px; border-radius:999px; background:rgba(60,60,67,.2);
  margin:8px auto 0; cursor:grab; touch-action:none; }
.sheet-head { display:flex; align-items:center; gap:10px; padding:14px 20px 4px; }
.sheet-title { font-family:var(--font-heading); font-size:17px; font-weight:600; letter-spacing:-.02em; }
.sheet-close { height:28px; width:28px; border-radius:999px; background:rgba(0,0,0,.05);
  color:rgba(0,0,0,.55); margin-left:auto; }        /* hover 加深到 9% 黑 */
.sheet-body { padding:10px 20px 8px; max-height:56vh; overflow-y:auto; }
.sheet-actions { display:flex; justify-content:flex-end; gap:10px;
  padding:12px 20px calc(20px + env(safe-area-inset-bottom)); }
```

结构：`抓手 → 头(标题+关闭) → 滚动体 → 动作行(次按钮 + 主按钮)`。宽度 `min(560px,100vw)`：桌面居中卡片式，移动端全宽。

行为（demo 有完整实现）：

- **打开**：遮罩淡入 + 抽屉升起；锁定 `body` 滚动；焦点移到关闭钮，`aria-hidden="false"`，`role="dialog" aria-modal="true"`；关闭后焦点还原给触发器
- **关闭三径**：Esc / 点遮罩 / 抓手下拉超过 110px 松手（Pointer Events 跟手位移，不足则弹回）
- **组合范式**：Sheet = 表单容器，内部可嵌 Select / Switch / 字段；「保存」→ 关闭 + Toast 反馈（组件联动的标准剧本）

### 8. Tooltip 气泡提示〔组合：近黑墨色〕

```css
.tooltip { position:fixed; z-index:70; max-width:260px; padding:6px 10px; border-radius:8px;
  background:rgba(28,28,30,.92); color:rgba(255,255,255,.95); font-size:12px; line-height:1.5;
  box-shadow:0 4px 16px rgba(0,0,0,.2); pointer-events:none;
  opacity:0; transform:translateY(2px); transition:opacity .18s ease, transform .18s ease; }
.tooltip.show { opacity:1; transform:none; }
.tooltip::after { content:""; position:absolute; left:var(--arrow-x,50%); margin-left:-4px;
  border:4px solid transparent; }
.tooltip.below::after { top:-8px; border-bottom-color:rgba(28,28,30,.92); }
.tooltip.above::after { bottom:-8px; border-top-color:rgba(28,28,30,.92); }
```

用 `data-tip`（文案）+ `data-tip-place="top|bottom"`（期望方位）声明式挂载。行为：

- **延迟**：mouseenter 400ms 后出现（防扫过误触）；mouseleave / Esc / 滚动立即隐藏
- **自动翻转**：期望上方但 `rect.top - tipH - 10 < 8` → 翻下方；反之亦然；水平方向 clamp 在视口内（8px 边距），箭头 `--arrow-x` 跟随锚点
- **键盘可达**：`focusin/focusout` 同样触发（配 `tabindex="0"`）；`role="tooltip"`
- **禁用按钮的"原因提示"**：disabled 按钮不派发鼠标事件，把 `data-tip` 挂在外层 `<span tabindex="0">` 包裹上

---

## 状态反馈族（Skeleton / Empty / Progress）

三件套按数据生命周期分工：加载中 Skeleton → 无数据 Empty / 有进度 Progress。

### 9. Skeleton 骨架屏〔token〕

```css
.sk { background: linear-gradient(90deg, var(--color-surface-fill) 25%,
      color-mix(in srgb, var(--color-foreground) 7%, transparent) 37%, var(--color-surface-fill) 63%);
      background-size: 200% 100%; border-radius: 6px; animation: shimmer 1.6s infinite; }
@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }   /* 静止=灰块 */
```

形状节奏：文本行 h13 r6（宽度 100/92/61% 制造参差）；头像 38px 圆；图标块 48px r14；按钮 19px。加载完成后骨架与真实内容**同结构替换**（demo：1.4s 定时切换），结构对齐避免跳版。

### 10. Empty 空态〔token〕

居中三段式：56px r18 图标底 + 标题 15/600 + 说明 12.5 muted + 行动按钮。色彩语义两型：**tint**（primary-soft 底 + primary 图标）用于"无搜索结果/无数据"；**red**（红 10% 底 + 红图标）用于"加载失败 + 重试"。行动按钮：中性场景描边胶囊，引导性场景（创建技能）用主按钮蓝胶囊。

### 11. Progress 进度〔token〕

| 变体 | 实现 |
|---|---|
| 线性确定态 | 轨 6px r3 `--color-surface-fill`；填充 `width: var(--p)`，`.35s standard` 平滑跟值；值文本 mono 12 右对齐 |
| 完成 | `.done` 填充转 `--color-ios-green`（linear 与 ring 同步转） |
| 不确定态 | 34% 宽滑块 `progSlide 1.4s infinite`（translateX -110%→320%），reduced-motion 时居中静止 |
| 圆环 | 44px SVG r18 stroke4，`dasharray 113.1`（=2πr），`offset = C·(1-p)`，`rotate(-90deg)` 从顶部起 |

---

## React 版速写

```tsx
// Switch：样式全挂 aria 属性，受控零成本
const Switch = ({ checked, onChange, disabled, label }: SwitchProps) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
    className="switch" onClick={() => onChange?.(!checked)} />
);

// Checkbox / Radio：原生 input + 兄弟 .mark；半选用 ref 设 indeterminate（属性无 JSX 对应）
function Check({ checked, indeterminate, onChange, label }: CheckProps) {
  const r = useRef<HTMLInputElement>(null);
  useEffect(() => { if (r.current) r.current.indeterminate = !!indeterminate; });
  return (
    <label className="check">
      <input ref={r} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="mark" />
    </label>
  );
}   // Radio 同构：type="radio" + 同 name 组，键盘方向键原生免费

// Select：open/activeIdx/selected 三态，键盘处理同原生规范
function Select({ value, options, onChange, label }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);           // 键盘游标
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {                                  // 点击外部关闭
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', h);
    return () => document.removeEventListener('click', h);
  }, []);
  return (
    <div className={`select ${open ? 'open' : ''}`} ref={ref}>
      <button className="select-trigger" aria-haspopup="listbox" aria-expanded={open}
        onKeyDown={e => { /* ↑↓ 移动 active，Enter 选中，Esc 关闭 */ }}>
        <span className={`select-value ${value ? '' : 'placeholder'}`}>{value ?? '请选择…'}</span>
        <ChevronDown size={14} className="chev" />
      </button>
      {open && (
        <div className="select-menu" role="listbox">
          {options.map((o, i) => (
            <div key={o.value} role="option" aria-selected={o.value === value}
              className={`select-option ${i === active ? 'active' : ''}`}
              onMouseEnter={() => setActive(i)} onClick={() => { onChange(o); setOpen(false); }}>
              {o.label}{o.meta && <span className="opt-meta">{o.meta}</span>}
              <Check size={13} className="check" />
            </div>))}
        </div>)}
    </div>
  );
}

// Toast：极简 hook，容器挂 App 根部
function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = (tone: Tone, text: string) => {
    const id = crypto.randomUUID();
    setToasts(t => [...t.slice(-3), { id, tone, text }]);          // 最多 4 条
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000);
  };
  return { toasts, show };   // <div className="toast-wrap" aria-live="polite">…
}

// Modal：Promise 化 → 组件态即可；原生 <dialog>.showModal() 免费得到焦点圈禁 + Esc
// Sheet：antd/HeadlessUI 亦可，曲线换成 cubic-bezier(.32,.72,.25,1)
// <dialog> + body scroll lock + 焦点圈定（focus-trap）+ Esc + 抓手 Pointer 拖拽（位移 > 110px 关闭）
// Tooltip：@floating-ui/dom（autoPlacement + flip + shift）换皮上述 CSS 即可

// Skeleton / Empty / Progress：纯展示组件，props 直接映射 CSS（Progress 填充 width: var(--p)）
```

## 无障碍要点汇总

- Switch：`role="switch"` + `aria-checked`，空格/回车原生触发，focus-visible 3px 蓝光环（20%）
- Checkbox / Radio：全部走原生 input 的 `:checked / :indeterminate / :disabled` 与同名组键盘行为，视觉层只挂在兄弟 `.mark`；`focus-visible` 环打在 `.mark` 上
- Select：listbox 模式全套 ARIA + 完整键盘（见上）；游标态与 hover 态视觉统一
- Toast：`role="status"` + 容器 `aria-live="polite"`（不打断阅读）
- Modal：`role="dialog" aria-modal="true" aria-labelledby` + 焦点圈禁/归位 + Esc；遮罩点击需 `dismissable` 开关（防误触危险操作时可关）
- Sheet：`role="dialog" aria-modal` + 焦点移入/还原 + Esc + 滚动锁定
- Tooltip：`role="tooltip"` + focusin 可达 + Esc 关闭；禁用按钮用外层包裹承载数据
- Skeleton → 内容切换：占位区 `aria-busy="true"`；Empty 空态行动按钮是真实按钮可聚焦
- Progress：容器建议 `role="progressbar"` + `aria-valuemin/max/now`；不确定态免 value
