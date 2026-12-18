/* tailwind.preset.js（生成物，勿手改）—— 来源：design-tokens.json
 * 用法（tailwind.config.js）：
 *   module.exports = { presets: [require('./tailwind.preset.js')], content: [...] };
 * 之后即可写 bg-primary rounded-card shadow-glass font-heading ease-spring animate-caret-blink 等语义类名。
 * ⚠ 颜色与阴影指向 var(--*)，需与 tokens.css 一起引入——这样暗色模式（跟随系统或 data-theme）
 *   对所有类名自动生效；darkMode 采用 [data-theme="dark"] 选择器策略，也可用 dark: 前缀写差异样式。
 * Tailwind v4 项目可不用本文件，直接在 CSS 里 @theme 引 design-tokens.json 的值。
 */
module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {"primary":{"DEFAULT":"var(--color-primary)","hover":"var(--color-primary-hover)","foreground":"var(--color-primary-foreground)","soft":"var(--color-primary-soft)","tint":"var(--color-primary-tint)"},"ios":{"blue":"var(--color-ios-blue)","green":"var(--color-ios-green)","red":"var(--color-ios-red)","orange":"var(--color-ios-orange)","purple":"var(--color-ios-purple)","pink":"var(--color-ios-pink)","gray":"var(--color-ios-gray)","light-gray":"var(--color-ios-light-gray)","separator":"var(--color-ios-separator)","separator-soft":"var(--color-ios-separator-soft)"},"ink":{"DEFAULT":"var(--color-ink)","hover":"var(--color-ink-hover)","disabled":"var(--color-ink-disabled)","dark-card":"var(--color-ink-dark-card)"},"surface":{"sidebar":"var(--color-surface-sidebar)","card":"var(--color-surface-card)","popover":"var(--color-surface-popover)","secondary":"var(--color-surface-secondary)","muted":"var(--color-surface-muted)","input":"var(--color-surface-input)","input-border":"var(--color-surface-input-border)","icon-border":"var(--color-surface-icon-border)","switch-off":"var(--color-surface-switch-off)","switch-off-disabled":"var(--color-surface-switch-off-disabled)","fill":"var(--color-surface-fill)"},"chart":{"1":"var(--color-chart-1)","2":"var(--color-chart-2)","3":"var(--color-chart-3)","4":"var(--color-chart-4)","5":"var(--color-chart-5)"},"fg":{"strong":"var(--text-strong)","body":"var(--text-body)","secondary":"var(--text-secondary)","muted":"var(--text-muted)","faint":"var(--text-faint)","placeholder":"var(--text-placeholder)"}},
      fontFamily: {
        body: "\"Plus Jakarta Sans\",-apple-system,BlinkMacSystemFont,\"SF Pro Text\",\"PingFang SC\",sans-serif",
        heading: "\"Outfit\",-apple-system,BlinkMacSystemFont,\"SF Pro Display\",\"PingFang SC\",sans-serif",
        mono: "\"JetBrains Mono\",\"SF Mono\",ui-monospace,monospace",
      },
      fontSize: {"display-xl":["56px",{"lineHeight":"64px","letterSpacing":"-0.035em","fontWeight":"500"}],"display-lg":["44px",{"lineHeight":"1.15","letterSpacing":"-0.035em","fontWeight":"500"}],"display":["40px",{"lineHeight":"1.3","letterSpacing":"-0.028em","fontWeight":"500"}],"title":["22px",{"lineHeight":"1.4","letterSpacing":"-0.02em","fontWeight":"600"}],"heading":["17px",{"lineHeight":"1.4","letterSpacing":"-0.02em","fontWeight":"600"}],"body-lg":["16px",{"lineHeight":"25.6px","letterSpacing":"0","fontWeight":"400"}],"body":["15px",{"lineHeight":"22px","letterSpacing":"0","fontWeight":"400"}],"caption":["12px",{"lineHeight":"1.5","letterSpacing":"0","fontWeight":"400"}],"micro":["11px",{"lineHeight":"1.45","letterSpacing":"0","fontWeight":"400"}]},
      borderRadius: {"pill":"980px","glow":"24px","xl":"20px","lg":"16px","md":"12px","sm":"10px","field":"11px","chip":"8px","xs":"5px"},
      boxShadow: {"card":"var(--shadow-card)","soft":"var(--shadow-soft)","menu":"var(--shadow-menu)","glass":"var(--shadow-glass)","glass-hover":"var(--shadow-glass-hover)","glass-pill":"var(--shadow-glass-pill)","glass-strong":"var(--shadow-glass-strong)","primary-glow":"var(--shadow-primary-glow)","primary-glow-hover":"var(--shadow-primary-glow-hover)","ink":"var(--shadow-ink)"},
      transitionTimingFunction: {
        standard: "cubic-bezier(.25,1,.5,1)",
        spring: "cubic-bezier(.34,1.56,.64,1)",
        sheet: "cubic-bezier(.32,.72,.25,1)",
      },
      maxWidth: {
        container: "1280px",
        reading: "760px",
      },
      screens: {
        nav: "1100px",
        wide: "1280px",
      },
      keyframes: {"fadeUp":"0% {opacity:0; transform:translateY(24px)} to {opacity:1; transform:translateY(0)}","glassReveal":"0% {filter:blur(4px); opacity:0; transform:translateY(16px) scale(.98)} 100% {filter:blur(0); opacity:1; transform:translateY(0) scale(1)}","heroImgIn":"0% {opacity:0; transform:translateY(20px) scale(.97)} to {opacity:1; transform:translateY(0) scale(1)}","scaleIn":"0% {opacity:0; transform:scale(.94)} to {opacity:1; transform:scale(1)}","fadeIn":"0% {opacity:0} to {opacity:1}","navMegaEnter":"0% {opacity:0; transform:translateY(-6px)} to {opacity:1; transform:translateY(0)}","bubbleRise":"0% {opacity:0; transform:translateY(10px)} to {opacity:1; transform:translateY(0)}","floatOrb":"0%,100% {transform:translate(0) scale(1)} 33% {transform:translate(20px,-15px) scale(1.04)} 66% {transform:translate(-10px,10px) scale(.97)}","gentlePulse":"0%,100% {opacity:1; transform:scale(1)} 50% {opacity:.75; transform:scale(.98)}","rainbowBorder":"0% {background-position:0%} to {background-position:200%}","shimmer":"0% {background-position:-200%} to {background-position:200%}","caretBlink":"0%,70%,to {opacity:1} 20%,50% {opacity:0}","charIn":"0% {opacity:0; filter:blur(4px); transform:translateY(3px)} 100% {opacity:1; filter:blur(0); transform:none}","menuIn":"from {opacity:0; transform:scale(.97) translateY(-4px)} to {opacity:1; transform:none}","toastIn":"from {opacity:0; transform:translateY(-12px) scale(.94)} to {opacity:1; transform:none}"},
      animation: {"fade-up":"fadeUp .8s cubic-bezier(.25,1,.5,1) both","glass-reveal":"glassReveal .6s cubic-bezier(.25,1,.5,1) both","scale-in":"scaleIn .3s cubic-bezier(.34,1.56,.64,1) both","bubble-rise":"bubbleRise .45s ease-out both","caret-blink":"caretBlink 1.25s ease-out infinite","char-in":"charIn .38s cubic-bezier(.25,1,.5,1) both","menu-in":"menuIn .18s cubic-bezier(.25,1,.5,1)","toast-in":"toastIn .42s cubic-bezier(.34,1.56,.64,1) both","float-orb":"floatOrb 8s ease-in-out infinite","gentle-pulse":"gentlePulse 2.4s ease-in-out infinite","shimmer":"shimmer 1.8s infinite","rainbow-border":"rainbowBorder 3s linear infinite"},
    },
  },
};
