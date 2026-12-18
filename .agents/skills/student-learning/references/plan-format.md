# 学习计划输入

将下列结构保存为当前会话根目录的 `learning-plan.json`。示例仅说明字段，实际课程必须从本轮目录匹配。所有文案为纯文本，不能填网址或文件名。

```json
{
  "profile": {
    "role": "大数据分析助理",
    "goal": "能核对一份销售汇总表",
    "foundation": "会使用电子表格",
    "availability": "每周 1 天，每天 45 分钟"
  },
  "summary": "先用一份小表练习按地区汇总，再用明细总和验证结果。",
  "mode": "partial",
  "assumptions": [],
  "days_per_week": 1,
  "minutes_per_day": 45,
  "courses": [
    {"id": "2084547103303217153", "name": "大数据行业案例实训", "reason": "用于拓展行业案例。开放前可先用自建数据练习。"}
  ],
  "stages": [
    {
      "title": "核对分组汇总",
      "goal": "能解释汇总数与明细的关系。",
      "days": [
        {"tasks": [
          {"task": "自建十行含地区和销售额的明细，按地区汇总并核对总额。", "minutes": 40, "course_ids": ["2084547103303217153"], "deliverable": "提交明细和汇总两张表，说明两表总额的差值。"}
        ]}
      ],
      "completion": "两表总额一致，能定位重复记录。"
    }
  ],
  "adjustments": "若总额不一致，先核对分组范围，再逐行排查重复值。"
}
```

- `full` 表示课程覆盖目标，`partial` 表示课程与自主练习结合。仅有待开放课程时用 partial。每门课只登记一次，必须在任务中使用，课程 ID 始终为字符串。不要自行填写课时、权限或链接。
- `self` 表示自主规划，courses 和各任务 course_ids 都为空数组。目录查询成功但无匹配时可直接使用。查询失败时还要在顶层写 `fallback_authorization`，逐字引用用户同意自主规划的完整表述，不得自行代答。
- 每周 1 至 7 天，每日和任务时长为正整数分钟。按顺序列出所有学习日，阶段不重置天数。时间未知时 availability 留空并在 assumptions 列出假设。任务的 deliverable 是验收标准，无需上传文件。
