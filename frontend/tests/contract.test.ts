import { readFileSync } from 'node:fs'
import { expect, expectTypeOf, test } from 'vitest'
import type { Command, Snapshot, ErrorResponse, Material } from '../src/domain'
import type { operations } from '../src/generated/api'

const spec = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'))
const schemas = spec.components.schemas
const commands = ['submit', 'append', 'process', 'reply', 'publish', 'apply', 'judge', 'roles'] as const

test('八类请求按 type 唯一区分，所有分支均能解析到实际 schema', () => {
  expectTypeOf<Command['type']>().toEqualTypeOf<(typeof commands)[number]>()
  const { discriminator, oneOf } = schemas.Command
  expect(discriminator.propertyName).toBe('type')
  expect(Object.keys(discriminator.mapping).sort()).toEqual([...commands].sort())
  expect(oneOf).toHaveLength(commands.length)
  for (const type of commands) {
    const ref = discriminator.mapping[type]
    expect(oneOf).toContainEqual({ $ref: ref })
    const branch = schemas[ref.split('/').at(-1)]
    expect(branch.required).toContain('type')
    expect(branch.properties.type.enum).toEqual([type])
  }
  expectTypeOf<Extract<Command, { type: 'submit' }>['material']>().toEqualTypeOf<Material | undefined>()
})

test('时间、空值、数值标志和错误体保持传输类型', () => {
  expectTypeOf<Snapshot['requests'][number]['replied']>().toEqualTypeOf<string | null>()
  expectTypeOf<Snapshot['evidence'][number]['related']>().toEqualTypeOf<number | null>()
  expectTypeOf<Snapshot['me']['primaryOwner']>().toEqualTypeOf<number>()
  expectTypeOf<Snapshot['decisions'][number]['evidenceIds']>().toEqualTypeOf<number[]>()
  expectTypeOf<
    operations['Action']['responses'][409]['content']['application/json']
  >().toEqualTypeOf<ErrorResponse>()
  expectTypeOf<ErrorResponse>().toEqualTypeOf<{ message: string }>()
  expect(schemas.Snapshot.required).toContain('stats')
  expect(schemas.Snapshot.properties.stats.oneOf).toContainEqual({ type: 'null' })
  const action = spec.paths['/api/actions'].post
  expect(action.parameters.map((p: { name: string }) => p.name)).toEqual([
    'X-Hub',
    'X-Actor',
    'Idempotency-Key',
  ])
  for (const status of [400, 401, 403, 409, 413, 500]) {
    expect(action.responses[status].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/ErrorResponse'
    )
  }
  expect(
    spec.paths['/api/materials/{id}'].get.responses[200].content['application/octet-stream'].schema.format
  ).toBe('binary')
})
