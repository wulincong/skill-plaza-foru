import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export default function register(pi) {
  pi.registerTool({
    name: 'compile_latex',
    label: '编译 LaTeX',
    description:
      '将 /work 下单个自包含的 UTF-8 .tex 文件交给隔离 XeLaTeX 服务，生成同名 PDF。支持 ctex，不支持外部素材或 shell 命令。',
    parameters: {
      type: 'object',
      properties: { file: { type: 'string' } },
      required: ['file'],
      additionalProperties: false,
    },
    async execute(_id, { file }, signal) {
      const path = resolve('/work', file)
      if (!path.startsWith('/work/') || !path.endsWith('.tex')) throw Error('需要工作区内的 .tex 文件')
      const response = await fetch(new URL('/documents/latex', process.env.PLAZA_GATEWAY_URL), {
        method: 'POST',
        body: await readFile(path),
        signal,
      })
      const result = await response.json()
      if (!response.ok || !result.pdf) throw Error(result.error || '编译失败')
      const target = path.slice(0, -4) + '.pdf'
      await writeFile(target, Buffer.from(result.pdf, 'base64'), { flag: 'wx' })
      return { content: [{ type: 'text', text: '已生成 ' + target }], details: { status: 'compiled' } }
    },
  })
}
