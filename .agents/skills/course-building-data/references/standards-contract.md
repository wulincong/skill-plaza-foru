# 课程标准管理

入参与课程概览相同：单专业professionId/professionName，或professionGroupName/professions。不得要求调用方额外填写产业链或课程清单。服务端从同调用方、同专业范围最近成功的概览任务取完整课程体系，在提交时冻结快照；无来源返回409 OVERVIEW_REQUIRED，不自动再造课程。只读本服务结果，不假称已读取IAi后来人工修改的课程。若需以IAi当前课程为准，后续须对接其只读接口。

结果顶层仅standards数组，课程与快照courses逐个对应，保持原ID、学时与名称。每条courseId、standardStatus、metadata，非missing另有draft，missing保留行但省略draft。状态只允许validated/draft/review/missing，missing≤总数10%向下取整，其余比例为建议，不表示人工审核。

metadata仅code、semester、nature、description、teacher、assessment、prerequisites、mapCategory。code由程序用任务UUID+课程序号生成，跨任务唯一；semester1～8；nature为通识/专业/实践；简介2～4句；mapCategory依原category，practice转extension。先修只引用原清单，不能自引用、重复、成环或晚于当前学期。

draft仅goals/content/implementation/resources/methods/ethics/assessment/lessons/attachments/instructions/updatedAt。goals的knowledge、ability、quality为逐行字符串，分别3～4、2～3、2～3非空行。content逐行项目，项目数≤原学时。assessment每项name/weight/final，名字非空、0<weight<100，总和100，保留平时与期末两类；metadata.assessment由实际权重派生。lessons可[]，否则week从1连续、hours正整数合计原学时，project必须对应content项目，其余content/method/homework/remark按契约字符串。attachments为[]，instructions可空，updatedAt由服务端用北京时间生成。

正文依据来源体系的课程、知识点、岗位能力及关系，不重新发明另一套课程；缺教材或学校资源时写建议，不编造教材版本、实训设施或国家标准出处。状态为模拟，不将validated解释成院校审核或标准认证。
