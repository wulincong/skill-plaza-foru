# 137 · 单机任务库、内部任务 API 与常驻 Worker

2026-12-18 更新。任务接口仍走 `/api/auth/sandbox`，通过透明代理接收 `TOKEN` 和 `TOKEN_ROLE_GROUP_COLLEGE` 根路径共享 Cookie。下文关于旧 `plaza_auth_*` 的内容为迁移前记录。平台校验及按环境区分的任务归属继续生效。[132 共享登录迁移](132-unified-account-cas-sso.md)

**状态**　2026-11-30 已实现并在本机实测。这是 [129](129-sandbox-v2-greenfield-migration.md) 的第三步：范围是单机、每个状态目录一个 Worker、公众号报告一种任务。后续本机业务暂停续跑、Worker 意外退出及同机备份恢复已分别验收，结果见 [129 第四、五步](129-sandbox-v2-greenfield-migration.md)。对外邀请与放行另验。现网服务没有改动，主后端新增的同源入口默认关闭。

## 动机

129 第三步要求两个账号能独立提交、排队和重连：任务、输入与事件持久化，API 进程重启和浏览器断开都不影响执行，所有入口按所有者鉴权。第二步的 runner 一次只跑一轮，靠进程信号收尾，需要一层任务控制把它变成可排队的常驻服务。

独立验收先后指出四处问题，均已修正并各有回归：某人排队超过候选条数后其他人的任务领不到；同一毫秒内提交的任务按任务编号的随机后缀排序；任务接口不在登录 Cookie 的作用路径下，浏览器一律 401；带登录态的纯图片页沿用通用交付策略时，图片被浏览器的 ORB 拦截。

## 约定细节

代码在 `sandbox-v2/`，用法见该目录 `README.md`。进程入口 `bin/task-api.ts`、`bin/task-worker.ts`，可复验入口 `bin/queue-acceptance.ts`。

### 任务库

`sandbox-v2/src/task-store.ts`。SQLite（WAL、`synchronous=FULL`），文件是状态目录下的 `queue.sqlite`，权限 0600，状态目录须为 0700（`:211`）。它是任务、输入和事件游标的唯一权威，API 与 Worker 各自打开同一个文件。

| 表 | 字段与约束 |
| --- | --- |
| `task` | `id, owner_id, request_id, skill, request_text, input_hash, submit_seq, status, attempt_id, run_id, worker_id, revision, cancel_requested_at, error, result, created_at, started_at, finished_at, last_seq`；`(owner_id, request_id)` 唯一 |
| `task_event` | 自增 `seq, task_id, at, kind, payload`；随状态变更在同一事务写入 |
| `worker_lease` | 单行：`worker_id, pid, started_at, heartbeat_at` |

- 状态：`queued → running → succeeded | failed`。取消是 `cancel_requested → cancelled`，排队中的任务直接 `cancelled`。重启对账把旧尝试记为 `interrupted`，不自动重跑。
- 幂等提交（`:294`）：同所有者、同 `requestId`、输入相同返回原任务（200），输入不同返回 409。`submit_seq` 取提交事件的 `seq`，领取按它排队，同一毫秒内也是真实的提交顺序。
- 事务领取（`:344`）：`BEGIN IMMEDIATE` 内核对全局与每人名额，由 SQL 直接选出提交最早且所有者未满额的任务。名额缺省全局 2、每人 1。
- 围栏（`:336`）：领取、进度事件和终态都要求活动租约（心跳在 15 秒内）且 `attempt_id` 相符。取消一旦提出，晚到的成功或失败一律记为已取消，结果清空（`:403`）。
- 租约（`:454`）：旧进程还活着就不易主，心跳再旧也一样；旧进程确认退出后才能接管。

### 内部 API

`sandbox-v2/src/task-api.ts`，入口 `startTaskApi`（`:135`）。只监听 `127.0.0.1`，缺省端口 8790，缺省拒绝所有带 `Origin` 的请求。接口前缀是 `/api/auth/sandbox`：广场登录 Cookie 的作用路径是 `/api/auth`，任务、事件、网页、图片和下载因此与登录同路径，浏览器用同一份 Cookie，不接触平台令牌，也没有放宽 Cookie 路径。

| 入口 | 约定 |
| --- | --- |
| `POST /tasks` | 202。请求体只接受 `requestText`、`requestId`、`skill`，出现所有者字段返回 400 |
| `GET /tasks`、`GET /tasks/:id` | 只返回登录身份自己的任务 |
| `GET /tasks/:id/events` | SSE。`Last-Event-ID` 或 `?after=` 从游标续读；收到终态事件后流结束；游标已在终态时重连立即结束 |
| `POST /tasks/:id/cancel` | 202。终态任务返回 409 |
| `GET /tasks/:id/web/…`、`GET /tasks/:id/downloads/:n` | 成品读取，编号只在任务内有效 |

除健康检查外，每个入口先确定登录身份，再以这个身份查任务：别人的任务与不存在的任务同样返回 404，不暴露任务是否存在。

成品读取复用 `web/server/lib/delivery.ts` 的 `handleDelivery`，策略是固定的名字（`:204`）。公众号报告是纯图片页，用 `images-only`：`sandbox allow-same-origin` 且 `script-src 'none'`，页面保留站点来源，图片子请求才带得上登录 Cookie。通用页面保持原来的 `sandbox allow-scripts` 与不透明来源。策略名在代码里写死，调用方拼不出 `allow-scripts` 与 `allow-same-origin` 并存的组合。

同源入口在 `web/server/lib/taskApiProxy.ts:11`。主后端配置 `PLAZA_TASK_API_URL`（只接受本机回环的 http 地址）后，把 `/api/auth/sandbox/…` 原样转给任务 API，位置在通用登录接口之前（`web/server/index.ts:303`）。不配置时没有这条路径，实测请求落到登录接口并返回 404。

### 身份

`sandbox-v2/src/identity.ts`。`web/server/lib/unifiedAuth.ts:34` 的 `createPlatformClient` 是登录入口与任务 API 共用的平台客户端，环境配置和判定只有一份。

- 统一登录（`:74`）：所有者写作 `unified:<test|prod>:<平台账号 id>`，两种环境的身份互不相通。上游账号 id 必须是非空、无空白的字符串（`:36`），否则视为未登录。只认配置环境对应的那一个 Cookie（`authCookieName`，`unifiedAuth.ts:28`）。每次请求都向上游核对令牌，没有本地会话缓存，上游停用即时生效。
- 测试身份（`:95`）：`test:<名字>`。只在显式给出 `PLAZA_TASK_STATE_DIR` 时才能启用，供验收脚本使用。

### 常驻 Worker

`sandbox-v2/src/task-worker.ts`，入口 `runTaskWorker`（`:122`）。

- 启动顺序：取租约（旧进程还活着就退出，`:136`）→ 重启对账（`:141`）→ 开始领取。对账只处理任务库里登记的 `run_id`：先按标签回收容器与工作卷并确认已清空，再把任务记为中断。回收没有确认之前不领取新任务。CLI 入口发起的运行不在任务库里，不会被碰。
- 全局名额就是通道数，每条通道领取并执行一个任务（`:220`）。执行只调用 `runWechatReport`，不回退到宿主 Pi。
- runner 不再安装进程级处理。撤销经 `AbortSignal` 传达（`sandbox-v2/src/wechat.ts:186`）：先吊销本次网关授权，再停止并回收沙箱，不保留阶段成果。进程信号的收尾只在 CLI 入口里做。
- 执行期间每 0.5 秒查一次取消请求。停止时不再领取，进行中的尝试记为中断。没有安装 `uncaughtException` 处理，进程崩溃就退出，残留由下一次启动的对账收尾。
- 事件只记阶段名、工具名与是否出错，以及沙箱的运行时、用户与镜像；工具输出和消息正文不入库。结果摘要不带宿主路径。

## 暂停与续跑

第四步在同一套任务库、Worker 与 runner 上加入了安全点暂停、检查点与续跑，状态机、回收确认与竞态处理的约定见 [138](138-sandbox-task-pause-resume.md)。

## 成本与取舍

- **否决 API 与 Worker 同进程**：API 重启会中断执行，API 也不应持有 Docker 权限。
- **否决在 API 里保存可撤销的本地会话**：退出撤销需要另一套状态。沿用每次向上游核对，代价是带 Cookie 的每个请求（包括网页里的每张图片）都访问一次统一身份服务。
- **否决用 `created_at, id` 当排队次序**：任务编号带随机后缀，同一毫秒内次序不确定，改为提交事件的序号。
- **否决先取前 N 条候选再在内存里过滤**：一个人积压超过 N 条时，别人的任务永远排不上，改为 SQL 直接筛选。
- **否决把任务接口放在 `/api/auth` 之外**：浏览器不会把登录 Cookie 发到那里。也不放宽 Cookie 的作用路径，那会让登录态出现在更多接口上。
- **否决给纯图片页沿用通用交付策略**：`sandbox allow-scripts` 让文档成为不透明源，子资源请求带不上同站 Cookie。纯图片页没有脚本，可以保留站点来源；两个授权绝不同时给出，策略名固定在代码里。
- **租约只在旧进程确认退出后易主**：旧进程假死时需要人工处理，换取不可能出现两个 Worker 同时写同一个库。

## 后续扩展路线

- 异机备份恢复、断电与磁盘故障下的持久性、配额与容量、多 Worker 与多机，以及 T03 等其他技能接入同一通道。暂停与续跑目前只有公众号报告一种安全点，其他技能要各自定义批次边界。
- 运行记录与成品的保留周期。目前每个任务的 `runs/` 与 `deliveries/` 一直保留。

## 验证

在项目根目录执行：

```bash
npm --prefix sandbox-v2 test                          # 不需要 Docker 与模型
npm --prefix sandbox-v2 run queue:acceptance          # 临时状态目录、测试身份 A 与 B、真实的模型与岗位数据
```

**实测（2026-11-30）。** 单测 86 项通过，其中第三步新增 27 项。严格类型检查无错误：`web/node_modules/.bin/tsc --noEmit --target es2023 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions --strict --skipLibCheck --types node --typeRoots /opt/plaza-runtime/lib/node_modules/@earendil-works/pi-coding-agent/node_modules/@types --allowJs sandbox-v2/src/*.ts sandbox-v2/bin/*.ts`。

可复验入口最近一次 28 项全部通过，约 4 分钟，用的是临时生成的测试身份、真实的模型与岗位数据：

- A1、B1 同时执行并交付，A2 排队，名额空出后被自动领取并交付。重复提交只对应一个任务，同一 `requestId` 换内容返回 409。B 对 A 的任务查询、订阅、取消都是 404，列表只含自己的任务。
- API 被强制退出期间，两个沙箱照常运行，事件继续写入任务库。重启后原任务的尝试不变，从游标续读到的事件与任务库里该任务 `seq > cursor` 的记录逐条一致，跨所有者仍被拒绝。
- 成品网页 16 张图，ZIP 内 16 个 PNG。B 读 A 的网页、图片与压缩包都是 404，读自己的是 200。
- 排队中的任务直接取消且从未被领取。执行中的任务从提出取消到结束 1 秒，沙箱已回收，结果不提供。
- 第二个 Worker 启动即退出。Worker 被强制退出后任务与容器仍在；重启后先回收旧容器，再把任务记为中断且不重跑，随后正常交付新任务。结束时 6 个运行没有残留的容器与工作卷。

主后端既有的交付回归 11 项通过。未配置 `PLAZA_TASK_API_URL` 时 `/api/auth/sandbox/tasks` 落到登录接口并返回 404，配置后转给任务 API。

**仍待验证。** 真实平台账号下的完整流程（本次验收与独立浏览器验证用的都是测试身份）；断电与磁盘故障下的持久性；容量与配额；备份恢复；多 Worker 与多机。
