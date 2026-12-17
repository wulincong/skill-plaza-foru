# 057 · 公网入口 origin 白名单：PLAZA_ALLOWED_ORIGINS

状态：已实现。2026-12-17 起使用下文统一入口。早期端口和来源仅为历史记录。

## 动机

用户经公网映射地址（`http://115.231.218.150:14188` → vite:4188）访问前端时，
所有 `/api` 请求返回 403「不允许跨站调用本地 API」。链路：前端只发相对路径
`/api/*`，vite 代理 `changeOrigin: false` 原样保留浏览器 `Origin` 头；同源 POST
浏览器一律附带 Origin，后端 `originAllowed`（web/server/index.ts）只认
本机/内网来源，公网页面 origin 直接被拒。防护本意是防公网恶意网页驱动访客
浏览器调用本地 agent 服务（CSRF / DNS rebinding 类），但把自己的公网入口也拦了。

## 约定

- 默认行为不变：无 `Origin` 头（同源 GET/非浏览器）放行；`Origin` 是
  localhost/127.0.0.1/::1/`*.local`/10.x/192.168.x/172.16-31.x 放行；其余 403。
- 新增 `web/.env`（或外部环境变量）`PLAZA_ALLOWED_ORIGINS`：逗号分隔的
  **完整 origin（含端口）**，如
  `PLAZA_ALLOWED_ORIGINS=http://115.231.218.150:14188,https://plaza.example.com`。
  命中白名单的 origin 放行（比较前做 trim/去尾斜杠/小写归一）。
- 白名单在模块加载时读入常量 `EXTRA_ALLOWED_ORIGINS`；改配置需重启后端。
- 生效范围：`originAllowed` 的全部调用点——`/api/runs*`、运行文件、
  `/api/chat`、`/v1/chat/completions`、报告路由。

## 成本与取舍

- 否决「公网 origin 一律放行」：agent 服务能联网检索、写沙箱文件，任意公网
  页面可驱动它是实际风险；白名单只登记自有入口，防护不放松。
- 否决「按 Host 头判断」：Origin 才是浏览器跨站语义的事实标准，Host 校验
  属 DNS rebinding 另一层（未做，维持现状）。
- 端口必须写全：前端经 vite 代理走同源（页面上看是 14188），漏端口必失配。

## 验证（2026-10-15，curl）

| 场景 | 结果 |
| --- | --- |
| `Origin: http://115.231.218.150:14188` → GET /api/runs | 200（放行） |
| `Origin: http://evil.example` → GET /api/runs | 403（防护仍在） |
| `Origin: http://127.0.0.1:4188` → GET /api/runs | 200（本机不受影响） |
| `Origin: http://evil.example` → POST /v1/chat/completions | 403 invalid_request_error |

## 后续路线

- 若后续加域名/HTTPS 入口，继续在 `PLAZA_ALLOWED_ORIGINS` 追加即可；
  多入口公网部署时可考虑改为启动时校验 origin 合法性并打日志。
- `.env.example` 已加模板说明（`web/.env.example` 顶部）。

## 补注（2026-11-03）：公网入口的真实链路与 SSH 隧道端口

排查"连不上服务器"时核实的部署拓扑，供后续运维参考：

- 公网入口不是云主机上直接跑的服务，而是 **frp 内网穿透**：云主机
  `test.deckmanager.net`（115.231.218.150，root@22 可登）跑 frps（bind 7000），
  广场开发机（本机 wlc-Precision-3660）以 root 级 frpc
  （`/usr/local/bin/frp/frpc.ini`）注册映射：4188→14188（前端）、8767→18767（后端），
  另有 alist/lumi/wechat-wx-bot 等无关代理。广场服务本体在本机，云主机上没有项目目录。
- **SSH 隧道端口是 6001**（frpc `[ssh-vision]` 127.0.0.1:22→6001），不是旧配置里的
  6000；6000 不属于任何在册代理（frps 监听列表实测：5544/6001/6002/7000/8008/
  8012/14188/18088/18767/26888）。6002 属另一台客户端机器（vision123-Precision-3660）。
  本机 `~/.ssh/config` 已改为 6001，并把本机自身公钥补进 `authorized_keys`，
  `ssh test.deckmanager.net` 端到端验证通过。其他外部电脑（authorized_keys 已在列）
  连接时同样需把端口改为 6001。
- 云主机 frps 日志显示持续有扫描 IP 用错误 token 尝试注册（已被 token 校验拦截）；
  frp token 与 frpc admin 密码明文存于上述配置，属已知部署现状，本轮未改动。

## 补注（2026-11-30）· 新增 agents.foru-ai.com 入口

新域名解析到既有 FRP 中转机。Vite 的主机名白名单负责拦截非登记域名，Node 的来源白名单负责校验浏览器请求。把新域名加入开发和预览共用的明确主机名列表。部署环境已登记完整来源 `http://agents.foru-ai.com:14188`，Node 从启动时读入该值。新增入口时按域名和实际访问端口分别核对这一对配置。[Vite 配置](../../../../web/vite.config.ts#L17) · [Node 来源校验](../../../../web/server/index.ts#L223) · [Vite 选项说明](https://vite.dev/config/server-options#server-allowedhosts)

Vite 已随配置修改自动重载。最近的 Pi 运行完成后，通过用户级 systemd 重启后端加载磁盘上的来源配置。本机和 FRP 中转机带新域名访问首页及代理 API 均返回 200，未登记的主机名和外部来源仍返回 403。开发与预览白名单解析及生产构建通过。中转机的 80 端口返回 Nginx 默认页，443 端口证书与新域名不匹配。当前环境直连公网的 14188 时，新旧域名均出现连接重置，外部浏览器访问仍待验收。


## 2026-12-17 统一入口

公网使用 `http://agents.foru-ai.com`，浏览器和对外 API 均走默认 HTTP 端口。原指南中的前后端端口不再用于公开链接。部署时同步配置 `PLAZA_ALLOWED_ORIGINS` 和 `DELIVERY_PUBLIC_BASE_URL`。本机已移除退役域名，保留原有 IP 和官网来源。旧部署加载配置时按完整来源迁移，见 `web/server/lib/env.ts:14`。

`web/vite.config.ts:8` 只代理对话补全、目标岗位与五个课程建设任务接口，以及原来的 `/api` 和 `/p/`。合并后的代码曾仅代理目标岗位任务，公网 POST 对话返回 404。现按已注册路径转发，未对整个 `/v1/` 放行。开发和预览使用同一主机名白名单（第 26 行）。

本机服务重载后，公网首页和健康检查返回 200。带新来源请求对话历史返回 200，旧来源和无关来源返回 403，旧 Host 访问 Vite 返回 403。公网空请求 POST 对话返回 400 JSON，六个任务端点无凭据均返回 401 JSON。Chrome 已核对新指南。未新增模型任务或发起第三方业务写入。资源迁移与后续要求见 [088](088-artifact-presentation-and-web-hosting.md)。
