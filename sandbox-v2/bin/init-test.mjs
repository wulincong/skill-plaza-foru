import { randomBytes } from 'node:crypto'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only the isolated test unit uses this file. Do not rotate credentials on restart.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(homedir(), '.local/state/plaza-sandbox-v2/test-queue')
  await mkdir(root, { recursive: true, mode: 0o700 })
  if ((await stat(root)).mode & 0o077) throw Error('测试目录须为 0700')
  const identity = () => randomBytes(32).toString('hex')
  try {
    await writeFile(join(root, 'identities.json'), JSON.stringify({ review: identity(), second: identity() }), {
      flag: 'wx',
      mode: 0o600,
    })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}
