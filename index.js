const values = new Map()

function validateKey(key) {
  if (typeof key !== 'string' && typeof key !== 'symbol') {
    throw new TypeError('The key must be a string or symbol')
  }
}

export function register(key, value) {
  validateKey(key)

  if (values.has(key)) {
    return false
  }

  values.set(key, value)

  return true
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
