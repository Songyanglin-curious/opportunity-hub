import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { parseRules, selectChecks } from '../quality-scope.ts'

const root = resolve(import.meta.dirname, '../..')
const rule = { id: 'content', title: '内容', when: ['src/**/*.ts'], verify: ['真实读写'], scripts: ['build'] }
const rules = { version: 1, rules: [rule, { ...rule, id: 'move', when: ['src/旧/**/*.ts'] }] }
const commands = { build: 'exit 77' }

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, ['scripts/quality-scope.ts', ...args], { cwd, encoding: 'utf8' })
}

test('本仓库清单可以加载，脚本入口确实存在', () => {
  const result = run(root, '--list', '--json')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).version, 1)
})

test('未动手时也可以按目标检查。文件重叠、路径去重、显式指定和未匹配范围分别保留', () => {
  const parsed = parseRules(rules, commands)
  const before = selectChecks(parsed, [], ['move'])
  assert.deepEqual(
    before.matches.map((m) => [m.id, m.explicit, m.paths]),
    [['move', true, []]],
  )
  const report = selectChecks(parsed, ['src/旧/a.ts', './src/旧/a.ts', '.\\src\\b.ts', 'README.md'], ['move'])
  assert.deepEqual(
    report.matches.map((m) => [m.id, m.explicit, m.paths.length]),
    [
      ['content', false, 2],
      ['move', true, 1],
    ],
  )
  assert.deepEqual(report.scripts, ['build'])
  assert.deepEqual(report.unmatched, ['README.md'])
  assert.deepEqual(selectChecks([], ['app.ts']).unmatched, ['app.ts'])
})

test('损坏的清单、拼错的命令和越界输入均不返回空的成功报告', () => {
  for (const data of [
    null,
    { version: 2, rules: [] },
    { version: 1, rules: [rule, rule] },
    ...[
      { id: '' },
      { title: ' ' },
      { when: [] },
      { verify: [] },
      { when: ['../outside'] },
      { when: ['./src/*.ts'] },
      { when: ['src/[ab]'] },
      { scripts: ['unknown'] },
      { scripts: ['toString'] },
    ].map((change) => ({ version: 1, rules: [{ ...rule, ...change }] })),
  ])
    assert.throws(() => parseRules(data, commands))
  assert.throws(() => selectChecks([], [], ['other']), /未知主题/)
  for (const file of [
    '',
    '/tmp',
    './C:/src',
    './../outside',
    '../a',
    'a/../b',
    'D:\\src',
    '\\\\server\\share',
  ]) {
    assert.throws(() => selectChecks([], [file]), /相对路径/)
  }
})

test('命令行拒绝空范围、混合模式和未知参数', () => {
  for (const args of [[], ['--head', 'HEAD'], ['--list', '--area', 'x'], ['--something']]) {
    const result = run(root, ...args)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /quality-scope:/)
  }
})

test('以 Git 变更补全目标，覆盖重命名前后的路径及未跟踪文件，历史比较不混入本地改动', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-scope-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'scripts'))
  for (const file of ['quality-scope.ts', 'change-scope.ts', 'path-glob.ts', 'repo-files.ts']) {
    const source = join(root, 'scripts', file)
    if (existsSync(source)) copyFileSync(source, join(dir, 'scripts', file))
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module', scripts: commands }))
  writeFileSync(join(dir, 'scripts/quality-rules.json'), JSON.stringify(rules))
  const git = (...args: string[]) => {
    const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    return result.stdout.trim()
  }
  const read = (...args: string[]) => {
    const result = run(dir, ...args, '--json')
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  assert.deepEqual(read('--area', 'move').scripts, ['build'])
  git('init')
  git('config', 'user.name', 'Quality Fixture')
  git('config', 'user.email', 'test@example.invalid')
  git('config', 'commit.gpgsign', 'false')
  mkdirSync(join(dir, 'src/旧'), { recursive: true })
  writeFileSync(join(dir, 'src/旧/a.ts'), '1\n')
  git('add', '.')
  git('commit', '-m', '初始')
  const base = git('rev-parse', 'HEAD')
  git('mv', 'src/旧/a.ts', 'src/b.ts')
  git('commit', '-m', '迁移')
  const moved = git('rev-parse', 'HEAD')
  writeFileSync(join(dir, 'src/c.ts'), 'c\n')
  git('add', 'src/c.ts')
  git('commit', '-m', '增加')
  writeFileSync(join(dir, 'src/c.ts'), 'changed\n')
  writeFileSync(join(dir, 'src/d.ts'), 'new\n')
  git('add', 'src/d.ts')
  writeFileSync(join(dir, 'other.ts'), 'untracked\n')
  const result = read('--base', base, '--area', 'move')
  assert.deepEqual(result.matches[0].paths, ['src/b.ts', 'src/c.ts', 'src/d.ts', 'src/旧/a.ts'])
  assert.deepEqual(result.matches[1].paths, ['src/旧/a.ts'])
  assert.deepEqual(result.unmatched, ['other.ts'])
  assert.equal(result.advisory, true)
  assert.deepEqual(read('--base', base, '--head', moved).matches[0].paths, ['src/b.ts', 'src/旧/a.ts'])
  assert.deepEqual(read('--path', 'src/b.ts').scripts, ['build'])
  assert.deepEqual(read('--path', '.\\src\\b.ts').matches[0].paths, ['src/b.ts'])
  const bad = run(dir, '--base', 'missing-ref')
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /missing-ref/)
  writeFileSync(join(dir, 'scripts/quality-rules.json'), '{')
  const invalid = run(dir, '--list')
  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr, /quality-rules\.json/)
  assert.equal(invalid.stdout, '')
})

test('真实清单提示职责变化对在途审批的影响，不把相邻文档当作业务变更', () => {
  const get = (...args: string[]) => {
    const result = run(root, '--json', ...args)
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  const role = get('--path', 'backend/Hub.Api/Application/Actions.cs')
  assert.ok(role.scripts.includes('audit:handoff'))
  assert.ok(role.matches.some((m: { id: string }) => m.id === 'flow'))
  for (const path of ['frontend/src/projects/Judge.vue', 'frontend/src/components/EditRoles.vue']) {
    const page = get('--path', path)
    for (const id of ['access', 'interaction', 'flow'])
      assert.ok(
        page.matches.some((m: { id: string }) => m.id === id),
        path + ' 未提示 ' + id,
      )
  }
  const visual = get('--path', 'frontend/src/components/Avatar.vue')
  assert.deepEqual(
    visual.matches.map((m: { id: string }) => m.id),
    ['interaction'],
  )
  assert.ok(!get('--path', 'docs/cookbook/检查退回后的办理资格.md').scripts.includes('audit:handoff'))
  assert.ok(get('--path', 'frontend/scripts/generate.mjs').scripts.includes('contract:check'))
  assert.ok(!get('--path', 'frontend/scripts/audit-handoff.mjs').scripts.includes('contract:check'))
})
