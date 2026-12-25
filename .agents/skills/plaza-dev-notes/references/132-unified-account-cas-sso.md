# 132 · 优才知路与智能体广场的统一平台登录

**2026-12-24 更新**　个人会话、上传和交付权限已改为统一账号归属，见 [150](150-account-chat-isolation.md)。公众号服务调用与已发卡片见 [151](151-wechat-service-account.md)。

**状态**　2026-12-18，广场已实现 gatewayKb 共享登录模式。真实中心回跳、院校角色权限和已部署任务实例待联调。下文从「广场登录闭环」起为旧方案及历史记录。

## 前端直跳与共享 Cookie

**动机**　同一主机名上的广场与培养方案项目需要跨端口复用登录。gatewayKb 的知识库查询读取 `TOKEN_ROLE_GROUP_COLLEGE`，上传和预览读取 `TOKEN`。

**约定**　`web/src/composables/session.ts:66` 从 `GET /api/auth/config` 获取后端当前的 `{ appId, centerUrl }`，带完整页面 URL 跳转中心。`web/src/main.ts:9` 启动恢复，`session.ts:16` 以 `{ code: st }` 请求换票。中心实测将票据追加到 hash 路由查询串，修复后兼容两处查询串并取最后一张票，换票前清理认证参数，成功后将同一 token 写入两个 host-only Cookie，属性为 `Path=/; SameSite=Lax; Max-Age=86400`。`web/server/lib/unifiedAuth.ts:92` 校验同源与来源白名单，通过原 `unionLogin` 交接 `{ code, skipLoginCache: true }` 并返回 `{ token }`，`:144` 校验资料并按失效状态清理两枚共享 Cookie，`:155` 退出时另清理 test、prod 登录及事务 Cookie，并返回中心退出 URL。

`web/shared/authCookies.ts:1` 定义读取顺序，优先 `TOKEN`，其次 `TOKEN_ROLE_GROUP_COLLEGE`。`sandbox-v2/src/identity.ts:61` 与 `sandbox-v2/src/task-api.ts:151` 直接读取共享 Cookie，保留上游验证、Bearer 请求及 `unified:<test|prod>:<账号 ID>` 任务归属。启用任务代理的实例须同步升级广场后端和任务 API。

**成本与取舍**　薄服务端换票避开浏览器直连内网的跨域问题，公开配置从后端读取以保持运行环境一致。共享根路径 Cookie 扩大同主机 JavaScript 可见范围和请求发送范围，登录回跳移除旧 state 绑定，test 与 prod 共用 Cookie 名。任务服务直接适配 Cookie，代理保持透传。

**验证与后续**　Windows 上初版 8 项登录专项通过，hash 回跳修复后 9 项专项和生产构建通过。前端专项文件随后按要求移除。浏览器真实换票成功仍待确认。临时规范化镜像路径分隔符并只加载公众号任务声明后，任务换票及所有者隔离、身份上游状态、代理范围三项通过。原样全量运行仍受 Windows 上 Pi 测试进程、沙箱技能登记和文件锁等问题影响。真实联调需验证 SSO 完整页面回跳、`queryCurrentKbs` 与 `/collegeapi/user/myinfo` 权限，以及两站退出后的重新校验。若中心只允许旧固定路径，再评估只转发 `st` 的同站回跳。[部署指南](../../../../web/docs/unified-login.md)

## 广场登录闭环

登录按钮进入统一认证中心，浏览器回到原广场页面时，页头显示平台返回的昵称与头像。

`web/server/lib/unifiedAuth.ts:25` 处理 `/api/auth/login|callback|me|logout`，`web/server/index.ts:298` 在普通 API 前接入。复用教育项目 `pages/unionLogin.vue` 的 `{code: st, skipLoginCache: true}` 换票契约和 `/gateway/user/auth/users/view` 资料接口。上游请求头为 `token: Bearer ...`。提交 `69d1794` 已更换广场的测试 appId，`PLAZA_ENV=test` 使用该值，缺省使用正式应用，`PLAZA_AUTH_APP_ID` 可显式覆盖。[部署与接口约定](../../../../web/docs/unified-login.md)

`web/src/main.ts:9` 启动 `web/src/composables/session.ts:15` 的资料恢复，`web/src/components/SiteHead.vue:102` 显示用户信息。登录事务用十分钟有效的进程内一次性 state 与浏览器 Cookie 绑定，返回地址限本站。token 保存在 host-only、HttpOnly、SameSite=Lax 的 Cookie 中，路径限 `/api/auth`，HTTPS 下使用 Secure。换票失败清理票据并引导重试，上游资料暂不可用时保留已有凭据。

认证集中在后端接口，采用广场当前站点的 Cookie。复用教育平台 appId 需要平台允许实际前端地址下的回调。用户资料目前用于展示，聊天和历史沿用共享测试模式，管理员继续使用独立会话。合并时移除演示弹窗及专属样式，保留广场品牌、导航和同入口交付。

HTTP 模拟上游覆盖事务绑定、重复回调、换票字段、资料恢复、退出、测试和正式 appId、HTTPS Cookie、站外返回阻断、失效清理及上游故障。真实平台仍需验证应用回调登记、真实票据换取资料和中心退出。

2026-11-27 合并统一登录后，生产构建、文档索引和 19 项登录、流式对话及报告交付回归通过。后端在任务空闲时按 systemd 约定重启，本机及公网健康检查通过。本机 `PLAZA_ENV=test`，测试资料接口能返回未登录业务响应。Chrome 在本机桌面与公网 IP 手机视口核对品牌、导航、初次登录跳转及同入口回调地址，用模拟资料核对已登录展示和退出跳转，并确认现有报告从当前入口返回 200。

2026-11-27 为回调的通用失败提示补充服务端诊断。`web/server/lib/unifiedAuth.ts:110` 区分票据检查、平台换票和用户资料三个阶段。回调失败只写阶段、固定故障类型、HTTP 状态和数值业务码。真实请求票据、上游正文、用户资料和凭据不进入日志。模拟回归 8 项通过，空闲重启后用合成无效票据核对了广场回调和 journal 记录，命中换票阶段、HTTP 200、业务码 `-10`。该记录验证诊断链路，真实登录需要用同一阶段日志验收。

2026-11-30 核对到本机测试配置与已合并的 appId 一致。同步测试断言、部署示例和指南后，统一登录两项模拟回归与六项聊天流回归全部通过。本次没有使用真实账号验票。任务归属在 T03 接入时单独验收，双向免登与统一退出按后续目标联调。多实例部署需共享登录事务或启用粘性会话。[T03 迁移及双账号验收](129-sandbox-v2-greenfield-migration.md)

## 后续单点登录目标与接入依据

用户在同一浏览器登录优才知路或广场后，打开另一站的个人工作区应能直接继续。建议让广场成为优才现有统一认证中心的一项独立应用。账号、登录方式和统一登录态由认证中心管理，两站各自建立业务会话，各自决定用户能操作哪些资源。

| 核对对象 | 实际情况 | 对接影响 |
| --- | --- | --- |
| 账号库 | MySQL 8.0.32 的 `tringai_union_auth.auth_user.union_id` 有非空和唯一约束。只读核对时全表 1,991 条记录的 `union_id` 均非空白且互异，此数包含各种账号状态。表中有启用状态、删除标志和账号到期时间 | 中心在注册时生成账号级 UUID，验票返回 `data.unionId`。广场以该标识关联账户，组织角色另行授权 |
| 应用登记 | `app_info` 有 `app_id`、`protocol_type`、`callback_url`、`logout_url`、`notify_url`。8 条正式登记、2 条测试登记均标为 CAS，均未标记删除。“产教融合平台”有正式及测试登记，正式记录有退出和通知地址 | 广场按现有流程申请自己的测试和正式应用。正式门户的回调登记以裸域 `https://foru-ai.com` 开头，首页实际使用 `www.foru-ai.com`。联调时核对规范域名、回调路径与匹配规则 |
| 官网页面 | 从“登录/注册”实际到达 `https://login.tringai.cn/login`，携带 `app_id`、`redirect_url`。统一页展示微信扫码、手机、账号密码、邮箱及院校入口 | 广场沿用中心提供的登录方式，按其实际协议接入。[优才知路](https://www.foru-ai.com/) · [统一登录入口](https://login.tringai.cn/login) |
| 官网回调 | 公开客户端按当前站点构造 `/redirect`。回调代码读取 `st`，以 `code` 交给门户的 `authLogin`，其相对接口定义为 `POST /oauth/anno/unionLogin` | 门户用它取得业务令牌。广场可直接调用下文的中心验票接口，在自己的后端建立会话。[门户回调代码](https://www.foru-ai.com/_nuxt/c1a9a36.js) · [门户接口定义](https://www.foru-ai.com/_nuxt/486fd50.js) |
| 广场登录改造前 | 本地演示登录曾在浏览器保存普通用户手机号。历史会话采用共享测试规则。管理员已有独立的服务端会话 | 个人任务空间接入后需以服务端身份判定资源归属。演示登录可查合并前提交 `67a1714` 中的 `web/src/components/LoginModal.vue`。[104 管理后台与共享测试会话](104-admin-console.md) |

## 上传的门户源码与对接范围

核对目录为 `/home/wlc/project/cjrh-platform`。下表路径相对其中的 `apps/portal-main/`，对应上传工作树，子模块当前位于 `test` 分支，HEAD 为 `3b9cf0fddcc3`。官网浏览器观察和本地源码分别留证。

| 问题 | 源码接入点 | 对广场的意义 |
| --- | --- | --- |
| 登录从哪里发起 | `components/header/index.vue:799` 调用 `utils/business.js:181`，用当前环境的 `APP_ID` 和本站 `/redirect` 构造登录地址 | 广场使用自己的应用登记和固定 HTTPS 回调。上传源码含历史 HTTP 地址，上次浏览器观察到达 HTTPS，广场直接配置 HTTPS |
| 官网怎样添加广场入口 | `store/index.js:63` 从 `homeSubWeb` 加载应用目录。`components/home/business/index.vue:74` 按环境和启用状态筛选，`:85` 构造链接。对于普通链接卡片，`platform=2` 直接使用 `toUrl`，`platform=1` 则带该行的 `appId` 跳中心，并在目标地址追加 `?path=` | 首选把普通外链指向广场 `/auth/login`，让广场先记下本浏览器的登录事务再跳中心。若沿用目录直接跳中心的模式，需另行确认回调匹配及登录事务绑定。门户应用目录和认证中心的应用登记各有用途 |
| 门户怎样换票 | `pages/redirect.vue:53` 读取 `st` 并调用 `authLogin`。`api/api/main/login.js:9` 定义接口，`api/main.js:83` 将 `code` 放入 POST 请求体，`api/axios_main.js:130` 与 `config.js:69` 确定浏览器路径为 `/api/oauth/anno/unionLogin` | 这是门户建立自身业务会话的接入点。广场用自己的应用登记从统一中心取身份 |
| 统一用户用哪个字段 | `store/login.js:24` 保存门户令牌，`:51` 使用业务 `userId`。`utils/business.js:292` 切换组织身份时会更新令牌和用户缓存。另见 `components/login/loginModule.vue:373` 使用微信绑定的 `unionId` | 广场用中心验票响应中的 `data.unionId` 建立归属。联调中另核对同一人切换组织时的权限 |
| 从广场返回官网会怎样 | `components/header/index.vue:691` 在挂载时调用 `checkLogin()`，`utils/business.js:37` 在没有门户 Cookie 时返回访客状态。`components/header/index.vue:925` 在重新显示标签页时也检查本站 Cookie。首页“工作台”在 `components/header/index.vue:248` 指向 `/user/` | 广场先登录后，官网首页要直接显示头像，需要一次中心支持的免交互检查。若只要求直接进入工作台，核对并联调该工作台入口的自动跳转即可 |
| 退出能否同步 | `pages/logout.vue:8` 先调用 `store/login.js:34` 清除本站状态，再跳中心退出 | 广场已有会话何时失效，还需确认中心的退出通知、校验和会话关联规则 |

本地用模拟票据与模拟换票响应执行了实际客户端函数，验证了登录地址和回跳参数、两种目录链接、首页无本地会话的行为、POST 的地址和请求体，以及模拟成功后的登录状态写入和回到原页面。没有向正式认证服务提交票据。

## 统一认证中心的服务端接口

源码位于 `/home/wlc/project/union-server-backend`，核对提交为 `56d214c90e85`。本节 Java 路径相对 `src/main/java/cn/tringai/unionserver/`。这份后端足以独立开发广场认证客户端，门户后端源码不构成依赖。

| 接入点 | 已由源码确认的行为 |
| --- | --- |
| 中心会话与签票 | `controller/AuthController.java:235` 的 `GET /auth/check` 判断浏览器是否已有中心会话。`controller/AppController.java:41` 和 `:54` 按登记的 `appId` 选取协议，可重定向至登记回调或返回 `st`、`callBackUrl`。`authServer/cas/CASAuth.java:50` 将账号和应用信息写入一张有效期 5 分钟的 Redis 票据 |
| 广场后端验票 | `controller/AuthServerController.java:45` 定义 `GET /v1/auth/anno/cas/userInfo`。查询参数为 `serviceTicket`（回调收到的 `st`）与 `sign`。按 `authServer/cas/CASAuth.java:66` 的契约，签名是票据原文与广场应用专属 `secret` 顺序拼接后的 SHA-256 十六进制摘要。密钥留在广场后端。上述路径相对中心服务，测试环境使用平台提供的 HTTPS 网关基址 |
| 成功结果与账号 | 成功包装为 `{code: 0, msg, data}`（`vo/R.java:18`）。`service/impl/UserServiceImpl.java:170` 在注册时生成账号的 `unionId`，`:369` 按当前认证用户读取账号；签票时复制到 `entity/authServer/UnionUserInfo.java:10`。广场只在中心返回成功且 `data.unionId` 非空时建立用户会话。该响应没有专门的账号启用状态或业务角色字段，持续停用与组织权限需要独立约定 |

公开登录页的客户端引用了 `/api/auth/check` 和 `/api/app/appAuthInfo/`。这可与源码中的中心会话和应用签票接口对应，测试网关上验票路由的实际映射仍待受信后端联调。[统一登录页客户端](https://login.tringai.cn/assets/index.7af54c8a.js)

本次核对了签票、验签、成功响应与统一用户字段的源码引用。Node 和 Python 对同一组虚构票据与密钥计算出的摘要一致。真实广场票据仍待测试应用登记后验证。

**上线验收有两项缺口。** 当前验票成功后删除票据，Redis 读取与删除属于两个操作（`authServer/cas/CASAuth.java:68`、`:83`）。公开服务前应保证同一票据仅有一次经过验证的消费可以成功。普通退出清理中心会话，`config/security/CustomLogoutHandler.java:15` 未向各业务应用发送撤销通知。`service/impl/UserServiceImpl.java:630` 的通知发生在删除账号时。若要一处退出即撤销两站已有会话，需要接入已部署的撤销机制或补实现，再以两站的私有请求验收。

## 两个方向怎样打通

1. 用户先到**官网**。官网跳转统一中心，用户完成一次验证。随后打开广场的“我的任务”或 T03 工作区，广场将浏览器顶层跳转到同一中心。中心认可已有会话，签发专供广场使用的短时一次性票据。广场后端验票，建立本地会话，带用户回到原任务。
2. 用户先到**广场**。广场的登录按钮直接进入同一中心。完成验证后打开官网工作台，官网通过自己的应用登记取得自己的票据，进入该用户的工作台。两站可以有不同域名，每个站点只使用自己签发的业务会话 Cookie。后续平台也按各自的应用登记和回调接入。
3. **首页也要自动显示用户时**，优先在已有门户和广场的受保护入口触发上述跳转。对于允许匿名的首页，若要一打开就显示头像，两站各执行一次中心支持的免交互检查。已有中心会话就建立本地会话，没有就回到访客页，并避免循环重定向。标准 CAS 提供 `gateway` 语义，现网是否有等价参数待联调。如果旧门户会话仍有效但中心会话已过期，安排一次中心登录以建立新的统一登录态。[CAS 协议](https://apereo.github.io/cas/7.3.x/protocol/CAS-Protocol-Specification.html)

## 广场端接口与数据

| 拟建接口 | 服务端职责 |
| --- | --- |
| `GET /auth/login` | 发起短时登录事务，保存允许的站内返回路径，向固定 HTTPS 中心发起顶层跳转。回调使用已登记的服务端路由，前端 hash 地址只作为回站后的目的地 |
| `GET /auth/callback` | 广场后端对收到的 `st` 签名，向中心验票并核对发起登录的浏览器事务。以成功响应中的 `data.unionId` 创建本地会话，然后跳至去除票据的站内路径。验票失败或缺少主体时重新发起登录 |
| `GET /api/me` | 根据本地服务端会话返回当前用户与广场内权限。Vue 刷新或换页用它恢复头像和身份；业务请求由后端重新判定权限 |
| `POST /auth/logout`、拟议 `/auth/slo` | 用户发起全平台退出时清除广场会话并转至中心退出。按中心约定接收并认证退出通知，用上游会话标识或其票据关联撤销对应会话。重复通知应能安全处理。账号停用通过平台事件或有时限的重新校验生效 |

广场只需本地用户映射 `principal(id, issuer, union_id)`，其中 `(issuer, union_id)` 唯一，生产和测试使用不同身份命名空间。`union_id` 取中心验票的 `data.unionId`。会话保存随机令牌摘要、`principal_id` 和有效期。若接入全站退出，再按双方约定保存可用于撤销的会话关联标识。浏览器只持有广场域自己的 `HttpOnly; Secure; SameSite=Lax` Cookie。联调时核对固定回调及登录事务绑定方式，例如原样回传由广场生成并与浏览器绑定的随机标记。认证中心专用应用凭据只配置给广场后端。访问日志和代理日志均省略验票查询串、Cookie 和令牌，Pi 与 gVisor 任务只接收本地任务身份。

新任务、会话、附件和交付物由后端从当前会话写入 `ownerId = principal.id`。对列表、详情、SSE、上传、暂停、续跑、下载均检查归属。组织协作由显式授权控制，外部 API 调用使用独立服务身份和授权范围。个人下载与主动发布的分享链接走各自权限。上线新入口前一并核对早于普通路由处理的交付入口 `web/server/index.ts:289`。旧演示手机号与共享记录缺少可信归属，保存在内部历史区，有可靠归属证据才迁入个人空间。后台运营权限单独授予。[129 多用户任务验收](129-sandbox-v2-greenfield-migration.md)

## 接入顺序与放行条件

| 顺序 | 交付 | 放行条件 |
| --- | --- | --- |
| 1. 与认证方登记测试应用 | 取得广场独立的测试 `app_id` 和 `secret`，登记固定 HTTPS 回调，确认测试网关的基址 | 测试账号在广场回调得到票据，广场后端独立验票得到 `data.unionId`。校验票据归属、有效期和单次消费，且回调绑定到发起登录的浏览器 |
| 2. 建立最小登录闭环 | 接入登录、回调、本地会话、当前用户和退出。门户与广场配置同一环境的中心，在受保护入口自动发起登录 | 两个干净浏览器环境分别验证“官网先登”和“广场先登”，每个方向只输入一次凭据。两端确认同一测试账号，直接访问第二站的工作区无第二次登录操作 |
| 3. 接入 T03 及私有资源 | 将已验证身份传给任务 API，补齐文件、事件与历史的所有者授权 | 用测试账号 A、B 验证各自历史和任务。同一账号换浏览器登录可恢复自己的任务，B 无法读取、续跑或下载 A 的私有资源；已明确公开的作品按分享策略访问 |
| 4. 灰度正式流量 | 另行登记生产应用、核对两站规范域名，在邀请账号中验证登出与失效 | 从任一站发起统一退出后，两站已有的私有页面再次请求都要求登录。停用、切换账号及中心不可用时行为符合约定。故障时关闭广场新增受保护入口，门户可继续运行 |

真实联调需要测试应用登记、后端专属密钥、测试网关地址和可用普通测试账号。一个账号可验证两个登录方向，另一个用于验证任务归属。广场运行时只使用中心接口。

## 成本与取舍

复用既有 CAS 中心，改造集中在广场后端、资源归属和门户首次访问行为。代价是依赖现有中心的可用性、票据消费与撤销能力。直接共用用户表只能复用账号资料，不能让浏览器复用登录态。扩大发 Cookie 的域范围也覆盖不了不同注册域，并会扩大凭据的可见范围。另建身份中心会增加账号关联与会话迁移成本。若将来要接只支持 OpenID Connect 的平台，可在同一身份源上增加协议适配，沿用稳定用户映射。
