# @techspikes/preload

[![AI Generated | Codex](https://img.shields.io/badge/AI%20Generated-Codex-blue?style=flat)](https://shields.io/)
[![Node.js CI](https://github.com/techspikes/preload/actions/workflows/ci.yml/badge.svg)](https://github.com/techspikes/preload/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/techspikes/preload/branch/main/graph/badge.svg)](https://app.codecov.io/gh/techspikes/preload)
[![neostandard javascript style](https://img.shields.io/badge/code_style-neostandard-brightgreen?style=flat)](https://github.com/neostandard/neostandard)
[![npm version](https://img.shields.io/npm/v/%40techspikes/preload?style=flat)](https://www.npmjs.com/package/@techspikes/preload)

Preload is a Node.js library for choosing environment-specific behavior at startup without environment checks in application code. Use `--import` to preload a module that registers the appropriate functions; the application runs them with `run` when needed.

This builds on [The Twelve-Factor App's III. Config](https://12factor.net/config): environment variables can hold deploy-specific configuration, while preloaded modules move environment-specific code selection out of the shared application code. The goal is to balance [X. Dev/prod parity](https://12factor.net/dev-prod-parity) with practical local testing: the same application entry point can run against production-like services or local substitutes without environment checks. Local substitutes may behave differently from production services, so use production-like services when validating parity.

```sh
npm install @techspikes/preload
```

## Usage

`register(key, fn)` registers a function under a string or symbol key. It returns `true` on registration and `false` if that key already has a function. The first registration stays in place. A non-function value or invalid key throws a `TypeError`.

`run(key)` runs the registered function immediately on every call and returns its result. An async function returns its promise. Errors propagate to the caller. Running a key without a registered function throws an error. Registered functions run only when called, so preloading can register an unused service without starting it.

`remove(key)` removes the registration for a string or symbol key. It returns `true` if a registration was removed and `false` if the key was unregistered. An invalid key throws a `TypeError`. A later `register` can register that key again.

Tests can remove a registration and provide a replacement before exercising application code, then remove the replacement afterward.

Registrations are shared within the loaded package instance, so tests that modify the same key must coordinate their execution. Removing a registration does not dispose of values already returned by `run`.

Registered functions are stored in the loaded package instance in the current Node.js thread. Use a single installed copy for cooperating modules. Workers have separate state and preload modules independently. See the [Node.js CLI documentation](https://nodejs.org/api/cli.html#--importmodule) for preload ordering.

In TypeScript, specify the expected result type when running a registered function, for example `run<Database>(key)` or `run<Promise<Database>>(key)` for an async function. The type is `unknown` if omitted. The type parameter describes the caller's expectation and is not checked against the registered function.

## Choosing keys

Use preload modules you control. If a key is unpredictable and known only to your application and its preload modules, code that cannot obtain it cannot deliberately register a function under that key. The string keys in the examples are descriptive placeholders and are easy to guess.

Keep in mind that `register` accepts calls from any code that can access the package. A key embedded in accessible source code or exported from a shared module may be obtained by other code in the process. This library does not isolate code in the same process or prevent it from observing keys at runtime.

## Kysely example

This example uses Kysely 0.29 or later. Select a local PGlite database or PostgreSQL by changing the preload, while keeping the application entry point the same.

```js
// database-pglite.js
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'
import { register } from '@techspikes/preload'

register('database', () => new Kysely({
  dialect: new PGliteDialect({ pglite: new PGlite() })
}))
```

```js
// database-postgres.js
import pg from 'pg'
import { Kysely, PostgresDialect } from 'kysely'
import { register } from '@techspikes/preload'

register('database', () => new Kysely({
  dialect: new PostgresDialect({ pool: new pg.Pool() })
}))
```

```js
// app.js
import { run } from '@techspikes/preload'

const database = run('database')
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

The caller owns each returned resource and its cleanup. Resolve once and share the resulting instance when a single database connection pool is desired.

## Local emulator example

An application can resolve a service during setup. A local preload can provide a function that starts an emulator on demand.

```js
// local-emulator.js
import { createServer } from 'node:http'
import { register } from '@techspikes/preload'

register('emulator', () => new Promise((resolve, reject) => {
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
import { run } from '@techspikes/preload'

const emulator = await run('emulator')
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
