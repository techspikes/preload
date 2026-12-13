# @techspikes/preload

[![AI Generated | Codex](https://img.shields.io/badge/AI%20Generated-Codex-blue?style=flat)](https://shields.io/)
[![Node.js CI](https://github.com/techspikes/preload/actions/workflows/ci.yml/badge.svg)](https://github.com/techspikes/preload/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/techspikes/preload/branch/main/graph/badge.svg)](https://app.codecov.io/gh/techspikes/preload)
[![neostandard javascript style](https://img.shields.io/badge/code_style-neostandard-brightgreen?style=flat)](https://github.com/neostandard/neostandard)
[![npm version](https://img.shields.io/npm/v/%40techspikes/preload?style=flat)](https://www.npmjs.com/package/@techspikes/preload)

Preload is a Node.js library for choosing environment-specific behavior at startup without environment checks in application code. Use `--import` to preload a module that registers the appropriate values; the application retrieves them with `use` when needed.

This builds on [The Twelve-Factor App's III. Config](https://12factor.net/config): environment variables can hold deploy-specific configuration, while preloaded modules move environment-specific code selection out of the shared application code. The goal is to balance [X. Dev/prod parity](https://12factor.net/dev-prod-parity) with practical local testing: the same application entry point can run against production-like services or local substitutes without environment checks. Local substitutes may behave differently from production services, so use production-like services when validating parity.

## Usage

```sh
npm install @techspikes/preload
```

`register(key, value)` registers any value under a string or symbol key. It returns `true` on registration and `false` if that key already has a value. The first registration stays in place, including when its value is `undefined`. An invalid key throws a `TypeError`.

`use(key)` returns the registered value. Repeated calls return the same value, so objects, functions, and promises are shared by reference. Functions are returned without being called. Using a key without a registered value throws an error.

Use `use(key, { optional: true })` to return `undefined` when no value is registered. The return value alone cannot distinguish an unregistered key from a key registered with `undefined`.

`remove(key)` removes the registration for a string or symbol key. It returns `true` if a registration was removed and `false` if the key was unregistered. An invalid key throws a `TypeError`. A later `register` can register that key again.

Tests can remove a registration and provide a replacement before exercising application code, then remove the replacement afterward.

Registrations are shared within the loaded package instance, so tests that modify the same key must coordinate their execution. Removing a registration does not dispose of values already returned by `use`.

Registered values are stored in the loaded package instance in the current Node.js thread. Use a single installed copy for cooperating modules. Workers have separate state and preload modules independently. See the [Node.js CLI documentation](https://nodejs.org/api/cli.html#--importmodule) for preload ordering.

## Choosing keys

Use preload modules you control. If a key is unpredictable and known only to your application and its preload modules, code that cannot obtain it cannot deliberately register a value under that key. The string keys in the examples are descriptive placeholders and are easy to guess.

Keep in mind that `register` accepts calls from any code that can access the package. A key embedded in accessible source code or exported from a shared module may be obtained by other code in the process. This library does not isolate code in the same process or prevent it from observing keys at runtime.

## Kysely example

This example uses Kysely 0.29 or later. Select a local PGlite database or PostgreSQL by changing the preload, while keeping the application entry point the same.

```js
// database-pglite.js
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'
import { register } from '@techspikes/preload'

register('database', new Kysely({
  dialect: new PGliteDialect({ pglite: new PGlite() })
}))
```

```js
// database-postgres.js
import pg from 'pg'
import { Kysely, PostgresDialect } from 'kysely'
import { register } from '@techspikes/preload'

register('database', new Kysely({
  dialect: new PostgresDialect({ pool: new pg.Pool() })
}))
```

```js
// app.js
import { use } from '@techspikes/preload'

const database = use('database')

try {
  console.log(await database.selectFrom('person').selectAll().execute())
} finally {
  await database.destroy()
}
```

```sh
node --import ./database-pglite.js ./app.js
node --import ./database-postgres.js ./app.js
```

The application owns the registered resource and its cleanup. Calls to `use('database')` return the same database instance.

## Local emulator example

An application can start a service during setup. A local preload can register a function as a value so the application starts an emulator on demand.

```js
// local-emulator.js
import { createServer } from 'node:http'
import { register } from '@techspikes/preload'

register('startEmulator', () => new Promise((resolve, reject) => {
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ message: 'local response' }))
  })

  server.once('error', reject)

  server.listen(0, '127.0.0.1', () => {
    server.removeListener('error', reject)
    resolve(server)
  })
}))
```

```js
// app.js
import { use } from '@techspikes/preload'

const startEmulator = use('startEmulator')
const emulator = await startEmulator()

try {
  const { port } = emulator.address()
  const response = await fetch(`http://127.0.0.1:${port}`)
  console.log(await response.json())
} finally {
  await new Promise((resolve, reject) => {
    emulator.close((error) => error ? reject(error) : resolve())
  })
}
```

```sh
node --import ./local-emulator.js ./app.js
```

Each call to `startEmulator()` starts a new server. To create a resource only once on demand, store and reuse its promise inside the registered function. A rejected promise remains stored unless the function explicitly clears it for a retry.

```js
let databasePromise = undefined

register('getDatabase', () => {
  databasePromise ??= createDatabaseAsync()
  return databasePromise
})
```

A promise can also be registered directly and retrieved with `await use(key)`. In that case the asynchronous operation starts when the preload creates the promise. Alternatively, await the operation in the preload and register the resolved value; top-level await completes before the application starts.

## TypeScript

Extend `PreloadRegistry` with the keys and value types used by your application. Put this declaration in a module included in your TypeScript project and share it with both the application and its preload modules.

```ts
import { register, use } from '@techspikes/preload'

interface Database {
  query: () => number
}

declare module '@techspikes/preload' {
  interface PreloadRegistry {
    database: Database
  }
}

register('database', { query: () => 1 })

const database = use('database') // Database
const optionalDatabase = use('database', { optional: true }) // Database | undefined
```

`register` checks the value's type, and `use` infers it from the key. All keys passed to `register`, `use`, and `remove` must be declared. For promises or functions, declare their types directly, such as `Promise<number>` or `() => Promise<number>`. Declarations from different modules are merged across the TypeScript project; repeated declarations of the same key must have the same type.

To use a symbol key, create and export a shared constant and declare it in the registry:

```ts
import '@techspikes/preload'

export const serviceKey = Symbol('service')

declare module '@techspikes/preload' {
  interface PreloadRegistry {
    [serviceKey]: string
  }
}
```

Both the application and its preload modules must import that same symbol.
