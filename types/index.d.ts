/** Extend this interface with keys and their registered value types. */
export interface PreloadRegistry {}

type PreloadKey = keyof PreloadRegistry & (string | symbol)

/** Register a value. Returns false if the key is already registered. */
export function register<K extends PreloadKey>(key: K, value: PreloadRegistry[K]): boolean

/** Remove a registration. Returns true if the key was registered. */
export function remove(key: PreloadKey): boolean

/** Return the registered value. */
export function use<K extends PreloadKey>(key: K, options?: { optional?: false }): PreloadRegistry[K]
export function use<K extends PreloadKey>(key: K, options: { optional?: boolean }): PreloadRegistry[K] | undefined
