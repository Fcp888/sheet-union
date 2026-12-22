import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  ShieldCheck,
  ChevronDown,
  Download,
  UploadCloud,
  FolderOpen,
  Files,
  FileSpreadsheet,
  Table2,
  TriangleAlert,
  Copy,
  SlidersHorizontal,
  X,
  Plus,
  Trash2,
  Settings2,
  KeyRound,
  FileJson,
  RotateCcw,
  Save,
  FolderInput,
  Check,
  CircleHelp,
} from 'lucide-react'
import { defaults, loadPreset, merge, type Options, type Result } from './lib/merger'
import { demoBooks, type Book } from './lib/workbook'
import { dropped, fileList, parseFiles, type LocalFile } from './lib/files'
import { csv, workbook, download } from './lib/export'
import { Preview } from './Preview'
import './styles.css'

export type T = (zh: string, en: string) => string
type Patch = (opts: Partial<Options>) => void

function Dialog({
  title,
  close,
  children,
  t,
  apply,
}: {
  title: string
  close: () => void
  children: ReactNode
  t: T
  apply?: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialogBody">
        <h2>
          {title}
          <button className="icon right" aria-label={t('关闭', 'Close')} onClick={close}>
            <X />
          </button>
        </h2>
        {children}
        <button className="primary done" onClick={apply ?? close}>
          <Check />
          {apply ? t('应用更改', 'Apply changes') : t('完成', 'Done')}
        </button>
      </div>
    </dialog>
  )
}

function Rules({
  options,
  patch,
  t,
  result,
  keys,
}: {
  options: Options
  patch: Patch
  t: T
  result: Result
  keys: () => void
}) {
  const switches = [
    ['trim', t('去除首尾空格', 'Trim whitespace')],
    ['totals', t('跳过合计与小计行', 'Skip total rows')],
    ['fillHeader', t('填充合并的表头', 'Fill merged headers')],
    ['fillData', t('填充合并的数据', 'Fill merged data')],
    ['provenance', t('附加来源信息', 'Include provenance')],
    ['all', t('合并所有匹配的工作表', 'Merge all matching sheets')],
  ] as const
  return (
    <section className="card rules">
      <h2>
        <SlidersHorizontal />
        {t('合并规则', 'Merge rules')}
        <button
          className="icon right"
          title={t('重置合并规则', 'Reset merge rules')}
          onClick={() => patch({ ...defaults, preset: options.preset })}
        >
          <RotateCcw />
        </button>
      </h2>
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
      <button className="key" disabled={!result.columns.length} onClick={keys}>
        <KeyRound />
        {t('去重主键', 'Key columns')}
        <span className="right ellipsis">{options.keys.join(' + ') || t('未设置', 'None')}</span>
        <ChevronDown />
      </button>
    </section>
  )
}

function App() {
  const [en, language] = useState(false)
  const t: T = (zh, eng) => (en ? eng : zh)
  const [books, setBooks] = useState<Book[]>([])
  const [options, update] = useState(defaults)
  const patch: Patch = (changes) => update((o) => ({ ...o, ...changes }))
  const [demo, setDemo] = useState(false)
  const [busy, progress] = useState('')
  const [error, notice] = useState('')
  const [drag, hover] = useState(false)
  const [menu, open] = useState('')
  const [modal, show] = useState('')
  const [editing, edit] = useState<Book>()
  const [makeFirst, reorder] = useState(false)
  const [tab, setTab] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const preset = useRef<HTMLInputElement>(null)
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = 'Sheet Union · ' + (en ? 'Spreadsheet merger' : '多表汇总校验台')
  }, [en])
  useEffect(() => {
    const dismiss = () => open('')
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  const { result, failed } = useMemo(() => {
    try {
      return { result: merge(books, options), failed: false }
    } catch {
      return { result: merge([]), failed: true }
    }
  }, [books, options])
  const baseSource = result.sources.find((s) => s.columns.length)
  const missingKey = options.keys.some((k) => !result.columns.includes(k))
  const empty = !books.length
  const clear = () => {
    setBooks([])
    update(defaults)
    setDemo(false)
    setTab(0)
    notice('')
  }
  function tryDemo() {
    clear()
    setDemo(true)
    setBooks(demoBooks())
    patch({ keys: ['员工编号'] })
  }
  async function ingest(input: LocalFile[] | Promise<LocalFile[]>) {
    if (busy) return
    notice('')
    progress(t('读取中…', 'Reading…'))
    try {
      const current = demo ? [] : books
      const added = await parseFiles(await input, current, progress)
      if (!added.length) {
        notice(t('没有找到支持的文件', 'No supported files found'))
        return
      }
      if (demo) clear()
      setBooks([...current, ...added])
      setTab(0)
    } catch {
      notice(t('读取失败，请检查文件权限', 'Unable to read files. Check permissions.'))
    } finally {
      progress('')
    }
  }
  async function importPreset(f: File) {
    try {
      const rules = loadPreset(await f.text())
      patch({ preset: rules, keys: [] })
      notice('')
      setTab(1)
    } catch {
      notice(t('无效的预设文件', 'Invalid preset file'))
    }
  }
  function save(format: string) {
    notice('')
    try {
      if (format === 'xlsx')
        download(
          'sheet-union.xlsx',
          workbook(result, en),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
      if (format === 'csv') download('sheet-union.csv', csv(result), 'text/csv;charset=utf-8')
      if (format === 'json')
        download(
          'sheet-union.json',
          JSON.stringify(
            {
              columns: result.baseline,
              rules: options.preset.rules
                .filter((r) => !r.to || result.baseline.includes(r.to))
                .map(({ from, occurrence, to }) => ({ from, occurrence, to })),
            },
            null,
            2,
          ),
          'application/json',
        )
    } catch {
      notice(
        t(
          '导出失败，请检查 Excel 行列、单元格长度及内存限制。',
          'Export failed. Check Excel row, column, cell and memory limits.',
        ),
      )
    }
  }
  const warning = failed
    ? t('合并范围过大，请关闭填充或移除文件。', 'Merge too large. Disable fill or remove a file.')
    : missingKey
      ? t('主键列已更改，请重新设置去重主键。', 'Columns changed. Reselect your key columns.')
      : error
  const dropdown = (id: string, title: ReactNode, children: ReactNode, disabled = false) => (
    <div className="dropdown">
      <button
        className={id}
        disabled={disabled || !!busy}
        aria-expanded={menu === id}
        onClick={(e) => {
          e.stopPropagation()
          open(menu === id ? '' : id)
        }}
      >
        {title}
        <ChevronDown />
      </button>
      {menu === id && <div className="menu">{children}</div>}
    </div>
  )
  const metrics = [
    [Files, t('源文件', 'Files'), books.length, 'blue'],
    [Table2, t('汇总行数', 'Merged rows'), result.rows.length, 'green'],
    [Copy, t('重复记录', 'Duplicates'), result.duplicates, 'orange'],
    [TriangleAlert, t('异常与跳过', 'Issues & skips'), result.issues.length, 'red'],
  ] as const
  return (
    <>
      <header>
        <nav className="wrap">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            Sheet Union
          </div>
          <div className="shield right">
            <ShieldCheck />
            {t('本地处理 · 零上传', 'Local only · Zero uploads')}
          </div>
          <button className="guide" onClick={() => show('help')}>
            <BookOpen />
            {t('使用指南', 'Guide')}
          </button>
          <div className="language">
            {['中文', 'EN'].map((s, i) => (
              <button key={s} aria-pressed={en === !!i} onClick={() => language(!!i)}>
                {s}
              </button>
            ))}
          </div>
        </nav>
      </header>
      <main
        className="wrap"
        onDragOver={(e) => {
          e.preventDefault()
          hover(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) hover(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          hover(false)
          void ingest(dropped(e.dataTransfer))
        }}
      >
        <div className="intro">
          <div>
            <h1>{t('多表汇总校验台', 'Spreadsheet merger')}</h1>
            <p>
              {t(
                '批量合并 Excel 与 CSV，自动对齐表头、检查重复与异常数据。',
                'Combine spreadsheets, align columns and catch data issues.',
              )}
            </p>
          </div>
          <div className="actions">
            {dropdown(
              'preset',
              <>
                <FileJson />
                {t('映射预设', 'Presets')}
              </>,
              <>
                <button onClick={() => preset.current?.click()}>
                  <FolderInput />
                  {t('加载预设', 'Load preset')} · JSON
                </button>
                <button disabled={!result.baseline.length} onClick={() => save('json')}>
                  <Save />
                  {t('保存预设', 'Save preset')} · JSON
                </button>
                <button onClick={() => patch({ preset: defaults.preset })}>
                  <RotateCcw />
                  {t('清除映射', 'Reset mapping')}
                </button>
              </>,
            )}
            {dropdown(
              'primary',
              <>
                <Download />
                {t('导出结果', 'Export')}
              </>,
              <>
                <button onClick={() => save('xlsx')}>
                  <FileSpreadsheet />
                  {t('审计工作簿', 'Audit workbook')} · XLSX
                </button>
                <button disabled={!result.rows.length} onClick={() => save('csv')}>
                  <Table2 />
                  {t('汇总数据', 'Merged rows')} · CSV
                </button>
              </>,
              empty || failed || missingKey,
            )}
          </div>
        </div>
        <input
          type="file"
          hidden
          ref={file}
          accept=".xlsx,.xls,.csv,.tsv"
          multiple
          onChange={(e) => {
            void ingest(fileList(e.target.files!))
            e.target.value = ''
          }}
        />
        <input
          type="file"
          hidden
          ref={folder}
          {...{ webkitdirectory: '' }}
          multiple
          onChange={(e) => {
            void ingest(fileList(e.target.files!))
            e.target.value = ''
          }}
        />
        <input
          type="file"
          hidden
          ref={preset}
          accept=".json"
          onChange={(e) => {
            if (e.target.files?.[0]) void importPreset(e.target.files[0])
            e.target.value = ''
          }}
        />
        {warning && (
          <div className="notice" role="alert">
            {warning}
            {!failed && (
              <button className="icon right" onClick={() => (missingKey ? show('keys') : notice(''))}>
                {missingKey ? <Settings2 /> : <X />}
              </button>
            )}
          </div>
        )}
        {demo && (
          <div className="notice info">
            {t(
              '正在体验 5 个示例文件。导入自己的文件将替换示例。',
              'Exploring 5 demo files. Importing your files replaces the demo.',
            )}
            <button className="right" onClick={clear}>
              {t('退出示例', 'Exit demo')}
            </button>
          </div>
        )}
        {!!options.preset.columns.length && (
          <div className="notice info">
            {t('已加载预设', 'Preset loaded')} · {result.baseline.join(' / ')}
            <button className="right" onClick={() => patch({ preset: defaults.preset })}>
              {t('清除', 'Clear')}
            </button>
          </div>
        )}
        <div className="workspace">
          <aside>
            <section className={'card inputCard' + (drag ? ' dragging' : '')}>
              <h2>
                <FolderOpen />
                {t('导入文件', 'Import files')}
                {!empty && (
                  <button
                    disabled={!!busy}
                    className="icon right"
                    title={t('全部清空', 'Clear all')}
                    onClick={clear}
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
                  <strong>{t('拖拽文件或文件夹到此处', 'Drop files or folders here')}</strong>
                  <small>XLSX · XLS · CSV · TSV</small>
                  <div className="pick">
                    <button className="primary" disabled={!!busy} onClick={() => file.current?.click()}>
                      <Plus />
                      {t('选择文件', 'Select files')}
                    </button>
                    <button disabled={!!busy} onClick={() => folder.current?.click()}>
                      <FolderOpen />
                      {t('文件夹', 'Folder')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="filelist">
                    {books.map((b) => {
                      const source = result.sources.find((s) => s.file === b.file)
                      return (
                        <div className="file" key={b.file}>
                          <button title={b.file} disabled={b.failure || !!busy} onClick={() => edit(b)}>
                            <FileSpreadsheet />
                            <span className="ellipsis">
                              {b.file}
                              <small>
                                {b.failure
                                  ? t('读取失败', 'Read failed')
                                  : (source && source === baseSource && !options.preset.columns.length
                                      ? t('基准 · ', 'Base · ')
                                      : '') +
                                    (source?.sheet ?? '') +
                                    ' · ' +
                                    t('表头 ', 'Header ') +
                                    (source?.header ?? '–')}
                              </small>
                            </span>
                            {!b.failure && <Settings2 className="right" />}
                          </button>
                          <button
                            disabled={!!busy}
                            className="icon"
                            title={t('移除', 'Remove')}
                            onClick={() =>
                              books.length === 1 ? clear() : setBooks(books.filter((x) => x !== b))
                            }
                          >
                            <X />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <div className="pick">
                    <button disabled={!!busy} onClick={() => file.current?.click()}>
                      <Plus />
                      {t('添加文件', 'Add files')}
                    </button>
                    <button disabled={!!busy} onClick={() => folder.current?.click()}>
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
            <Rules options={options} patch={patch} t={t} result={result} keys={() => show('keys')} />
          </aside>
          <article>
            <div className="card metrics">
              {metrics.map(([Icon, label, value, color]) => (
                <div className="metric" key={color}>
                  <span className={color}>
                    <Icon />
                  </span>
                  <div>
                    <small>{label}</small>
                    <b>{value.toLocaleString()}</b>
                  </div>
                </div>
              ))}
            </div>
            <Preview
              {...{ result, t, tab, setTab, options, patch, en, empty }}
              tryDemo={busy ? undefined : tryDemo}
            />
          </article>
        </div>
        <footer>
          <ShieldCheck />
          {t(
            '文件仅在当前浏览器内处理，刷新页面将清空数据。',
            'Files stay in this tab. Reload to clear all data.',
          )}
        </footer>
      </main>
      {editing && (
        <Dialog
          t={t}
          title={editing.file}
          close={() => {
            edit(undefined)
            reorder(false)
          }}
          apply={() => {
            setBooks(
              makeFirst
                ? [editing, ...books.filter((b) => b.file !== editing.file)]
                : books.map((b) => (b.file === editing.file ? editing : b)),
            )
            edit(undefined)
            reorder(false)
          }}
        >
          <label>
            {t('首选工作表', 'Primary sheet')}
            <select
              value={editing.selected}
              onChange={(e) => edit({ ...editing, selected: +e.target.value })}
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
                      edit({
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
                <input type="checkbox" checked={makeFirst} onChange={(e) => reorder(e.target.checked)} />
                {t('移至首位作为基准（改变去重顺序）', 'Move first as baseline (changes duplicate order)')}
              </label>
            </div>
          )}
        </Dialog>
      )}
      {modal === 'keys' && (
        <Dialog t={t} title={t('去重主键', 'Key columns')} close={() => show('')}>
          <p>
            {t(
              '可多选。任一主键为空时，保留并标记该行。',
              'Select one or more. Rows with incomplete keys are retained and flagged.',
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
      )}
      {modal === 'help' && (
        <Dialog t={t} title={t('使用指南', 'Guide')} close={() => show('')}>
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
              '列映射对所有同名同序列生效。设置去重主键后检查异常与跳过明细。重复记录数不含每组首条。',
              'Mappings apply to the same header and occurrence across files. Select keys, then review issues. Duplicate count excludes the first row per group.',
            )}
          </p>
          <h3>3　{t('导出结果', 'Export')}</h3>
          <p>
            {t(
              '推荐 XLSX，包含汇总数据、异常与来源统计。CSV 无类型信息，Excel 可能去掉前导零。预设仅保存表头与映射，请先核对表头。',
              'XLSX includes rows, issues and sources. Excel may strip zeros from CSV. Check headers before saving them as a mapping preset.',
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
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
