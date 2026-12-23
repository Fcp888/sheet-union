import { Dialog } from './Dialog'
import type { Options } from '../lib/merger'
import type { Book } from '../lib/workbook'
import type { T } from '../types'

export function FileSettingsDialog({
  editing,
  books,
  options,
  makeFirst,
  setMakeFirst,
  setEditing,
  onApply,
  onClose,
  t,
}: {
  editing: Book
  books: Book[]
  options: Options
  makeFirst: boolean
  setMakeFirst: (v: boolean) => void
  setEditing: (book: Book) => void
  onApply: () => void
  onClose: () => void
  t: T
}) {
  return (
    <Dialog t={t} title={editing.file} close={onClose} apply={onApply}>
      <label>
        {t('首选工作表', 'Primary sheet')}
        <select
          value={editing.selected}
          onChange={(e) => setEditing({ ...editing, selected: +e.target.value })}
        >
          {editing.sheets.map((s, i) => (
            <option key={s.name} value={i}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {editing.sheets.map(
        (s, i) =>
          (options.all || editing.selected === i) && (
            <label key={i}>
              {s.name} · {t('表头行（留空自动识别）', 'Header row (blank for auto)')}
              <input
                type="number"
                min="1"
                max="1048576"
                value={s.header ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    sheets: editing.sheets.map((sheet, j) =>
                      i !== j
                        ? sheet
                        : {
                            ...sheet,
                            header:
                              Math.min(1048576, Math.max(0, Math.floor(+e.target.value))) || undefined,
                          },
                    ),
                  })
                }
              />
            </label>
          ),
      )}
      {!options.preset.columns.length && books[0]?.file !== editing.file && (
        <div className="choices">
          <label>
            <input type="checkbox" checked={makeFirst} onChange={(e) => setMakeFirst(e.target.checked)} />
            {t('移至首位作为基准（改变去重顺序）', 'Move first as baseline (changes duplicate order)')}
          </label>
        </div>
      )}
    </Dialog>
  )
}
