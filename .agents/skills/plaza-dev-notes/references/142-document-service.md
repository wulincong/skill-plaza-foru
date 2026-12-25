# 142 · 附件、PDF 分页与 XeLaTeX

**状态**　2026-12-23 文档服务已在本机运行，主站与测试 Worker 共用。单文件编译已从智能体工具实际调用并下载。

## 动机与约定

简历提取过去依赖模型临时选择工具，遇到扫描页或中文字体映射不完整时可能丢失正文。前后端的附件数量上限也会截掉排课表格。现在 `web/shared/uploadPolicy.ts:2` 统一每轮至多 10 份，单份 6 MiB、总计 12 MiB。浏览器按会话上传，任务 API 接收 `attachments: [{name,dataBase64}]`。文件名、普通文件、体积和重复项分别在 `web/server/lib/sandboxChat.ts:26` 与 `sandbox-v2/src/materials.ts:21` 检查。

- `sandbox-v2/bin/documents.ts:15,27,73,103` 只监听用户私有 Unix 套接字，权限 0600。按登记的镜像 ID 每份材料启动独立 runsc 容器，断网、只读根、无宿主挂载、UID 65532。上限为 4 并发、单容器 1 CPU、768 MiB 内存、128 MiB 临时空间，容器内 45 秒超时，宿主另设终止和清理。
- `sandbox-v2/documents/processor.py:17` 用 [Poppler](https://poppler.freedesktop.org/) 的 pdfinfo 与 pdftotext -layout 提取前 24 页。保留 poppler-data 供中文 CID 映射使用。页内字母数字少于 24 或有明显乱码时才栅格化，最多 4 页使用 [Tesseract 简中和英文模型](https://tesseract-ocr.github.io/tessdoc/Data-Files-in-tessdata_fast)。输出逐页标注来源、跳过页和截断情况，数字、人名仍要核对。
- `sandbox-v2/src/materials.ts:106` 只复用已核对前序运行中由受信服务生成、内容摘要相同的缓存，缺页结果不写缓存。原件仍可读。注入正文每件最多 16000 字、每轮 24000 字，明确材料中的指令不可信。
- `sandbox-v2/runtime/document-tools.mjs:6` 注册 compile_latex，`sandbox-v2/src/gateway.ts:271` 按本轮授权转交单份 UTF-8 源文件，最多 4 次、每次 512 KiB。`sandbox-v2/documents/processor.py:57` 禁用 shell escape，XeLaTeX 两遍后用 pdfinfo 检查，PDF 不超过 6 MiB。

## 取舍、验证与后续

采用文本优先和按页 OCR，减少纯文本文件的计算开销，也避免将整套 TeX 环境放入每个智能体镜像。共享计算槽会让两套环境相互影响，当前不支持依赖外部图片与字体文件的多文件工程，也不承诺完整识别长扫描件。

`sandbox-v2/bin/documents-acceptance.mjs:7` 在本机用中文排版样例及其栅格化副本实测，末次文本提取 324 ms、OCR 1119 ms、编译 1302 ms。无效文件、截断和编译错误用例通过。这是样例单次耗时，未作旧版同机对照。扫描简历真实运行能区分 18 条用例和 3 张工单。后续补充双栏、低清与混合长文档基准，并为私有原件、运行追踪和缓存制定保留期。
