import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { register, run, remove } from '../index.js'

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

test('registers a registered function and runs it on each resolution', () => {
  const key = Symbol('counter')
  let calls = 0

  assert.equal(register(key, () => ++calls), true)
  assert.equal(calls, 0)
  assert.equal(run(key), 1)
  assert.equal(run(key), 2)
})

test('returns promises and preserves function failures', async() => {
  const asyncKey = Symbol('async')
  const errorKey = Symbol('error')
  const failure = new Error('function failed')

  register(asyncKey, async() => 42)
  register(errorKey, () => { throw failure })

  assert.equal(await run(asyncKey), 42)
  assert.throws(() => run(errorKey), (error) => error === failure)
})

test('propagates rejected async functions', async() => {
  const key = Symbol('rejected')
  const failure = new Error('async function failed')

  register(key, async() => { throw failure })

  await assert.rejects(run(key), (error) => error === failure)
})

test('distinguishes an undefined result from an unregistered key', () => {
  const key = Symbol('undefined')

  register(key, () => undefined)

  assert.equal(run(key), undefined)
  assert.equal(remove(key), true)
  assert.throws(() => run(key), /No function registered/)
})

test('treats symbols with the same description as distinct keys', () => {
  const firstKey = Symbol('database')
  const secondKey = Symbol('database')

  register(firstKey, () => 'first')
  register(secondKey, () => 'second')

  assert.equal(run(firstKey), 'first')
  assert.equal(run(secondKey), 'second')
  assert.equal(remove(firstKey), true)
  assert.equal(run(secondKey), 'second')
})

test('allows string keys to be removed and registered again', () => {
  const key = '__proto__'

  register(key, () => 'first')

  assert.equal(remove(key), true)
  assert.equal(remove(key), false)
  assert.equal(register(key, () => 'replacement'), true)
  assert.equal(run(key), 'replacement')
  assert.equal(remove(key), true)
})

test('reports duplicates and keeps the first function', () => {
  const key = Symbol('duplicate')

  assert.equal(register(key, () => 'first'), true)
  assert.equal(register(key, () => 'second'), false)
  assert.equal(run(key), 'first')
})

test('validates keys and requires a registered function', () => {
  assert.throws(() => register(1, () => 1), TypeError)
  assert.throws(() => register('value', 1), TypeError)
  assert.throws(() => run(1), TypeError)
  assert.throws(() => remove(1), TypeError)
  assert.throws(() => run('missing'), /No function registered.*missing/)
})

test('removes a registration and allows a replacement', () => {
  const key = Symbol('replaceable')
  const otherKey = Symbol('other')

  register(key, () => 'first')
  register(otherKey, () => 'other')

  assert.equal(remove(key), true)
  assert.equal(remove(key), false)
  assert.throws(() => run(key), /No function registered/)
  assert.equal(run(otherKey), 'other')
  assert.equal(register(key, () => 'replacement'), true)
  assert.equal(run(key), 'replacement')
})

test('a selected preload supplies the application dependency', () => {
  const development = runApp('development.js')
  const production = runApp('production.js')

  assert.equal(development.status, 0, development.stderr)
  assert.equal(development.stdout.trim(), 'development')
  assert.equal(production.status, 0, production.stderr)
  assert.equal(production.stdout.trim(), 'production')
})

test('a duplicate preload leaves startup running with the first registration', () => {
  const result = runApp('development.js', 'production.js')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'development')
})

test('waits for top-level await in the preload before starting the application', () => {
  const result = runApp('awaited.js')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'ready')
})

test('an async function is resolved by the application', () => {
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
  assert.match(result.stderr, /No function registered.*database/)
})
