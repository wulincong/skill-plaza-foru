# 143 · 十个公开智能体的业务验收

**状态**　2026-12-23 十个公开智能体各有可回读的真实模型运行。覆盖多次修订中的成功样本，不能据此计算首轮成功率。审核同时检查回答、发布文件和业务事实。

## 动机与交付约定

模型说“已完成”时可能只有局部文件，模型也可能把用户举例写成已做的事。先判断需要继续提问还是交付，再按业务核对最终文本或文件。完整性检查与业务判断分开进行。`sandbox-v2/src/runner.ts:451,525` 控制审计事件和有限补写，避免长报告无限重试。网页按实际发布目录检查。

| 业务与接入点 | 验收判断及样本 |
| --- | --- |
| AI 模拟面试，`.agents/skills/ai-interview/SKILL.md:11` | 一次一问，更正后撤回旧判断，原话与改进示范分开。实测双击支付出现两个请求编号，只能说明出现两次请求，不能据此确认重复扣款或候选人完成修复。设计参考 [OPM 结构化面试](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews/)。 |
| 就业指导，`.agents/skills/career-guidance/SKILL.md:13` | 先核对硬约束，再比较保底收入、成长性与时间预算。同城录用对比中，固定月薪多 1000 元的 A 有夜班冲突，B 的轮班须核实，给出核对排班的具体问法。 |
| 培养方案，`.agents/skills/training-program-design/scripts/program.py:646,1215` | 核对教学周、实习与学时。匿名底稿修订后保留草案状态，六门核心课保留能力与学时绑定。复核 Word 和任务包。`capabilityIndex` 保存能力及能力域，`evidenceIndex` 收录指标依赖的来源。参考 [教育部培养方案解读](https://www.moe.gov.cn/jyb_xwfb/s271/201906/t20190618_386266.html)。 |
| 课程开发，`.agents/skills/course-development/scripts/course.py:88,253` | 引用须落在本课的任务与能力范围，考核覆盖、权重、周次与学时可核对。《Web应用测试》16 周 32 学时，其中理论 8、实践 24，考核权重 40% 和 60%。培养方案、课程包的网页和原件在 `sandbox-v2/skills/education.ts:7` 复核。 |
| 排课，`.agents/skills/course-scheduling/scripts/scheduling/templates.py:29`、`model.py:326,535`、`metrics.py:108` | 七张必填表，混编班、双师逐项解析，重名须给编号，固定教室仍核容量设备，按实际影响周次统计。实测 9 个 CSV、68 项任务、131 个单元、190 学时，三套方案均无冲突或漏排。另测选定方案后的 Excel 与日历。 |
| 简历优化，`.agents/skills/resume-police/SKILL.md:8` | 扫描件保留 18 条用例和 3 份工单，注明 OCR 数字需核对，未增加修复结果。见 [142](142-document-service.md)。 |
| 产教调研，`sandbox-v2/skills/industry.ts:12` | 用仿真教学材料评估是否增开 4 学时接口测试实训，限定结论适用范围，配齐报告、校验和复核原件。`.agents/skills/industry-education-report/scripts/report.py:693` 接受沙箱运行 ID。 |
| 技术前瞻，`sandbox-v2/skills/html-report.ts:7` | 核对高职软件技术实训投入的七节报告。与就业指导共用检查，要求发布页与冻结的 report.html 一致。 |
| 个性化学习，`sandbox-v2/skills/student-learning.ts:7` | 软件测试入门计划用受信课程目录重新构建，检查实际网页、周计划和学习任务。 |
| 公众号，`.agents/skills/wechat-report/scripts/adapt_query_result.mjs:41` | 同值项按中文排序，避免入库复核口径不同。地区人才需求样例核对图文、图片包与报告库，私有查询证据留在运行记录，没有发送草稿。 |

## 可复核证据

在保有测试私有目录的本机从仓库根目录执行以下只读检查。`sandbox-v2/bin/review-business.mjs:10` 明确要求每个公开智能体恰好一次，核对真实模型请求、runsc、只读根、非特权用户、退出码、回读状态和各业务关键项。下载文件有来源指纹时比对 SHA-256。只保留运行编号，用户材料和密钥不进仓库。

```bash
npm --prefix sandbox-v2 run review:business -- run-my00dmzl-430e8388 run-my00dhn5-50e352c1 run-my0049er-2a70d01e run-mxzznmnq-5d7a8f97 run-mxzznch9-a3d9a4fc run-mxzzi0sk-c6064eaf run-my006ap4-923be6b5 run-my001oka-da4f1028 run-my002kbd-ea2bff8a run-my001oys-771d3b81
```

十份回执包含两份直接回答、八个网页和十六份下载文件。另用 Chrome 载入八类网页，培养方案和课程包按本地私有原件拦截加载，其他六类通过测试站查看，未发现页面脚本报错或未加载的图片。最后的排课修订在镜像 `16bf91ddf121…` 重跑九表任务 `run-my00nb9v-e46148b5`，核对方案页，按要求停在选方案环节。

本轮沙箱自动测试 117、Web 相关测试 130、培养方案 63、课程开发 19、排课 19、产教报告 21、报告库 17 通过。类型检查、前端构建、文档索引通过。实机隔离、队列及暂停的独立验收见 [141](141-runsc-chat-queue.md)。

## 取舍与后续

对话类允许直接回复，缺关键证据时先确认范围。报告类要求原件和网页，增加了构建与复核耗时。调试中出现过上游 404、长回答中断和网页不完整，早期失败保留在测试库。以上命令只检查指定样本，不会发起新的模型请求。下一步用同一登记镜像做重复抽样，覆盖无底稿培养方案、不同专业与真实院校脱敏数据，并单列延迟、重试率和业务人员审阅结果。
