export const patternLimit = 256
export const inputLimit = 1024

export class ValidationError extends Error {
  constructor(readonly zh: string, en: string) {
    super(en)
  }
}

// A step maps all reachable character offsets to the next set. Branches union
// their results before continuing, so ambiguous matches never backtrack.
type Step = (chars: string[], starts: Uint8Array) => Uint8Array

function repeat(atom: RegExp, min: number, max: number): Step {
  return (chars, starts) => {
    const ends = new Uint8Array(starts.length)
    let runStart = 0
    let latest = -1
    for (let end = 0; end <= chars.length; end++) {
      if (end && !atom.test(chars[end - 1])) runStart = end
      if (starts[end - min]) latest = end - min
      // Within this run, the latest eligible start gives the shortest match.
      if (latest >= runStart && end - latest <= max) ends[end] = 1
    }
    return ends
  }
}

function bounds(q: RegExpExecArray | null): [number, number] {
  if (!q) return [1, 1]
  if (q[1] === '?') return [0, 1]
  if (q[1] === '*') return [0, Infinity]
  if (q[1] === '+') return [1, Infinity]
  const min = Number(q[2])
  if (q[3] === undefined) return [min, min]
  return [min, q[3] === '' ? Infinity : Number(q[3])]
}

export function compilePattern(pattern: string) {
  if (pattern.length > patternLimit)
    throw new ValidationError('正则表达式不能超过 256 个字符。', 'Regex pattern exceeds 256 characters.')
  try {
    // Syntax check only. Never run a user-supplied expression against a cell.
    new RegExp(pattern, 'u')
  } catch {
    throw new ValidationError('正则表达式无效，请检查语法。', 'Invalid regex pattern. Check the syntax.')
  }
  const unsupported = new ValidationError(
    '正则表达式不支持环视、反向引用、单词边界或重复分组。',
    'Unsupported regex. Avoid lookaround, backreferences, word boundaries and repeated groups.',
  )
  // Only single-character predicates are delegated to the native engine.
  const characterClass = /\[(?:\\.|[^\]\\])*\]/uy
  const escape = /\\(?:p\{[^}]+\}|u\{[\da-f]+\}|ud[89ab][\da-f]{2}\\ud[c-f][\da-f]{2}|u[\da-f]{4}|x[\da-f]{2}|c[a-z]|[^1-9bk])/iuy
  const literalOrDot = /[^\\()[\]{}*+?|]/uy
  const quantifier = /(?:([*+?])|\{(\d+)(?:,(\d*))?\})\??/y
  let pos = 0
  function expression(): Step {
    const branches: Step[][] = [[]]
    while (pos < pattern.length && pattern[pos] !== ')') {
      const branch = branches.at(-1)!
      if (pattern[pos] === '|') {
        branches.push([])
        pos++
      } else if (pattern[pos] === '(') {
        pos += pattern.startsWith('(?:', pos) ? 3 : 1
        branch.push(expression())
        pos++
      } else if (pattern[pos] === '^' || pattern[pos] === '$') {
        const first = pattern[pos++] === '^'
        branch.push((chars, starts) => {
          const ends = new Uint8Array(starts.length)
          const i = first ? 0 : chars.length
          ends[i] = starts[i]
          return ends
        })
      } else {
        const atom = pattern[pos] === '[' ? characterClass : pattern[pos] === '\\' ? escape : literalOrDot
        atom.lastIndex = pos
        const token = atom.exec(pattern)
        if (!token) throw unsupported
        pos = quantifier.lastIndex = atom.lastIndex
        const q = quantifier.exec(pattern)
        if (q) pos = quantifier.lastIndex
        branch.push(repeat(new RegExp(token[0], 'u'), ...bounds(q)))
      }
    }
    return (chars, starts) => {
      const ends = new Uint8Array(starts.length)
      for (const branch of branches) {
        let current = starts
        for (const step of branch) current = step(chars, current)
        for (let i = 0; i < ends.length; i++) ends[i] |= current[i]
      }
      return ends
    }
  }
  const match = expression()
  return (value: string) => {
    if (value.length > inputLimit) return 'patternLimit'
    const chars = Array.from(value)
    const starts = new Uint8Array(chars.length + 1).fill(1)
    return match(chars, starts).includes(1) ? undefined : 'pattern'
  }
}
