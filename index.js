const values = new Map()

function validateKey(key) {
  if (typeof key !== 'string' && typeof key !== 'symbol') {
    throw new TypeError('The key must be a string or symbol')
  }
}

export function register(key, value) {
  validateKey(key)

  if (values.has(key)) {
    throw new Error(`A value is already registered for key ${String(key)}`)
  }

  values.set(key, value)
}

export function remove(key) {
  validateKey(key)

  return values.delete(key)
}

export function use(key, options = {}) {
  validateKey(key)

  if (!values.has(key)) {
    if (options.optional === true) {
      return undefined
    }

    throw new Error(`No value registered for key ${String(key)}`)
  }

  const value = values.get(key)

  return value
}
