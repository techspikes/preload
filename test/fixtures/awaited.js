import { register } from '@techspikes/preload'

await new Promise((resolve) => setTimeout(resolve, 10))
register('database', () => 'ready')
