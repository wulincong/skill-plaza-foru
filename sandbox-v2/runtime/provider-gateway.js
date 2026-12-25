import { windows, guardCompaction } from './context-policy.mjs'
/* 沙箱内的模型提供方：把 youcai 指到本机回环上的中继。
   模型定义与现网一致；上游地址与任何凭据都留在宿主网关，沙箱里没有密钥。 */

export default function registerGatewayProvider(pi) {
  const base = String(process.env.PLAZA_GATEWAY_URL || '').replace(/\/+$/, '')
  if (!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/v1$/.test(base)) {
    throw new Error('PLAZA_GATEWAY_URL 必须是回环地址上的 /v1 入口')
  }
  pi.on('session_before_compact', guardCompaction)
  pi.registerProvider('deepseek', {
    name: 'DeepSeek', baseUrl: base, api: 'openai-completions', apiKey: 'local-gateway',
    models: ['deepseek-flash', 'deepseek-v4-pro'].map(id => ({
      id, name: id, reasoning: true, input: ['text'], contextWindow: windows['deepseek/' + id], maxTokens: 16384,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      compat: { thinkingFormat: 'deepseek', maxTokensField: 'max_tokens' },
    })),
  })
  pi.registerProvider('youcai', {
    name: '优才自部署模型',
    baseUrl: base,
    api: 'openai-completions',
    // Pi / OpenAI SDK 需要非空占位值；请求钩子会移除认证头。
    apiKey: 'unused',
    authHeader: false,
    models: [
      {
        id: 'youcai',
        name: 'youcai',
        reasoning: true,
        input: ['text'],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: windows['youcai/youcai'],
        maxTokens: 8192,
        compat: {
          thinkingFormat: 'qwen-chat-template',
          maxTokensField: 'max_tokens',
        },
      },
    ],
  })

  pi.on('before_provider_headers', (event, ctx) => {
    if (ctx.model?.provider !== 'youcai') return
    for (const name of Object.keys(event.headers)) {
      if (name.toLowerCase() === 'authorization') event.headers[name] = null
    }
    event.headers.Authorization = null
  })
}
