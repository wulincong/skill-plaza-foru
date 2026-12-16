# IAi 目标岗位模拟数据接口

每次提交一个专业下的一个目标岗位。接口异步生成，调用方保存 `taskId`，轮询状态，在成功后取回 JSON，并按 `targetPositionId` 写回 IAi 的原岗位。

## 接入信息

- **Base URL**：使用部署方单独提供的 foru2 HTTPS 地址。文中 `https://api.example.com` 为占位符。公网地址需在联调前确认。
- **鉴权**：三个接口均要求 `Authorization: Bearer <API_KEY>`。密钥由部署方单独交付，保存在调用方服务端。
- **数据格式**：请求和响应均使用 JSON。提交时传 `Content-Type: application/json`。

| 用途 | 方法与路径 | 成功状态码 |
|---|---|---:|
| 提交岗位 | `POST /v1/target-position-generation/tasks` | 202 |
| 查询进度 | `GET /v1/target-position-generation/tasks/{taskId}` | 200 |
| 获取结果 | `GET /v1/target-position-generation/tasks/{taskId}/result` | 200 |

## 1. 提交岗位

### 请求字段

提交任务只需提供以下四个字段。产业链由服务匹配，需求量和薪资由服务补全。

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `majorName` | string | 是 | 专业名称，最长 80 字符 |
| `professionId` | number 或 string | 是 | 专业 ID，正安全整数或最多 40 位的正整数字符串。输出保留入参类型 |
| `positionName` | string | 是 | 目标岗位名称，最长 60 字符 |
| `targetPositionId` | string | 是 | IAi 原岗位 ID，最长 128 字符。长 ID 保持字符串 |

如需沿用已有数据或补充岗位背景，可额外传以下字段：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `requQuantity` | number 或空字符串 | 否 | 展示用年度需求。整数范围 0–100,000,000，省略或传空字符串时由服务生成 |
| `salaryRange` | string | 否 | 展示用薪资区间，最长 80 字符。省略时参考岗位库薪资统计 |
| `professionMatch` | string | 否 | 专业匹配信息，最长 1,000 字符 |
| `skillRequ` | string | 否 | 技能要求，最长 2,000 字符 |
| `tagContent` | string | 否 | 岗位标签内容，最长 120 字符 |
| `tagType` | string | 否 | 岗位标签类型，最长 60 字符 |

建议为每次业务操作生成一个 `Idempotency-Key`（1–128 个可见 ASCII 字符）。网络超时重试时，使用同一个键和相同入参，服务返回原 `taskId` 及其当前状态。使用同一个键提交不同入参时，返回 `409 IDEMPOTENCY_CONFLICT`。确认旧任务已失败后，如需重新生成，使用新的键。

### 请求示例

```bash
BASE_URL='https://api.example.com'
read -rsp 'IAi API Key: ' IAI_API_KEY; printf '\n'
TASKS="$BASE_URL/v1/target-position-generation/tasks"

curl -i -sS -X POST "$TASKS" \
  -H "Authorization: Bearer $IAI_API_KEY" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: textile-maintenance-001' \
  --data-binary '{
    "majorName": "现代纺织技术",
    "professionId": 1709,
    "positionName": "设备维护与管理",
    "targetPositionId": "102145344845906568"
  }'
```

首次提交返回 **HTTP 202**，表示任务已受理。响应中的 `taskId` 是本接口的任务编号，与业务字段 `targetPositionId` 分别保存。

```json
{
  "taskId": "d259565d-667b-4910-aec7-d8ba4f712a61",
  "status": "queued",
  "simulated": true,
  "createdAt": "2026-12-16T07:00:00.000Z"
}
```

## 2. 查询任务状态

```bash
TASK_ID='替换为提交接口返回的 taskId'
curl -i -sS "$TASKS/$TASK_ID" \
  -H "Authorization: Bearer $IAI_API_KEY"
```

成功查询返回 **HTTP 200**。按 `status` 判断生成进度。建议每隔 3–5 秒查询一次，达到调用方的等待上限时保存编号，稍后继续查。

| `status` | 含义 | 调用方处理 |
|---|---|---|
| `queued` | 等待执行 | 继续轮询 |
| `running` | 取数或生成中 | 继续轮询 |
| `succeeded` | 结果可取 | 停止轮询，调用取结果接口 |
| `failed` | 任务失败 | 停止轮询，记录 `error` |

```json
{
  "taskId": "d259565d-667b-4910-aec7-d8ba4f712a61",
  "status": "running",
  "createdAt": "2026-12-16T07:00:00.000Z",
  "updatedAt": "2026-12-16T07:00:01.000Z",
  "simulated": true
}
```

成功时可附带 `lookup`，包含检索词 `roleNames`、取数状态 `status`（`complete` 或 `empty`）、在招样本数 `sampleCount`、取数时间 `dataReadAt` 和数据指纹 `contentHash`。其中 `sampleCount` 是样本记录数，和结果里的模拟年度需求是两个值。

失败时携带字符串 `error`。常见值有 `TALENT_QUERY_FAILED`（取数失败）、`MODEL_GENERATION_FAILED`（模型调用失败）、`INVALID_GENERATED_CONTENT`（输出校验失败）、`INTERRUPTED`（运行时服务重启）和 `GENERATION_FAILED`（其他生成错误）。

## 3. 获取结果

```bash
curl -fSs "$TASKS/$TASK_ID/result" \
  -H "Authorization: Bearer $IAI_API_KEY" \
  -o target-position-result.json
```

任务成功后，返回 **HTTP 200**、响应头 `X-Data-Mode: simulation` 和业务 JSON。顶层直接包含以下三个字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `industryChain` | object | `{ id: string \| null, name: string }`。未匹配时 `id` 为 `null` |
| `profession` | object | `{ id: number \| string, name: string }`。来自提交时的专业 |
| `positions` | array | 固定一个岗位，`positions[0].targetPositionId` 对应 IAi 原记录 |

`positions[0]` 的字段如下：

| 字段 | 类型与口径 |
|---|---|
| `targetPositionId`、`positionName`、`industryChainName`、`industryChainNodeName`、`positionGroup`、`occupationName`、`positionCategory`、`positionType` | 字符串 |
| `educationRequirement`、`experienceRequ`、`salaryRange` | 字符串 |
| `trainingOrientation`、`demandLevel` | 分别为「核心／拓展／观察」和「高／中／低」 |
| `inclusionBasis`、`relatedCompanies`、`mainResponsibilities`、`dailyWorkContent`、`professionalBackground`、`professionalSkills`、`softwareTools`、`personalQualities`、`certifications` | 字符串数组 |
| `annualPositionDemandCount`、`annualDemandCompanyCount`、`courseKnowledgeCoverageRate`、`demandYoy` | 数字字符串。后两项可能含小数，且不带百分号 |
| `requQuantity`、`updateTime` | 年度需求的数值形式、北京时间字符串 `YYYY-MM-DD HH:mm:ss` |
| `monthlyPositionDemand` | 12 项 `{ month: "YYYY-MM", count: string }`，按月份升序。月度需求合计等于年度需求 |
| `typicalTasks` | 3–5 个典型任务，含任务名、说明、类型、要求、情景、工作对象、工具、操作要点、质量安全标准和工作步骤 |
| `fiveDim` | `demand`、`salary`、`match`、`exp`、`edu` 均为 `{ tag, color, val }`，另含 `overall`、`overallColor`、`conclusion` 和字符串数组 `advice` |
| `fitSettings` | `overallTarget`、`evaluationRequirements` 和 `domains`。能力域为 `tools`、`technical`、`quality`、`general`、`management`，每域含数值 `target`、`weight`，权重合计 100 |
| `cultivation` | `positionId`、`abilities` 和 `knowledgeOptions`。每项能力具备初、中、高三级 |
| `requirementGroups` | 六项 `{ groupName: string, percentage: number }` |

结果中的年度、月度需求、企业数、覆盖率、同比和评分用于演示展示。月度窗口为截至北京时间上一个完整月的连续 12 个月。IAi 保存或展示时应标记为模拟数据。

## 错误处理与容量

| HTTP | 返回值 | 建议处理 |
|---:|---|---|
| 400 | `INVALID_INPUT`、`INVALID_IDEMPOTENCY_KEY` | 修正 JSON、必填字段或幂等键 |
| 401 | `UNAUTHORIZED` | 核对请求头和密钥 |
| 404 | `NOT_FOUND` | 核对路径、任务编号及调用方身份 |
| 409 | `IDEMPOTENCY_CONFLICT` | 使用原参数重试或为新业务操作换键 |
| 409 | 取结果时返回任务状态对象 | `queued` 或 `running` 时继续查进度，`failed` 时读取错误码 |
| 429 | `QUEUE_FULL` | 延迟后带原幂等键重试提交 |
| 500 | `TASK_STORAGE_ERROR` | 记录响应时间和任务编号（如有），联系部署方 |
| 503 | `SERVICE_DISABLED` | 联系部署方检查接口是否启用 |

当前每个后端实例同时执行 1 个任务，运行中和排队中的任务合计最多 20 个。达到上限后，新提交返回 429。查询状态和取结果不占队列名额。调用方应记录自身业务请求 ID、接口 `taskId` 和最终状态，便于重试和排查。
