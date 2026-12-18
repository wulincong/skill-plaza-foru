# Zero4-UI 项目设计指南

在本仓库开发或检查界面时，使用 `$zero4-ui` 查阅颜色、排印、间距、动效和组件交互规范。可直接打开[设计系统总览](../index.html)查看示例。

## 从页面任务开始

提供页面路径、要完成的操作和需要支持的屏幕尺寸。已有页面优先沿用项目组件和主题变量，结合[设计规范](../references/design-tokens.md)核对明暗主题下的文字层级、留白、边框与焦点状态。

```prompt
使用 $zero4-ui 检查 web/src/components/ConversationResources.vue。对照对话界面规范，检查桌面和手机上打开、复制、下载三个操作是否清晰，列出对应代码位置和修改建议。
```

| 任务 | 设计参考 | 可交互示例 |
| --- | --- | --- |
| 广场卡片、列表与筛选 | [广场布局](../references/plaza-page.md) | [切换视图](../assets/plaza-demo.html) |
| 对话、会话历史和输入区 | [对话界面](../references/chat-page.md) | [对话示例](../assets/chat-demo.html) |
| 表单、弹层和反馈 | [组件状态](../references/forms-feedback.md) | [表单交互](../assets/form-feedback-demo.html) |
| 表格排序和分页 | [数据展示](../references/data-table.md) | [表格示例](../assets/data-table.html) |

## 维护样式

共享样式值来自 [design-tokens.json](../assets/design-tokens.json)。修改后从仓库根目录运行下面的命令，重新生成 CSS 变量和 Tailwind 预设，再打开[样式预览](../assets/gallery.html)核对浅色和深色效果。

```bash
node .agents/skills/zero4-ui/assets/build-tokens.mjs
```

预览使用技能包内的资源。项目页面的实际效果需要在对应 Vue 页面检查，包括窄屏溢出、键盘焦点和操作反馈。

## 来源与许可

设计说明与示例来自本仓库内置的 [Zero4-UI 技能包](../SKILL.md)。原作者保留自制内容的版权。图标来自 Lucide，使用或分发时保留[许可声明](../assets/icons/LICENSE-lucide.txt)。
