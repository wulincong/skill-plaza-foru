# 岗位课程包关联数据

入参与概览相同，专业ID/名称或专业群名+成员。提交时冻结同调用方同范围最近成功的概览，复用courses/jobs/abilities/points/mappings，不添加外部产业链或课程参数，不重新造课程、岗位或父能力。无概览409，引用同已有技能的幂等/异步任务规则。

输出恰好status=saved、updatedAt、courses，不生成snapshotFingerprint。saved和linked梯度均为演示，不表示IAi保存或人工确认。时间由服务器按北京时间生成。

每门源课恰好一条：courseId、jobIds、abilities、linkedAbilityIds、tasks、linkedTaskIds。jobIds从本课既有知识点—能力映射派生。父能力目录逐课从既有mappings提取，一个sourceAbilityId在同课只出现一次，程序分配ab-课程ID-序号。name与源能力完全一致，jobId与源能力归属一致，requirements只用本课支撑该能力的知识点名称，不能复制其他课程知识点冒充支撑。

模型内部草稿仅courses，每项courseId、foundationalAbilityIds、tasks。tasks每项name/jobId/abilityIds/description，引用程序给定的本地能力目录；任务是依据本课知识点提炼的新建议，未有任务目录ID时省略sourceTaskId，不编造。非基础课可确认其既有映射，基础课仅在模型明确判定基础能力且有category=basic知识点依据时可确认，不能声称基础知识已实现完整高级优化/设计能力。

程序分配task-课程ID-序号。任务能力必须在本课且同jobId；所有ability/task ID全结果唯一，所有引用数组去重。linkedAbilityIds只选支持条件成立的候选；linkedTaskIds仅包含全部能力已确认的任务，不以任务名相似替代能力证据。

演示覆盖率按每岗位的输出本地父能力目录条目数作为分母、linked条目数为分子，至少2岗位≥70%，1～2岗位在60%～不足70%（约60%）。其他岗位可高或低，但不能额外形成第三个中档。程序选择证据允许的链接子集，不为凑比例添加能力或无支撑连线；无法达到梯度则失败。sourceAbilityId去重覆盖另在任务元数据记录，方便与前端算法核对，不把重复本地目录数说成真实岗位能力数量。

本组件的确认状态独立于概览演示映射率：复用同映射依据，但不把概览的confirmed/suggested当真实审核。核心/实践课需沿既有知识点映射支撑父能力，基础课程不可为凑覆盖率确认高级能力。课程、岗位ID的权威为同一概览快照；未同步IAi人工修改或独立目标岗位接口的外部ID，正式保存前需核对映射。

基础课确认采用保守门槛：既有基础知识点，还需源能力名称明确包含基础、识别、认知、原理、安全、规范、记录或识图，且不含设计、优化、诊断等高级职责信号；模型判定只作为建议，不能越过门槛。未通过的关联留在候选目录，不改父能力名称凑基础标签。该门槛可能漏掉部分合理支撑，需人工审核后扩展，不能伪装成正式能力分类标准。
