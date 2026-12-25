import { ChevronDown, KeyRound, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react'
import { defaults, type Options, type Result } from '../lib/merger'
import type { Patch, T } from '../types'

export function RulesPanel({
  options,
  patch,
  t,
  result,
  onOpenKeys,
  onNotify,
}: {
  options: Options
  patch: Patch
  t: T
  result: Result
  onOpenKeys: () => void
  onNotify: (msg: string) => void
}) {
  const switches = [
    ['trim', t('去除首尾空格', 'Trim whitespace')],
    ['totals', t('跳过合计与小计行', 'Skip total rows')],
    ['fillHeader', t('填充合并的表头', 'Fill merged headers')],
    ['fillData', t('填充合并的数据', 'Fill merged data')],
    ['provenance', t('附加来源信息', 'Include provenance')],
    ['all', t('合并所有匹配的工作表', 'Merge all matching sheets')],
  ] as const

  const keepAllActive = options.provenance && options.strategy === 'all'
  const dedupeFirstActive = options.keys.length > 0 && options.strategy === 'first'

  function applyKeepAllMode() {
    patch({ provenance: true, strategy: 'all' })
    onNotify(t('已切换：保留全部行并附加来源文件', 'Mode: Keep all rows with source file'))
  }

  function applyDedupeMode() {
    patch({ provenance: true, strategy: 'first' })
    if (!options.keys.length && result.columns.length) {
      onOpenKeys()
      onNotify(t('请勾选用于去重的唯一列（如编号、手机号）', 'Select unique columns to deduplicate by'))
    } else if (options.keys.length) {
      onNotify(
        t(
          `已切换：按「${options.keys.join(' + ')}」去重保留首条`,
          `Mode: Deduplicate by ${options.keys.join(' + ')} (keep first)`,
        ),
      )
    }
  }

  return (
    <section className="card rules">
      <h2>
        <SlidersHorizontal />
        {t('合并规则', 'Merge rules')}
        <button
          className="icon right"
          aria-label={t('重置合并规则', 'Reset merge rules')}
          title={t('重置合并规则', 'Reset merge rules')}
          onClick={() => patch({ ...defaults, preset: options.preset })}
        >
          <RotateCcw />
        </button>
      </h2>
      <div className="modePresets">
        <small className="modeLabel">
          <Sparkles />
          {t('快捷模式', 'Quick mode')}
        </small>
        <button
          type="button"
          className="modeBtn"
          aria-pressed={keepAllActive}
          onClick={applyKeepAllMode}
        >
          <strong>{t('合并所有行保留来源文件', 'Stack all rows with source')}</strong>
          <span>{t('不删任何记录，方便逐条溯源', 'Keep every row for traceability')}</span>
        </button>
        <button
          type="button"
          className="modeBtn"
          aria-pressed={dedupeFirstActive}
          disabled={!result.columns.length}
          onClick={applyDedupeMode}
        >
          <strong>{t('按唯一列去重合并', 'Deduplicate by unique column')}</strong>
          <span>{t('重复时保留最前面文件的记录', 'Keep first record on key collision')}</span>
        </button>
      </div>
      <div className="switches">
        {switches.map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              className="switch"
              type="checkbox"
              checked={options[k]}
              onChange={() => patch({ [k]: !options[k] })}
            />
          </label>
        ))}
      </div>
      <button className="key" disabled={!result.columns.length} onClick={onOpenKeys}>
        <KeyRound />
        {t('去重主键', 'Key columns')}
        <span className="right ellipsis">{options.keys.join(' + ') || t('未设置', 'None')}</span>
        <ChevronDown />
      </button>
    </section>
  )
}
