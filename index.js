const functions = new Map()

function validateKey(key) {
  if (typeof key !== 'string' && typeof key !== 'symbol') {
    throw new TypeError('The key must be a string or symbol')
  }
}

export function register(key, fn) {
  validateKey(key)

  if (typeof fn !== 'function') {
    throw new TypeError('The registered value must be a function')
  }

  if (functions.has(key)) {
    return false
  }

  functions.set(key, fn)

  return true
}

export function remove(key) {
  validateKey(key)

  return functions.delete(key)
}

export function run(key) {
  validateKey(key)

  if (!functions.has(key)) {
    throw new Error(`No function registered for key ${String(key)}`)
  }

  const fn = functions.get(key)

  return fn()
}
