# 127 · 业务图表统一迁入 Recharts

**状态**：已实现。用户已验收 tech-forecast 新图表效果后授权全业务迁移；本轮兼容出图、浏览器双图渲染和主要消费者回归通过，各业务真实完整报告仍需持续验收。

## 动机

保留两套绘图入口使业务提示与图稿工具分叉。统一使用 recharts-skill，同时保住培养方案的 figure/1 规格、报告嵌入校验和行政区资源，避免单纯改名导致自动流程断裂。

## 约定与接入点

- 唯一绘图技能目录为 `.agents/skills/recharts-skill`。旧 chart-visualization 目录删除，其数据校验、SVG/PDF 备用图、figure/1 CLI、参考资料、示例和地图资源迁入新目录；原技能入口不保留。旧实现作为新技能的兼容工具，不作为第二个技能加载。入口新增报告集成索引，细节见 `references/report-integration.md:1`。
- `web/server/lib/piRunner.ts:563` 为会话显式加载新技能，产教报告原依赖组也替换；`web/server/lib/skills.ts:74`、`:89`、`:169` 同步正式报告与首轮指令。就业指导、产教报告、智能分班、教学诊断、培养方案和共享报告渲染的入口、引用及文档同步迁移。人才查询地域解析 `scripts/talent-data/entities.mjs:18` 也改读新资源路径。
- `recharts-skill/scripts/figure.py:164` 在审计过的 SVG/PDF/values.json 外生成离线 Recharts 图块。`scripts/figure_runtime.js:1` 使用原生 Bar/Line/Scatter，缺失保留断线，分面保持公共纵轴；地图、矩阵、配对统计等专项几何用 Customized 承载原图，不声称全数具备原生交互。含专项图的多面板保留整图几何，不重复整图。只在图挂载成功后隐藏静态备用图，打印恢复备用图，错误边界恢复备用图。
- 图块含 data-chart-skill="recharts-skill"、唯一 data-chart-id、内联运行时、数值表与来源。多图同页重复内联库但只初始化一次，避免多个 React 实例触发 Hook 错误。`report-rendering/scripts/embed_chart.py:13` 直接调用新 CLI 复验后原子嵌入，保留原完整 figure 协议。
- 就业城市热点图仍保留 CH_CITY；`web/server/lib/htmlReport.ts:208` 兼容 recharts-skill + data-chart-kind="heatmap-chart" 与历史 heatmap-chart 标记。不放松 SVG 可访问性、未评估原因和 ID 检查。`legacyIndustryPrompts.ts` 的旧路径只用于剥离历史提示，保留原串，不注入新任务。

## 成本与取舍

否决仅修改入口名称、删除旧命令和地图，因培养方案及地域解析有执行依赖。保留静态矢量工具链使打印、复验和历史规格继续工作，但仍需系统 GI/librsvg/gjs/Poppler/mutool；HTML 内联库增加每图体积。专项图暂复用精确几何，未以错误的柱状图替代分布、矩阵或配对语义。自由报告可按配方只加载一份库；兼容 CLI 以离线可嵌入为先。

迁移时部分业务目录为 root 只读，未修改原目录权限；保留整个原技能树于 `/tmp/plaza-skills-originals-y275dfmt/skills` 后复制为当前账号可写树，未改业务数据。该临时备份不作为运行依赖。

## 验证

- Vue 类型检查、生产构建、docs:index/docs:check、105 配方一致性、git diff --check 通过。
- figure/1 几何/篡改回归 21 项、示例 5 项、报告渲染 7 项通过；培养方案 61 项（1 跳过）通过；HTML/交付 Node 回归 14 项通过，含新增 Recharts CH_CITY 误标拒绝测试。
- 人才数据范围/地域相关回归 9 项通过。首次取消查询用例因未把 Node 加入 PATH 导致 fixture 启动失败，修正命令环境后通过；未修改取消查询实现。
- 34/34 行政区资源包及全国底图校验通过。
- 无头 Chrome 离线打开同页原生横条与专项配对图：两个 Recharts 挂载、一个 Customized、两份备用图均成功隐藏。常见图与专项图均实际生成 DOM；本次未逐项验证所有业务报告、悬停和打印截图。
- 确认当前 Pi 会话末条为 assistant stop、任务队列为空后重启 foru2 后端用户服务；8768 健康检查通过。仅重启本项目服务。

## 后续路线

按真实业务报告逐个验收交互、窄屏、打印与来源；需要时将专项统计和地图扩为原生交互配方，继续保留数据口径及几何回归。大报告可优化运行时共享加载，但不能破坏独立图块离线能力。旧手记 021/023/038 的历史路径均由本条覆盖。


## 用户修订

本条迁入兼容能力的方案已被用户否决并撤销，现行约定见 [128](128-original-recharts-skill-boundary.md)。保留原始 recharts-skill，不扩展旧技能差异功能。
