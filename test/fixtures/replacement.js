import { register, remove } from '@techspikes/preload'

remove('database')
register('database', () => 'replacement')
