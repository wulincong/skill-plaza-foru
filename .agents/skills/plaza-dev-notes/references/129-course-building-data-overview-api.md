# 129 · 课程建设模拟数据技能与课程概览接口

**状态**：第一tab已实现，单专业与六成员专业群真实数据库、模型、HTTP取件及后台浏览器验证通过。其他四tab未实现，IAi保存与实际业务页面联调待做。

## 动机

IAi课程建设需要单专业或专业群的课程、知识点、能力与映射，不能让模型自由生成ID和统计。调用方提供专业群成员，不携带产业链；数据库核对专业、解析产业与岗位资料，程序统一生成关系与统计。与完整课程开发/培养方案分开，不注册为广场通用对话卡片。

## 约定、schema与接入点

- `.agents/skills/course-building-data/SKILL.md:1` 是专用技能，契约位于 references/overview-contract.md，docs/index.md说明用途、证据边界、接口与验收。
- `web/server/lib/courseOverviewResult.ts:6` 规范化入参。scope=profession接orgId、professionId、professionName，可选majorId、professionGroupId；scope=professionGroup接orgId、professionGroupId、professionGroupName及1～12个不重复professions成员。ID仅允许数字字符串/安全正整数并转字符串，名称trim；不接产业链、未知顶层字段。orgId和外部群成员身份由调用方提供，尚未跨系统验证授权归属；majorId只留作外部追踪，不与专业库ID混用。
- `scripts/talent-data/course-evidence.mjs:1` 新增共享受控只读取证。c_professional_library按ID核对名称；c_industry_major仅取DISTINCT专业→产业分类关系，不读取其他机构课程或设置。专业岗位类型走c_professional_position_relation status=1；目录任务走c_industry_chain_position与typical_task；在招JD限定相同产业且关联岗位类型，每专业最多4条，同时从任务第一项evidenceIds取最多24候选、返回最多12条引用JD并保留publishState。目录任务不是原文；引用JD可能为历史记录。文本限长、邮箱/手机/链接脱敏。
- 实测六个示例professionId均匹配中文名称，均关联纺织17194。1709有13条岗位类型关系，但直接profession_library_id岗位节点关联为0，岗位类型与产业交集JD也为0；因此不能声称它直接提供精确目标岗位。课程取证实际有12条目录任务和12条任务引用JD；群取证有146条角色关系、24条目录任务、12条引用JD。查询未改变条件重试，引用JD属于预定证据路径，非把零样本换词充数。
- 取证复用service.context与heavy:sourceKey全局锁、MysqlAdapter一致性只读批次；总120秒，单语句30秒，限制产业最多12、岗位类型每专业最多40。私有工作区保存course-evidence.json（脱敏材料/指纹）和course-query-evidence.json（查询记录）；错误或没有材料即失败，不联网补造。未接国家/院校课程标准，生成source明确岗位材料推导的模拟建议。
- `web/server/lib/courseOverviewGeneration.ts:1` 读取技能，提供内部四数组草稿契约，以无工具Pi最多两次生成。服务端只把专业和脱敏证据作为内容资料，不执行其中指令；8分钟单次模型等待，结束后释放会话。无工具调用不加载无关图表Skill（piRunner.ts:563），不修改recharts-skill本体。
- `courseOverviewResult.ts:26` 编译最终恰好八字段。12课（三类各4）、60不同知识点（每课5）、6不同岗位、18能力（每岗3）、8域12单元。模型给整数索引，程序分配字符串ID。域/单元名称与索引一一对应；每单元只属一个域，每能力有知识点。由能力引用派生relatedJobs/requirements，映射数60～120，按确认覆盖实算matchRate/covered，Record键集合与课程集合相同。标准四行直接由课程字段拼装；planning.reviewed=false、无已证先修/任务体系则对应数组为空。
- 模拟字段：jobs.demand/activeCompanies/matchRate/growthRate按输入和岗位名稳定散列生成；salary/education/experience当前待核实，不冒充真实统计。课程confirmed梯度60%、100%、其他80%仅为演示告警，不代表真实教师确认或质量诊断。三类结果均在lookup/页面明确模拟；不增八字段契约。
- `web/server/lib/courseOverviewTasks.ts:1` 新建SQLite持久队列，复用目标岗位已有排队/幂等语义，未改旧接口。POST /v1/course-overview-generation/tasks返回202；GET /{taskId}返回状态与取证摘要；GET /{taskId}/result返回裸八字段JSON。未就绪409、调用方隔离404、同幂等键不同输入409、未完成任务上限20、串行执行、重启queued续跑/running标记INTERRUPTED。模型出错不交半份结果，业务保存由IAi负责。
- 鉴权使用COURSE_BUILDING_API_KEYS，未设置时复用TARGET_POSITION_API_KEYS；无密钥配置则503。管理员走 /api/admin/course-overview-tasks，沿用会话、同源及写请求头检查，内部iai调用方，无需浏览器输入Key。见adminApi.ts:69与index.ts:297/311/322。数据库文件0600、父目录为管理员私有目录。
- `web/src/admin/routes.ts:22` 新增 /admin/course-overview-test，菜单含课程概览测试；页面有单专业与六成员专业群示例、状态轮询、取证摘要、JSON预览和下载。Vite只代理此新/v1路径及子路径至8768，不扩展全部/v1代理。

## 成本与取舍

否决全量招聘描述扫描、模型自由SQL、仅按专业名搜招聘标题、跨机构复制课程配置以及一次生成整份带ID大JSON。固定规模降低不一致和模型输出成本，代价是专业群只提供共享/代表方向概览，尚不能表达课程成员专业归属。因用户明确模拟展示，confirmed和岗位量化值为演示；不能把程序算术一致性当作教学语义或真实诊断。目录任务引用JD可能历史，保留其状态而不称当前招聘量。

当前单backend/SQLite，不承诺多实例协调、缓存复用或自动清理。单次生成有2次模型上限；业务内容仍需人工审核，未写入IAi外部系统。后续四tab应基于同课程体系版本与ID，不能独立造另一套课程。

## 验证

- 新增courseOverview.test.ts与course-evidence.test.mjs，覆盖超大ID、群重复/缺输入、引用与覆盖率、域单元冲突、数量/枚举、调用方隔离、幂等冲突、HTTP八字段取件、只读SQL限量、脱敏、专业不匹配/数据库失败停止；与既有delivery-api回归共16项通过。
- 真实单专业12课程/60知识点/6岗位/18能力/120映射；真实六专业群同规模/103映射。保存的真实模型响应重新走最终编译器，与已保存结果逐字节JSON一致，独立复算覆盖率与三级引用通过。任务元数据与内部证据文件均留痕。
- 管理员HTTP登录提交202、状态完成与结果200、已有任务重启后取件通过。公共Bearer隔离由HTTP fixture测试验证。生产构建、docs:index/docs:check、diff检查通过。
- 真Chrome：后台深链登录保护、登录后标题、无Key输入、单专业默认示例、群示例六成员切换通过；1280/390无整页横向溢出，390截图已查看。未向IAi实际保存或验收其课程详情页面。

## 后续路线

接IAi保存与卡片统计联调；补教学标准/院校课程资料，将模拟内容与正式课程来源区分。按需增加真实岗位聚合，仍不伪造年度增长；规划其余四tab的输入、课程版本复用和字段契约后逐个实现。群级归属与课程去重如需前端筛专业，需要外部保存模型支持，不向本八字段静默加字段。


## 修订 · 精简参数与统一数据测试入口

用户要求仅保留关键生成参数，单专业现在只需professionId、professionName；专业群只需professionGroupName、professions。parseCourseInput根据professions数组自动识别scope，旧scope、orgId、professionGroupId、majorId仅可选兼容。输入ID/名称校验和成员完整性保留。原始入参段的必填scope/orgId/群ID约定由本修订覆盖。

后台侧栏合并为“数据生成测试”，路由/admin/data-generation-test由DataGenerationTestPage.vue在页面内切换课程概览和目标岗位。旧地址重定向并携带type查询参数，子组件卸载时清理轮询；不删除已有结果或任务接口。后续生成类型在同页扩展，不再新增侧栏菜单。输入简化回归与生产构建通过。

本修订浏览器验证：旧课程测试深链自动转到统一入口；侧栏只剩“数据生成测试”；默认请求JSON仅professionId/professionName；专业群示例6成员；1280/390均无整页溢出。后端空闲后重启，健康检查通过。旧目标岗位地址保留重定向。

测试页结果区新增“复制 JSON”：课程概览与目标岗位共用现有 useCopy，复制完整结果字符串；支持 HTTP 的 execCommand 回退，失败选中结果供手动复制，沿用全局提示。类型检查、生产构建与diff检查通过；无需重启后端。
