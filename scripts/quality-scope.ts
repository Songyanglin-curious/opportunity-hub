/**
 * 合并设计阶段主动识别的主题和 Git 范围，列出值得核实的行为及证据入口。
 * 不运行清单中的命令，不把命中或未命中解释为验收结果。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { changeScope } from './change-scope.ts'
import { globToRegExp } from './path-glob.ts'

const root = resolve(import.meta.dirname, '..')
const manifest = 'scripts/quality-rules.json'

type Rule = {
  id: string
  title: string
  when: string[]
  verify: string[]
  scripts: string[]
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function texts(value: unknown, field: string, required = true): string[] {
  if (
    !Array.isArray(value) ||
    (required && value.length === 0) ||
    value.some((s) => typeof s !== 'string' || !s.trim()) ||
    new Set(value).size !== value.length
  ) {
    throw new Error(field + ' 需要不重复的非空字符串数组')
  }
  return value
}

function pathInRepo(path: string): string {
  const normal = path.replaceAll('\\', '/').replace(/^(?:\.\/)+/u, '')
  if (
    !normal.trim() ||
    /^[a-z]:/i.test(normal) ||
    normal.split('/').some((p) => !p || p === '..' || p === '.')
  ) {
    throw new Error('需要仓库相对路径 ' + JSON.stringify(path))
  }
  return normal
}

/** 清单中的 scripts 只能引用本项目已有命令名。空数组表示需要人工或专项证据。 */
export function parseRules(data: unknown, scripts: Record<string, unknown>): Rule[] {
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.rules)) {
    throw new Error('需要 version 1 和 rules 数组')
  }
  const used = new Set<string>()
  return data.rules.map((r: unknown, i: number) => {
    const at = 'rules[' + i + ']'
    if (!isObject(r) || typeof r.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(r.id) || used.has(r.id)) {
      throw new Error(at + '.id 无效或重复')
    }
    used.add(r.id)
    if (typeof r.title !== 'string' || !r.title.trim()) throw new Error(at + '.title 不能为空')
    const when = texts(r.when, at + '.when')
    for (const pattern of when) {
      if (pathInRepo(pattern) !== pattern) throw new Error(at + '.when 需要仓库相对路径，使用 / 且不加 ./')
      globToRegExp(pattern)
    }
    const verify = texts(r.verify, at + '.verify')
    const commands = texts(r.scripts, at + '.scripts', false)
    for (const name of commands) {
      if (!Object.hasOwn(scripts, name) || typeof scripts[name] !== 'string' || !scripts[name].trim()) {
        throw new Error(at + ' 未找到项目命令 ' + name)
      }
    }
    return { id: r.id, title: r.title, when, verify, scripts: commands }
  })
}

/** 同一路径可提示多个专业问题。只有主动指定的主题不需要命中文件。 */
export function selectChecks(rules: Rule[], paths: string[], areas: string[] = []) {
  const requested = new Set(areas)
  const files = [...new Set(paths.map(pathInRepo))].sort()
  const rest = new Set(files)
  const matches = []
  for (const { when, ...rule } of rules) {
    const explicit = requested.delete(rule.id)
    const patterns = when.map(globToRegExp)
    const hits = files.filter((path) => patterns.some((pattern) => pattern.test(path)))
    if (!hits.length && !explicit) continue
    for (const hit of hits) rest.delete(hit)
    matches.push({ ...rule, explicit, paths: hits })
  }
  if (requested.size) throw new Error('未知主题 ' + [...requested].join(', ') + '，用 --list 查看')
  const scripts = [...new Set(matches.flatMap((m) => m.scripts))]
  return { matches, scripts, unmatched: [...rest] }
}

function main(): void {
  const { values: v } = parseArgs({
    options: {
      base: { type: 'string' },
      head: { type: 'string' },
      path: { type: 'string', multiple: true },
      area: { type: 'string', multiple: true },
      list: { type: 'boolean' },
      json: { type: 'boolean' },
    },
  })
  if (v.head !== undefined && v.base === undefined) throw new Error('--head 需要 --base')
  if (v.list && (v.base !== undefined || v.path || v.area)) throw new Error('--list 不能与范围选项混用')
  if (!v.list && !v.path && !v.area && v.base === undefined)
    throw new Error('请选择 --base、--area、--path 或 --list')

  let input
  try {
    input = JSON.parse(readFileSync(resolve(root, manifest), 'utf8'))
  } catch (error) {
    throw new Error(manifest + ' 无法读取，' + (error instanceof Error ? error.message : String(error)))
  }
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  let rules: Rule[]
  try {
    rules = parseRules(input, pkg.scripts ?? {})
  } catch (error) {
    throw new Error(manifest + ' 校验失败，' + (error instanceof Error ? error.message : String(error)))
  }
  if (v.list) {
    console.log(
      v.json
        ? JSON.stringify(input, null, 2)
        : rules.map((r) => r.id + '  ' + r.title).join('\n') || '未配置专业检查，请按目标自行判断。',
    )
    return
  }

  const scope = v.base === undefined ? null : changeScope(v.base, v.head ?? 'HEAD', true)
  const paths = [...(v.path ?? []), ...(scope ? Object.values(scope.paths).flat() : [])]
  const checks = selectChecks(rules, paths, v.area)
  if (v.json) {
    console.log(
      JSON.stringify(
        { formatVersion: 1, advisory: true, resolved: scope?.resolved ?? null, ...checks },
        null,
        2,
      ),
    )
    return
  }

  console.log('建议核对 ' + checks.matches.length + ' 项，未运行任何检查。')
  for (const m of checks.matches) {
    console.log(
      '[' + m.id + '] ' + m.title + (m.explicit ? '（指定）' : '') + ' · ' + m.paths.length + ' 个路径',
    )
    for (const condition of m.verify) console.log('  - ' + condition)
  }
  if (checks.scripts.length) console.log('候选命令名（按实际影响选用） ' + checks.scripts.join('、'))
  if (checks.unmatched.length) {
    console.log('未映射 ' + checks.unmatched.length + ' 个路径，需按实际职责判断（--json 查看全部）')
    for (const path of checks.unmatched.slice(0, 6)) console.log('  ' + path)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error('quality-scope: ' + (error instanceof Error ? error.message : String(error)))
    process.exitCode = 1
  }
}
