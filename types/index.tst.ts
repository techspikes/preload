import { expect, test } from 'tstyche'
import { register, run, remove } from '@techspikes/preload'

test('register requires a key and a function', () => {
  expect(register('database', () => ({ query: () => 1 }))).type.toBe<boolean>()
  expect(register(Symbol('database'), async() => 1)).type.toBe<boolean>()
  expect(register).type.not.toBeCallableWith('database', 123)
  expect(register).type.not.toBeCallableWith(123, () => 1)
})

test('run returns the requested type', () => {
  expect(run('database')).type.toBe<unknown>()
  expect(run<{ query: () => number }>('database')).type.toBe<{ query: () => number }>()
  expect(run<Promise<number>>('async')).type.toBe<Promise<number>>()
  expect(run<undefined>('undefined')).type.toBe<undefined>()
  expect(run).type.not.toBeCallableWith(123)
})

test('remove accepts a key and reports whether it was registered', () => {
  expect(remove('database')).type.toBe<boolean>()
  expect(remove(Symbol('database'))).type.toBe<boolean>()
  expect(remove).type.not.toBeCallableWith(123)
})
