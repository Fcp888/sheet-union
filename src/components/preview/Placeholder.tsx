import { Play } from 'lucide-react'
import type { PreviewProps } from './types'

const indices = Array.from({ length: 10 }, (_, i) => i)

export function Placeholder({ t, tryDemo }: PreviewProps) {
  return (
    <div className="placeholder">
      <table aria-hidden="true">
        <thead>
          <tr>
            <th>#</th>
            {indices.map((i) => (
              <th key={i}>{String.fromCharCode(65 + i)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {indices.map((i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              {indices.map((j) => (
                <td key={j} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="empty">
        <img src="./preview.svg" alt="" />
        <h2>{t('等待导入数据', 'Ready for your spreadsheets')}</h2>
        <p>
          {t(
            '一次拖入多份 Excel / CSV，或直接体验 5 份带表头差异与重复行的示例文件',
            'Drop multiple spreadsheets, or launch 5 demo files with mismatches and duplicates.',
          )}
        </p>
        <button onClick={tryDemo} disabled={!tryDemo}>
          <Play />
          {t('体验示例文件', 'Try Demo Files')}
        </button>
      </div>
    </div>
  )
}
