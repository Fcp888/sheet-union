import { compilePattern, ValidationError } from './pattern'
import { present, type Value } from './workbook'

export const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
export interface Validation {
  column: string
  required?: boolean
  min?: number
  max?: number
  allowed?: string[]
  pattern?: string
}

export const validationMessages = {
  required: ['必填值为空', 'Required value missing'],
  range: ['超出数值范围', 'Outside numeric range'],
  allowed: ['不在允许值列表中', 'Value not allowed'],
  pattern: ['不符合正则表达式', 'Regex mismatch'],
  patternLimit: ['超过 1024 个字符，未校验正则', 'Regex skipped above 1024 characters'],
}

// Rebuild from known fields only, including when re-saving an imported preset.
export function cleanValidations(input: unknown): Validation[] {
  if (input === undefined) return []
  if (!Array.isArray(input)) throw new Error('Invalid validation rules')
  const seen = new Set<string>()
  const rules: Validation[] = []
  for (const item of input) {
    const { column, required, min, max, allowed, pattern } = item ?? {}
    if (
      typeof column !== 'string' ||
      !column.trim() ||
      column.length > 32767 ||
      seen.has(column) ||
      (required !== undefined && typeof required !== 'boolean') ||
      (allowed !== undefined &&
        (!Array.isArray(allowed) ||
          !allowed.length ||
          !allowed.every((v) => typeof v === 'string' && v.trim() && !/[,\r\n]/.test(v))))
    ) throw new Error('Invalid validation rule')
    seen.add(column)
    if (pattern !== undefined && (typeof pattern !== 'string' || !pattern || /[\r\n]/.test(pattern)))
      throw new ValidationError('正则表达式应为非空单行文本。', 'Invalid regex pattern. Use one line of text.')
    if ((min !== undefined && !Number.isFinite(min)) || (max !== undefined && !Number.isFinite(max)))
      throw new ValidationError('请输入有效数字。', 'Enter finite numbers for the range.')
    if (min > max)
      throw new ValidationError('最小值不能大于最大值。', 'Minimum must be at most the maximum.')
    const rule: Validation = { column }
    if (required) rule.required = true
    if (min !== undefined) rule.min = min
    if (max !== undefined) rule.max = max
    if (allowed) rule.allowed = [...new Set<string>(allowed.map((s: string) => s.trim()))]
    if (pattern) {
      compilePattern(pattern)
      rule.pattern = pattern
    }
    if (Object.keys(rule).length > 1) rules.push(rule)
  }
  return rules
}

type Violation = keyof typeof validationMessages | 'number'

export function validator(rule: Validation) {
  const { min, max, pattern } = rule
  const allowed = rule.allowed && new Set(rule.allowed)
  const check = pattern && compilePattern(pattern)
  return (raw: Value | undefined, flag: (code: Violation) => void) => {
    if (!present(raw)) {
      if (rule.required) flag('required')
      return
    }
    const value = String(raw)
    if (min !== undefined || max !== undefined) {
      const n = Number(value)
      if (!numeric.test(value.trim()) || !Number.isFinite(n)) flag('number')
      else if ((min !== undefined && n < min) || (max !== undefined && n > max)) flag('range')
    }
    if (allowed && !allowed.has(value)) flag('allowed')
    if (check) {
      const failure = check(value)
      if (failure) flag(failure)
    }
  }
}
