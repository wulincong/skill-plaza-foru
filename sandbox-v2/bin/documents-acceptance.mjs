import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { processDocument, pdfNote } from '../src/documents.ts'

// Only the fixed, self-generated fixture is rasterized on the test host.
export async function runDocumentsAcceptance() {
  const fixture = String.raw`\documentclass[UTF8]{ctexart}
\begin{document}
软件测试实习生 简历\\
校园商城测试项目，个人负责复现重复支付故障，编写了 18 条用例，提交 3 份缺陷工单。没有参与代码修复。\\
Python SQL Postman
\end{document}`
  const begin = performance.now()
  const pdf = Buffer.from((await processDocument('latex', Buffer.from(fixture))).pdf, 'base64')
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  console.log('XeLaTeX', Math.round(performance.now() - begin), 'ms')
  const png = execFileSync('pdftoppm', ['-scale-to', '2300', '-png', '-singlefile', '-'], {
    input: pdf,
    maxBuffer: 8 * 1024 * 1024,
  })
  const scan = execFileSync(
    'python3',
    [
      '-c',
      'import sys,io; from PIL import Image; out=io.BytesIO(); Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB").save(out,"PDF",resolution=200,quality=95);sys.stdout.buffer.write(out.getvalue())',
    ],
    { input: png, maxBuffer: 8 * 1024 * 1024 },
  )
  for (const [method, bytes] of [
    ['text', pdf],
    ['ocr', scan],
  ]) {
    const start = performance.now()
    const result = await processDocument('pdf', bytes)
    assert.equal(result.pages.length, 1)
    assert.equal(result.pages[0].method, method)
    const text = result.pages[0].text.replace(/\s/g, '')
    assert.match(text, /18条用例/)
    assert.match(text, /3份缺陷工单/)
    assert.match(text, /没有参与代码修复/)
    assert.match(pdfNote('简历.pdf', result, 6), /已截断/)
    console.log(method, Math.round(performance.now() - start), 'ms')
  }
  await assert.rejects(processDocument('pdf', Buffer.from('not PDF')), /有效的 PDF/)
  await assert.rejects(processDocument('latex', Buffer.from('invalid LaTeX')), /编译失败/)
  console.log('中文文本层、扫描件、截断、无效文件和编译错误均通过')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runDocumentsAcceptance()
