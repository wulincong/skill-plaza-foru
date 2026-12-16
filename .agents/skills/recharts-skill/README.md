# recharts-skill

把 [Recharts 官方示例](https://recharts.github.io/zh-CN/examples/) 蒸馏成一个按**使用场景**检索的技能，并附带一个把全部配方画在同一页面上的画廊。

- **技能**：`recharts-skill/` —— 官方示例页的 103 个示例，每个蒸馏成一个自包含、可直接运行的配方（`.tsx`），外加 2 个为基础场景补齐的配方（基础饼图、横向条形图），共 105 个。选型指南以"用户想表达什么"为关键词，而不是以图表组件为入口。
- **画廊**：仓库根目录的 Vite 工程 —— 页面上的卡片直接 import 技能里的配方文件，所以页面上跑的代码就是智能体会读到的代码。
- **纯 HTML 方案**：不用 Vite 也能用这些配方。有 Node 时一条命令把配方打包成双击即开的单文件；没有 Node 时用免构建模板。详见下文。

## 运行画廊

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
```

页面按图表家族分成 14 个分区（与官方示例页一致），每张卡片显示配方名、官方示例来源、场景关键词、可交互的图表、要点和完整代码。顶部搜索框和「场景分组」按场景关键词筛选——这正是技能做选型用的同一组关键词。

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器（固定端口 5173） |
| `npm run build` | 类型检查 + 生产构建，产物在 `dist/` |
| `npm run preview` | 预览生产构建 |
| `npm run typecheck` | 只做类型检查（`strict`） |
| `npm run check:skill` | 技能一致性检查：配方头部、依赖、SKILL.md 索引、纯 HTML 素材 |
| `npm run standalone -- <配方ID> [-o out.html]` | 把一个配方打包成单个 HTML 文件 |
| `npm run standalone:assets` | 重新生成免构建模板依赖的 `vendor/` 脚本 |

两个自检页面用于自动化验证每个配方都能渲染，结果写在 `window.__SELFTEST__`：

- `/?selftest=1` —— 105 个配方一次性挂载在同一页，4 秒后测量。
- `/?selftest=iso` —— 逐个隔离挂载/卸载，把控制台输出精确归因到具体配方（约 105 × 5 秒）。
- 任意一种加 `&only=a,b` 只测指定配方，例如 `/?selftest=iso&only=bar-biaxial`。

判定的不只是“有 SVG”：每个配方至少要画出 3 个图形元素才算通过，所以扇区没画出来的饼图会被判失败。这些页面会给 `requestAnimationFrame` 加定时器兜底，因为后台标签页不触发动画帧时 Recharts 的入场动画永远不会结束。

`/?eval=1` 渲染 `eval/case-*/Chart.tsx` —— 这些是用真实提示词测试技能时，由智能体按 SKILL.md 选型后写出的图表，结果写在 `window.__EVAL__`。

## 纯 HTML 方案

Recharts 是 React 组件库，所以页面里必须有 React 的运行时；但用户不需要 Vite。技能自带两种已实测（`file://` 双击打开、控制台无报错）的落地方式，由 `references/standalone-html.md` 说明：

- **打包成单文件（首选）**：把配方 TSX 原样和 React、Recharts 一起内联进一个 HTML，约 600–675 KB（gzip 约 190 KB），离线可用，没有运行时转换。

  ```bash
  npm run standalone -- line-simple -o line-simple.html                       # 撑满窗口
  npm run standalone -- bar-candlestick -o k.html --width 600 --height 360    # 定尺寸、居中
  ```

- **免构建模板**：`recharts-skill/assets/standalone/` 整个目录拷走即可用，不需要任何工具。它靠三个本地脚本工作：一个由 `build-standalone-assets.mjs` 生成的 React 19 全局变量包（Recharts 的 UMD 版需要 `React`、`ReactDOM`、`ReactIs` 三个全局变量，而 React 19 不再发布 UMD 版）、Recharts 官方 UMD 版、以及 `htm`。页面里用 htm 语法写图表，规则见文档。

`standalone-examples/` 里是用第一种方式生成的几个样例，可以直接双击打开。

## 安装技能

技能目录可以整体拷贝，不依赖本仓库的其他部分：

```bash
# ZCode 用户级技能目录（所有项目可用）——Git Bash
cp -r recharts-skill ~/.zcode/skills/recharts-skill
```

PowerShell 下是 `Copy-Item -Recurse recharts-skill "$HOME\.zcode\skills\recharts-skill"`。

也可以放到某个项目的 `.zcode/skills/` 或 `.agents/skills/` 下，只在该项目可用。安装后新开一个会话，提到画图需求时技能会自动触发，或用 `/recharts-skill` 手动加载。

## 技能结构

```
.
├── index.html, vite.config.ts, tsconfig.json, package.json   画廊工程
├── src/                          画廊页面（App、ChartCard、recipes 数据层、SelfTest 自检页、EvalPage 评测页）
├── eval/                         技能测试的产出（eval/case-*/Chart.tsx），由 /?eval=1 渲染
├── standalone-examples/          用配方打包出的单文件 HTML 样例
├── dist/                         生产构建产物
└── recharts-skill/               技能，可整体拷贝
    ├── SKILL.md                  选型指南：意图 → 图表家族 → 场景速查表 → 通用增强 → 落地步骤 → 自检清单
    ├── references/
    │   ├── recipes/              105 个配方，文件名即配方 ID
    │   ├── recipe-conventions.md 配方约定（新增或修改配方前必读）
    │   ├── recharts-v3.md        Recharts 3.x 要点与 2 → 3 迁移的坑
    │   └── standalone-html.md    纯 HTML 落地方式：打包单文件 / 免构建模板 / CDN
    ├── assets/standalone/        免构建模板 template.html 与 vendor/ 脚本
    └── scripts/
        ├── lib/                  头部解析器、场景分组常量、加载与校验（画廊也在这里导入前两者）
        ├── build-standalone-html.mjs   把配方打包成单个 HTML
        ├── build-standalone-assets.mjs 重新生成 assets/standalone/vendor/
        ├── sync-recipe-index.mjs       由配方头部重新生成 SKILL.md 的「场景速查表」
        └── check-skill.mjs            一致性检查
```

每个配方文件开头的注释是唯一的真相源：智能体读它来决定何时用、怎么改；画廊读它来渲染卡片和筛选器；脚本读它来生成 SKILL.md 的索引。

15 个场景分组：趋势与变化、类别比较与排名、构成与占比、分布与统计、关系与相关、目标·阈值·进度、范围·区间、增减·盈亏、时间轴与金融、多维画像、交互与探索、视觉与动画、坐标轴与刻度、数据缺失与性能、布局与尺寸。

### 新增或修改配方

1. 按 `references/recipe-conventions.md` 写 `references/recipes/<id>.tsx`。
2. `node recharts-skill/scripts/sync-recipe-index.mjs` 更新 SKILL.md 的索引。
3. `npm run check:skill` 确认通过。

## 来源与版本

- 示例源码取自 recharts 仓库的提交 `665ff07f`（官方示例页页脚标注的提交，对应 Recharts 3.10.1）。
- 配方在 **recharts 3.11.3**、React 19、TypeScript 5.9 `strict` 下验证通过。
- 官方示例遵循 MIT 许可证，版权归 Recharts Group；配方由此蒸馏而来，沿用同一许可。
- `assets/standalone/vendor/` 里的第三方脚本均为 MIT 许可：`Recharts.js` 是 Recharts 官方 UMD 版（附许可声明文件）；`react-globals.min.js` 由 React、ReactDOM、react-is 打包而来，版权归 Meta；`htm.js` 是 htm 的 UMD 版。
