import type { Options, Result } from '../../lib/merger'
import type { Patch, T } from '../../types'

export interface PreviewProps {
  result: Result
  t: T
  en: boolean
  empty: boolean
  tab: number
  setTab: (i: number) => void
  options: Options
  patch: Patch
  tryDemo?: () => void
}

export const columnStatuses = {
  exact: ['一致', 'Exact'],
  normalized: ['已规范', 'Normalized'],
  alias: ['已映射', 'Alias'],
  extra: ['额外列', 'Extra'],
  excluded: ['已排除', 'Excluded'],
  duplicateHeader: ['重名冲突', 'Conflict'],
} as const
