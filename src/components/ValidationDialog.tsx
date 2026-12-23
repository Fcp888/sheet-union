import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Dialog } from './Dialog'
import type { T } from '../types'
import { ValidationError } from '../lib/pattern'
import { cleanValidations, numeric, type Validation } from '../lib/validation'

function draft(column: string, rules: Validation[]) {
  const rule = rules.find((v) => v.column === column)
  return {
    column,
    required: rule?.required ?? false,
    min: String(rule?.min ?? ''),
    max: String(rule?.max ?? ''),
    allowed: rule?.allowed?.join(', ') ?? '',
    pattern: rule?.pattern ?? '',
  }
}

function bound(value: string) {
  if (!value.trim()) return undefined
  return numeric.test(value.trim()) ? Number(value) : NaN
}

interface Props {
  columns: string[]
  initial: Validation[]
  apply: (rules: Validation[]) => void
  close: () => void
  t: T
}

export function ValidationDialog({ columns, initial, apply, close, t }: Props) {
  const [rules, setRules] = useState(initial)
  const [fields, edit] = useState(() => draft(initial[0]?.column ?? columns[0], initial))
  const { column, required, min, max, allowed, pattern } = fields
  const available = new Set(columns)
  const choices = [...new Set([...columns, ...rules.map((r) => r.column), column])]
  const next = rules.filter((r) => r.column !== column)
  let error = ''
  try {
    const values = allowed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (allowed.trim() && !values.length)
      throw new ValidationError('请填写至少一个允许值。', 'Enter at least one allowed value.')
    const current = cleanValidations([
      {
        column,
        required,
        min: bound(min),
        max: bound(max),
        allowed: values.length ? values : undefined,
        pattern: pattern || undefined,
      },
    ])
    next.push(...current)
  } catch (e) {
    error = e instanceof ValidationError ? t(e.zh, e.message) : t('规则无效。', 'Invalid rule.')
  }
  const configured = new Set(next.map((r) => r.column))
  return (
    <Dialog
      title={t('列校验规则', 'Column Validation Rules')}
      t={t}
      close={close}
      apply={() => apply(next)}
      disabled={!!error}
    >
      <p>
        {t(
          '逐列设置，最后一起应用。异常行会高亮并记入明细。',
          'Set rules for each column, then apply together. Flagged rows appear in Issues.',
        )}
      </p>
      <div className="validation">
        <label>
          {t('汇总列', 'Output column')}
          <select
            value={column}
            disabled={!!error}
            onChange={(e) => {
              setRules(next)
              edit(draft(e.target.value, next))
            }}
          >
            {choices.map((name) => (
              <option key={name} value={name}>
                {name}
                {configured.has(name) && ' ✓'}
                {!available.has(name) && t('（未匹配）', ' (unmatched)')}
              </option>
            ))}
          </select>
        </label>
        <label className="required">
          {t('必填', 'Required')}
          <input
            type="checkbox"
            className="switch"
            checked={required}
            onChange={(e) => edit({ ...fields, required: e.target.checked })}
          />
        </label>
        <div className="bounds">
          {(['min', 'max'] as const).map((key) => (
            <label key={key}>
              {key === 'min' ? t('最小值', 'Minimum') : t('最大值', 'Maximum')}
              <input
                name={key}
                inputMode="decimal"
                value={fields[key]}
                placeholder={t('不限', 'No limit')}
                onChange={(e) => edit({ ...fields, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <label>
          {t('允许值（英文逗号分隔）', 'Allowed values (comma-separated)')}
          <input
            name="allowed"
            value={allowed}
            placeholder={t('通过, 待审', 'Approved, Pending')}
            onChange={(e) => edit({ ...fields, allowed: e.target.value })}
          />
        </label>
        <label>
          {t('正则表达式', 'Regex pattern')}
          <input
            className="pattern"
            spellCheck={false}
            value={pattern}
            placeholder="^[A-Z]{2}\d{4}$"
            onChange={(e) => edit({ ...fields, pattern: e.target.value })}
          />
        </label>
        {error && (
          <p role="alert" className="missing">
            {error}
          </p>
        )}
        <div className="ruleSummary">
          <small>
            {t(
              `已设置 ${configured.size} 列`,
              `${configured.size} ${configured.size === 1 ? 'column' : 'columns'} configured`,
            )}
          </small>
          <button disabled={!error && !configured.has(column)} onClick={() => edit(draft(column, []))}>
            <RotateCcw />
            {t('清除此列规则', 'Clear column rules')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
