# 大模型对话界面设计（Zero4-UI 风格组合方案）

> **来源说明**：本文件中的排版、动效、token 均为本库 token 层原值（标注〔提取〕），布局组合遵循 SKILL.md 七条设计原则（标注〔组合〕）。做 AI 对话产品界面时读本文件。

## 整体布局〔组合〕

```
┌────────────────────────────────────────────────┐
│ 顶栏：glass-nav 固定 60px〔提取〕（logo + 新对话黑胶囊按钮）│
├──────────┬─────────────────────────────────────┤
│ 历史会话栏 │  对话主区（文档流式，非气泡墙）          │
│ 260px    │  ┌───────────────────────────┐      │
│ --sidebar│  │ 用户消息（右对齐浅灰气泡）      │      │
│ 底色      │  │ AI 回复（.markdown-body）    │      │
│          │  │ 流式输出（caret-blink 光标）   │      │
│ 搜索框     │  └───────────────────────────┘      │
│ 会话列表   │  输入区：玻璃容器 + 自动增高 textarea   │
│ 按时间分组 │  + 黑色胶囊发送按钮                   │
└──────────┴─────────────────────────────────────┘
```

风格基调：对话主区用**文档流式**（Claude.ai 式）而非左右气泡墙——与 Zero4-UI 极简排版气质一致；用户消息用浅灰圆角气泡区分，AI 回复直接以正文排版呈现。

## 历史会话侧栏

底色用 sidebar token〔提取〕：`background:#f2f2f7e6`（iOS 浅灰 90%），右边框 `1px solid rgba(60,60,67,0.1)`。

```html
<aside class="flex w-[260px] shrink-0 flex-col" style="background:#f2f2f7e6;border-right:1px solid rgba(60,60,67,.1)">
  <!-- 顶部：新对话按钮（黑色胶囊，主按钮语言〔提取〕） -->
  <div class="p-3">
    <button class="inline-flex h-9 w-full items-center justify-center gap-1 rounded-full bg-[#202020]
      px-4 text-[14px] font-medium text-white transition-all hover:bg-[#383838] active:scale-[0.97]">
      <svg class="lucide lucide-plus w-4 h-4"/> 新对话
    </button>
  </div>
  <!-- 搜索：广场搜索框样式〔提取〕 -->
  <div class="px-3 pb-2">
    <div class="relative">
      <svg class="lucide lucide-search pointer-events-none absolute left-[11px] top-1/2 h-[14px] w-[14px]
        -translate-y-1/2 text-[rgba(0,0,0,0.32)]"/>
      <input placeholder="搜索会话" class="h-[34px] w-full rounded-[10px] border border-[rgba(0,0,0,0.08)]
        bg-white pl-[32px] pr-3 text-[13px] outline-none placeholder:text-[rgba(0,0,0,0.35)]"/>
    </div>
  </div>
  <!-- 会话分组列表（滚动区，5px 细滚动条〔提取〕） -->
  <nav class="flex-1 overflow-y-auto px-2 pb-4">
    <div class="px-2 pb-1 pt-3 text-[11px] font-medium text-black/35">今天</div>
    <!-- 会话项：排序tab选中态语言〔提取〕→ 列表化：h-9、圆角8、选中黑/6底 -->
    <a class="flex h-9 items-center gap-2 rounded-[8px] px-[10px] text-[13px] cursor-pointer
      text-[rgba(0,0,0,0.62)] hover:bg-black/[0.04] hover:text-black
      aria-current="true" style="background:rgba(0,0,0,0.06);color:rgba(0,0,0,0.9)">
      <svg class="lucide lucide-message-square h-[15px] w-[15px] shrink-0"/> 会话标题截断…
    </a>
    <a class="flex h-9 items-center gap-2 rounded-[8px] px-[10px] text-[13px] cursor-pointer
      text-[rgba(0,0,0,0.62)] hover:bg-black/[0.04] hover:text-black">
      <svg class="lucide lucide-message-square h-[15px] w-[15px] shrink-0"/> 另一个会话
    </a>
    <div class="px-2 pb-1 pt-4 text-[11px] font-medium text-black/35">昨天</div>
    <!-- … -->
    <div class="px-2 pb-1 pt-4 text-[11px] font-medium text-black/35">过去 7 天</div>
    <!-- … -->
  </nav>
</aside>
```

要点：分组标题 11px/35% 黑（空态文案语言）；会话项高度 36px 与 nav-link 一致〔提取〕；选中态 = `bg-[rgba(0,0,0,0.06)] text-[rgba(0,0,0,0.9)]`（排序 tab 选中态同款）。

## 对话主区

容器：白底，内容 `max-w-[760px] mx-auto`（阅读最优行宽），上下留白，消息间距 32px。

```html
<!-- 用户消息：右对齐浅灰气泡〔组合〕（glass-pill 变体） -->
<div class="flex justify-end">
  <div class="max-w-[85%] rounded-[18px] rounded-br-[6px] bg-[#f2f2f7] px-4 py-2.5
    text-[15px] leading-[1.6] text-[#1c1c1e]">帮我把这段代码重构一下…</div>
</div>

<!-- AI 回复：无气泡，直接 Markdown 正文〔提取自 .markdown-body〕 -->
<div class="flex gap-3">
  <!-- AI 头像：字母头像回退语言〔提取〕（iOS 系统色 10% 底） -->
  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[13px] font-bold"
       style="background:rgba(0,122,255,.1);color:#007aff">S</div>
  <div class="markdown-body min-w-0 flex-1"><!-- 见下节排版规范 --></div>
</div>

<!-- 流式输出中：文末光标〔提取〕 -->
<span class="animate-caret-blink ml-0.5 inline-block h-[15px] w-[7px] translate-y-[2px]
  rounded-[1px] bg-[#1c1c1e]"></span>

<!-- 思考/加载态：shimmer〔提取〕 -->
<div class="shimmer h-4 w-40 rounded-full bg-black/[0.06]"></div>
```

入场动画：每条消息 `animation: bubbleRise .45s ease-out`〔提取〕。

## ⭐ 流式输出：缓冲区 + 展示限速 + 逐字淡入

**核心原则：上游（网络/SSE）与展示解耦。** 不管 chunk 到得多快，前端只按最大速度（cps，字符/秒）逐字播放，放不出的内容进缓冲区。完整实现见 `assets/chat-demo.html` 的 `player` 对象。

架构：

```
上游 push(html)（任意速度，SSE onchunk / 模拟突发）
      │ 只做一件事：累计进缓冲区 srcHTML，统计总字符数
      ▼
setTimeout(50ms) 播放循环（帧率无关，后台标签页不卡死）
      │ 每拍预算 = 时间间隔 × cps（小数部分结转到下拍，防止丢字）
      ▼
render(limit)：重新解析缓冲 HTML，按文本字符数裁剪
      │ 前 shown 个字符 → 普通文本节点
      │ (shown, limit] 新露出的字符 → 逐个包 <span class="char-in"> 淡入
      │ 起始位置未轮到的元素 → display:none（序号/引用框随第一个字出场）
      │ 其后的文本节点 → 移除（暂不展示）
      ▼
缓冲清空 → 收尾：光标移除、aria-busy 清除、按钮恢复
```

逐字淡入（组合自 Hero 逐字显影 + glassReveal 语言）：

```css
@keyframes charIn {
  0%   { opacity:0; filter:blur(4px); transform:translateY(3px); }
  100% { opacity:1; filter:blur(0);   transform:none; }
}
.char-in { display:inline-block; white-space:pre-wrap;      /* pre-wrap 保住空格/换行 */
           animation:charIn .38s cubic-bezier(.25,1,.5,1) both; }
```

关键实现细节：

1. **Markdown 与逐字兼容**：不能把原始 HTML 按字符切（会撕碎标签）。做法是每帧把缓冲区 HTML 整体解析成临时 DOM，用 TreeWalker 走文本节点，按全局字符序号裁剪；只有文本字符参与逐字，标签结构完整保留。
2. **结构跟随内容（重要）**：`<li>` 的序号、`<blockquote>` 的框等"结构装饰"由浏览器跟随元素而非文字绘制——若只裁剪文本，会出现序号/空框先于文字悬空的中间态。修法：给每个元素记录「起始字符位置」（进入该元素时的全局字符序号），位置未轮到的元素 `display:none`，序号/框与第一个字同时亮相。
3. **旧字符不重复动画**：每次重渲时，已展示区间重建为纯文本节点，仅本轮新露出的字符带 `.char-in`。
4. **帧率无关限速**：`budget = dt × cps`，小数进位结转（carry），60Hz/120Hz 屏幕表现一致。
5. **调度用 setTimeout 而非 requestAnimationFrame**：被遮挡/后台标签页 RAF 会被节流到近乎暂停，流式会卡死；setTimeout(50ms) 最差降为 1s 一拍仍稳定排空。
6. **缓冲可视化**：右上角 `缓冲区 N 字` 药丸（tabular-nums + 8% 黑边框），pending>0 才显示——直观证明「上游快、展示慢」。
7. **速度切换**：广场分段控件同款（慢 8 / 标准 20 / 快 45 cps），只改 `player.cps`，播放中即时生效。
8. **接真实 SSE** 只需把模拟突发换成：

```js
const reader = res.body.getReader(); const decoder = new TextDecoder();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  player.push(marked.parse(decoder.decode(value)));  // 先转 HTML 再入缓冲
}
```

## Markdown 渲染规范（.markdown-body，全部 token 层原值〔提取〕）

```css
.markdown-body { color:#1c1c1ed9; word-break:break-word; font-size:15px; line-height:1.8; }
.markdown-body h1,h2…h6 { font-family:"Outfit",…,"PingFang SC",sans-serif; color:#1c1c1e;
  margin-top:1.5em; margin-bottom:.6em; font-weight:700; }
.markdown-body h1 { letter-spacing:-.035em; font-size:1.75em; font-weight:800; }
.markdown-body h2 { letter-spacing:-.028em; font-size:1.45em; }
.markdown-body h3 { letter-spacing:-.02em;  font-size:1.2em; }
.markdown-body h4 { font-size:1.05em; }
.markdown-body p  { margin-bottom:1em; line-height:1.8; }  /* p:last-child 无下边距 */
.markdown-body ul,ol { margin-bottom:1em; padding-left:1.8em; }
.markdown-body li { margin-bottom:.35em; line-height:1.75; }
.markdown-body blockquote { color:#6c6c70; background:#007aff0a;
  border-left:3px solid #007aff; border-radius:0 8px 8px 0; margin:1em 0; padding:.6em 1em; }
.markdown-body a { color:#007aff; text-decoration:none; transition:color .25s; }
.markdown-body a:hover { color:#0071e3; text-decoration:underline; }
.markdown-body strong { color:#1c1c1e; font-weight:600; }
.markdown-body hr { background:linear-gradient(90deg,transparent,rgba(60,60,67,.15) 20% 80%,transparent);
  border:none; height:1px; margin:1.5em 0; }
.markdown-body img { border-radius:10px; max-width:100%; }
.markdown-body table { border-collapse:collapse; width:max-content; max-width:100%;
  margin:1em 0; font-size:.9em; display:block; overflow-x:auto; }
.markdown-body th,td { border:1px solid #3c3c431f; padding:.5em 1em; }
.markdown-body th { color:#1c1c1e; background:#7474800f; font-weight:600; }
.markdown-body td { color:#1c1c1eb3; }
/* 行内代码：iOS 紫 */
.markdown-body code { font-size:.88em; font-family:"JetBrains Mono","SF Mono",ui-monospace,monospace;
  color:#af52de; background:#af52de14; border-radius:5px; padding:.15em .4em; }
/* 代码块：4% 黑底浅描边（注意：不是深色主题，保持白底页面统一性） */
.markdown-body pre { background:#1c1c1e0a; border:1px solid #3c3c431a; border-radius:10px;
  margin:1em 0; padding:1em 1.2em; font-size:.88em; line-height:1.6; overflow-x:auto; }
.markdown-body pre code { color:inherit; background:none; padding:0; }
```

## 输入区〔组合，元素全为提取语言〕

固定在对话区底部，玻璃容器〔提取 glass 变体〕+ 自动增高 textarea〔提取模式 `:has(>textarea){height:auto}`〕：

```html
<div class="mx-auto max-w-[760px] px-4 pb-5">
  <div class="rounded-[20px] border border-[rgba(0,0,0,0.08)] bg-white p-2
    shadow-[0_4px_24px_rgba(0,0,0,0.05)] transition-shadow
    focus-within:border-[rgba(0,0,0,0.16)] focus-within:shadow-[0_8px_32px_rgba(0,0,0,0.08)]">
    <textarea rows="1" placeholder="给 Zero4-UI 助手发消息…"
      class="max-h-[200px] w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-[1.6]
      outline-none placeholder:text-[rgba(0,0,0,0.35)]"></textarea>
    <div class="flex items-center justify-between px-1 pt-1">
      <button class="flex h-8 w-8 items-center justify-center rounded-full text-black/45
        transition-colors hover:bg-black/[0.04] hover:text-black/75"><!-- 附件/模型选择图标 --></button>
      <button class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#202020]
        text-white transition-all hover:bg-[#383838] active:scale-[0.97]
        disabled:bg-[#B2B2B2]"><!-- 上箭头发送，lucide arrow-up --></button>
    </div>
  </div>
  <p class="pt-2 text-center text-[11px] text-black/35">内容由 AI 生成，请仔细核对</p>
</div>
```

## 工具调用组（ReAct 多轮 tool call 展示，组合方案）

多轮工具调用（ReAct：推理 → 行动 → 推理 → …）用一个**组容器**承载：

- **默认**：只显示紧凑行（终端图标 + mono 工具名 + 状态），**不渲染输入/输出**——参数与结果可能含敏感信息，一律不进前端 DOM
- **组级折叠**：正文开始流式输出时**自动折叠**为一行摘要「✓ 已完成 N 次调用 · 共 X.Xs，点击查看」；点击可重新展开轮次列表（只有名称/状态/时长，无细节可展开）

编排：`[md 段A 意图] → [工具组：轮1 → 推理间奏 → 轮2 → 轮3] → (自动折叠) → [md 正文]`，全部挂在同一头像列下。

```css
.tool-group { margin:12px 0; border:1px solid rgba(60,60,67,.1); border-radius:12px; background:#f9f9f9; overflow:hidden; }
.tool-group-header { display:flex; width:100%; align-items:center; gap:8px; height:40px;
  padding:0 12px; cursor:pointer; font-size:12.5px; transition:background-color .2s; }
.tool-group-header:hover { background:rgba(0,0,0,.03); }
.tool-group-title { color:rgba(0,0,0,.75); font-weight:500; }
.tool-group-status { display:inline-flex; align-items:center; gap:5px; font-size:11px; color:rgba(0,0,0,.4); }
.tool-group-status.running { color:#007aff; }     /* 运行态 iOS 蓝 + 旋转 loader */
.tool-group-chevron { margin-left:auto; color:rgba(0,0,0,.35); transition:transform .25s cubic-bezier(.25,1,.5,1); }
.tool-group.open .tool-group-chevron { transform:rotate(180deg); }
.tool-group-body { display:none; border-top:1px solid rgba(60,60,67,.08); }
.tool-group.open .tool-group-body { display:block; }
.tool-row { border-bottom:1px solid rgba(60,60,67,.06); }
.tool-row:last-child { border-bottom:none; }
.tool-row-line { display:flex; width:100%; align-items:center; gap:8px; height:36px;
  padding:0 12px; font-size:12px; }                /* 纯展示行，非按钮 */
.tool-row-name { font-family:var(--font-mono); color:rgba(0,0,0,.72); }
.tool-row-status { display:inline-flex; align-items:center; gap:5px; font-size:10.5px;
  color:rgba(0,0,0,.4); margin-left:auto; }
.tool-row-status.running { color:#007aff; }
```

图标：组头 = lucide wrench 14px（45% 黑）；**行首 = lucide terminal `>_` 13px（40% 黑）**——语义贴切且比齿轮类图标干净。

状态流转：行运行中「蓝色 loader + 调用中」→ 完成「绿勾 #34c759 + 已完成 · 1.4s（tabular-nums）」；组运行中「进行中 m/n」→ 折叠摘要「已完成 n 次调用 · 共 3.4s，点击查看」。无障碍：组头 `aria-expanded` 同步。

### React 版核心组件（受控自动折叠）

```tsx
function ToolCallGroup({ calls, proseStarted }: { calls: ToolCall[]; proseStarted: boolean }) {
  const [groupOpen, setGroupOpen] = useState(true);
  const done = calls.filter(c => c.state === 'done').length;
  // 正文开始 → 自动折叠（用户手动点开后不再强制收起）
  useEffect(() => { if (proseStarted) setGroupOpen(false); }, [proseStarted]);
  const allDone = done === calls.length;
  return (
    <div className={`tool-group msg-in ${groupOpen ? 'open' : ''}`}>
      <button className="tool-group-header" aria-expanded={groupOpen}
        onClick={() => setGroupOpen(v => !v)}>
        <Wrench size={14} className="text-black/45" />
        <span className="tool-group-title">工具调用</span>
        <span className={`tool-group-status ${allDone ? '' : 'running'}`}>
          {allDone
            ? <><Check size={11} color="#34c759"/>已完成 {calls.length} 次调用 · 共 {totalSec}s，点击查看</>
            : <><Loader2 size={11} className="animate-spin"/>进行中 {done}/{calls.length}</>}
        </span>
        <ChevronDown size={14} className="tool-group-chevron" />
      </button>
      <div className="tool-group-body">
        {calls.map((c, i) => (
          // 纯展示行：不渲染 args/result（敏感信息不出现在前端 DOM）
          <div key={i} className="tool-row">
            <div className="tool-row-line">
              <Terminal size={13} className="text-black/40" />
              <span className="tool-row-name">{c.name}</span>
              <span className="tool-row-status">
                {c.state === 'running'
                  ? <><Loader2 size={10} className="animate-spin"/>调用中</>
                  : <><Check size={11} color="#34c759"/>已完成 · {c.durationSec}s</>}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
// 父组件把 SSE 事件流映射为 calls 状态更新（tool_call → running，tool_result → done），
// 只保留 name/state/durationSec 三个字段；正文第一个 text chunk 到达时置 proseStarted=true。
```

## HITL 人机交互卡（Human in the loop，组合方案）

智能体执行中途需要用户决策时，在消息流里插入一张**交互卡**，流式叙述在此暂停（上游挂起），用户作答后继续——答案直接改变后续输出。三种类型覆盖常见征询：

| 类型 | 用途 | 控件 |
|---|---|---|
| `choice` | 选择（发布哪些？用哪个方案？） | 选项行列表，`multi` 多选（方点）/ 单选（圆点）+ 确认按钮 |
| `confirm` | Yes/No 确认（覆盖？继续执行？） | 主操作蓝胶囊 + 次操作白描边胶囊，Esc = 次操作 |
| `input` | 补充信息（命名/说明/参数） | 单行输入 + 提交（Enter 同效），可选「使用建议文案」预填 |

**视觉语言**（与工具组形成机器活动/用户交互的层级对比）：

- 工具组 = 灰底 `#f9f9f9`（机器的事）；HITL = **白底 + iOS 蓝 30% 边框 + 柔和蓝脉冲阴影**（需要用户注意力）
- 头部：蓝底问号图标（26px 圆角槽，同 AI 头像语言）+ 类型标签（请选择/需要确认/请输入）+ 右侧状态「脉冲蓝点 + 等待你的回复」
- 问题正文 15px/1.75，行内代码沿用 iOS 紫；次级提示 12.5px/45% 黑
- 选项行：圆角 11px 白底描边，选中 = 蓝描边 + 蓝 5% 底 + 3px 蓝光环 + 勾选标记弹性缩放入场（spring 曲线）；右侧元信息徽章（mono 11px，警示用 iOS 橙 `#ff9500` 12% 底）
- 主按钮 = 发布按钮语言（`#007aff` 胶囊 980px、hover `#0071e3` + `scale(1.03)` + 蓝阴影加深）；次按钮 = 登录按钮语言（白底 `#e6e9ef` 描边胶囊）
- 输入框聚焦 = 蓝描边 + 3px 蓝 15% 光环（iOS focus ring）

**状态机：`pending → done`（单向，不可改答案）**

- pending：卡片脉冲吸引注意力（`hitlPulse 2.4s`），控件自动聚焦（输入卡 autofocus，确认卡聚焦主按钮），出现时 `scrollIntoView`
- done（用户作答）：撤下全部控件 → 答案留在卡内（选项/确认 = 蓝色芯片，输入 = 蓝色左边线引用文本）；头部变「绿勾 + 已回复 · HH:MM」；边框褪灰、脉冲停止。**卡片不消失**——历史会话回看时决策上下文完整可溯

**与流式的衔接**：卡片是序列编排里的一个 `await` 点——`await askChoice(...)` 未 resolve，后续段落不开始。接真实后端时对应 SSE 的 `request_hitl` 事件（上游暂停）+ `POST /hitl/:id/answer`（恢复流）。

**隐私口径与工具调用一致**：卡片只含问题与选项文案；工具的中间数据（候选从哪来、判定依据）不进前端 DOM。

```css
.hitl { margin:12px 0; border:1px solid rgba(0,122,255,.3); border-radius:14px; background:#fff;
  animation:bubbleRise .45s ease-out both; }
.hitl.pending { animation:bubbleRise .45s ease-out both, hitlPulse 2.4s ease-in-out .6s infinite; }
.hitl.done { border-color:rgba(60,60,67,.12); }
@keyframes hitlPulse {  /* 柔和蓝色呼吸光环，吸引但不刺眼 */
  0%,100% { box-shadow:0 0 0 0 rgba(0,122,255,.16), 0 4px 16px rgba(0,122,255,.05); }
  50%     { box-shadow:0 0 0 5px rgba(0,122,255,.06), 0 4px 16px rgba(0,122,255,.1); } }
.hitl-head { display:flex; align-items:center; gap:8px; padding:11px 14px 0; }
.hitl-icon { display:flex; height:26px; width:26px; align-items:center; justify-content:center;
  border-radius:7px; background:rgba(0,122,255,.1); color:#007aff; }   /* lucide circle-help 14px */
.hitl-kind { font-size:12.5px; font-weight:600; color:rgba(0,0,0,.78); }
.hitl-status { margin-left:auto; display:inline-flex; align-items:center; gap:5px; font-size:11px; color:#007aff; }
.hitl.done .hitl-status { color:rgba(0,0,0,.4); }
.hitl-q { padding:9px 14px 0; font-size:15px; line-height:1.75; color:#1c1c1ed9; }
.hitl-q .note { display:block; margin-top:2px; font-size:12.5px; color:rgba(0,0,0,.45); }
.hitl-controls { padding:12px 14px; }
/* 选项行（.hitl.multi 时勾选框为方角） */
.hitl-opt { display:flex; width:100%; align-items:center; gap:10px; text-align:left;
  border:1px solid rgba(0,0,0,.1); border-radius:11px; background:#fff; padding:9px 12px; cursor:pointer;
  transition:border-color .2s, background-color .2s, box-shadow .2s; }
.hitl-opt:hover { border-color:rgba(0,122,255,.45); background:rgba(0,122,255,.03); }
.hitl-opt.sel { border-color:#007aff; background:rgba(0,122,255,.05); box-shadow:0 0 0 3px rgba(0,122,255,.1); }
.hitl-opt-mark { height:16px; width:16px; display:grid; place-items:center;
  border:1.5px solid rgba(0,0,0,.22); border-radius:999px; transition:all .2s; }  /* 单选圆点 */
.hitl.multi .hitl-opt-mark { border-radius:4.5px; }                              /* 多选方点 */
.hitl-opt.sel .hitl-opt-mark { border-color:#007aff; background:#007aff; }
.hitl-opt-mark svg { opacity:0; transform:scale(.4);                            /* 勾弹性入场 */
  transition:all .22s cubic-bezier(.34,1.56,.64,1); color:#fff; }
.hitl-opt.sel .hitl-opt-mark svg { opacity:1; transform:scale(1); }
.hitl-opt-name { font-size:13.5px; font-weight:600; font-family:var(--font-mono); }
.hitl-opt-desc { display:block; margin-top:1px; font-size:12px; color:rgba(0,0,0,.45); }
.hitl-opt-meta { margin-left:auto; font-family:var(--font-mono); font-size:11px;
  border-radius:5px; padding:2px 7px; background:rgba(0,0,0,.05); color:rgba(0,0,0,.45); }
.hitl-opt-meta.warn { background:rgba(255,149,0,.12); color:#c77700; }
/* 按钮：主 = 发布按钮语言，次 = 登录按钮语言 */
.hitl-btn-primary { height:38px; border-radius:980px; padding:0 20px; background:#007aff; color:#fff;
  font-size:13px; font-weight:600; box-shadow:0 2px 8px rgba(0,122,255,.25);
  transition:all .3s cubic-bezier(.34,1.56,.64,1); }
.hitl-btn-primary:hover:not(:disabled) { background:#0071e3; transform:scale(1.03); }
.hitl-btn-primary:disabled { opacity:.4; cursor:not-allowed; }
.hitl-btn-ghost { height:38px; border:1px solid #e6e9ef; border-radius:100px; padding:0 18px;
  background:#fff; color:rgba(0,0,0,.8); font-size:13px; font-weight:500; }
.hitl-btn-ghost:hover { background:#f5f5f5; }
/* 输入行 */
.hitl-input { height:40px; flex:1; border:1px solid rgba(0,0,0,.12); border-radius:11px; padding:0 14px;
  font-size:14px; outline:none; transition:border-color .2s, box-shadow .2s; }
.hitl-input:focus { border-color:#007aff; box-shadow:0 0 0 3px rgba(0,122,255,.15); }
/* 已回复态：答案留在卡内 */
.hitl-answer { display:flex; align-items:flex-start; gap:8px; flex-wrap:wrap; padding:0 14px 13px; }
.hitl-answer-label { font-size:11px; color:rgba(0,0,0,.4); }
.hitl-chip { border-radius:7px; padding:3px 9px; background:rgba(0,122,255,.08); color:#007aff;
  font-size:12.5px; font-weight:500; font-family:var(--font-mono); animation:bubbleRise .4s ease-out both; }
.hitl-answer-text { flex:1; border-left:2px solid rgba(0,122,255,.35); padding:2px 0 2px 10px;
  font-size:13.5px; color:rgba(0,0,0,.75); animation:bubbleRise .4s ease-out both; }
```

无障碍：选项用 `<button aria-pressed>`（组级 `role="group"`）；输入卡 `aria-label`；`.hitl-opt` 焦点环用柔和 box-shadow 而非全行 outline；确认卡 Esc 触发次操作。**用户输入文本插入 DOM 前必须 escapeHtml**。

### React 版核心组件（类型 + 状态机）

```tsx
type HitlRequest =
  | { id:string; type:'choice';  multi?:boolean; title:string; question:string;
      options:{ name:string; desc?:string; meta?:string; tone?:'ok'|'warn' }[] }
  | { id:string; type:'confirm'; title:string; question:string; yes:string; no:string }
  | { id:string; type:'input';   title:string; question:string; placeholder?:string; suggest?:string };

type HitlAnswer =
  | { id:string; type:'choice';  picked:string[] }
  | { id:string; type:'confirm'; confirmed:boolean }
  | { id:string; type:'input';   text:string };

function HitlCard({ req, onAnswer }:{ req:HitlRequest; onAnswer:(a:HitlAnswer)=>void }) {
  const [answered, setAnswered] = useState<HitlAnswer | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());        // choice
  const [text, setText] = useState('');                          // input
  const settle = (a:HitlAnswer) => { setAnswered(a); onAnswer(a); };   // 单向：落定后控件卸载
  return (
    <div className={`hitl msg-in ${answered ? 'done' : 'pending'}`} role="group">
      <div className="hitl-head">
        <span className="hitl-icon"><CircleHelp size={14} /></span>
        <span className="hitl-kind">{req.title}</span>
        <span className="hitl-status">{answered
          ? <><Check size={11} color="#34c759" />已回复 · {answered.at}</>
          : <><span className="hitl-dot" />等待你的回复</>}</span>
      </div>
      <div className="hitl-q" dangerouslySetInnerHTML={{ __html: req.question }} />
      {!answered && (req.type === 'choice') && (<>
        <div className="hitl-controls">
          {req.options.map(o => (
            <button key={o.name} className={`hitl-opt ${sel.has(o.name) ? 'sel' : ''}`}
              aria-pressed={sel.has(o.name)}
              onClick={() => setSel(s => { /* multi 切换 / 单选清空再加 */ })}>
              <span className="hitl-opt-mark"><Check size={10} strokeWidth={3.2} /></span>
              <span className="min-w-0 flex-1">
                <span className="hitl-opt-name">{o.name}</span>
                <span className="hitl-opt-desc">{o.desc}</span></span>
              {o.meta && <span className={`hitl-opt-meta ${o.tone === 'warn' ? 'warn' : ''}`}>{o.meta}</span>}
            </button>))}
          <div className="hitl-actions">
            <button className="hitl-btn hitl-btn-primary" disabled={!sel.size}
              onClick={() => settle({ id:req.id, type:'choice', picked:[...sel] })}>
              继续{req.multi && ` · 已选 ${sel.size} 项`}
            </button></div>
        </div></>)}
      {/* confirm / input 分支同构：主/次按钮或输入行+提交；onAnswer 里 POST /hitl/:id/answer 恢复流 */}
      {answered && <div className="hitl-answer">
        <span className="hitl-answer-label">你的回复</span>
        {/* choice/confirm → 芯片；input → 蓝左边线文本（text 已按纯文本渲染，无注入面） */}
      </div>}
    </div>
  );
}
// 编排：SSE 事件 request_hitl 到达 → 渲染卡片并暂停正文播放器；onAnswer → 上送后端 → 流恢复。
```



## 滚动条（全站统一〔提取〕）

```css
::-webkit-scrollbar { width:5px; height:5px; }
::-webkit-scrollbar-track { background:transparent; }
::-webkit-scrollbar-thumb { background:rgba(60,60,67,0.2); border-radius:3px; }
::-webkit-scrollbar-thumb:hover { background:rgba(60,60,67,0.35); }
/* 侧栏可用自动隐藏版 */
.scrollbar-auto-hide { scrollbar-width:thin; scrollbar-color:transparent transparent; }
.scrollbar-auto-hide:hover { scrollbar-color:rgba(60,60,67,0.2) transparent; }
```

## 动效清单（本页用到的，定义见 animations.md）

| 动画 | 用途 | 参数〔提取〕 |
|---|---|---|
| bubbleRise | 每条消息入场 | `.45s ease-out` |
| caret-blink | 流式输出光标 | `1.25s ease-out infinite` |
| charIn | 逐字淡入（组合自 Hero 逐字显影/glassReveal） | `.38s cubic-bezier(.25,1,.5,1)` |
| shimmer | 加载占位 | `1.8s infinite` |
| hitlPulse / hitlDot | HITL 卡等待态呼吸光环 / 状态点脉冲（组合） | `2.4s / 1.6s infinite` |
| fadeUp / scaleIn | 侧栏、面板入场 | `.8s / .3s` |
| 弹簧曲线 | 发送按钮 active | `scale(0.97)` |

## 无障碍

- 发送按钮输入为空时 `disabled` + `bg-[#B2B2B2]`〔提取自复制按钮 disabled 态〕
- 会话列表用 `nav aria-label="历史会话"`，当前项 `aria-current="true"`
- 流式区域 `aria-busy="true"`，结束后移除
- 打字机光标 `aria-hidden="true"`

可运行完整示例见 `assets/chat-demo.html`（历史侧栏 + Markdown/表格渲染 + 工具调用组 + 缓冲区限速流式 + 逐字淡入 + 速度切换 + **HITL 三卡联动**：多选 → 覆盖确认 → 变更说明输入，答案实时改变结尾汇总表）。
