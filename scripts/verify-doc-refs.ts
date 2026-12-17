/**
 * 逐行检查源码中以仓库根为基准的 Markdown 路径，如 `docs/AGENTS.md`。
 * 只识别完整写出的路径，不解析语言语法或拼接表达式。
 * 项目目录或技术栈变化时，一并核对 PATTERNS 和 SOURCE_EXTENSIONS。
 */

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { readRepositoryFile, REPO_ROOT } from './doc-tooling.ts'
import { uniqueRepoFiles } from './repo-files.ts'

/** 可能引用文档的源码根目录。 */
const PATTERNS = [
  'frontend/**/*', 'backend/**/*', 'tests/**/*',
  'src/**/*', 'app/**/*', 'scripts/**/*', '*.ts',
  '数据库/**/*',
]

/** 视为源代码的文件扩展名。 */
const SOURCE_EXTENSIONS = new Set([
  '.vue', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.cs', '.go', '.rs', '.java', '.kt', '.swift',
  '.gd', '.lua', '.rb', '.php', '.c', '.h', '.cc', '.cpp', '.hpp',
  '.sh', '.ps1',
])

/** 限定路径边界，避免把网址中的路径或 .mdx 文件误判为本地文档。 */
const DOC_REF = /(?<![\w./\\-])(?:docs|\.agents\/notes)\/[\p{L}\p{M}\p{N}._/-]+?\.md(?![\w/-]|\.\w)/gu

const failures: string[] = []
let scanned = 0
let references = 0

const isExcluded = (path: string): boolean => {
  const normalized = path.replaceAll('\\', '/')
  return normalized.split('/').some(part => ['node_modules', 'dist', 'coverage'].includes(part))
    || /^backend\/(?:.*\/)?(?:bin|obj|TestResults)(?:\/|$)/u.test(normalized)
    || /^frontend\/src\/generated(?:\/|$)/u.test(normalized)
    || /^scripts\/tests(?:\/|$)/u.test(normalized)
}

for (const { abs } of uniqueRepoFiles(REPO_ROOT, PATTERNS, isExcluded, isExcluded)) {
  const extension = abs.slice(abs.lastIndexOf('.')).toLowerCase()
  if (!SOURCE_EXTENSIONS.has(extension)) continue
  scanned += 1
  const file = abs.replaceAll('\\', '/').replace(`${REPO_ROOT.replaceAll('\\', '/')}/`, '')
  const source = readRepositoryFile(file)
  const lines = source.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? '').replace(/^\s*\/{2,}/u, '')
    for (const match of line.matchAll(DOC_REF)) {
      references += 1
      const reference = match[0]
      if (!existsSync(resolve(REPO_ROOT, reference))) {
        failures.push(`${file}:${String(index + 1)}: documentation reference does not exist: ${reference}`)
      }
    }
  }
}

if (failures.length > 0) {
  console.error('verify-doc-refs: broken documentation references found:')
  for (const failure of failures) console.error(`  ${failure}`)
  process.exit(1)
}
console.log(`verify-doc-refs: ${String(scanned)} source file(s) checked, ${String(references)} documentation reference(s) resolved.`)
