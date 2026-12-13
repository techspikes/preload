/** Register a function. Returns false if the key is already registered. */
export function register<T>(key: string | symbol, fn: () => T): boolean

/** Remove a registration. Returns true if the key was registered. */
export function remove(key: string | symbol): boolean

/** Run the registered function and return its result. */
export function run<T = unknown>(key: string | symbol): T
