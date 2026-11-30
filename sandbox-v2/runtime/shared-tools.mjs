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
  register('web_search', '检索公开网页，返回标题、链接、摘要。引用前用 web_fetch 核对正文。', '/web/search',
    { query: string, count: { type: 'integer', minimum: 1, maximum: 10 } }, ['query'])
  register('web_fetch', '读取公开 HTTP(S) 网页的标题和正文。', '/web/fetch', { url: string }, ['url'])
  register('weknora_retrieve', '检索本账号获准的知识库。bases 返回可用库 ID，documents 定位文档，search 检索，chunks 核对原文。', '/knowledge/query',
    { operation: { type: 'string', enum: ['bases','tags','documents','search','chunks'] }, kb: string, tag: string,
      query: string, document: string, keyword: string, page: { type: 'integer', minimum: 1 } }, ['operation'])
}
