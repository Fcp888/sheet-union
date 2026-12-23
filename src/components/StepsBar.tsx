import { Check } from 'lucide-react'
import type { T } from '../types'

export function StepsBar({
  t,
  hasFiles,
  reviewed,
  exported,
}: {
  t: T
  hasFiles: boolean
  reviewed: boolean
  exported: boolean
}) {
  const steps = [
    {
      num: 1,
      done: hasFiles,
      active: !hasFiles,
      label: t('导入多个表格', 'Add spreadsheets'),
      hint: t('支持拖入或一次多选', 'Drag, drop or multi-select'),
    },
    {
      num: 2,
      done: hasFiles && reviewed,
      active: hasFiles && !reviewed,
      label: t('核对列名与去重', 'Check columns & keys'),
      hint: t('自动标出缺列与异常', 'See mismatches & duplicates'),
    },
    {
      num: 3,
      done: exported,
      active: hasFiles && reviewed && !exported,
      label: t('下载汇总表', 'Download merged file'),
      hint: t('推荐导出 XLSX 保留编号', 'XLSX keeps IDs & audit sheets'),
    },
  ]
  return (
    <ol className="steps" aria-label={t('三步完成汇总', 'Three-step workflow')}>
      {steps.map((step) => (
        <li
          key={step.num}
          className={step.done ? 'completed' : step.active ? 'active' : ''}
          aria-current={step.active ? 'step' : undefined}
        >
          <span className="stepDot">{step.done ? <Check /> : step.num}</span>
          <div className="stepText">
            <strong>{step.label}</strong>
            <small>{step.hint}</small>
          </div>
        </li>
      ))}
    </ol>
  )
}
