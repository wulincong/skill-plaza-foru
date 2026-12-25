# 统一平台登录

点击页头登录时，浏览器直接跳转统一认证中心。登录后回到发起页面，保留原查询参数和 hash，换票后显示昵称和头像。刷新时从后端恢复用户资料，退出时清理共享凭据并跳转中心退出入口。

## 配置

后端读取 `web/.env`，默认使用正式环境。设置 `PLAZA_ENV=test` 时使用下表的测试应用和上游。

| 配置 | 测试默认值 | 正式默认值 |
| --- | --- | --- |
| `PLAZA_AUTH_APP_ID` | `3f363349005111ef808d0242ac110006` | `dc8d609d021711ef8e910242ac120010` |
| `PLAZA_AUTH_PLATFORM_URL` | `http://192.168.8.2:19000` | `http://192.168.8.1:18800` |
| `PLAZA_AUTH_GATEWAY_URL` | 平台地址加 `/gateway` | 平台地址加 `/gateway` |
| `PLAZA_AUTH_CENTER_URL` | `https://login.tringai.cn` | 同左 |

部署使用另一个已登记应用时，通过 `PLAZA_AUTH_APP_ID` 指定，并核对该环境的回调登记。广场后端需要能访问对应平台和资料网关。

将实际前端 origin 加入 `PLAZA_ALLOWED_ORIGINS`，并确认该 appId 的回调白名单允许发起页面的完整 URL。反向代理保留浏览器的 `Host`（含端口），将 `/api/*`、`Origin`、`Sec-Fetch-Site` 和响应的 `Set-Cookie` 按原链路转发。HTTPS 在代理终止时，由入口设置并覆盖 `X-Forwarded-Proto: https`。内网换票从广场后端发出。

部署时按现有流程构建发布前端。启用 `PLAZA_TASK_API_URL` 的环境应同时升级 `skill-plaza-backend.service` 和 `skill-plaza-task-api.service`，确认两者的平台和环境一致，待任务空闲后按项目约定用 systemd 重启。SSO 应用 ID 和中心地址从运行中的后端读取，调整这两项配置后重启广场后端即可生效。

## 接口与边界

- `GET /api/auth/config` 返回公开的 `{ appId, centerUrl }`。前端将 `app_id` 和当前完整 URL `redirect_url` 传给中心的 `/login`。
- `POST /api/auth/exchange` 接收 JSON `{ code: st }`，要求同源且通过 `PLAZA_ALLOWED_ORIGINS` 所在的来源检查。前端兼容页面查询串和 hash 路由查询串里的 `st`，有重复值时使用最后一个，并在换票前清掉两处的 `st` 和 `login_error`。后端使用 `{ code: st, skipLoginCache: true }` 调用平台 `POST /api/oauth/anno/unionLogin`，返回 `{ token }`。成功后前端写 Cookie，失败时提示重试。
- `GET /api/auth/me` 优先读 `TOKEN`，其次读 `TOKEN_ROLE_GROUP_COLLEGE`，通过 `/gateway/user/auth/users/view` 返回 `{ user: { id, nickname, phone, avatar }, scope }`。上游明确拒绝凭据时返回 401 并清除两枚 Cookie。上游暂不可用时返回 502 并保留 Cookie。
- `POST /api/auth/logout` 要求同源来源和 `X-Plaza-Auth: 1`，清除两枚共享 Cookie 及旧 `/api/auth` 路径的 test、prod 登录与事务 Cookie，返回 `{ url }` 供浏览器跳转中心退出。

`/exchange` 用一次性票据取得 token，`/me` 用已有 token 校验并恢复用户资料，所以刷新页面只需要调用 `/me`。培养方案项目的 `checkLoginStatus()` 承担同样的资料校验职责，它通过 `@company/yc-auth` 调用 `/collegeapi/user/myinfo`。广场使用平台的用户资料接口，因此保留自己的 `/me`。

前端将同一个平台 token 写入 `TOKEN` 和 `TOKEN_ROLE_GROUP_COLLEGE`，均为 host-only，属性为 `Path=/; SameSite=Lax; Max-Age=86400`，HTTPS 另加 Secure。`gatewayKb` 查询读取角色组 Cookie，上传和预览读取 `TOKEN`。相同主机名的不同端口共享凭据，`localhost` 与 `127.0.0.1` 各自独立。测试和正式环境使用相同 Cookie 名，同一主机上会互相覆盖。任务 API 经原代理读取这两枚 Cookie，并向配置环境的平台验证身份，任务归属继续按环境和平台账号区分。

共享 Cookie 对同主机页面的 JavaScript 可见，并随该主机的请求发送。换票接口有同源、来源白名单和输入校验。登录回跳已移除旧的 `state` 事务绑定。同主机应用会在重新读取 Cookie、请求受保护资源或刷新时识别退出，已经显示的用户资料由各应用在重新校验时更新。

## 验收

在 `web` 运行 `node --test` 和 `npm run build`，在 `sandbox-v2` 运行 `npm test`。登录测试使用模拟上游。

用真实测试账号从带查询参数和 hash 的页面登录，确认 SSO 白名单允许回跳且地址没有残留 `st`。用同一浏览器访问相同主机名的培养方案项目，验证两枚 Cookie、知识库 `queryCurrentKbs` 和 `/collegeapi/user/myinfo` 的实际权限。再验证任务列表、刷新恢复、退出后两站重新校验及无效票据提示。如果中心仅允许旧固定回调，先确认能否扩大白名单，再决定是否启用仅负责同站 302 转发票据的兼容回调。

对照源码见培养方案项目的 `project/src/api/gatewayKb.ts` 和 `project/src/api/auth.ts`。换票契约沿用教育项目 `pages/unionLogin.vue`。设计取舍与验证记录见开发手记 132。

## 个人工作区

网页在资料恢复成功后才挂载任务表单和在线对话。切换账号、退出或令牌失效时清理本页的恢复任务与表单交接内容。所有私有接口由服务端验证平台身份，按环境与平台账号 ID 派生工作区。账号昵称、浏览器标识、手机号和客户端提交的所有者字段都不能授权读取历史。管理员访问全站记录仍走独立登录。

部署必须保留 Host、Cookie、Authorization 和 X-Plaza-Account。反向代理不能缓存个人响应，公网应在配置好与主机名匹配的证书后启用 HTTPS。网页使用的共享 Cookie 仍可由同主机脚本读取。

### 旧数据归属

默认隐藏没有归属的旧记录。仅在已确认整个批次属于同一账号时使用 `web/server/scripts/transferHistory.ts --all-unassigned`。停止接单、确认无运行中或保存中的任务并停下 Web 写入服务，从受保护的标准输入传入目标手机号。工具先备份索引再标记当时无主的记录。启动服务后，由同一环境的受信平台资料精确匹配完整手机号，绑定稳定账号 ID 后删除待绑定文件。号码脱敏或不匹配时不开放访问。不要把手机号、票据或备份写入仓库。单批次迁移完成后无需再次运行。
