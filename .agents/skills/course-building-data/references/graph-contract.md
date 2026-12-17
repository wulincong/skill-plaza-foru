# 关联图谱数据

入参要求orgId、majorId、professionId（三个字符串原样输出，支持安全数字转字符串，不裁剪ID）；professionName可选。专业群另带professionGroupName/professions，professionId须是成员之一，作为scope主专业。ID只用于精确上下文回传和选择同调用方来源，不表示已验证外部机构权限。旧最简来源缺org/major时可在本次指定；已记录上下文必须匹配。

从同调用方同范围最新有效岗位课程包捕获快照，连同其原课程概览一次冻结。无来源409 COURSE_PACKAGE_REQUIRED。跳过不符合当前父能力/基础确认规则的历史包，不重造/改写包内确认关系。不再调用模型：三图、明细和统计全部从包数据确定性计算。

输出仅status=saved、updatedAt、data；data仅schemaVersion=1、scope、sources、chord、network、sankey、relations、warnings、statistics。sources固定智能体生成/内部/能力映射，不生成snapshotFingerprint；saved不表示已写IAi。时间用北京时间。

每个课程包course.jobIds对恰好一条relation，total为本课该岗位父能力目录数量，covered为本课linkedAbilityIds选中数量，rate按百分比四舍五入1位，>=70/high、>=40/medium、其余low；total0时covered0/rate null/unknown。hasEvidence以total>0表示已有课程能力映射，不是外部证据认证。

chord每门课程/每个岗位一个节点，ID分别course:/job:前缀，entityId沿原实体，link每relation一条、value=covered保留零。network用major→industry→job→course的有向层级网络，共享课程保持同一ID（可能是DAG，不伪装成复制ID的树）；industry→job按该岗covered合计，job→course按pair覆盖，major→industry无覆盖则1。

产业从来源概览元数据获得，允许1～2来源产业。没有逐岗位精确产业归属时使用一个合并范围节点，warning说明，不把全部岗位随机分给两条链。sankey用chain范围→industry范围→每岗位；每岗位值1，上游值为岗位数，保持正流量，不冒称招聘人数。pathCount为岗位节点数，unmatchedRelationCount为unknown relation数，unit=个岗位。

statistics全部复算：节点课程/岗位数、relationCount、四档分布、已知rate算术均值1位（全未知null），逐岗位covered/total合计重算rate并降序，null末尾，平局按ID。不得平均百分比来算岗位ranking。三图节点唯一且端点存在，跨图岗位/课程entityId同源。

分布建议50%高/30%中/20%低未知不能覆盖明细事实。不改包内linked项凑比例；偏离时warnings明确。单档来源失败GRAPH_SINGLE_BAND_SOURCE，不产生误导性成功数据。三图与IAi实际渲染及外部保存仍需联调。
