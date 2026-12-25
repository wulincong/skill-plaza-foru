import { readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { SkillHooks } from '../src/skill-registry.ts'

/** Inspect the files actually being published, independently of the final chat reply. */
export const hooks: SkillHooks = {
  async verify(staging, records, manifest) {
    const { skill } = JSON.parse(await readFile(join(records, 'task-input.json'), 'utf8'))
    const program = skill === 'training-program-design'
    const required = program
      ? ['program.md', 'program.docx', 'program.json', 'validation.json', 't05-package.json']
      : ['course.md', 'course.json', 'validation.json']
    const files = manifest.files ?? []
    const folder = dirname(files.find((f) => basename(f.path) === 'validation.json')?.path ?? '')
    if (
      !manifest.web?.length ||
      !required.every((name) =>
        files.some((f) => f.path === join(folder, name) && /^[a-f0-9]{64}$/.test(f.sha256 ?? '')),
      )
    ) {
      throw Error('缺少配套网页、业务原件或文件指纹，请完成构建和登记')
    }
    const read = async (name: string) => JSON.parse(await readFile(join(staging, folder, name), 'utf8'))
    const validation = await read('validation.json')
    const data = await read(program ? 'program.json' : 'course.json')
    if (
      !Array.isArray(validation.errors) ||
      validation.errors.length ||
      data.schema !== (program ? 'training-program/1' : 'course-package/1')
    )
      throw Error('交付的教学文件未通过业务校验')
    if (program) {
      const next = await read('t05-package.json')
      if (
        next.schema !== 't05-course-development/1' ||
        !next.tasks?.length ||
        !next.capabilityIndex ||
        validation.status !== data.status
      )
        throw Error('方案版本或课程开发任务包不完整')
    }
  },
}
