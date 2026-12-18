# 动效系统（keyframes 与缓动）

## 缓动与时长

| 场景 | 缓动 | 时长 |
|---|---|---|
| 颜色/透明度过渡 | `cubic-bezier(.25,1,.5,1)`（标准 ease-out） | 0.2–0.3s |
| 卡片上浮/按钮弹入 | `cubic-bezier(.34,1.56,.64,1)`（弹簧，带过冲） | 0.3–0.45s |
| 导航栏滚动态切换 | `cubic-bezier(.25,1,.5,1)` | 0.3–0.5s |
| 循环动画 | `ease-in-out` / `linear`（流光） | 1.8–8s |

微交互细节：
- 按钮 active：`scale(0.97)`（Tailwind 写法 `active:scale-[0.97]`）
- 蓝按钮 hover：`scale(1.03)` + 辉光扩散
- 卡片 hover：`translateY(-3px) scale(1.005)`

## 核心 keyframes

```css
/* 入场通用：上浮淡入 */
@keyframes fadeUp { 0% {opacity:0; transform:translateY(24px)} to {opacity:1; transform:translateY(0)} }

/* 玻璃揭示：模糊→清晰 + 上浮（质感关键帧） */
@keyframes glassReveal {
  0%   { filter: blur(4px); opacity: 0; transform: translateY(16px) scale(.98); }
  100% { filter: blur(0);   opacity: 1; transform: translateY(0)   scale(1); }
}

/* Hero 图入场 */
@keyframes hero-img-in { 0% {opacity:0; transform:translateY(20px) scale(.97)} to {opacity:1; transform:translateY(0) scale(1)} }

/* 缩放入场（弹层/菜单） */
@keyframes scaleIn { 0% {opacity:0; transform:scale(.94)} to {opacity:1; transform:scale(1)} }
@keyframes fadeIn  { 0% {opacity:0} to {opacity:1} }

/* 导航 mega 菜单下落 */
@keyframes nav-mega-enter { 0% {opacity:0; transform:translateY(-6px)} to {opacity:1; transform:translateY(0)} }

/* 气泡升起（聊天气泡感） */
@keyframes bubbleRise { 0% {opacity:0; transform:translateY(10px)} to {opacity:1; transform:translateY(0)} }

/* 漂浮光球：三段位漂移 */
@keyframes floatOrb {
  0%, 100% { transform: translate(0) scale(1); }
  33%      { transform: translate(20px,-15px) scale(1.04); }
  66%      { transform: translate(-10px,10px) scale(.97); }
}
.animate-float-orb { animation: floatOrb 8s ease-in-out infinite; }

/* 微呼吸（状态点/太阳装饰） */
@keyframes gentlePulse { 0%,100% {opacity:1;  transform:scale(1)}   50% {opacity:.75; transform:scale(.98)} }
@keyframes sun-breath  { 0%,100% {opacity:.55; transform:scale(1)}   50% {opacity:.65; transform:scale(1.04)} }

/* 流光：彩虹边框/骨架屏 */
@keyframes rainbow-border { 0% {background-position:0%}   to {background-position:200%} }
@keyframes shimmer        { 0% {background-position:-200%} to {background-position:200%} }
.shimmer { background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.6), rgba(255,255,255,0)) 0 0/200% 100%;
           animation: shimmer 1.8s infinite; }
```

以上核心 keyframes 已全部并入 `assets/tokens.css`（由 design-tokens.json 生成，共 16 个），`<link>` 引入即用。
常用辅助态（`spin` / `pulse` / `ping` / `shakeX` / `accordion-down/up` / `caret-blink` 打字机光标）按名自行实现即可，一两行 keyframes 即可复刻。

## Hero 逐字入场实现

H1 的每个字符被包成独立 `<span>`，初始 `opacity:0; filter:blur(8px); transform:translateY(12px)`，JS 按序号延迟逐个置回 `opacity:1; filter:blur(0); transform:none`（每字约 30–50ms 间隔，CSS transition 完成插值）。效果：一行大标题像「逐字显影」。

复刻要点：
1. 拆字时保留空格（用 `&nbsp;` 的 span 占位）；
2. `aria-label` 放在 h1 上、内层 span 全部 `aria-hidden`，保证无障碍；
3. 交错延迟建议 `i * 35ms`，transition `all .6s cubic-bezier(.25,1,.5,1)`。

```jsx
// React 复刻示意
function AnimatedHeadline({ text }) {
  return (
    <h1 aria-label={text} className="…">
      <span aria-hidden className="flex flex-wrap justify-center">
        {text.split("").map((ch, i) => (
          <span key={i}
            style={{ transitionDelay: `${i * 35}ms` }}
            className="char inline-block opacity-0 blur-[8px] translate-y-3 transition-all duration-500">
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </span>
    </h1>
  );
}
// useEffect 后给容器加 .in 类，.in .char { opacity:1; filter:blur(0); transform:none }
```

## 无缝横向滚动（企业 logo 墙）

实现模式：内容复制两份放 flex 行内，`animation: scroll-left 30s linear infinite`（translateX 0 → -50%），hover 时 `animation-play-state: paused`。
