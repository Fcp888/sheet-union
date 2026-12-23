import type { Options } from './lib/merger'

export type T = (zh: string, en: string) => string
export type Patch = (opts: Partial<Options>) => void
