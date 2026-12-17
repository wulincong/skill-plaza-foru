# 132 · 岗位课程包关联数据生成

**状态**：第四tab已实现，单专业和六成员群真实生成/回放、HTTP及浏览器通过。IAi保存和前端实际覆盖率算法联调待做，最后一个课程建设tab未实现。

## 动机

沿用精简专业/群入参和同一课程概览快照，生成课程支撑岗位、父能力、任务与确认列表。父能力不能改名、换岗位或捏造sourceAbilityId；确认梯度只能选已有知识点映射支持的候选，不能为了图色制造新关系。

## 约定与接入点

- course-building-data增加references/package-contract.md及入口路由，不新增广场卡片或侧栏。专业/群输入与概览、标准一致，不加产业链或courses必填项。coursePackageTasks.ts复用标准队列与提交时来源快照，读取同调用方同范围最近成功概览。缺来源409 OVERVIEW_REQUIRED；密钥、幂等、调用方隔离和重启规则沿既有课程接口。
- `coursePackageResult.ts`的packageCatalog按源mappings构建每课父能力目录，sourceAbilityId在本课只出现一次；name/jobId完全复制源父能力，requirements来自本课映射到该能力的知识点名。检查知识点relatedCourses/relatedJobs，局部ID为ab-课程ID-序号，task-课程ID-序号；全结果不重复。jobIds从目录派生，保持源岗位ID。
- 模型仅生成内部courses[{courseId,foundationalAbilityIds,tasks}]。tasks仅name/jobId/abilityIds/description，引用提供的本课局部目录ID（不能用sourceAbilityId代替）；每课1～4项。sourceTaskId无可靠来源则省略，任务是课程内容导出的建议，不冒充原始库任务。
- 基础课确认需同时满足：模型明确提名、存在basic知识点，以及源父能力名称有基础/识别/认知/原理/安全/规范/记录/识图信号且无优化/诊断/设计/开发/管理/调试/控制/修正/综合信号。其余仍是候选，不改父能力名伪装基础。这是保守首期门槛，可能产生漏判，不是正式能力分类标准。核心/实践课只确认已有课程知识点映射的父能力，概览confirmed/suggested是另一组件演示，不当真实评审继承。
- 覆盖率明确按输出各课本地父能力目录条目逐岗位汇总：linked条目/目录条目。程序选至少2岗位≥70%，1～2岗位60%～不足70%，其余岗位高或低，避免额外中档。达不到就报COURSE_PACKAGE_COVERAGE_UNSUPPORTED，不伪造课程或连线。另在任务元数据记录按sourceAbilityId去重数量，以便和实际前端算法对账；不能把重复目录条目数称为真实岗位能力数量。
- linkedTaskIds只包括全部任务能力均已确认的任务；任务引用必须属于本课同一jobId，所有引用列表无重复。validateCoursePackage再次检查源能力名、归属、要求、孤儿、全局ID唯一、确认列表与梯度。
- 最终仅status=saved、updatedAt、courses。每课程项仅courseId/jobIds/abilities/linkedAbilityIds/tasks/linkedTaskIds；能力项严格id/name/jobId/sourceAbilityId/requirements；任务项严格id/name/jobId/abilityIds/description。updatedAt由服务器按北京时间生成，不生成snapshotFingerprint，不把内部基础门槛或覆盖统计塞进结果。
- `coursePackageGeneration.ts`使用无工具Pi，最多两次尝试；程序复制目录、分配ID和选择确认列表。lookup记录概览taskId/hash、课程数、coverage、版本course-package/1与限制。权威岗位来自概览，未自动同步IAi人工修改或独立目标岗位接口的外部ID。
- `web/server/index.ts`注册独立course-package-tasks.sqlite，公开POST /v1/course-package-generation/tasks及GET状态/结果；adminApi提供/api/admin/course-package-tasks。Vite只加该路径代理；DataGenerationTestPage原页面内新增“岗位课程包”，CoursePackageTestPage沿用示例、复制/下载与来源摘要，saved与确认均标明模拟。

## 成本与取舍

否决让模型重新生成整套父能力/ID、把基础课映射直接当高级能力已确认，以及为追求覆盖率增加无知识点依据的关联。初次真实smoke发现模型把高级能力列为基础可确认，已收紧到程序保守门槛；该早期验收样本保留历史，不手改结果，后续最终两任务按新门槛验收。历史任务不自动重算，变更后需要新任务。

按本地目录条目统计与sourceAbilityId去重统计有不同分母，故明确记录两者并待IAi前端联调，不臆断其实现。源课程、岗位和能力关系保持同一快照，但尚未读取IAi后续更改；最终保存需校对来源版本。新增任务不填sourceTaskId，避免借用不相干目录ID。

## 验证

- coursePackage.test.ts六项覆盖源名称/岗位与本课知识点、唯一ID、同岗位任务、确认列表、梯度、孤儿/改名/额外字段、基础能力保守门槛（含正反例）、无足够证据不造链接、HTTP401/409/202/200、调用方隔离和幂等。连同概览/标准/地图和原delivery共31项通过。
- 最终单专业：12课、59局部能力、46任务，岗位覆盖率12.5/61.54/83.33/64.29/70/100，基础课确认高级能力0。六成员群：12课、58局部能力、48任务，覆盖率87.5/75/42.86/66.67/77.78/64.29，基础确认高级能力0。
- 两个最终真实模型响应以固定updatedAt重新编译，与保存JSON一致，独立引用/父能力名/岗位检查通过。最初门槛未收紧的smoke不列入最终验收样本。
- 生产构建、docs:index/docs:check与diff检查通过；公共代理无Key401、无概览409。Chrome原统一侧栏不变，页面五类型（四课程+目标岗位），专业两字段、群六成员、免Key、1280/390无整页溢出通过，手机截图已查看。
- 部署前检查各队列为空且无Pi子进程后重启foru2后端，健康检查通过。未向IAi写入，也未声明其岗位课程包页面已联调通过。

## 后续路线

与IAi核对保存字段、课程与岗位外部ID、父能力去重方式及“新增任务”提示阈值，必要时调整统计口径并补回归；有学校评审时替代演示确认梯度。基础能力分类可引入明确标签，替代保守名称判断。接入任务源目录后才允许有据填写sourceTaskId。最后一个tab继续基于同一课程体系版本，不独立造ID。
