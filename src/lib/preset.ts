import { cleanValidations, type Validation } from './validation'

export type Rule = { from: string; occurrence: number; to: string | null }
export type Preset = { columns: string[]; rules: Rule[]; validations?: Validation[] }

export const normalize = (x: unknown) =>
  String(x ?? '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*(?:\*|\(?必填\)?|【必填】|\[必填\]))+$/u, '')
    .trim()

export function loadPreset(json: string): Preset {
  const p = JSON.parse(json)
  const label = (s: unknown) => typeof s === 'string' && normalize(s) && s.length <= 32767
  if (
    !p ||
    !Array.isArray(p.columns) ||
    !p.columns.length ||
    !p.columns.every(label) ||
    new Set(p.columns.map(normalize)).size !== p.columns.length ||
    !Array.isArray(p.rules) ||
    !p.rules.every(
      (r: Rule) =>
        r &&
        label(r.from) &&
        Number.isInteger(r.occurrence) &&
        r.occurrence > 0 &&
        (r.to === null || r.to === '' || p.columns.includes(r.to)),
    )
  )
    throw new Error('Invalid preset')
  const validations = cleanValidations(p.validations)
  return {
    columns: p.columns,
    rules: p.rules.map(({ from, occurrence, to }: Rule) => ({ from, occurrence, to })),
    ...(validations.length && { validations }),
  }
}

export function savePreset(columns: string[], preset: Preset) {
  const validations = cleanValidations(preset.validations)
  const rules = preset.rules
    .filter((r) => !r.to || columns.includes(r.to))
    .map(({ from, occurrence, to }) => ({ from, occurrence, to }))
  return JSON.stringify({ columns, rules, ...(validations.length && { validations }) }, null, 2)
}
