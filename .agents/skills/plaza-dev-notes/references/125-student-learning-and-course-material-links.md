# 125 · 个性化学习计划、学习路径与推荐课程

**状态**　2026-12-18 已实现。新生成的学习计划使用 Zero4-UI 紧凑排版，以路径图取代旧路径表，所有学习日直接可读。保留既有网页、课程目录核验、宿主复核与教材直链禁用规则。

## 从学习路径图直达日程 · 2026-12-18

**动机与取舍**　原表格需要逐行查找阶段与单元的关系。改为阶段间用箭头表示建议顺序，阶段下直接列出单元与对应学习日。先修条件保留原文，避免把时间顺序画成强制依赖。不重复放置路径表，也不要求模型另写图稿。时间统计继续使用 Recharts，路径图采用有序列表、CSS 连线和原生锚点，禁用脚本仍可阅读和定位。

**实现**　`.agents/skills/student-learning/SKILL.md:47`、`references/plan-format.md:51` 沿用 stages → units → days 的结构，使用方式见 `docs/index.md:23`。`scripts/build.py:151、176、183–190、234` 复用日程编号和分钟合计，阶段、单元及学习日分别指向 stage-N、unit-起始日和 day-N。跨周单元只在图中出现一次。`assets/plan.css:68、95、101、138` 默认纵向排布，700 像素起可并排放置目标和单元，960 像素起在支持子网格与嵌套样式的浏览器中将 2 至 5 个阶段横排。更多阶段保持纵向，避免缩小文字或横向滚动。

**验证与后续**　`tests/test_build.py:138、158` 核验顺序、跨周归属、锚点唯一性、时长和转义。Python 15 项、Node 45 项、技能格式与文档索引检查通过。真实会话四周网页在 Chrome 1320、820、390、320 像素下检查 4 阶段、8 单元、12 日和 24 项任务，图文无裁切，阶段、单元、日程跳转及明暗主题通过。另在禁用脚本时用 1、2、3、5、7 阶段样例检查 8 种宽度，覆盖 38 天跨周单元。尚未实测 iOS Safari。将来如需并行或选修分支，应先定义与校验依赖字段。

## 紧凑版沿用 Zero4-UI · 2026-12-18

**动机与取舍**　连续日程方便扫读，但自定义灰蓝色和扁平表格偏离项目视觉规范。保留紧凑行距，按阶段使用圆角容器，避免按天、按任务层层套卡。直接引用项目内的设计变量，单页增加约 15 KB，避免独立维护第二套明暗主题。

**实现**　`.agents/skills/student-learning/scripts/build.py:16、214` 先内联同级 `zero4-ui/assets/tokens.css`，再写入 `assets/plan.css`。宿主和会话构建器使用同一份样式文件。部署需保留该相对路径，无需向广场注册 Zero4-UI。按该技能 `references/design-tokens.md`、`components.md`、`data-table.md` 的规范，`assets/plan.css:1、23、34、40、130、187` 复用图表色、玻璃导航、胶囊按钮和圆角表格，窄屏重排，打印去掉阴影。入口和使用说明见 `SKILL.md:47`、`docs/index.md:23`。

**验证与后续**　`tests/test_build.py:44` 覆盖主题内联与外部样式依赖。Python 13 项、Node 45 项、技能校验和文档索引检查通过。广场会话生成四周计划，12 天共 24 项任务。Chrome 在 1320、820、390、320 像素分别检查公网成品和无课程样例，覆盖浅色与深色、导航与图表、按日跳转、打印可见性和课程外链，无横向溢出或额外网络资源请求。更新共享变量后需重验明暗对比度，尚未实测 iOS Safari。

## 连续阅读的学习计划 · 2026-12-18

**动机与取舍**　逐日点击妨碍通读与对照，大卡片和重复的时长统计又使展开后的日程过长。改用连续表格、分隔线和按日定位。长计划仍需滚动，通过阶段、周次、单元和学习日锚点缩短查找时间。取消折叠控件和嵌套滚动区，保留图表的周日视图切换。

**约定与接入点**

- `.agents/skills/student-learning/SKILL.md:32–39`、`references/plan-format.md:3` 要求摘要写具体成果，任务写操作和自查标准。生成过程、目录异常与内部假设不作为正文。说明见 `docs/index.md:21、32`，广场简介和任务入口见 `web/src/data/skills.ts:79`、`web/src/data/useTaskConfigs.ts:102`。
- `scripts/build.py:136–141、203–225` 保留时间假设校验，未指定时间时显示建议节奏。已有基础和可选的 `profile.preparation` 直接列出。仅在有核准课程时渲染“推荐课程”和导航，保留课时、开放状态及详情链接。匹配和引用校验见 `scripts/build.py:72、92、188`。
- `scripts/build.py:168–186、226–240` 将阶段目标与先修要求编为路径表，逐日输出静态任务行。`assets/plan.css:59、93、123` 在桌面并排呈现任务与自查标准，窄屏改为上下排列。`assets/plan.js:2` 只负责图表，阅读和定位不依赖脚本。

**验证与后续**

- 同一份四周、24 项任务的样例，新旧版均展开后用 Chrome 对比。1320 像素宽时文档高度从 6525 降到 3943 像素，390 像素宽时从 11380 降到 6980 像素。结果只适用于该样例。
- 另经真实会话生成四周研究助理计划，12 个学习日、26 项任务默认可见，仅链接到《机器学习基础与应用》详情。公网网页与无课程本地样例在 1320、820、390、320 像素宽度检查图表切换、日程跳转、打印显示、裁切与横向溢出，均通过。无课程样例无外链。Python 12 项、Node 45 项、技能格式、文档索引与前端生产构建通过。
- 后续用更长周期的真实计划复核连续阅读与定位体验，尚未验证长期教学效果。

## 先编排学习路径，再匹配平台课程 · 2026-12-18

**动机与参考**

平台目录无法覆盖每个学习主题。先按岗位任务、所需能力和个人差距编排学习，再给对应单元匹配课程，避免把目录边界当作能力边界。保留理论进阶、研究方法、求职、转岗与应用方向。

参考本机 `/home/wlc/project/agent-workshop-zi/jd-pipeline-new-version` 下的 `src/course/generate.ts:64–102`、`src/course/prompt.ts:12–65`、`src/course/outline.ts:126–145`。原实现从目标岗位定义与画像抽取 tasks/contents、skills/details，再生成模块、教学单元和有序课程，按结构校验。提取先修递进、单元去重和上下文衔接原则，未接入对方服务、数据库或回写流程。放弃固定三模块、24 节课、48 学时、只面向初学者实训的约束。没有用户提供的画像或岗位说明时仅做针对目标的推演，不声称已核查真实招聘要求。

**约定与接入点**

- `web/src/data/useTaskConfigs.ts:99–114` 保持五个输入，增加理论进阶、研究准备与转岗提升选项。`web/src/data/skills.ts:74`、`web/server/lib/skills.ts:178`、`.agents/skills/student-learning/SKILL.md:10–32` 与 `docs/index.md:13` 统一先设计再匹配，计划说明见 `references/plan-format.md:1`。
- `scripts/build.py:114` 校验 profile.scope 和 stages[].prerequisite、goal、completion。阶段内 units[] 按顺序承载 title、work、skill、gap 和 days[].tasks[]。阶段、单元各自不能重名，单元允许跨周。任务 kind 仅为原理、方法、应用、复盘，按主要活动归类。每个学习日校验分钟预算，跨阶段连续编号，周次取实际学习日序号与 days_per_week，周末不补空任务。验收和依赖的教学合理性仍需按目标判断。
- `scripts/build.py:68、88、150` 保留课程 ID 与名称核验，每门课都要进入具体任务。full 要求每个单元均有非待开放的匹配课程。partial 时未覆盖的单元照常学习，self 时不渲染选课入口。移除通用课程目录外链，唯一允许的外链为本轮核准的优才知路课程详情。既有网页保持可读，旧 JSON 再编辑时需按新结构重排。
- `scripts/build.py:60、189–238` 与 `assets/plan.js:14、36、51` 使用项目内 recharts-skill 的 standalone 运行时及 pie-gap-rounded、bar-stacked 配方，程序将受信脚本内联，图表只读已汇总的分钟数。时间分配环图、周日切换堆叠图、岗位能力表、周计划表与学习日来自同一份任务。路径按天跳转，初版仅展开每阶段首日，现已全部展开。样式见 `assets/plan.css:1`，沿用 Zero4-UI 明暗主题与窄屏布局。

**成本与验证**

内联运行时每页增加约 0.9 MB，保持单文件与无外部脚本加载，沿用宿主重新渲染和逐字节对比，未开放附件，也未修改共享图表技能。图表呈现计划时间，不代表能力测评分数、实际学习记录或平台课程总课时。

- Python 10 项、Node 45 项通过，包含跨周与末周不足、重复单元、时间与课名校验、无匹配零外链、宿主防篡改和交付 API。技能格式、文档索引、Vue 类型检查及生产构建通过。
- 真实低权会话按机器学习研究助理目标生成 4 阶段、8 单元、12 天、720 分钟的计划。公网 Chrome 在 1320、820、390 与 320 像素下核对双图、按周与按天切换、折叠、周次与末日跳转，无横向溢出或失效锚点，唯一外链为匹配课程详情。另用无匹配本地页面在相同宽度检查，外链为零。8 周边界用合成样例验证，尚未进行真实长周期教学效果评估。

**后续**　如将来接入真实岗位画像，按明确授权标识来源、版本与适用范围，继续区分岗位证据与学习建议。若需记录进度，再设计个人账号存储和隐私边界。

## 课程目录与交付边界 · 2026-12-18

**动机**　学习网页可转发，持链接即可查看教材会绕过课程平台的账号权限。学生需要能选课和安排每天的练习，原文件留在课程平台管理。

**来源与取舍**

- 只读核对指定 MySQL，课程主表为 `course_system.course`，章节与课时见 `course_chapter`、`course_chapter_period`。按 ID 或名称均未找到用户给出的《大数据行业案例实训》，无法确认这套库与线上目录的同步关系。连接信息只放在本机 `.agents/skills/student-learning/.env`，权限 0600，Git 忽略，字段见同目录 `.env.example`。线上不读取该文件，不把数据库账号交给会话。
- [课程列表](https://class.foru-ai.com/talent/course/list?extRes=false)及 [示例详情](https://class.foru-ai.com/talent/course/detail?id=2084547103303217153) 均可核对该课，详情提示敬请期待。采用站点公开的 `POST /gateway/course/api/course/list`，不用不一致的库拼接详情，也不向平台发送学生需求。以 `extRes=false` 分页，接口实测 totalPage 为 0，按 totalCount 收齐并校验 ID。仅选有课时、非测试的 NORMAL 课程。ID 全程使用十进制字符串，避免 JS 截断。以 isFree=1 标记免费，当前页面约定的 coursePrice=99999 标记待开放，其余需确认权限。开放提示不能证明学生有权学习。
- `.agents/skills/student-learning/scripts/catalog.mjs:7` 每轮取目录，超时 15 秒，上限 2000 条，重复、缺页或接口错误均返回 unavailable。实测 116 条中 109 条进入候选。每轮增加一次完整目录请求，换取与发布状态同步。后续目录增长或接口变更时优先对接正式的开放状态字段和分页契约。

**接入与校验**

- `web/src/data/skills.ts:74`、`web/src/data/useTaskConfigs.ts:99` 保留原输入。技能入口 `.agents/skills/student-learning/SKILL.md:14` 与 `docs/index.md:13` 约定按能力缺口、基础和时间匹配，优先可学习课程，待开放课程只供拓展，关联任务可独立完成。Zero4-UI 只供项目设计参考，未注册到广场。
- `web/server/lib/piRunner.ts:567、585` 不再给学习会话挂载知识库中继、密钥或通用报告生成依赖。`web/server/index.ts:1824、2101` 在宿主内存保留本轮数据，原子写入 `.learning-request.json` 的 runId、startedAt、messages 和 catalog。目录只含 status 与 courses，每门课只含 id、name、periods、tags、access。查询失败须等用户选择，接受自主规划时引用真实用户消息。成功但无匹配时可直接自主规划。
- `.agents/skills/student-learning/scripts/build.py:35、137` 按 `references/plan-format.md` 验证 `learning-plan.json` 的 full、partial、self 及任务时长、课程名称与 ID、引用完整性，使用 `assets/plan.css:1` 输出独立网页。只允许目录和详情链接。舍弃自由编排与附件支持，减少每次生成页面的差异。
- `web/server/index.ts:1564、1838、1882、1973` 先校验再发送终态，拒绝在聊天中另发资料链接。`web/server/lib/learningPlan.ts:19、43` 使用受信脚本与内存目录重建页面，`web/server/lib/delivery.ts:196` 发布前比对暂存副本，只允许单独一个 index.html。多一次 Python 渲染用于防止改写工作区目录、另加文件或改动 HTML 绕过校验。
- `web/server/lib/weknora.ts:80、149` 取消签发与文件转发，旧路由固定返回 410 和 no-store。`web/server/lib/delivery.ts:27、283` 在响应中将历史教材入口改成课程列表，取消 allow-downloads，不修改存档或其他智能体的附件。旧授权记录不会被读取。已经下载的副本无法收回。

**验证与后续**

- 学习构建 7 项、WeKnora 检索 14 项 Python 测试通过。Node 的 learningPlan、weknora、delivery、conversation、studentLearning、delivery-api、skill-docs 合计 45 项通过，覆盖篡改、夹带附件、目录故障、跨块历史链接和 API 交付。技能入口校验、文档索引检查、Vue 类型检查和生产构建通过。
- 真实 plaza-sandbox 会话生成两天学习网页，两门课 ID 与当前目录一致，无附件。公网 Chrome 在 1280、390 和 320 像素宽度下检查明暗主题、阶段跳转与横向溢出，均正常。重启后后端和前端代理健康检查通过。旧报告的 66 处教材链接已移除，去重后的 44 个原地址从公网逐一 GET 均返回 410 和 no-store。
- 完整八周学习计划、实际账号报名权限、上游目录故障时的真实多轮选择仍待业务验收。后续如需转向库内查询，先确认环境及对应关系并配置专用只读账号。

---

## 历史记录 · 课程包与教材入口（已废弃）

## 动机

学生提交目标岗位、学习目标、当前基础和时间后，需要先匹配团队课程包，再拿到每天能做的任务与教材。只有检索片段不能充当学习资源，带 X-API-Key 的上游 URL 也不能直接作为浏览器可点入口。复用现有表单、Pi、Python 检索和 HTML 交付，不新增模型客户端或学习管理数据库。

## 输入与接入点

- `.agents/skills/student-learning/SKILL.md:1` 定义完整/部分/无匹配、访问故障、先修与预算、教材绑定及交付边界；`docs/index.md:1` 说明读者、证据门槛、设计原则和使用方法。
- `web/src/data/useTaskConfigs.ts:65` 只有 role（必填）、goal、foundation、availability；`web/src/data/skills.ts:62` 注册卡片，`UsePage.vue:133` 使用岗位命名任务。知识库不出现在学生表单，默认万维自建课程库 `b627daef-d505-4f16-9ee9-76474a6e5bde`。
- `web/server/lib/skills.ts:155` 注册回落规则，`:208` 加入安装集合，`:212` 声明共享数据依赖。`piRunner.ts:567` 挂载 student-learning、weknora-retrieval、report-rendering 及知识库原生工具，`:576` 开启受限中继；会话回收/子进程退出关闭中继，初始化失败也清理。
- `web/server/index.ts:1906` 将实际用户消息存入 `.learning-request.json`，供故障后自主规划的授权原话回查。该文件不作为公开产物。

## 检索与宿主边界

`weknora-retrieval/scripts/retrieve.py:128` 起新增 `tags --kb [--keyword --page]`，适配实例的 data 内嵌 data/total/page/page_size。`documents --tag` 先核对分类属于指定库，随后以 tag_id 筛选，并逐项检查文档分类、库归属。所有分页返回 items/next_page。`:124` 同时保留 content_preview/content_truncated，避免 matched_content 为生成问题时丢失答案。

`web/server/lib/weknora.ts`：

- 宿主从环境或技能 `.env`（600）读 Key；`LEARNING_KB_IDS` 限定学习会话库，默认上述 ID。如另有 `WEKNORA_KB_IDS`，学习范围必须在其内。上游固定 HTTPS，不接受任意地址或重定向。
- `openKnowledgeRelay` 监听 loopback 随机端口和 256 位随机路径，会话仅取得 `.weknora-runtime.json` 的限库能力凭证；原生工具 `weknora_retrieve` 支持 tags/documents/search/chunks。宿主用参数数组运行 Python，Key 仅进子进程环境，错误不回显 stderr 或上游正文。调用可取消，另有90秒执行上限。PiRunner 显式剔除 WEKNORA_API_KEY 后经 JsonlChannel.env 启动 Pi，覆盖非 sudo 运行时，防止宿主环境凭据继承；Python 子进程仍由宿主单独注入 Key。
- 查询结果/失败写 `.weknora-evidence.jsonl`，带宿主本轮 runId、不含 Key。构建器按本轮 runId 检查故障，旧成功记录不能绕过本轮失败后的用户选择；无本轮故障时允许复用已核证据。`pi-tools.mjs` 的 tool_call hook 阻止改写来源、通道、用户消息记录和向会话外 write/edit。它约束正常模型行为，不声称抵御任意间接程序或同 UID 恶意进程。
- 当前受信本地 CLI 仍可独立使用；低权会话必须显式挂载工具，不能读取技能 `.env`。

## 教材入口与持久性

只有校验过库与分类的 documents 结果能签发逐文档 192 位随机授权。记录 `{kb, document, title}` 存在 `DELIVERIES_DIR/learning-materials/<token>.json`，目录700、文件600；不进 Git。结果附 `preview_url` 和 `download_url`，origin 复用 `DELIVERY_PUBLIC_BASE_URL`，不把上游 Key 放进 URL。

`GET/HEAD /api/learning-materials/:token/(preview|download)` 先从固定上游读取文档当前元信息，核对 ID 与 knowledge_base_id，迁出授权库即失效；再获取对应文件，验证当前配置库范围；不带公开目录列表，不接受任意路径。PDF 预览内联，Word/其他类型附件下载，nosniff/no-store 和 sandbox；上游无权限/删除/故障明确失败，不回显敏感正文。能力记录独立于临时 Pi 通道，宿主重启后仍可使用；上游权限与文件仍须有效。

与现有分享报告一致，**持链接可访问**，不是账户制学生身份鉴权。用户已要求报告附教材并可点击；否决在报告中暴露 API Key，也不把 Key 填入查询串。代价是转发教材链接会授予对应单文档访问；后续可增加有效期、撤销、学生登录与访问审计。默认不永久缓存教材副本，不承诺资料方删除后仍可下载。

`delivery.ts:114` 检测报告中的逐文档平台入口并存可选 `materialDownloads` 元信息；`:230` 仅这些网页增加 `sandbox allow-downloads`。保留不透明来源、不允许弹窗、表单、同源凭据与主站 API fetch。其他报告 CSP 保持原规则。真实浏览器验证教材可从报告点击下载。

## 计划构建与报告

内部 `learning-plan.json` 约定见 `student-learning/references/plan-format.md`：profile、mode=full/partial/self、summary、assumptions、days_per_week、minutes_per_day、courses（分类ID与文档ID）、stages/days/tasks（任务、分钟、教材引用、完成标准）、adjustments。构建器从宿主来源记录核对分类名、教材归属及实际授权链接；已匹配课程至少用于一个任务，每天任务总分钟不得超预算，按学习日数计算周数。

`student-learning/scripts/build.py:136` 以计划文件所在目录定位工作区，可显式 --workdir，不依赖 shell cwd；拒绝把技能安装目录作为工作区。子进程均在该工作区执行，调用共享渲染器 minimal 主题并登记 delivery.json。真实模型曾 cd 到技能目录后试图重建缺失来源，已通过工作区定位、禁止改来源与回归修复，失败样例不计验收通过。

无匹配自主规划仍需成功查询留证。服务故障后只有用户明确选择才能继续，fallback_authorization 引用实际用户消息；构建器核对原话来源并在成品说明未完成库内核验，不把失败当空结果。原话包含关系仅验证来源，语义授权及课程难度仍由智能体与用户核对。

每日任务用共享 actions 的富文本链接，避免普通 table 单元格仅转义文本导致链接不可点击。共享 report.css 将嵌套 actions 的 h3–h6 统一任务字号，修复层级较深时标题过小。正文不出现内部 schema/工具过程；没有观测统计不强制凑统计图。

## 验证与限制

- Python 检索14项、学习计划9项通过；覆盖分类分页、归属、问题命中与正文、真实链接、任务预算、故障授权和从其他 cwd 构建。
- Node 新增中继/教材/工具hook测试6项、四字段注册1项；HTTP/SSE/恢复/交付与静态网页回归通过。另有模型中继、会话、问题卡与 PDF 相邻回归通过。技能格式、文档索引、Vue 类型检查及生产构建通过。
- 真实 Key 的分类与目录查询成功，拿到“智能模型训练”课程包教材并检索内容。真实 Pi/优才模型产出五学习日计划，修复后复用真实来源成功构建并登记工作区网页。Chrome 在1280/390宽度检查四字段与报告，无横向溢出；报告实际含18处教材入口，点击成功下载课程大纲 Word，无页面错误。
- 测试在本工作区和 /tmp 独立运行，不覆盖在线仓库。当前执行者 zjf 无 wlc 的免密 sudo，因此没有以 plaza-sandbox 真跑本次新工具；宿主配置文件权限、会话共享组和生产材料持久目录仍需部署验收。测试的本地能力链接不宣称当前线上可访问。
- 时间预算结构检查不解析任意自然语言时间；必须人工/模型对照学生原话，八周或更长计划的可执行性尚未实测。

## 后续路线

同步变更到服务仓库，凭据交由服务用户持有并保持沙箱不可读；确认无活跃任务后仅重启后端，检查 health、低权取证、报告与教材访问。之后按需要增加学生账户鉴权、能力链接撤销/期限和进度反馈，不在首期实现打卡或成绩系统。

## 独立审查回填

基于本会话代码的独立审查发现4项，均已修复并回归：宿主环境 Key 继承、旧成功掩盖本轮故障、文档迁库旧链接越权、故障自主规划仍声称无匹配。审查未读取磁盘，范围限制保留；真实低权与生产部署仍待验。

## 独立服务低权验证补注 · 2026-11-18

当前副本已由zjf独立服务监听LAN4189、loopback8768，非同步覆盖原wlc服务。补齐限定sudo规则和本副本workspace ACL后，真实plaza-sandbox会话20261118-164355-72tw经LAN/api/chat成功调用weknora_retrieve并返回智能模型训练分类和1份文档。低权启动与知识库中继已验，完整低权学习报告及八周任务仍待业务验收；此前“sudo权限不足”的限制已解除。

## 表单补充说明 · 2026-11-18

已实现：在四项基础信息后新增 notes（补充说明、textarea、选填、全宽），示例默认空。复用UsePage.buildPrompt按字段生成用户消息的机制，非空内容以“补充说明”随本轮请求传递，不新增API字段或更改知识库查询协议。技能入口明确将其作为重点内容、设备条件与学习约束，冲突时再澄清。用户文档同步更新；不引入第五项必填条件。

验证：表单注册回归、文档索引检查、Vue类型检查和生产构建通过；Chrome在当前LAN入口填写补充说明并拦截提交请求，确认用户原文随学习规划消息传递，未启动真实模型任务。


## 公网教材入口复验 · 2026-12-17

`web/server/lib/weknora.ts:46、119` 以部署配置生成逐文档预览、下载入口。授权记录与域名无关。既有报告和沿用旧证据重新构建的网页在交付响应中兼容旧地址，保留令牌、文件和知识库校验，见 [088](088-artifact-presentation-and-web-hosting.md)。

本机正式服务重启后，从新域名打开已有学习计划，66 处教材入口对应 22 份资料。逐一 GET 去重后的 44 个地址，均返回 200，检查响应头与文件开头，17 份 PDF 可内联预览，5 份 Office 文档按附件交付，22 个下载均为附件。Chrome 实际下载一份教材，未请求旧域名。未重新运行整份计划生成或重新签发授权。

## 合并回归修复 · 2026-12-18

修复 2026-11-25 合并提交 `9ba801b` 解冲突引入的三处回归：

- `web/server/lib/skills.ts:278`：将 `student-learning` 恢复至 `INSTALLED_SKILLS`，恢复 Pi `--skill` 自动挂载、`installedTimeoutMs` 超时与 `/api/skills` 的 `installed: true` 及 `SKILL.md` frontmatter 描述。
- `web/server/index.ts:2092-2102`：恢复 `student-learning` 轮次上下文 `.learning-request.json` 原子写入（合并 `priorRuns`、`params.messages` 与 `originalUserText`，权限 `0o640`），恢复 `.weknora-evidence.jsonl` 的 `runId` 隔离及故障后 `fallback_authorization` 原话校验。
- `web/src/data/studentLearning.test.mjs:13`：随 `UseTaskConfig` 移除 `knowledge` 字段改为断言 `'knowledge' in config === false`；`web/server/delivery-api.test.mjs:171-175` 补充校验 `.learning-request.json` 与 `/api/skills` 的 `installed: true`。

验证：`studentLearning.test.mjs`（1/1）、`weknora.test.mjs`（6/6）、`delivery-api.test.mjs`（12/12）、`test_build.py`（9/9）全部通过；重启 `skill-plaza-backend.service` 后 `127.0.0.1:8767/api/health`、`127.0.0.1:4188/api/health` 均返回 `ok: true`，`/api/skills` 已确认 `student-learning` 为 `installed: true`。真实模型故障降级与完整八周计划仍待业务验收。
