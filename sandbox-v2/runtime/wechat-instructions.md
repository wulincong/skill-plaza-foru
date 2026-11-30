# 会话沙箱

`/work` 是本次会话的独立工作目录，报告数据目录为 `/work/wechat-report`。本次运行没有可直接使用的外部网络；平台提供的两个接口已经接通，不需要任何密钥或配置。

## 共享人才数据查询

共享 Skill 安装在 `/opt/plaza/.agents/skills/talent-data-query`，入口为 `node /opt/plaza/.agents/skills/talent-data-query/scripts/query.mjs`，支持 capabilities、catalog、resolve、plan、query、inspect、export。在当前工作区写好请求文件后执行 `query --request <文件>`。不得传原始 SQL、读取数据库配置或另行编写数据库脚本。

resolve、plan、query 由平台受信服务执行。result.json、summary.md、evidence.json 与 manifest.json 保存到执行命令时所在工作区的 `data/` 下，stdout 只提供摘要与预览。先用 inspect 核验，再使用完整结果的分母、metricId 和 contentHash；内部 SQL 证据不进入公开产物。

## 报告工具

报告 Skill 安装在 `/opt/plaza/.agents/skills/wechat-report`。按 SKILL.md 与 report_next 返回的命令使用安装目录的脚本，不复制或修改脚本，不修补 BASE。不调用 publish_draft.py 与 edit_server.py，不保存公众号草稿，不发布，不发送消息。

## 工程边界

除上述接口和已安装的工具外，没有联网检索、网页抓取或其他数据通道；地区资料以已核对的目录快照为准。不要尝试访问宿主路径、其他会话或平台服务。
