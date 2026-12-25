# 148 · 同一网页对话内切换智能体

**2026-12-24 更新**　个人会话、上传和交付权限已改为统一账号归属，见 [150](150-account-chat-isolation.md)。公众号服务调用与已发卡片见 [151](151-wechat-service-account.md)。

**状态**　2026-12-24 已部署。替代 [067](067-experience-general-agent-dollar-picker.md) 中换技能即弃用会话的处理，补充 [141](141-runsc-chat-queue.md)、[144](144-background-chat.md) 和 [147](147-retry-upload-continuity.md)。仅涉及网页后台模式。

## 动机

网页曾在切换技能时删除会话 ID，导致先用通用智能体提取简历、再选简历诊断时新建对话。即使只修前端，旧队列的同技能前序链也无法传递其他智能体收到的原件。

## 接入与数据

- `web/src/pages/ExperiencePage.vue:280,295,320,502` 上传和发送都使用当前会话，选择和移除智能体保留待发附件。侧栏按会话分组，标题沿用最初请求，智能体取最新一轮。历史回复按 `web/server/lib/conversation.ts:113` 返回的逐轮 skill 恢复。切换不会合并此前已分开的会话。
- `web/server/index.ts:1924,1941` 和 `web/server/lib/sandboxChat.ts:71` 由 Web 服务端选取同一会话、同一提交浏览器最近 16 个成功沙箱任务。字段 chatHistoryIds 按时间升序写入任务材料，客户端不能传入这个内部列表。早期缺少 executionOwner 时沿用浏览器前缀校验。失败轮明确续聊时可换智能体，仍用源智能体和队列所有者检查原始上传，失败输出不进入历史。
- `sandbox-v2/src/task-store.ts:412,426,477` 校验 chat 所有者、上限、状态、去重和幂等。按新到旧挑选附件，当前上传优先，沿用 10 份、合计 12 MiB 上限。消息按时间正序组织。`sandbox-v2/src/materials.ts:78,87` 按内容摘要复用受信 PDF 提取，工作文件和查询记录只从最近同主智能体的已核对运行恢复。独立任务 API 保持原来的同技能 previousTaskId 校验。

## 验证与取舍

- `web/scripts/skill-switch-check.cjs:1` 测试站 Chrome 实测，先上传模拟 PDF，选择再移除智能体，通用回答岗位，简历诊断读取 PDF 中的 37 和 9，切回通用后复述两轮代号。三次提交、一次上传、同一会话、两次刷新，侧栏只有一条，逐轮标签和重新打开均通过。另测通用任务中断，切到简历诊断找回扫描件中的 18 和 3。后台任务断网、切换、关页和停止回归通过。
- `sandbox-v2/test/task-store.test.mjs:529`、`sandbox-v2/test/materials.test.mjs:151,173` 验证同名文件优先、跨浏览器隔离、工作文件归属与原有前序链。没有放宽独立任务 API，也没有将整个旧工作区挂到新沙箱。选择最近若干轮会限制长对话的召回范围，历史正文仍有 32000 字符预算。后续可以提供明确的附件选择和更长历史的摘要索引。
