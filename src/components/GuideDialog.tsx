import { CircleHelp } from 'lucide-react'
import { Dialog } from './Dialog'
import type { T } from '../types'

export function GuideDialog({ close, t }: { close: () => void; t: T }) {
  return (
    <Dialog t={t} title={t('使用指南', 'Guide')} close={close}>
      <h3>1　{t('选择基准', 'Select the baseline')}</h3>
      <p>
        {t(
          '先导入含完整表头的文件。点击文件名调整基准、工作表或表头行，默认扫描前 10 行。开启多表合并后，各表需匹配至少一半基准列。',
          'Import a complete template first. Click a file to edit the baseline, sheet or header (first 10 rows scanned). Merge all requires at least 50% coverage per sheet.',
        )}
      </p>
      <h3>2　{t('对齐与校验', 'Review rules')}</h3>
      <p>
        {t(
          '列映射对所有同名同序列生效。在「列校验」中按汇总列设置必填、范围、允许值或正则表达式。选择去重主键后检查异常明细。',
          'Mappings apply to the same header and occurrence across files. Open Validation to set required fields, ranges, allowed values or patterns. Select keys, then review Issues.',
        )}
      </p>
      <h3>3　{t('导出结果', 'Export')}</h3>
      <p>
        {t(
          '推荐 XLSX，包含汇总数据、异常与来源统计。CSV 无类型信息，Excel 可能去掉前导零。保存预设前请核对表头、映射与校验规则。',
          'XLSX includes rows, issues and sources. Excel may strip zeros from CSV. Review headers, mappings and validation rules before saving a preset.',
        )}
      </p>
      <p>
        <CircleHelp />{' '}
        {t(
          '只读取公式缓存，不重算公式。请使用可信文件并核对结果。',
          'Only cached formula values are read. Use trusted files and verify results.',
        )}
      </p>
    </Dialog>
  )
}
