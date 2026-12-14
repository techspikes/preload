import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { register, use, remove } from '../index.js'

const fixtures = new URL('./fixtures/', import.meta.url)

function runApp(...preloads) {
  const args = preloads.flatMap((preload) => ['--import', fileURLToPath(new URL(preload, fixtures))])
  args.push(fileURLToPath(new URL('app.js', fixtures)))

  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  delete env.NODE_OPTIONS

  const directory = mkdtempSync(join(tmpdir(), 'preload-test-'))
  const stdoutPath = join(directory, 'stdout')
  const stderrPath = join(directory, 'stderr')
  let stdoutFd = null
  let stderrFd = null

  try {
    stdoutFd = openSync(stdoutPath, 'w')
    stderrFd = openSync(stderrPath, 'w')

    const result = spawnSync(process.execPath, args, {
      env,
      stdio: ['ignore', stdoutFd, stderrFd]
    })
    assert.ifError(result.error)

    return {
      status: result.status,
      stdout: readFileSync(stdoutPath, 'utf8'),
      stderr: readFileSync(stderrPath, 'utf8')
    }
  } finally {
    if (stdoutFd !== null) {
      closeSync(stdoutFd)
    }

    if (stderrFd !== null) {
      closeSync(stderrFd)
    }

    rmSync(directory, { recursive: true, force: true })
  }
}

test('returns the registered object without copying it', () => {
  const key = Symbol('object')
  const value = { count: 0 }

  assert.equal(register(key, value), undefined)
  assert.equal(use(key), value)
  use(key).count++
  assert.equal(use(key).count, 1)
})

test('returns a registered function without invoking it', () => {
  const key = Symbol('factory')
  let calls = 0
  const factory = () => ++calls

  register(key, factory)

  assert.equal(use(key), factory)
  assert.equal(calls, 0)
  assert.equal(use(key)(), 1)
  assert.equal(use(key)(), 2)
})

test('returns the registered promise and preserves rejection', async() => {
  const asyncKey = Symbol('async')
  const errorKey = Symbol('rejected')
  const failure = new Error('async operation failed')
  const promise = Promise.resolve(42)
  const rejection = Promise.reject(failure)

  register(asyncKey, promise)
  register(errorKey, rejection)

  assert.equal(use(asyncKey), promise)
  assert.equal(await use(asyncKey), 42)
  assert.equal(use(errorKey, { optional: true }), rejection)
  await assert.rejects(use(errorKey), (error) => error === failure)
})

test('distinguishes a registered undefined value from an unregistered key', () => {
  const key = Symbol('undefined')

  assert.equal(register(key, undefined), undefined)
  assert.equal(use(key), undefined)
  assert.throws(() => register(key, 'replacement'), /already registered.*Symbol\(undefined\)/)
  assert.equal(use(key), undefined)
  assert.equal(remove(key), true)
  assert.throws(() => use(key), /No value registered/)
})

test('accepts primitive and null values', () => {
  const key = Symbol('null')

  assert.equal(register(key, null), undefined)
  assert.equal(use(key), null)
  assert.equal(remove(key), true)
  assert.equal(register(key, 0), undefined)
  assert.equal(use(key), 0)
})

test('treats symbols with the same description as distinct keys', () => {
  const firstKey = Symbol('database')
  const secondKey = Symbol('database')

  register(firstKey, 'first')
  register(secondKey, 'second')

  assert.equal(use(firstKey), 'first')
  assert.equal(use(secondKey), 'second')
  assert.equal(remove(firstKey), true)
  assert.equal(use(secondKey), 'second')
})

test('allows string keys to be removed and registered again', () => {
  const key = '__proto__'

  register(key, 'first')

  assert.equal(remove(key), true)
  assert.equal(remove(key), false)
  assert.equal(register(key, 'replacement'), undefined)
  assert.equal(use(key), 'replacement')
  assert.equal(remove(key), true)
})

test('throws on duplicate symbol keys and keeps the first value', () => {
  const key = Symbol('duplicate')

  assert.equal(register(key, 'first'), undefined)
  assert.throws(() => register(key, 'second'), /already registered.*Symbol\(duplicate\)/)
  assert.equal(use(key), 'first')
})

test('throws on duplicate string keys and keeps the first value', () => {
  const key = 'duplicate'

  assert.equal(register(key, 'first'), undefined)
  assert.throws(() => register(key, 'second'), /already registered.*duplicate/)
  assert.equal(use(key), 'first')
  assert.equal(remove(key), true)
})

test('validates keys and requires a registered value', () => {
  assert.throws(() => register(1, 'value'), TypeError)
  assert.throws(() => use(1), TypeError)
  assert.throws(() => remove(1), TypeError)
  assert.throws(() => use('missing'), /No value registered.*missing/)
})

test('optionally allows an unregistered key', () => {
  const key = Symbol('optional')

  assert.equal(use(key, { optional: true }), undefined)
  assert.throws(() => use(key), /No value registered/)
  assert.throws(() => use(key, { optional: false }), /No value registered/)
  assert.throws(() => use(1, { optional: true }), TypeError)

  register(key, 42)

  assert.equal(use(key, { optional: true }), 42)
})

test('removes a registration and allows a replacement', () => {
  const key = Symbol('replaceable')
  const otherKey = Symbol('other')

  register(key, 'first')
  register(otherKey, 'other')

  assert.equal(remove(key), true)
  assert.equal(remove(key), false)
  assert.throws(() => use(key), /No value registered/)
  assert.equal(use(otherKey), 'other')
  assert.equal(register(key, 'replacement'), undefined)
  assert.equal(use(key), 'replacement')
})

test('a selected preload supplies the application dependency', () => {
  const development = runApp('development.js')
  const production = runApp('production.js')

  assert.equal(development.status, 0, development.stderr)
  assert.equal(development.stdout.trim(), 'development')
  assert.equal(production.status, 0, production.stderr)
  assert.equal(production.stdout.trim(), 'production')
})

test('a duplicate preload fails before the application starts', () => {
  const result = runApp('development.js', 'production.js')

  assert.notEqual(result.status, 0)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, /already registered.*database/)
})

test('waits for top-level await in the preload before starting the application', () => {
  const result = runApp('awaited.js')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'ready')
})

test('a promise is resolved by the application', () => {
  const result = runApp('async.js')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'async')
})

test('a preload can replace a registration from an earlier preload', () => {
  const result = runApp('development.js', 'replacement.js')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'replacement')
})

test('a missing dependency fails when the application resolves it', () => {
  const result = runApp()

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /No value registered.*database/)
})
