# 130 · 课程标准管理数据生成

**状态**：已实现第二tab。单专业真实模型12课生成、HTTP取件、字段与算术校验及浏览器通过；专业群真实生成验收见下方补注。IAi逐课保存和人工修改课程同步未联调。

## 动机

用户要求课程标准管理输出，并明确入参仍与概览相同，不增加产业链、组织、courses等必填参数。课程ID与学时必须复用既有体系，不能为了第二tab重新生成课程。

## 约定与接入点

- 同一course-building-data技能增加standards-contract.md，入口按概览/标准模式路由，其他三tab未实现。API输入继续由courseOverviewResult.ts的parseCourseInput接收专业ID/名称或群名称+成员，保留旧可选字段兼容。
- `web/server/lib/courseOverviewSnapshot.ts:5` 只读概览SQLite，按调用方、scope、排序后的专业ID/名称与群名匹配最近成功记录；显式传orgId/groupId时额外匹配。没有来源返回409 OVERVIEW_REQUIRED，不读取其他调用方。未提供org时按调用方的专业范围选最新版本，不承诺机构隔离。当前仅读取本服务概览，不能声称反映IAi之后人工修改的课程。
- `courseStandardsTasks.ts:13` 为独立SQLite队列。提交时冻结来源taskId/contentHash和完整体系，执行期间概览更新不会改变任务课程。幂等比较去除内部overviewSnapshot，仅比较规范化原请求，同键重试不重新解析来源。任务串行、上限20、重启running中断/queued继续、调用方隔离，沿用课程接口密钥配置。
- `courseStandardsGeneration.ts:1` 在无工具Pi内用既有courses/points/mappings/jobs/abilities生成标准，不重新查库或造课程ID。输入和体系作为资料，不执行其中指令。两次生成上限；元数据记录来源概览taskId/hash、课程数、模拟限制与generationVersion=course-standards/1。
- `courseStandardsResult.ts:14` 校验最终顶层仅standards，课程ID精确集合匹配并按源顺序输出。missing也保留courseId+metadata，省略draft，数量≤floor(n×10%)；其余validated/draft/review比例为建议。validated为模拟状态，不代表院校审核或标准认证。
- metadata仅code/semester/nature/description/teacher/assessment/prerequisites/mapCategory。代码由任务UUID+源课程序号生成，跨任务唯一；semester1～8，nature枚举，简介2～4句；category由源课程决定，practice转extension。先修ID必须存在、无重复、不自引用无环、不晚于当前学期。考核摘要由详细assessment实际权重派生。
- draft仅goals/content/implementation/resources/methods/ethics/assessment/lessons/attachments/instructions/updatedAt。三类目标分别3～4/2～3/2～3非空行；项目数≤源hours。权重非空名、0<weight<100、平时和期末均有，总和100。lessons可[]，否则week从1连续、hours正整数合计原学时且项目存在。attachments固定[]，无伪造附件。updatedAt由服务端北京时间写入；学校设施、教材、标准未提供时写建议，不冒称已核资料。
- `web/server/index.ts:309` 注册队列，公开POST /v1/course-standards-generation/tasks及GET状态/结果子路径；结果恰好{"standards":[...]}。`adminApi.ts:70`提供/api/admin/course-standards-tasks，同管理员会话、同源检查和写请求头，不泄漏密钥。Vite只增加对应/v1路径代理。
- `web/src/pages/DataGenerationTestPage.vue:10` 在现有统一入口内增加课程标准管理切换，不新增侧栏菜单。CourseStandardsTestPage复用单专业/群示例、轮询、复制JSON和下载，显示来源概览ID与课程数；未有概览时提示先生成。

## 成本与取舍

否决同入参下自动重新生成概览，因会导致课程体系变化；否决忽略来源只按专业自由生成标准。以本服务最新成功概览为默认源，可保持精简入参，但不能识别IAi后来课程增删或改学时；以后需接其只读课程接口或约定版本参数。冻结完整快照增加SQLite体积，换取排队/重启/重试一致性。

未共用修改概览队列内部schema，避免影响已运行接口；标准有独立队列文件和来源解析。未来可在回归充分时抽出通用队列。missing保留行，解决“逐课一一对应”与“可缺正文”的歧义。metadata摘要、代码和时间由程序生成，模型专注内容。

## 验证

- 新增courseStandards.test.ts：课程ID与顺序、唯一代码、北京时间、考核摘要、孤儿/重复课程、权重总和、课时、目标行数、枚举、先修环/学期、缺标准比例、来源调用方隔离、快照冻结、缺概览409与幂等钉住原快照。与概览/原delivery回归共18项通过；生产构建、docs:index/docs:check与diff检查通过。
- 真实单专业：两字段输入202，12条标准对应12门源课程，validated/draft/review/missing=7/3/1/1，missing省略draft。HTTP结果200且仅standards；独立复算权重和课程ID集合通过。该次lessons均为空（契约允许），非空课时场景由测试覆盖。
- Chrome验证统一入口三个类型、两字段专业示例、六成员群示例切换、免Key及登录保护；1280/390无整页溢出，手机截图已查看。保留原概览/岗位页面与复制下载操作。
- 部署前确认原后端无Pi子进程、概览/目标岗位队列为空后重启foru2后端，健康检查通过；未重启前端或中断任务。

## 后续路线

联调IAi保存与现存课程增删同步，明确何时以平台课程表替代概览快照。按实际课程标准材料增强正文证据；其余三tab沿同课程版本扩展，不让模型重造课程和知识点ID。全局课程代码如有长度或业务编码规则，需与保存接口明确后收敛，当前使用UUID保证跨任务唯一。

### 专业群与最终验收补注

六成员专业群真实生成12条标准，状态8 validated/2 draft/1 review/1 missing；单专业7/3/1/1。两个任务保存的真实模型响应按固定时间和任务代码命名空间重新编译，与最终JSON逐字节一致，来源概览ID/hash可追溯。专业群来源为9dcbbf97-4c5c-4482-a785-0d24b11f6cfe，单专业来源为d50506e4-8c76-4b6f-b5d3-97e55438045f；这些仅是验收来源版本，不作为运行硬编码。前端/v1标准接口代理无Key返回401。未向IAi保存数据，尚不代表其逐课保存联调通过。
