# 133 · 关联图谱三视图及统计

**状态**：第五tab已实现，五个课程建设接口齐全。单专业/六成员群真实来源HTTP生成、独立图表/统计核对、浏览器与回归通过；IAi保存/三视图渲染待联调。50/30/20仅展示建议，当前来源没有中档，已明确告警，不冒称该分布达标。

## 动机与约定

图谱需要严格咬合岗位课程包，不能用模型另造节点、覆盖数和汇总。新增同技能graph-contract.md，由程序确定性计算，无模型调用。数据生成页面内增加关联图谱，不增加侧栏或图表技能扩展。

- 输入由courseGraphResult.ts的parseCourseGraphInput规范化：orgId、majorId、professionId必需，原字符串不裁剪不改写，可用安全正整数转字符串；机构ID允许org-001等不透明字符串。professionName可选。群模式另传群名及成员，scope.professionId必须是成员之一。三个ID用于精确回传，不表示已验证外部机构权限；这是本tab为满足scope硬约束相对前四tab新增的必需上下文。
- courseGraphSnapshot.ts只读同调用方、同专业或群范围最新成功且符合当前确认规则的岗位课程包，与包捕获的概览一同冻结；历史不合规包跳过。已有org/major上下文须匹配；旧最简来源未存上下文时用本次输入，不推测真实归属。无来源409 COURSE_PACKAGE_REQUIRED，不重造关联。快照只保留需要的输入范围，避免重复嵌套一份概览。
- courseGraphTasks.ts沿用课程密钥、调用方隔离、幂等、队列上限20与重启语义，冻结源包于内部overviewSnapshot槽位（此处实际是包+概览快照）。公开POST /v1/course-association-graph-generation/tasks，GET状态/结果；管理员/api/admin/course-graph-tasks，沿既有同源/会话检查。Vite仅加对应路径代理。
- 最终仅status=saved、updatedAt、data；data固定schemaVersion1、scope、sources、chord/network/sankey、relations、warnings、statistics。saved为模拟状态，updatedAt为北京时间，sources固定智能体生成/内部/能力映射，不生成snapshotFingerprint。
- 每个association course.jobIds对生成一relation，total=本课该岗本地父能力条目，covered=选中linked条目，rate百分比四舍五入1位；>=70高、>=40中、否则低。total0对应covered0/rate null/unknown。hasEvidence以本课能力映射存在表示，不视作外部标准认证。已知rate算术平均为averageCoverage；岗位ranking的covered/total先求和再算rate，不平均课程百分比。null排末尾，平局按ID。
- chord每课/每岗一个节点，ID用course:/job:，实体ID原样，link与relation一一对应，value=covered保留0。network是major→industry→job→course共享实体的DAG，可能多父而非复制节点的严格树；major无覆盖值1，industry→job用合计covered（0不改1），job→course用该对covered。
- 产业来自概览元数据，支持1～2来源产业，不能从岗位名随意猜产业归属；两个产业合并成一个范围节点并warning，保持节点数有效而不假造岗位分摊。sankey采用范围chain→范围industry→job，每岗固定1，上游岗位数，全部流量正数且守恒；pathCount=岗位节点数，unmatchedRelationCount=unknown relation数，unit=个岗位，不表示招聘人数或真实迁移。
- 每图节点ID唯一、实体非空、端点存在、边值有限非负；课程/岗位三图同源。统计全部复算。覆盖分布偏离约50/30/20建议时warnings输出实际比例，不改历史包中的linked确认项；只有单档时GRAPH_SINGLE_BAND_SOURCE失败。

## 成本与取舍

否决再次让模型生成图谱统计、按岗位需求伪造桑基流量、随机拆分岗位产业、为凑分布改变已有确认关系。当前真实包按每课pair统计只有高低两档，与推荐配色比例不同：精确复用既有关联与强制50/30/20在这些源数据上无法同时满足。优先保证用户强调的明细一致性，明确warning，不宣称达成推荐分布；若需该比例，须另行生成并先保存新的岗位课程包版本，再据其建图，不能暗改当前快照。

scope需真实ID但源最简请求未存组织/校本专业上下文，不能声称跨系统归属已核。专业群scope使用明确主专业ID，群成员仍作为源匹配范围。没有逐岗产业映射时采用范围节点，图形可渲染但不是细分产业链研究结论。

## 验证

- courseGraph.test.ts五项覆盖字符串scope原样、缺ID/不安全数字/非法群输入；逐pair与源一致、三图端点/节点/统计/排名/均值、unknown零/null/计数、两产业范围警告；调用方来源隔离；HTTP401/409/202/200与幂等冻结。与前四接口及delivery共36项通过。
- 真实单专业：12课程/6岗位/35关系，平均60，高21/中0/低14/未知0；真实群：12/6/32，平均65.6，高21/中0/低11/未知0。HTTP裸结果scope与三入参完全一致，独立核对节点数、分布和边端点通过。没有把中档0说成30%。
- 生产构建、docs:index/docs:check与diff检查通过。Chrome统一入口含五课程类型+目标岗位、登录保护/免Key、专业示例ID上下文与群六成员、1280/390无整页溢出通过。群成员里多余org/major上下文已从示例移除，仅顶层保留。
- 各队列为空且无Pi子进程后重启foru2后端，健康通过。图谱不触发模型调用，不改变源包确认结果。未向IAi保存，未宣称其和弦/网络/桑基真实页面已联调。

## 后续路线

与IAi逐项核对scope、节点kind/ID、DAG展开、统计舍入及指纹保存；按真实岗位产业映射拆分范围节点。若要求推荐分布，先确认新岗位课程包版本的生成/保存流程，不能倒改图谱covered/total。组织与校本专业验证应接IAi授权只读接口。
