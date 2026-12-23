import { Dialog } from './Dialog'
import type { Options, Result } from '../lib/merger'
import type { Patch, T } from '../types'

export function KeysDialog({
  result,
  options,
  patch,
  close,
  t,
}: {
  result: Result
  options: Options
  patch: Patch
  close: () => void
  t: T
}) {
  return (
    <Dialog t={t} title={t('去重主键', 'Key columns')} close={close}>
      <p>
        {t(
          '勾选能唯一识别一条记录的列（如员工编号、订单号，可多选）。任一主键为空时保留并标黄提醒。',
          'Select one or more unique columns (e.g. ID, Order #). Rows with incomplete keys are retained and flagged.',
        )}
      </p>
      <div className="choices">
        {[...new Set([...result.columns, ...options.keys])].map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={options.keys.includes(k)}
              onChange={(e) =>
                patch({
                  keys: e.target.checked ? [...options.keys, k] : options.keys.filter((x) => x !== k),
                })
              }
            />
            {k}
          </label>
        ))}
      </div>
      <label>
        {t('重复处理方式', 'Duplicate strategy')}
        <select
          value={options.strategy}
          onChange={(e) => patch({ strategy: e.target.value as Options['strategy'] })}
        >
          <option value="all">{t('全部保留并标记', 'Flag and keep all')}</option>
          <option value="first">{t('保留首条', 'Keep first')}</option>
          <option value="last">{t('保留末条', 'Keep last')}</option>
        </select>
      </label>
    </Dialog>
  )
}
