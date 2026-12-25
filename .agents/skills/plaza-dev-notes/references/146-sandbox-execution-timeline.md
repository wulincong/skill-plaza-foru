# 146 · 沙箱后台对话的实时执行过程与历史回放

**状态**　2026-12-24 已部署到测试站和主站。公网 Chrome 已验证工具运行中刷新与完成后回放。沿用 [071](071-history-tool-summary.md) 的步骤与计时口径，扩展 [144](144-background-chat.md) 的后台模式。

## 动机

切到队列后，Worker 只上报工具结束事件，网页收到 accepted 就断开提交流。原有组件失去了步骤更新，已完成的沙箱对话也没有宿主 Pi trace 可以还原过程。让任务重新依赖提交连接会破坏切换、关页和刷新。

## 接入和数据

- `sandbox-v2/src/runner.ts:449` 在过滤模型逐字事件前调用 `web/server/lib/execution.ts:15,23` 的跟踪器。按模型消息分步，按调用标识合并起止状态。思考只提取时间边界。公开说明取自带调用的助手正文，过滤路径、代码和常见敏感字段。用途取自专用短语或已知的工具说明。步骤不带命令、参数对象、工具返回或内部推理文本。
- `sandbox-v2/skills/general.json:8` 接入内置工具用途扩展，`sandbox-v2/runtime/sandbox-instructions.md:5` 说明如何简述操作目的。已重建技能镜像，锁定 ID 前缀 c5db23744aa0。`sandbox-v2/src/task-worker.ts:123` 保存 task.execution 的 {index,step}，保留 task.tool 计数和业务状态，避免重复计数。
- `web/server/index.ts:571,1945` 和 `web/server/lib/executionFeed.ts:6` 为当前任务提供独立只读 GET execution。校验会话、请求和提交浏览器。首连与重连先回放每步最新版本，再发送 {type:"execution",index,step,version}，每 15 秒心跳。多个标签页各自断开，关闭订阅不会发停止命令。慢连接积压超过 1 MiB 时断开重连。
- `web/src/pages/ExperiencePage.vue:390,909,1340` 只订阅当前对话，离开时关闭订阅。其他会话沿用 active 轮询。若 executionVersion 领先，则从 status 取整轮快照。按下标替换，允许同一版本的多个回放步骤，丢弃旧版本。`web/src/components/ToolCallGroup.vue:9,49` 恢复用途、进度、状态、公开说明和有完整边界的耗时，重叠区间只计一次。
- `web/server/index.ts:673,1679,1700` 在保存前写入事件日志的 sandboxExecution 快照。按轮记录 executionOwner，读取共享历史时逐轮核对，其他浏览器只收到允许共享的对话字段。`web/server/lib/execution.ts:94` 兼容早期 Pi 日志。`web/server/lib/sandboxChat.ts:29,46` 对无快照的沙箱旧任务核对队列归属，只按保留的事件回放，不估算缺失的时间或用途。

## 验证与取舍

- Web 相关测试 148 项、沙箱测试 119 项通过。服务端严格类型检查、前端构建、文档索引通过。新增 `web/server/lib/executionFeed.test.mjs:1` 覆盖多标签、迟到事件、旧记录和快照过滤，`web/src/composables/useChatApi.test.mjs:83` 覆盖分片、心跳和只读订阅。
- `web/scripts/execution-check.cjs:1` 在测试站真实运行两项并行调用，Chrome 看到 0/2、1/2、2/2，切换和刷新后三次订阅、一次提交、零停止。核对公开说明、用途、历史、耗时及 390px 宽度。另行直连检查断线重连后步骤与历史一致，其他浏览器订阅返回 404，历史无执行详情。后台回归覆盖断网、单独停止、关页和重开。
- 发布时确认无在途任务，暂停接单期间 readiness 按设计为 false（`sandbox-v2/src/task-store.ts:474`），恢复接单后检查 Worker、8767、4188 和公网健康。公网真实调用 10 秒，运行中刷新仍见 0/1，完成后刷新见 1/1 与 10.0 秒，只有一次提交、两次订阅、零停止。
- 增加了步骤快照写入与一条可见会话的连接。模型没有提供的说明或计时无法补录。旧版只存工具终态时只能恢复名称和成败。Web 进程重启后的在途发布接管仍按 144 待验收。后续按长任务的队列日志体积和多标签连接数决定是否合并高频更新。
