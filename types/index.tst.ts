import { expect, test } from 'tstyche'
import { register, use, remove } from '@techspikes/preload'

const serviceKey = Symbol('service')

declare module '@techspikes/preload' {
  interface PreloadRegistry {
    database: { query: () => number }
    async: Promise<number>
    value: number
    undefined: undefined
    factory: () => Promise<number>
    [serviceKey]: string
  }
}

test('register checks keys and value types', () => {
  expect(register('database', { query: () => 1 })).type.toBe<boolean>()
  expect(register('async', Promise.resolve(1))).type.toBe<boolean>()
  expect(register('factory', async() => 1)).type.toBe<boolean>()
  expect(register('undefined', undefined)).type.toBe<boolean>()
  expect(register(serviceKey, 'ready')).type.toBe<boolean>()
  expect(register).type.not.toBeCallableWith('database', () => 123)
  expect(register).type.not.toBeCallableWith('database', 123)
  expect(register).type.not.toBeCallableWith('async', 1)
  expect(register).type.not.toBeCallableWith('factory', Promise.resolve(1))
  expect(register).type.not.toBeCallableWith('missing', 1)
  expect(register).type.not.toBeCallableWith(Symbol('service'), 'ready')
  expect(register).type.not.toBeCallableWith(123, 1)
})

test('use infers the return type from the key', () => {
  expect(use('database')).type.toBe<{ query: () => number }>()
  expect(use('async')).type.toBe<Promise<number>>()
  expect(use('factory')).type.toBe<() => Promise<number>>()
  expect(use('undefined')).type.toBe<undefined>()
  expect(use(serviceKey)).type.toBe<string>()
  expect(use).type.not.toBeCallableWith('missing')
  expect(use).type.not.toBeCallableWith(123)

  // @ts-expect-error Type 'number' does not satisfy the constraint
  use<number>('value')
})

test('use reflects whether a registration is optional', () => {
  const optional: boolean = Math.random() > 0.5

  expect(use('value', { optional: true })).type.toBe<number | undefined>()
  expect(use('value', { optional })).type.toBe<number | undefined>()
  expect(use('value', { optional: false })).type.toBe<number>()
  expect(use('value', {})).type.toBe<number>()
  expect(use('async', { optional: true })).type.toBe<Promise<number> | undefined>()
  expect(use(serviceKey, { optional: true })).type.toBe<string | undefined>()
  expect(use).type.not.toBeCallableWith('value', { optional: 'yes' })
})

test('remove accepts declared keys and reports whether they were registered', () => {
  expect(remove('database')).type.toBe<boolean>()
  expect(remove(serviceKey)).type.toBe<boolean>()
  expect(remove).type.not.toBeCallableWith('missing')
  expect(remove).type.not.toBeCallableWith(Symbol('service'))
  expect(remove).type.not.toBeCallableWith(123)
})
