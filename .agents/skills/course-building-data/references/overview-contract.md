# 课程概览输出契约

最终结果恰好八字段：courses、points、mappings、jobs、abilities、standards、introductions、planning。全部生成ID为字符串，跨块引用一致，不增加统计卡字段。

首期固定规模为12课（basic/core/practice各4）、60知识点（每课5）、6岗位、18能力（每岗3）、8知识域、12知识单元；每知识点关联1至2能力，映射60至120条。课程名、知识点名唯一。知识单元只能归属一个域。群模式规模同上，仅代表共享及主要方向概览。

- courses：id、name、hours（16～72整数）、credits（正数、0.5步进）、knowledgePoints、matchRate、status（good/needs-improvement/new-needed）、category（basic/core/practice）、description、teachingObjectives、teacher、assessment。
- points：id、code、name、description、category（basic/core/practice/application）、domainId、domainName、unitId、unitName、relatedJobs、relatedCourses、covered。默认每点一个主课程；能力涉及的岗位派生relatedJobs。
- mappings：courseId、pointId、abilityId、status（confirmed/suggested）。每个关联知识点至少一条映射，无孤儿无重复三元组。
- jobs：id、name、category、type、demand、matchRate、growthRate、activeCompanies、salary、education、experience、skills。四个量化字段为number。没有聚合证据不编造真实统计，当前四个量化字段为稳定演示值，其他门槛待核实。
- abilities：id、jobId、jobName、name、requirements；requirements由支撑该能力的现有知识点名称派生。
- standards：按课程ID保存字符串，逐行包含课程简介：、教学目标：、授课教师：、考核方式：，直接由课程对应字段拼装。
- introductions：按课程ID保存{text,source,objectives:{knowledge:[],skills:[],quality:[]}}。source明确为岗位资料推导的模拟建议，不引用未读取标准。
- planning：按课程ID保存code、semester、category（basic/core/ai/extension，practice转extension）、nature（通识/专业/实践）、description、teacher、assessment、prerequisites、jobIds、abilityIds、taskIds、reviewed。当前reviewed=false，不把模型生成视作人工审核。先修与任务ID在没有外部任务体系时为空。

knowledgePoints由关联计数计算。每课matchRate=该课程confirmed覆盖的不同知识点数/关联知识点数四舍五入。covered=任意confirmed存在。映射→能力→岗位存在，相关岗位必须列于知识点。三个Record的key集合等于课程集合。首期按演示需要设置60%、100%和80%梯度，仅用于模拟告警颜色，不是真实诊断，也不等于教师确认。

内容审查关注课程—知识点—能力的实际语义支撑，不用无关连线凑满覆盖。任务元数据保留输入范围、查询时点、资料指纹、抽样数量、模拟字段与限制；业务JSON不增加溯源字段。最终HTTP结果为裸JSON，内部草稿不对外保存接口交付。
