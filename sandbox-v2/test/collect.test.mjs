import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import { collectDelivery, collectRecords, verifyStored } from '../src/collect.ts'

test('冻结视图的网页、独立下载和 Pi 会话保留各自的归档根', async (t) => {
  const work = await mkdtemp(join(tmpdir(), 'plaza-collect-'))
  t.after(() => rm(work, { recursive: true, force: true }))
  const source = join(work, 'source')
  const store = join(work, 'private')
  await mkdir(store, { mode: 0o700 })
  const site = 'wechat-report/output/public/site'
  const download = 'wechat-report/output/public/report.zip'
  const session = '.pi-sessions/nested/session.jsonl'
  const html = '<html lang="zh-CN"><title>报告</title></html>'
  for (const [name, contents] of [[site + '/index.html', html], [download, 'fixture'], [session, '{}\n']]) {
    await mkdir(dirname(join(source, name)), { recursive: true })
    await writeFile(join(source, name), contents)
  }
  const handle = {
    exportWork(path) {
      return execFileSync('tar', ['--format=ustar', '-C', join(source, dirname(path)), '-cf', '-', basename(path)])
    },
  }
  const web = [{ name: '预览', directory: site, entry: 'index.html' }]
  const files = [{ name: '图片包', path: download }]
  for (const manifest of [{ web }, { files }, { web, files }]) {
    const delivery = await collectDelivery(handle, store, manifest)
    assert.match(delivery.id, /^[a-f0-9]{32}$/)
    if (manifest.web) assert.equal(await readFile(join(delivery.directory, 'web/0/index.html'), 'utf8'), html)
    if (manifest.files) {
      const metadata = JSON.parse(await readFile(join(delivery.directory, 'metadata.json'), 'utf8'))
      assert.equal(await readFile(join(delivery.directory, 'files', metadata.files[0].stored), 'utf8'), 'fixture')
    }
    assert.deepEqual((await verifyStored(delivery.files)).mismatches, [])
  }
  const directory = join(work, 'records')
  const records = await collectRecords(handle, directory, ['.pi-sessions'])
  assert.deepEqual(records.map((file) => file.path), [join(directory, session)])
  assert.equal(await readFile(records[0].path, 'utf8'), '{}\n')
})

test('业务校验失败时不注册交付或留下暂存目录', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'plaza-gate-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const store = join(root, 'private')
  await mkdir(store)
  await writeFile(join(root, 'report.zip'), 'fixture')
  const handle = {
    exportWork: () => execFileSync('tar', ['--format=ustar', '-C', root, '-cf', '-', 'report.zip']),
  }
  await assert.rejects(collectDelivery(handle, store, { files: [{ name: '图片包', path: 'report.zip' }] },
    async (staging) => {
      assert.equal(await readFile(join(staging, 'report.zip'), 'utf8'), 'fixture')
      throw new Error('图片包与清单不符')
    }), /图片包与清单不符/)
  assert.deepEqual(await readdir(store), [])
})
