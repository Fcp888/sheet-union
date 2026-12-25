import type { RefObject } from 'react'
import { FileSpreadsheet, FolderOpen, Plus, Settings2, Trash2, UploadCloud, X } from 'lucide-react'
import type { Options, Result, Source } from '../lib/merger'
import type { Book } from '../lib/workbook'
import type { T } from '../types'

function FileBadges({
  book,
  sources,
  isBase,
  t,
}: {
  book: Book
  sources: Source[]
  isBase: boolean
  t: T
}) {
  if (book.failure) {
    return <span className="pill danger">{t('读取失败', 'Read failed')}</span>
  }
  if (!sources.length) return null
  const active = sources.filter((s) => !s.skipped)
  const skippedCount = sources.length - active.length
  if (!active.length) {
    return <span className="pill danger">{t('已跳过', 'Skipped')}</span>
  }
  const matched = active.reduce(
    (sum, s) =>
      sum +
      s.columns.filter(
        (c) => c.status === 'exact' || c.status === 'normalized' || c.status === 'alias',
      ).length,
    0,
  )
  const extra = active.reduce(
    (sum, s) => sum + s.columns.filter((c) => c.status === 'extra').length,
    0,
  )
  const conflicts = active.reduce(
    (sum, s) => sum + s.columns.filter((c) => c.status === 'duplicateHeader').length,
    0,
  )
  const missing = active.reduce((sum, s) => sum + s.missing.length, 0)
  const allBlank = active.every((s) => s.blank)
  return (
    <span className="filePills">
      {isBase && <span className="pill base">{t('基准表', 'Base')}</span>}
      <span className="pill ok">{t(`匹配 ${matched}`, `${matched} match`)}</span>
      {!!missing && (
        <span className="pill warn">{t(`缺 ${missing} 列`, `${missing} missing`)}</span>
      )}
      {!!extra && <span className="pill amber">{t(`多 ${extra} 列`, `${extra} extra`)}</span>}
      {!!conflicts && (
        <span className="pill danger">{t(`冲突 ${conflicts}`, `${conflicts} conflict`)}</span>
      )}
      {!!skippedCount && (
        <span className="pill danger">
          {t(`跳过 ${skippedCount} 表`, `${skippedCount} skipped`)}
        </span>
      )}
      {allBlank && <span className="pill amber">{t('仅表头', 'Header only')}</span>}
    </span>
  )
}

export function ImportPanel({
  books,
  result,
  baseSource,
  options,
  drag,
  busy,
  t,
  fileInputRef,
  folderInputRef,
  onEdit,
  onRemove,
  onClear,
}: {
  books: Book[]
  result: Result
  baseSource?: Source
  options: Options
  drag: boolean
  busy: string
  t: T
  fileInputRef: RefObject<HTMLInputElement | null>
  folderInputRef: RefObject<HTMLInputElement | null>
  onEdit: (book: Book) => void
  onRemove: (book: Book) => void
  onClear: () => void
}) {
  const empty = !books.length
  return (
    <section className={'card inputCard' + (drag ? ' dragging' : '')}>
      <h2>
        <FolderOpen />
        {t('导入文件', 'Import files')}
        {!empty && <span className="countBadge">{books.length}</span>}
        {!empty && (
          <button
            disabled={!!busy}
            className="icon right"
            aria-label={t('全部清空', 'Clear all')}
            title={t('全部清空', 'Clear all')}
            onClick={onClear}
          >
            <Trash2 />
          </button>
        )}
      </h2>
      {empty ? (
        <div className="drop">
          <div className="cloud">
            <UploadCloud />
          </div>
          <strong>{t('一次拖入多个文件或文件夹', 'Drop multiple files or folders here')}</strong>
          <small>XLSX · XLS · CSV · TSV</small>
          <div className="pick">
            <button className="primary" disabled={!!busy} onClick={() => fileInputRef.current?.click()}>
              <Plus />
              {t('选择文件', 'Select files')}
            </button>
            <button disabled={!!busy} onClick={() => folderInputRef.current?.click()}>
              <FolderOpen />
              {t('文件夹', 'Folder')}
            </button>
          </div>
          <small className="dropHint">
            {t('手头没表格？点击右侧「体验示例文件」秒看效果', 'No files handy? Click “Try Demo Files” on the right')}
          </small>
        </div>
      ) : (
        <>
          <div className="filelist">
            {books.map((b) => {
              const sources = result.sources.filter((s) => s.file === b.file)
              const active = sources.filter((s) => !s.skipped)
              const primary = active[0] ?? sources[0]
              const isBase = !!(baseSource && sources.includes(baseSource) && !options.preset.columns.length)
              return (
                <div className="file" key={b.file}>
                  <button title={b.file} disabled={b.failure || !!busy} onClick={() => onEdit(b)}>
                    <FileSpreadsheet />
                    <span className="fileMeta">
                      <span className="ellipsis">{b.file}</span>
                      <small>
                        {b.failure
                          ? t('无法读取，请检查格式或编码', 'Unable to read format or encoding')
                          : sources.length > 1
                            ? `${active.length}/${sources.length} ${t('个工作表', 'sheets')} · ${t('表头第 ', 'Header row ')}${primary?.header ?? '–'}${t(' 行', '')}`
                            : `${primary?.sheet ?? ''} · ${t('表头第 ', 'Header row ')}${primary?.header ?? '–'}${t(' 行', '')}`}
                      </small>
                      <FileBadges book={b} sources={sources} isBase={isBase} t={t} />
                    </span>
                    {!b.failure && <Settings2 className="right" />}
                  </button>
                  <button
                    disabled={!!busy}
                    className="icon"
                    aria-label={t('移除此文件', 'Remove file')}
                    title={t('移除此文件', 'Remove file')}
                    onClick={() => onRemove(b)}
                  >
                    <X />
                  </button>
                </div>
              )
            })}
          </div>
          <div className="pick">
            <button disabled={!!busy} onClick={() => fileInputRef.current?.click()}>
              <Plus />
              {t('添加文件', 'Add files')}
            </button>
            <button disabled={!!busy} onClick={() => folderInputRef.current?.click()}>
              <FolderOpen />
              {t('文件夹', 'Folder')}
            </button>
          </div>
        </>
      )}
      {busy && (
        <small role="status" className="ellipsis">
          {busy}
        </small>
      )}
    </section>
  )
}
