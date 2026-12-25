# 147 · 网页续聊时恢复失败轮的原始附件

**2026-12-24 更新**　网页切换智能体时继续使用原会话，显式续聊可以跨智能体找回原始上传，见 [148](148-chat-skill-continuity.md)。输入区多选规则见 [149](149-chat-multiple-skills.md)。

**状态**　2026-12-24 已部署到主站与测试站。补充 [141](141-runsc-chat-queue.md) 的前序任务约束和 [142](142-document-service.md) 的材料来源。

## 动机

沙箱提取 PDF 正文成功后，模型仍可能因单次输出上限未交回答。旧版将失败轮排除在成功历史之外，导致下一轮手输「继续」只能看到文件名。请求补传文件的文本回复又可能被登记为成功，使后续轮次沿用一份无附件的历史。此处与 [145](145-context-compaction.md) 的输入窗口压缩分开处理。

## 约定和接入

- `web/server/index.ts:1395,1918,1931` 仅对带浏览器标识、没有新附件且未走显式 resumeOf 的后台续聊检查恢复来源。`web/server/lib/sandboxChat.ts:71` 从最近 16 轮定位最近一次原始上传，核验同会话、同智能体和提交浏览器。早期未记录 executionOwner 的任务按会话前缀校验。支持「继续」「重试」及指向上次材料的常用表述，明确弃用旧材料时不回填。新上传优先。成功恢复的记录以 `recoveredAttachmentsFrom` 标明源 runId（`web/server/lib/traceExport.ts:176`），下轮走通常的成功历史。
- `web/server/lib/sandboxChat.ts:86,116` 和 `sandbox-v2/src/task-store.ts:451` 复核队列所有者、智能体、任务状态，只从 task_materials 读取该轮入队时的原始上传。支持 failed、interrupted、cancelled 和正在清理的 cancel_requested。新任务按常规校验文件、分页提取和挂载。失败任务不能作为 previousTaskId，不接收其工作目录、工具结果或模型生成的文件。
- `sandbox-v2/src/runner.ts:533` 对非强制文件交付的任务，模型因 length 中止时，沿用同一会话进行一次关闭思考的精简回答重试。首轮配置不变。强制文件交付沿用分段补写。再次达到上限时不把截断文本当成成功，记录 turn.reason 为 output_limit。`web/server/lib/sandboxChat.ts:155` 将原因反馈给网页。

## 取舍与实测

重新提交原件会额外占用队列存储并重新提取。换来的是保持成功历史边界，且无须依赖宿主工作区文件是否仍在。恢复时只补充原始要求前 2000 字。自然语言指代有遗漏风险，后续可在输入框展示待复用文件并允许逐项移除。

- `sandbox-v2/test/materials.test.mjs:102,121` 验证跨过一次缺文件回复、后续新上传、浏览器与所有者隔离、停止清理期、失败任务不能作为父任务。沙箱 121 项、Web 148 项、服务端严格类型检查通过。
- 测试站真实上传模拟扫描简历，停止后立即发「继续」，原件字节一致，OCR 无缺页，模型准确返回 18 条用例和 3 份工单。实际失败样本仅在本机校验原件、文档服务重提与首轮输入逐字相符，未再次交给模型。
- `sandbox-v2/bin/answer-retry-acceptance.mjs:1` 是手动运行的真实模型验收。只在测试进程内把首个请求的输出限制为 1 token，第二次读取同一材料并答对数字。两个请求均限长时只调用两次，返回 incomplete 和 output_limit。未对所有模型或超长原件做批量验收。
- 发布前核对正式队列空闲，重启 Worker 与 Web 后端后，8767、4188 和公网均返回 runsc ready。
