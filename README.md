# 智能体搭子 · 智能体广场（产教领域）

面向产教任务的智能体平台。用户可在广场在线运行智能体，应用可通过 `POST /v1/chat/completions` 提交任务。两种接入方式与可复制的调用示例见[使用指南](http://agents.foru-ai.com/#/docs/guide)。

[项目图文介绍](docs/project-overview/README.md) · [下载项目介绍 PDF](docs/project-overview/project-overview.pdf)

- 前端：`web/`，Vue 3 + TypeScript + Vite
- 后端使用 Node.js。主站的广场对话和兼容 API 共用 SQLite 队列，Worker 在 gVisor 容器中运行 Pi。独立的文档服务处理 PDF 与 LaTeX。
- 技能：`.agents/skills/` 存放主仓库维护的技能和各自的使用文档（见「技能组织模式」）；Pi 用 `--skill` + `/skill:` 命令加载技能。

## 技能文档

在广场打开「文档中心」即可按任务查阅各技能的材料要求、示例和交付说明。仓库索引还收录绘图、数据查询和内部开发工具。[网站文档中心](http://agents.foru-ai.com/#/docs) · [仓库文档索引](docs/skill-index.md) · [给技能写文档](docs/writing-skill-docs.md)

## 架构

```
Vue SPA ── POST /api/chat {skill, messages} ──> Node 后端 (8767)
应用 ── POST /v1/chat/completions ────────────────┘
             ├─ 运行记录、会话、SSE、成品发布
             └─ SQLite 队列 ← 本机任务 API (8790)
                    └─ Worker → 每轮独立 runsc 容器 → 授权网关
                                 └─ PDF 预读及 XeLaTeX 使用独立的 runsc 容器
```

本机 systemd 后端已启用 `PLAZA_CHAT_RUNTIME=runsc`。独立测试后端监听 8792，测试队列 API 监听 8791。环境配置、模型与验收命令见 [沙箱运行手册](sandbox-v2/README.md)。该切换覆盖十个广场智能体、通用对话和兼容聊天接口。IAi 专用数据生成接口仍使用原有执行路径。

主站网页在入队后支持切换对话、刷新和关闭页面。重新进入后可在「进行中」查看任务，停止操作只作用于当前这一项。使用方式见[在线运行指南](docs/guide.md)，协议见[网页后台模式](docs/agent-api.md#网页后台模式)。

开发期 Vite（4188）把 `/api` 代理到 8767；前端只访问同源 `/api/*`，不感知后端形态。

## 维护者开发环境

当前维护分支为 `wlc`。技能随主仓库一次检出。远程地址的变更历史见[开发手记 092](.agents/skills/plaza-dev-notes/references/092-main-repository-remote-migration.md)。

### 前置条件

| 依赖 | 说明 |
| --- | --- |
| Node.js ≥ 22.18（建议 24+） | 后端用 `node` 直接运行 TypeScript（内置 type stripping），不用 tsx |
| pi CLI | `npm i -g @earendil-works/pi-coding-agent`；模型 key 走环境变量（如 `DEEPSEEK_API_KEY`），自检 `pi auth check --provider deepseek` |

必须安装 Pi CLI 才能启动后端；模型凭据另外配置。

### 启动步骤

本机由 `wlc` 的 systemd 用户服务运行。使用 `/opt/plaza-runtime/bin/node`，还需要 Docker 已注册 runsc、已构建并登记的基础镜像及渲染镜像。首次部署按 [镜像与服务说明](sandbox-v2/README.md) 准备本机镜像。

```bash
(cd web && npm ci)
npm --prefix sandbox-v2 run build:skills
sandbox-v2/documents/build.sh
install -d ~/.config/systemd/user
install -m 644 deploy/systemd/skill-plaza-*.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now skill-plaza-documents.service skill-plaza-task-api.service skill-plaza-task-worker.service
systemctl --user enable --now skill-plaza-backend.service
systemctl --user enable --now skill-plaza-frontend.service
```

本机已为 `wlc` 启用 linger，用户服务可以在开机时启动并在退出 SSH 后继续运行。Vite 保留开发模式的热更新。日常重启和日志命令见 [AGENTS.md「本机前后端服务」](AGENTS.md#本机前后端服务)。

打开 http://127.0.0.1:4188 。运行记录位于独立的管理后台。

### 管理后台

首次部署时，在运行后端的系统账号下执行以下命令。它会创建管理员并在当前终端显示随机密码。已有账号时，命令会退出并保留原账号。

```bash
cd web
node server/scripts/adminAccount.ts admin
```

打开 [本机管理后台](http://127.0.0.1:4188/admin) 登录。可管理已注册技能的上架状态、默认模型、网页换模权限、思考档位、优才服务地址、DeepSeek 命名密钥及任务时限。在「账号设置」修改密码会注销所有设备。遗失密码时，在服务机上执行 `node server/scripts/adminAccount.ts admin --reset`。

后台配置保存于服务账号的 `~/.local/state/skill-plaza/admin/control.sqlite`，可用 `ADMIN_STATE_DIR` 指向 Web 根目录之外的专用目录。目录权限为 0700，数据库为 0600，备份应按密钥文件保管。首次使用部署环境中的模型配置。后台保存的配置优先，新一轮运行采用新设置，已开始的任务沿用原设置。

`/admin/runs` 读取现有 `traces/index.jsonl`，支持按任务、技能、结果筛选及归档、恢复、下载。前台采用[统一平台登录](web/docs/unified-login.md)。在线对话、上传、后台进度、历史操作、报告与下载按账号隔离，同一账号可跨浏览器接续。没有可信归属的历史默认仅在后台可见。管理员仍通过独立会话管理全站记录。新部署请将 `/admin` 与 `/admin/*` 回落到 SPA 的 `index.html`，将 `/api/*` 和 `/p/*` 转发到 Node；远程管理入口应通过 HTTPS 访问。

### 使用 PDF 与课程资料

在在线对话中选择简历诊断与优化，上传已匿名的 PDF，写明目标岗位与需要改写的经历。平台优先读取文字层，对图像页尝试中英文 OCR。加密文件请先解密，核对扫描件中的数字、日期和专名。支持上传 JSON 课程任务包与 CSV、XLSX 排课表。每轮最多 10 份文件，单份 6 MiB，合计 12 MiB。当前独立的文档翻译智能体未列入十个公开入口。

### CLI 路径（自动检测）

后端优先使用 `PI_CLI` 配置，否则扫描 PATH 上的 `pi`。检测结果不落盘，每次启动重新检测。

确认 CLI 和配置是否就绪（不发起模型请求）：

```bash
cd web && npm run detect:cli
```

找不到 Pi CLI 时服务启动即报错；CLI 装在自定义位置时，在 `web/.env` 里设置 `PI_CLI`。

## 配置（web/.env）

公网入口为 `http://agents.foru-ai.com`。部署时将 `DELIVERY_PUBLIC_BASE_URL` 设为该地址，并在 `PLAZA_ALLOWED_ORIGINS` 中登记同一来源。前者用于生成访问网页和下载文件的链接，后者校验浏览器请求。反向代理保留 Host，转发 `/p/`、`/api/` 及已开放的 `/v1/` 接口。

后端支持 `web/.env` 本地配置文件：复制模板 `cp web/.env.example web/.env` 后按需取消注释。`.env` 已 gitignore 不进仓库；外部环境变量（shell 里 export 的）优先于 `.env` 文件。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PI_CLI` | 自动检测（PATH） | pi CLI 路径 |
| `PI_MODEL` | `openai-codex/gpt-6-astra` | pi 运行模型，格式 `provider/model` |
| `PI_THINKING` | `medium` | pi 思考档位（`off`..`max`） |
| `PI_IDLE_MS` | 30 分钟 | pi 会话进程空闲回收阈值（pi 每会话一进程） |
| `DEEPSEEK_API_KEY` | — | pi 引擎的模型 key（也可放 shell 环境；pi 按 `pi auth` 的读取顺序） |
| `PORT` | `8767` | 后端端口（Vite 代理目标需同步改） |
| `RUN_TIMEOUT_MS` | 已安装技能 20 分钟，其余 10 分钟 | 单次运行超时 |
| `TRACES_DIR` | `web/server/traces/` | 运行留痕目录（自定义时使用 0700 的服务账号专用目录） |

## 页面

| 路由 | 内容 |
| --- | --- |
| `/` | 首页 |
| `/skills`、`/skill/:slug` | SKILL 目录与详情 |
| `/experience` | 在线对话（多轮，流式输出） |
| `/use/:slug?` | 在线运行（结构化表单 → 真实 agent 执行 → 流式渲染 + token 用量） |
| `/admin`、`/admin/runs/:runId?` | 管理后台及真实运行记录，须管理员登录 |
| `/docs/guide` | 在线运行与 API 指南（旧地址 `/guide` 自动跳转） |
| `/docs`、`/docs/:slug/:topic?` | 技能文档中心、技能指南与专题页 |

## 后端 API

| 接口 | 说明 |
| --- | --- |
| `GET /api/health` | Pi 就绪状态与模型信息 |
| `GET /api/skills` | 可调用的专业智能体及其标识 |
| `POST /v1/chat/completions` | 使用平台 Bearer 令牌调用，传入 `skill` 和 `messages`，返回 JSON 或 SSE |
| `POST /api/chat` | 广场前端专用。 `{ skill, messages }` → SSE 流式返回（text_delta / usage / 终止） |
| `GET /api/conversations` | 当前账号的对话记录，支持分页、搜索和归档筛选 |
| `GET /api/admin/runs` | 运行列表（来自 traces/index.jsonl） |
| `GET /api/admin/runs/:runId` | 运行详情 |
| `GET /api/admin/runs/:runId/file/:kind` | 下载留痕文件（md 可读版按需生成） |

## 技能组织模式

每个技能在主仓库内维护，路径为 `.agents/skills/<slug>/`。新增技能时提交 `SKILL.md`、脚本和参考资料。使用文档可后续补充，添加 `docs/index.md` 后即纳入文档索引。普通克隆当前维护分支即可取得全部技能文件。

```bash
git clone --branch wlc git@github.com:wulincong/skill-plaza-foru.git
```

`career-guidance`、`industry-education-report` 由 Pi 加载执行，`foru-web-ui` 用作开发时的设计参考。三个目录均已纳入主仓库。课堂助教、AI 面试和训练数据质检目前使用内置提示词，在各自的技能目录内维护用户文档。

## 运行留痕（traces）

每次 `/api/chat` 自动三层留痕到 `web/server/traces/`（gitignore）：

1. `<runId>.events.jsonl` — 实时协议流（请求/响应/事件 + runStart/runEnd）
2. `<runId>.json` — Pi 通过 RPC `get_messages` 导出的权威 trace
3. `index.jsonl` — 每运行一行（engine / outcome / duration / usage / toolCallCount），评测入口

配套脚本：`npm run traces:summary`（按 skill 统计成功率、时长分位数、token 与缓存命中率）、`npm run trace:md -- <runId>`（可读 MD）、`npm run traces:prune -- --keep N`。

## 沙箱与安全边界

广场由受信 Worker 启动每轮独立的非特权、无外网、根文件系统只读的 runsc 容器。模型与岗位查询经本轮授权的网关发起，附件只复制选中的普通文件。Worker 不可用时停止接单。现有聊天会话与分享链接沿用原访问方式，独立任务 API 另按平台身份校验所有者。两套身份尚未合并。请勿上传未脱敏的简历或内部凭据。

更改智能体入口、脚本或镜像资源后须重建并登记业务镜像。安装更新前检查任务和聊天连接，等在途工作完成。部署及验证步骤见 [沙箱运行手册](sandbox-v2/README.md)。

## 构建与部署

```bash
cd web
npm run build   # vue-tsc 类型检查 + vite build，产物在 web/dist/
```

产物为纯静态站点，可直接静态托管；在线运行与运行记录功能仍需 8767 后端在 `/api` 同路径提供服务。

## 旧版演示（根目录）

根目录的 `index.html` / `app.js` / `server.py` 是早期无 npm 的静态演示版（Youcai API 本地代理），已被 `web/` 版取代，仅作历史保留。设计背景见 `.agents/skills/foru-web-ui/`；后端协议笔记见 `web/docs/pi-runner.md`。

---

更新：2026-09-29 — 移除 Zcode 执行接入、SQLite 补导与引擎切换；历史已落盘记录仍可读取。旧版 `AGENT_RUNNER`/`ZCODE_CLI`/`ZCODE_DB` 不再生效；API 只接受缺省或 `engine: "pi"`，其他引擎返回 400。
更新：2026-09-21 — 在线运行页新增表单/对话双模式（同一技能共用会话与附件）与简历附件上传：`POST /api/upload` 落会话沙箱 `server/workspace/<sessionId>/uploads/`，`/api/chat` 支持 attachments（md/txt 内联、其余指示引擎读工作目录，路径校验防穿越，运行记录留附件名）；career-guidance 注册进服务端 SKILL_PROMPTS 并按已安装技能真实加载。新增环境标识 `PLAZA_ENV`（web/.env，test|prod，前后端共用：后端直接读、前端经 vite envPrefix 暴露）：test 时工作台自动带入示例并附带测试简历（`test-data/测试简历-Java后端实习.md`，一键运行测试），prod 不预填。
更新：2026-09-20 — 技能组织模式改为父子仓库：每个技能独立仓库为父，广场以 submodule 挂载 `.agents/skills/`；industry-education-report 更新为 02 模板+05 快照离线版，foru-web-ui 迁入新仓库 foru-web-ui-skill。
更新：2026-09-18 — 双引擎落地：AgentRunner 抽象 + PiRunner（pi --mode rpc · DeepSeek，默认）+ ZcodeRunner 保留；前端可切换引擎。
更新：2026-09-17 — README 重写，对齐 zcode 无头后端 + 运行记录页的当前架构。

## 开发任务 Issue 流程

本仓库要求每次开发先把总结后的计划写入 GitHub issue，再开始提交代码：

```bash
scripts/start-task.sh "计划标题" /path/to/plan.md
```

该命令会创建并绑定活动 issue。提交和推送没有活动 issue 时会被 hook 阻止；提交信息会带上 `Task-Issue: #编号`，GitHub Actions 在 push 成功到达仓库后自动关闭绑定 issue。首次检出仓库或更换环境后执行 `scripts/install-task-hooks.sh` 启用本地 hook。创建 issue 依赖已认证的 GitHub CLI（`gh auth login -h github.com`）。

### 课程建设数据接口

课程概览支持单专业与专业群输入，不要求产业链。后台统一入口 `/admin/data-generation-test` 内切换课程概览，提供单专业/群示例及结果下载，登录后无需填写密钥。外部接口为 `POST /v1/course-overview-generation/tasks` 及其状态、结果子路径，使用 `COURSE_BUILDING_API_KEYS`（未配置时复用 `TARGET_POSITION_API_KEYS`）鉴权。返回课程、知识点、映射等八字段模拟JSON，由调用方保存；岗位数值与confirmed梯度是演示数据，不代表真实统计或院校审核。详见 [.agents/skills/course-building-data/docs/index.md](.agents/skills/course-building-data/docs/index.md)。课程概览、课程标准管理、课程地图、岗位课程包和关联图谱五项均已实现。

课程标准管理使用同样的专业/群入参，`POST /v1/course-standards-generation/tasks`，状态与结果子路径同概览。服务端冻结同调用方最近成功概览的课程体系，未生成概览返回409；后台统一入口内选择“课程标准管理”。输出仅standards，含每课metadata与标准正文，不代表人工审核。当前不读取IAi人工修改后的课程。

课程地图使用 `POST /v1/course-map-generation/tasks` 及状态/结果子路径，专业/群参数不变，可选 `years`（默认3，支持2～4）。复用概览冻结快照，程序校验并求解先修、学期容量与学分负担。结果只含 status/years/assignments/pending，不生成 snapshotFingerprint；saved 为模拟状态，最终由 IAi 保存。后台统一入口选择“课程地图”。

岗位课程包使用 `POST /v1/course-package-generation/tasks` 及状态/结果子路径，专业/群参数不变，冻结同批概览课程、岗位和能力。结果仅status/updatedAt/courses，父能力名称和sourceAbilityId保持一致，任务与确认列表由程序核对。覆盖梯度仅供模拟，saved不代表已保存到IAi，不生成snapshotFingerprint。后台原页面选择“岗位课程包”。

关联图谱使用 `POST /v1/course-association-graph-generation/tasks` 及状态/结果子路径，要求 `orgId/majorId/professionId` 精确回传scope，名称可选。冻结同调用方同范围岗位课程包及其概览，由程序实算三图、关系和统计，不调用模型编数字。实际覆盖分布偏离50/30/20建议时warnings说明，不改原确认关系；不生成snapshotFingerprint。后台统一入口选择“关联图谱”，IAi保存和三图显示待联调。
