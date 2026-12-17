import { mkdir, readFile, writeFile } from 'node:fs/promises'
import openapiTS, { astToString } from 'openapi-typescript'

const spec = new URL('../openapi.json', import.meta.url)
const dir = new URL('../src/generated/', import.meta.url)
const file = new URL('api.ts', dir)
const source =
  '// Generated from openapi.json by pnpm api:generate. Do not edit.\n' +
  astToString(await openapiTS(spec, { defaultNonNullable: false }))
if (process.argv.includes('--check')) {
  if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== source) {
    console.error('前端类型与 OpenAPI 不一致，请运行 pnpm api:generate 并核对差异。')
    process.exitCode = 1
  }
} else {
  await mkdir(dir, { recursive: true })
  await writeFile(file, source)
}
