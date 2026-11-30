# 离线 runsc 沙箱：固定版本的 Pi 与受信 Worker

真实 Pi 在 gVisor（`runsc`）容器里启动，由受信 Worker 核对 Docker 实际回报后才使用。同一 Worker 按受信声明装载不同业务技能。通用任务通过独立的 API 和队列运行；单任务 CLI 也可用于验收。

## 设计原则

- **只认登记的镜像。** Worker 用业务登记的镜像 ID 启动（通用技能使用 `skills-image.lock.json`，离线基线使用 `image.lock.json`），启动前把本机镜像与登记逐项比对；标签、不存在的摘要、与登记不符的镜像都在创建任何资源之前被拒绝。
- **只认 runsc。** Worker 不接受其他运行时，包括 Docker 已注册的 `runc`。运行时未注册、或注册了却无法启动容器，都是明确失败，不回退。
- **核对回报而不是核对请求。** 容器创建后、启动前，Worker 从 Docker 读回运行时、挂载清单与读写权限、用户、capability、网络、限额、环境与标签，逐项与约定比对，任何一处不符就不启动。
- **失败时不扩大损失。** 一次启动只释放自己创建的容器与工作卷。同一 `runId` 在任何 Worker 上同时最多成功一个，被拒的一方不碰胜者的资源。
- **输入范围由配置决定。** 只读输入必须位于 Worker 显式配置的受信输入根目录之内，没有配置就不挂载。

## 跑一次真实公众号报告

在项目根目录执行，使用已登记的 `wechat-image.lock.json` 业务镜像和本机受信网关的现有模型、岗位库配置。

```bash
npm --prefix sandbox-v2 run wechat -- --request '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
```

命令从空工作区启动 Pi，重新取数、写作、成图并回收容器。终端会列出网页、图片包、私有运行回执和各项检查。成功退出码为 0。默认文件保存在当前用户的 `~/.local/state/plaza-sandbox-v2/`，传入 `--store` 可选择独立的验收目录。`--json` 输出结构化结果。报告生成与运营人员确认存稿是两个步骤，该命令只生成和核验成品。

## 目录

| 路径 | 内容 |
| --- | --- |
| `image/Dockerfile`、`image/entrypoint.sh` | 镜像定义与容器内启动器 |
| `image/pi/package.json`、`image/pi/package-lock.json` | Pi 与依赖的锁定版本 |
| `image/lock.mjs`、`image/build.mjs` | 依赖锁与镜像构建脚本 |
| `image.lock.json` | 已登记的镜像 ID、Pi 版本、依赖 integrity、基础镜像摘要 |
| `src/sandbox.ts` | Worker：预检、启动、核对、结束与回收 |
| `src/spec.ts` | 资源命名、限额、输入校验、创建请求、Docker 侧核对规则 |
| `src/docker.ts` | Docker Engine API 客户端（本地 unix socket，固定 API 版本） |
| `src/pi-rpc.ts` | Pi 的 JSONL RPC 通道（只按 LF 分帧，带背压与帧上限） |
| `src/host.ts`、`src/tar.ts`、`src/registry.ts` | 宿主 cgroup 读回、归档读取、登记与源码核对 |
| `bin/acceptance.ts` | 一键实机验收 |
| `bin/sandbox.ts` | 运维命令 |
| `test/` | 不依赖 Docker 的单元测试与从真实运行抓取的夹具 |

## 使用

前置条件：本机 Docker 已注册 `runsc`，当前用户能访问 Docker socket，已登记的镜像在本机。

```bash
# 项目根目录执行
npm --prefix sandbox-v2 run acceptance    # 一条可重复的实机验收，约 13 秒
npm --prefix sandbox-v2 test              # 单元测试，不需要 Docker
```

验收输出每项的实测值，失败时退出码为 1。需要机器可读的结果时直接调用脚本，经 npm 运行会带上 npm 的横幅行：

```bash
node sandbox-v2/bin/acceptance.ts --json
```

运维命令：

```bash
node sandbox-v2/bin/sandbox.ts verify-image          # 登记与源码、本机镜像是否一致
node sandbox-v2/bin/sandbox.ts preflight             # Docker、运行时与镜像
node sandbox-v2/bin/sandbox.ts list                   # 带沙箱标签的容器与工作卷
node sandbox-v2/bin/sandbox.ts reclaim <runId>        # 回收指定运行的全部资源，可重复执行
```

受信代码里的用法：

```ts
import { SandboxWorker, loadImageLock } from './sandbox-v2/src/sandbox.ts'

const worker = new SandboxWorker({
  image: await loadImageLock(),
  inputsRoot: '/srv/plaza/inputs',          // 要挂输入时必须显式给出
})
const handle = await worker.start({
  runId: 't03-20261124-0001',
  inputs: [{ hostPath: '/srv/plaza/inputs/task-01', target: '/input/task' }],
})
await handle.rpc.request({ type: 'get_state' })             // 与 Pi 的 JSONL RPC
await handle.bash('ls -la /work')                           // 真实 Pi 进程在沙箱内执行，不经模型
const result = await handle.shutdown()                      // 有序退出并释放资源
```

`handle.done` 在容器退出后兑现结束结果，不会 reject。`handle.terminate(reason)` 停止整个容器。`handle.listWork()` 与 `handle.readWorkFile()` 只在容器运行期间有效。

## 启动过程

1. 校验 `runId`、限额与输入。输入按真实路径比对，符号链接与 `..` 逃逸被拒。
2. 预检：Docker 可达且 API 版本够，`runsc` 已注册，镜像的 ID、架构、标签、用户、入口、层与环境同登记相符。
3. 认领：创建本次运行的工作卷，读回它的尝试标签。卷已存在且不属于本次，说明这次运行已被占用或留有未回收资源，直接拒绝。
4. 创建容器，从 Docker 侧核对。先建立 attach 再启动，Pi 的第一行输出不会丢。启动后再补核网络接入与运行状态。
5. 就绪：Pi 应答 `get_state`，会话目录在 `/work` 下；沙箱内实际是非 root、gVisor 内核、登记的 Node 版本。
6. 结束：容器退出后读退出状态，释放本次的容器与工作卷。结果分为 `exited`、`error`、`timeout`、`oom`、`terminated`。

同一 `runId` 的并发启动只成功一个：工作卷名在一次运行内唯一，Docker 对同名卷的创建串行执行，后来者拿到的是已有对象。

## 隔离与限额

容器离线、非 root（`65532:65532`）、根文件系统只读、丢弃全部 capability、禁止提权、不挂设备、不发布端口、输出只走 attach 流不落日志。挂载只有本次的可写 `/work` 与只读输入，宿主家目录、仓库、`.env`、Docker socket 都不在容器内。

| 限额 | 默认 | 生效位置 |
| --- | --- | --- |
| CPU | 1 核 | 宿主 cgroup |
| 内存 | 512 MiB，不用交换 | 宿主 cgroup；`/work` 与 `/tmp` 的数据也计入 |
| 进程（沙箱内） | 96 | 沙箱内 `RLIMIT_NPROC`，触顶时新进程被拒，沙箱其余部分继续运行 |
| 进程（宿主兜底） | 256 | 宿主 cgroup，含 gVisor 自身线程；触顶时整个沙箱退出 |
| 运行时长 | 300 秒 | 容器内 `timeout` 自行退出；Worker 在到点后仍在运行时兜底停止 |
| `/tmp` | 16 MiB，不可执行 | 沙箱内 tmpfs |
| `/work` | 256 MiB，2048 个 inode | Docker 创建的 tmpfs 卷，由宿主内核在文件创建时强制 |

沙箱内每个线程约占 2 个宿主任务，所以沙箱内上限须满足 `2 × tasks + 64 ≤ pids`，保证先在沙箱内被拒。调用方调低 `pids` 而未给出 `tasks` 时，`tasks` 自动跟随下调。

`/work` 用 tmpfs 卷是因为 bind mount 没有容量上限，而给现有磁盘启用配额需要重挂；tmpfs 卷的字节与 inode 上限不依赖磁盘配额功能，验收里实测写到上限即被拒。

## 镜像

基础镜像以摘要固定，经 ECR Public 镜像站拉取，摘要与两个独立的 Docker Hub 镜像站按标签解析的结果一致。Pi 及全部依赖由 `package-lock.json` 锁定，每个条目都带 sha512 integrity，安装时禁用生命周期脚本。构建上下文只装入 Dockerfile、入口脚本与两个依赖文件，不读取仓库其他内容、宿主环境或凭据。

```bash
node sandbox-v2/image/lock.mjs                # 重新生成依赖锁
node sandbox-v2/image/build.mjs               # 构建并重新登记镜像 ID
node sandbox-v2/test/capture-fixtures.mjs     # 重建镜像后重新抓取测试夹具
```

本机构建不保证逐字节可复现，每次构建后镜像 ID 都会重新登记，Worker 只认登记的 ID。

## 在同一基座登记智能体

1. 把业务入口及资源放在 `.agents/skills/<id>/`，包括 `SKILL.md` 与 `docs/index.md`，将镜像所需文件纳入 Git。
2. 在 `sandbox-v2/skills/<id>.json` 登记 `plaza-sandbox-skill/1`。最小示例见 `skills/industry-education-policy.json`。在 `skills` 列出主技能和伴生技能，`capabilities` 自动装配相应共享工具与数据查询上下文。`extensions` 只需填写业务额外扩展。通用静态网页和文件由工作区的 `delivery.json` 登记。只需文字答复的技能使用 `delivery.required=false`。
3. 需要运行中暂停的长任务声明安全点、要保存的工作区路径及必需文件。续跑使用同一任务、Pi 会话、不可变镜像和已保存的输入。排队中的任务可直接暂停。变更镜像前先处理待续跑的旧检查点。
4. 本机先确保已登记的 Pi 与报告依赖镜像存在，运行 `npm --prefix sandbox-v2 run build:skills`。构建器按声明打包，额外的本地语料只从明确列出的 `data/` 目录读取。完成后在候选任务排空时重启 `skill-plaza-task-api.service` 与 `skill-plaza-task-worker.service`。普通新增业务无需改 Worker、API 或容器启动器。

使用身份目录接口 `GET /api/auth/sandbox/skills` 取得可选智能体，向 `POST /api/auth/sandbox/tasks` 发送含 `skill`、`requestText`、`requestId` 的 JSON。省略 skill 的旧客户端沿用公众号报告。新技能可以直接指定任意已登记标识。网页发布、撤回和文件读取独立于具体智能体。

| 共享能力 | 业务侧入口 | 宿主控制 |
| --- | --- | --- |
| 网页交付与分享 | `delivery.json` 的 web 条目 | 通过 `/tasks/:id/pages/:n/` 私读；所有者对 `/tasks/:id/publications/:n` 发 POST 或 DELETE。GET 查询分享状态 |
| 文件下载 | 同一清单的 files 条目 | 私有下载地址由任务详情的 `result.delivery.downloadPaths` 返回 |
| 公开检索与正文 | `web_search`、`web_fetch` | `capabilities.web`、公网地址检查、单任务额度 |
| 平台岗位数据 | `talent_query`、`talent_inspect` | `capabilities.talent`、业务区域产业、允许指标和查询预算 |
| WeKnora 知识库 | `weknora_retrieve` 的 documents/search/chunks | `capabilities.knowledge` 与 Worker 环境 `PLAZA_TASK_KB_GRANTS` 的账号/库映射；团队上游凭据由宿主受限配置提供 |

## 任务队列、内部 API 与常驻 Worker

上面的入口一次只跑一轮。下面几部分把它变成可排队的常驻服务，API 与 Worker 是两个进程，只通过任务库（SQLite）交换状态。

| 位置 | 作用 |
| --- | --- |
| `src/task-store.ts` | 任务库：任务、输入、事件游标与 Worker 租约。提交幂等，事务领取，终态只由当前尝试写入 |
| `src/task-api.ts`、`bin/task-api.ts` | 本机内部 API：只监听回环地址，缺省拒绝所有带 `Origin` 的请求 |
| `src/task-worker.ts`、`bin/task-worker.ts` | 常驻 Worker：领取任务，在 runsc 沙箱内执行，写回进度与终态 |
| `src/identity.ts` | 身份来源：统一登录的受信账号，或只在验收时启用的测试身份 |
| `web/server/lib/taskApiProxy.ts` | 主后端的同源入口，默认关闭 |

```bash
# 项目根目录执行；两个进程用同一个状态目录
PLAZA_TASK_STATE_DIR=/path/to/private-directory npm --prefix sandbox-v2 run task-api
PLAZA_TASK_STATE_DIR=/path/to/private-directory npm --prefix sandbox-v2 run task-worker

# 可复验入口：临时状态目录、测试身份、真实的模型与岗位数据
npm --prefix sandbox-v2 run queue:acceptance          # 提交、排队、所有者隔离、API 重启、取消、Worker 重启
npm --prefix sandbox-v2 run pause:acceptance          # 排队暂停与终止、安全点暂停、续跑、Worker 重启、旧尝试回执
```

| 环境变量 | 缺省 | 说明 |
| --- | --- | --- |
| `PLAZA_TASK_STATE_DIR` | `~/.local/state/plaza-sandbox-v2/queue` | 任务库、运行记录与私有成品的根目录，须为 0700 |
| `PLAZA_TASK_API_PORT` | `8790` | API 的回环端口 |
| `PLAZA_TASK_ALLOWED_ORIGINS` | 空 | 允许发起请求的浏览器来源，逗号分隔 |
| `PLAZA_TASK_GLOBAL_SLOTS`、`PLAZA_TASK_USER_SLOTS` | `2`、`1` | 全机与每人同时执行的任务数 |
| `PLAZA_TASK_TEST_IDENTITIES` | 未设置 | 测试身份文件，只在与显式的 `PLAZA_TASK_STATE_DIR` 同时出现时生效 |
| `PLAZA_TASK_API_URL` | 未设置 | 主后端把 `/api/auth/sandbox` 转给这个本机 http 地址 |

平台登录的配置与广场后端相同（`PLAZA_ENV`、`PLAZA_AUTH_*`）。

### 本机常驻、邀请试用和备份

两个用户服务的源文件在 `deploy/systemd/skill-plaza-task-api.service` 和 `deploy/systemd/skill-plaza-task-worker.service`。安装后分别用 `systemctl --user` 管理。任务页使用同源路径 `/#/experience?sandbox=1`。广场后端启用 `PLAZA_TASK_API_URL` 前可先为任务 API 设置 `PLAZA_TASK_INVITED_OWNERS`，逗号分隔两个有权使用的账号标识，例如 `unified:test:<平台账号ID>`。显式空名单关闭账号入口。

在设置了相同 `PLAZA_TASK_STATE_DIR` 的终端执行 `node sandbox-v2/bin/task-admission.ts drain` 可停止新提交及领取。`status` 返回当前执行数，收尾后停止 Worker。备份工具在已有的私有父目录中新建一个恢复目录，将 SQLite、已引用的交付和检查点按摘要校验后复制：

```bash
python3 -I sandbox-v2/bin/task-backup.py "$PLAZA_TASK_STATE_DIR" "$BACKUP_PARENT"
```

恢复时把独立的 API 和 Worker 都指向输出目录，先验证任务和成品，再用 `node sandbox-v2/bin/task-admission.ts open` 恢复接单。原实例与恢复实例只选一处继续派发。运行调试日志和模型凭据由各自的存储流程管理。

### 接口

都在 `/api/auth/sandbox` 之下。广场登录 Cookie 的作用路径是 `/api/auth`，所以任务、事件、网页、图片与下载和登录同路径，浏览器用同一份 Cookie，不需要接触平台令牌。除健康检查外，每个入口先确定登录身份，再以这个身份查任务；别人的任务与不存在的任务同样返回 404。请求体只接受 `requestText`、`requestId`、`skill`。

| 方法与路径 | 说明 |
| --- | --- |
| `GET /skills` | 当前服务登记的智能体目录 |
| `POST /tasks` | 提交，`202`。同一 `requestId` 且输入相同返回原任务（`200`），输入不同返回 `409` |
| `GET /tasks`、`GET /tasks/:id` | 自己的任务列表与详情 |
| `GET /tasks/:id/events` | 事件流。用 `Last-Event-ID` 或 `?after=` 从游标续读，收到终态事件后流结束 |
| `POST /tasks/:id/cancel` | 终止。排队中、暂停中的任务直接结束；执行中的任务先吊销授权，再停止并回收沙箱 |
| `POST /tasks/:id/pause` | 暂停。排队中的任务立即暂停、不占名额；执行中的任务在下一个安全点停下并存检查点 |
| `POST /tasks/:id/resume` | 续跑。已暂停的任务，或中断、失败时仍有检查点的任务，重新排队 |
| `POST /tasks/:id/publications/:n`、`DELETE /tasks/:id/publications/:n` | 所有者发布或撤回该页；分享链接仅开放该页目录 |
| `GET /tasks/:id/web/…`、`GET /tasks/:id/downloads/:n` | 成品。公众号报告是纯图片页，用固定的 `images-only` 策略：保留站点来源、不带脚本，图片请求才带得上登录态 |

### 约定

- **幂等提交。** 任务、输入和提交事件在同一个事务落库后才返回任务编号。
- **排队次序与名额。** 按提交事件的单调序号领取；全局与每人名额在同一个写事务里核对，由 SQL 直接选出提交最早且名额未满的任务，所以同一毫秒内的次序也是真实的提交顺序，一个人排队再多也不会挡住别人。
- **围栏。** 领取、进度事件和终态都要求活动租约且尝试号相符。取消一旦提出，晚到的成功或失败都记为已取消，结果不提供。
- **租约。** 一台机器同一时间只有一个 Worker，旧进程确认退出后才可接管。接管后先把任务库里登记的旧容器回收并确认已停，再把任务记为中断，不自动重跑，也不碰 CLI 入口发起的运行。
- **执行。** 调用登记智能体的通用 runner，不回退到宿主 Pi。runner 不安装进程级处理，撤销经 `AbortSignal` 传达。
- **身份。** 所有者写作 `unified:<环境>:<平台账号 id>`，与登录入口共用 `unifiedAuth` 的平台客户端，每次请求都向上游核对令牌。测试身份在 `test:` 命名空间下，与统一登录分开。
- **暂停与续跑。** 每个智能体声明安全点。公众号的安全点是报告工作流的批次边界：取证刚完成，或一个写作批次已入库而下一批次还没开始。在那里让 Pi 停下，等它正常退出后把会话与工作文件存为检查点，再回收沙箱；Worker 向 Docker 确认回收之后才登记 `paused`。续跑在同一个任务下开新容器，载入同一个 Pi 会话，取数额度为零，回合输入沿用原文。续跑由人触发，不自动重试；重复续跑不会多建尝试。

## 已知限制

- **镜像不跨机器复现。** 异机部署需要分发已登记的镜像，或重建后重新登记。
- **工作卷不持久。** 它在内存中，容器停止后被卸载，停止的容器读不到卷内文件。收集产物要在 Pi 退出而容器仍在时进行，续跑需要另外的导入通道。
- **会话文件未验证落盘。** Pi 在首轮模型对话后才写入会话文件；本步不接模型，只验证了会话目录建在 `/work` 内。
- **Worker 异常退出后的回收。** 本机实测强制结束 Worker 后，Pi 容器自行退出。用 `node sandbox-v2/bin/sandbox.ts reclaim <runId>` 可清除该任务遗留的已停止容器和工作卷。
- **故障测试范围。** 运行时已注册却无法启动容器、Pi 单帧输出超过上限这两项已有单元测试，实机故障注入待验证。
- **任务库的范围。** 每个状态目录只有一个 Worker，任务库不做分片或多机。被重启对账记为中断的任务不会自动重跑。带 Cookie 的每个请求都会访问一次统一身份服务，包括网页里的每张图片。运行记录与成品目前一直保留，没有清理周期。
- **运行中暂停时机。** 公众号在写作批次边界、T03 在模型成功执行构建命令后、政策参考在读取资料后保存。错过最后一个安全点时任务可以先完成。
- **待外部验收。** 真实平台账号试用、异机备份恢复与上线切流。

## 参考

- [gVisor Docker 快速入门](https://gvisor.dev/docs/user_guide/quick_start/docker/)、[gVisor 安全模型](https://gvisor.dev/docs/architecture_guide/security/)、[gVisor 与 systemd cgroup](https://gvisor.dev/docs/user_guide/systemd/)
- [Docker 绑定挂载](https://docs.docker.com/engine/storage/bind-mounts/)、[Docker none 网络](https://docs.docker.com/engine/network/drivers/none/)
- Pi 的 RPC 协议：npm 包 `@earendil-works/pi-coding-agent` 内的 `docs/rpc.md` 与 `docs/rpc-commands.md`
- 项目手记：[129 沙箱二期迁移计划](../.agents/skills/plaza-dev-notes/references/129-sandbox-v2-greenfield-migration.md)、[131 离线 runsc 沙箱](../.agents/skills/plaza-dev-notes/references/131-sandbox-v2-offline-pi-sandbox.md)、[137 单机任务库、内部任务 API 与常驻 Worker](../.agents/skills/plaza-dev-notes/references/137-sandbox-task-queue-api-worker.md)
