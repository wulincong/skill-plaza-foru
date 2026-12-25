// Stop the Web writer before staging. Never pass the phone number on the command line.
import { readFileSync } from 'node:fs'
import { stageLegacyTransfer } from '../lib/legacyHistory.ts'
if (process.argv[2] !== '--all-unassigned' || process.stdin.isTTY) throw Error('请确认迁移范围并经管道提供目标手机号。')
console.log(stageLegacyTransfer(readFileSync(0, 'utf8').trim()))
