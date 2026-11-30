/** Tools send only structured requests to the task-local relay. Credentials stay with the host. */
export default function registerSharedTools(pi) {
  const string = { type: 'string' }
  function register(name, description, path, properties, required) {
    pi.registerTool({
      name, label: name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
      async execute(_id, params, signal) {
        const url = new URL(process.env.PLAZA_GATEWAY_URL)
        if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw new Error('任务网关未配置')
        const response = await fetch(new URL(path, url), {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal,
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error?.message || result.error || '共享工具调用失败')
        return { content: [{ type: 'text', text: JSON.stringify(result) }], details: { operation: name, status: result.status ?? 'ok' } }
      },
    })
  }
  if (process.env.PLAZA_WEB_ENABLED === '1') {
    register('web_search', '检索公开网页，返回标题、链接、摘要。引用前用 web_fetch 核对正文。', '/web/search',
      { query: string, count: { type: 'integer', minimum: 1, maximum: 10 } }, ['query'])
    register('web_fetch', '读取公开 HTTP(S) 网页的标题和正文。', '/web/fetch', { url: string }, ['url'])
  }
  if (process.env.PLAZA_KNOWLEDGE_ENABLED !== '1') return
  register('weknora_retrieve', '检索本账号获准的知识库。bases 列出获准库。documents 以 kb + keyword（标题关键词）查目录；search 以 kb + query 检索，可用 document 限定文档。已知文档 ID 时直接 chunks(kb, document, page=1) 读取原文，跟随 next_page 分页。', '/knowledge/query',
    { operation: { type: 'string', enum: ['bases','tags','documents','search','chunks'] }, kb: string, tag: string,
      query: string, document: string, keyword: string, page: { type: 'integer', minimum: 1 } }, ['operation'])
}
