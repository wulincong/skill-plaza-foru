# IAi 目标岗位模拟数据接口

IAi 后端每次提交一个目标岗位。服务用岗位名在全国在招岗位库取样，参考专业和共享产业目录确定可用的产业范围。当前为“现代纺织技术 / 设备维护与管理”补充设备维护、维修、保全和运维这组检索词。岗位名称和目标岗位 ID 原样回传。产业无法唯一匹配时返回空产业 ID 和“待匹配产业链”，产业节点未经映射时返回“待匹配产业节点”。

## 调用方式

foru2 提供独立测试页 `/#/target-position-test`。通过 foru2 前端打开页面，输入 IAi 密钥并提交预填岗位。页面会轮询任务并展示可下载的 JSON，也能用已有任务编号查询。密钥只保存在当前页面内存。测试页走同源代理，访问入口需能到达 foru2 前端。

服务运营方在后端环境中设置 `TARGET_POSITION_API_KEYS`，其值为“调用方名称 → 独立密钥”的 JSON 对象。密钥至少 24 个字符，放在 IAi 后端配置。部署未配置密钥时接口返回 503。通过服务端 HTTP 请求传送 `Authorization: Bearer <key>`。同一个调用方名称下轮换密钥后仍可查询历史任务。

提交 `POST /v1/target-position-generation/tasks`，Content-Type 为 application/json。可选请求头 `Idempotency-Key` 使用 1–128 个可见 ASCII 字符。同一调用方、同一幂等键和相同录入字段返回原任务，字段变化返回 409。失败后可用新幂等键重新提交该岗位。

```json
{
  "majorName": "现代纺织技术",
  "professionId": 1709,
  "positionName": "设备维护与管理",
  "targetPositionId": "102145344845906568",
  "requQuantity": 615,
  "salaryRange": "6500–11000 元/月",
  "professionMatch": "",
  "skillRequ": "",
  "tagContent": "设备维护与管理",
  "tagType": "运维"
}
```

前四个字段必填。目标岗位 ID 必须是字符串，避免长 ID 丢精度。专业 ID 支持安全整数或数字字符串。需求量可省略、传空字符串或传非负整数。其余字段可省略。

接口返回 HTTP 202、`taskId` 和 `status`。每隔数秒通过 `GET /v1/target-position-generation/tasks/{taskId}` 轮询，状态为 `queued`、`running`、`succeeded` 或 `failed`。失败码包括 `TALENT_QUERY_FAILED`、`MODEL_GENERATION_FAILED`、`INVALID_GENERATED_CONTENT` 和 `INTERRUPTED`。任务记录保存在服务器 SQLite 中。重启后继续排队任务，重启前正在运行的任务标为中断。查询其他调用方的任务返回 404。全局排队及执行中总数上限 20，每次执行一项。

成功后通过 `GET /v1/target-position-generation/tasks/{taskId}/result` 取得业务 JSON，顶层为 `industryChain`、`profession`、`positions`。岗位数组固定一项，含 `targetPositionId`。产业 ID 为目录中的字符串 ID 或 null。结果未就绪时返回 409 和状态信息。结果由 IAi 保存，状态接口的 `simulated: true` 和结果响应头 `X-Data-Mode: simulation` 供 IAi 标记演示数据。

## 生成与校验

岗位库提供真实在招记录数、去重企业数、学历、经验、标题样本及薪酬聚合信息，调用口径参见共享 talent-data-query 的指标文档。状态接口提供查询词、读取时间、样本记录数和内容指纹。数据库失败时返回失败状态。样本为空时允许生成演示内容，状态保留 empty。

入参中的需求量和薪资区间优先用于展示。模拟曲线默认截至北京时间最近一个完整月，共 12 个月，月度合计精确等于年度值。年度需求、企业数、同比、覆盖率、适岗设置和素质分均用于演示。课程知识点和能力 ID 是可复用的演示编号，知识点支撑标为 PENDING_REVIEW。实际课程映射、产业对照曲线和预测线需要各自的数据来源和业务字段。

服务校验生成字段、任务类型和数量、步骤数量、能力类别、三级齐备、六类素质齐备及适岗权重合计。通过后由程序组装需求、画像、知识点引用及日期。岗位基本信息、典型任务、需求分析、五维画像、能力与培养和素质要求按 IAi 提供的字段格式交付。
