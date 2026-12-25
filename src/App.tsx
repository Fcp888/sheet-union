import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Files, Settings2, ShieldCheck, Table2, TriangleAlert, X } from 'lucide-react'
import { defaults, loadPreset, merge, savePreset, type Options } from './lib/merger'
import { ValidationError } from './lib/pattern'
import { demoBooks, type Book } from './lib/workbook'
import { dropped, fileList, parseFiles, type LocalFile } from './lib/files'
import { csv, download, workbook } from './lib/export'
import { Header } from './components/Header'
import { Toolbar } from './components/Toolbar'
import { StepsBar } from './components/StepsBar'
import { ImportPanel } from './components/ImportPanel'
import { RulesPanel } from './components/RulesPanel'
import { Preview } from './components/Preview'
import { FileSettingsDialog } from './components/FileSettingsDialog'
import { ValidationDialog } from './components/ValidationDialog'
import { KeysDialog } from './components/KeysDialog'
import { GuideDialog } from './components/GuideDialog'
import type { Patch, T } from './types'

export function App() {
  const [en, language] = useState(false)
  const t: T = (zh, eng) => (en ? eng : zh)
  const [books, setBooks] = useState<Book[]>([])
  const [options, update] = useState(defaults)
  const patch: Patch = (changes) => update((o) => ({ ...o, ...changes }))
  const [demo, setDemo] = useState(false)
  const [busy, progress] = useState('')
  const [error, notice] = useState('')
  const [toast, setToast] = useState('')
  const [drag, hover] = useState(false)
  const [menu, open] = useState('')
  const [modal, show] = useState('')
  const [editing, edit] = useState<Book>()
  const [makeFirst, reorder] = useState(false)
  const [tab, setTab] = useState(0)
  const [reviewed, setReviewed] = useState(false)
  const [exported, setExported] = useState(false)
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

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(timer)
  }, [toast])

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
  const mismatchStats = useMemo(() => {
    let missingFiles = 0
    let extraCols = 0
    let skipped = 0
    let conflicts = 0
    for (const s of result.sources) {
      if (s.skipped) skipped++
      if (s.missing.length) missingFiles++
      for (const c of s.columns) {
        if (c.status === 'extra') extraCols++
        if (c.status === 'duplicateHeader') conflicts++
      }
    }
    return { missingFiles, extraCols, skipped, conflicts }
  }, [result])
  const hasMismatches =
    !empty &&
    (mismatchStats.missingFiles > 0 ||
      mismatchStats.extraCols > 0 ||
      mismatchStats.skipped > 0 ||
      mismatchStats.conflicts > 0)

  const handleTab = (next: number) => {
    setTab(next)
    if (next === 1 || next === 2 || next === 4) setReviewed(true)
  }

  const clear = () => {
    setBooks([])
    update(defaults)
    setDemo(false)
    setTab(0)
    setReviewed(false)
    setExported(false)
    notice('')
  }

  function tryDemo() {
    clear()
    setDemo(true)
    setBooks(demoBooks())
    patch({ keys: ['员工编号'] })
    setToast(t('已载入 5 份示例报销表', 'Loaded 5 demo expense workbooks'))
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
      setExported(false)
      setToast(
        t(`已导入 ${added.length} 个文件`, `Imported ${added.length} ${added.length === 1 ? 'file' : 'files'}`),
      )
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
      handleTab(1)
      setToast(t('已加载映射预设', 'Preset loaded'))
    } catch (e) {
      notice(e instanceof ValidationError ? t(e.zh, e.message) : t('无效的预设文件', 'Invalid preset file'))
    }
  }

  function save(format: 'xlsx' | 'csv' | 'json') {
    notice('')
    try {
      if (format === 'xlsx') {
        download(
          'sheet-union.xlsx',
          workbook(result, en),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        setExported(true)
        setToast(
          t(
            `已导出 sheet-union.xlsx（${result.rows.length} 行）`,
            `Downloaded sheet-union.xlsx (${result.rows.length} rows)`,
          ),
        )
      }
      if (format === 'csv') {
        download('sheet-union.csv', csv(result), 'text/csv;charset=utf-8')
        setExported(true)
        setToast(
          t(
            `已导出 sheet-union.csv（${result.rows.length} 行）`,
            `Downloaded sheet-union.csv (${result.rows.length} rows)`,
          ),
        )
      }
      if (format === 'json') {
        download(
          'sheet-union.json',
          savePreset(result.baseline, options.preset),
          'application/json',
        )
        setToast(t('已下载预设 sheet-union.json', 'Downloaded preset sheet-union.json'))
      }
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

  const metrics = [
    [Files, t('源文件', 'Files'), books.length, 'blue'],
    [Table2, t('汇总行数', 'Merged rows'), result.rows.length, 'green'],
    [Copy, t('重复记录', 'Duplicates'), result.duplicates, 'orange'],
    [TriangleAlert, t('异常与跳过', 'Issues & skips'), result.issues.length, 'red'],
  ] as const

  const mismatchParts = [
    mismatchStats.skipped &&
      t(`${mismatchStats.skipped} 个表已跳过`, `${mismatchStats.skipped} skipped`),
    mismatchStats.missingFiles &&
      t(`${mismatchStats.missingFiles} 个表缺列`, `${mismatchStats.missingFiles} missing cols`),
    mismatchStats.extraCols &&
      t(`${mismatchStats.extraCols} 个额外列`, `${mismatchStats.extraCols} extra cols`),
    mismatchStats.conflicts &&
      t(`${mismatchStats.conflicts} 个重名冲突`, `${mismatchStats.conflicts} conflicts`),
  ].filter(Boolean)

  return (
    <div
      className="app"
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
      <Header en={en} setEn={language} onHelp={() => show('help')} t={t} />
      <main className="wrap">
        <Toolbar
          t={t}
          busy={busy}
          empty={empty}
          failed={failed}
          missingKey={missingKey}
          result={result}
          options={options}
          menu={menu}
          setMenu={open}
          onValidate={() => show('validation')}
          onResetPreset={() => {
            patch({ preset: defaults.preset })
            setToast(t('已清除映射与校验规则', 'Cleared mappings and validation rules'))
          }}
          onSave={save}
          presetInputRef={preset}
        />
        <StepsBar
          t={t}
          hasFiles={!empty}
          reviewed={reviewed || options.keys.length > 0 || options.preset.columns.length > 0}
          exported={exported}
        />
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
              <button
                className="icon right"
                aria-label={
                  missingKey
                    ? t('设置去重主键', 'Configure key columns')
                    : t('关闭提示', 'Dismiss notice')
                }
                onClick={() => (missingKey ? show('keys') : notice(''))}
              >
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
            <button className="right" disabled={!!busy} onClick={clear}>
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
        {hasMismatches && (
          <div className="notice caution">
            <TriangleAlert />
            <span>
              {t('发现表头差异：', 'Header differences found: ')}
              {mismatchParts.join(' · ')}
            </span>
            <button className="right" onClick={() => handleTab(1)}>
              {t('去核对列', 'Check columns')}
            </button>
            <button onClick={() => handleTab(2)}>
              {t('看明细', 'See log')}
            </button>
          </div>
        )}
        <div className="workspace">
          <aside>
            <ImportPanel
              books={books}
              result={result}
              baseSource={baseSource}
              options={options}
              drag={drag}
              busy={busy}
              t={t}
              fileInputRef={file}
              folderInputRef={folder}
              onEdit={edit}
              onRemove={(target) => {
                if (books.length === 1) clear()
                else {
                  setBooks(books.filter((x) => x !== target))
                  setToast(t(`已移除 ${target.file}`, `Removed ${target.file}`))
                }
              }}
              onClear={clear}
            />
            <RulesPanel
              options={options}
              patch={(changes: Partial<Options>) => {
                patch(changes)
                if (changes.keys) setReviewed(true)
              }}
              t={t}
              result={result}
              onOpenKeys={() => show('keys')}
              onNotify={setToast}
            />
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
              result={result}
              t={t}
              tab={tab}
              setTab={handleTab}
              options={options}
              patch={patch}
              en={en}
              empty={empty}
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
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
      {editing && (
        <FileSettingsDialog
          editing={editing}
          books={books}
          options={options}
          makeFirst={makeFirst}
          setMakeFirst={reorder}
          setEditing={edit}
          t={t}
          onClose={() => {
            edit(undefined)
            reorder(false)
          }}
          onApply={() => {
            setBooks(
              makeFirst
                ? [editing, ...books.filter((b) => b.file !== editing.file)]
                : books.map((b) => (b.file === editing.file ? editing : b)),
            )
            edit(undefined)
            reorder(false)
            setToast(t(`已更新 ${editing.file} 设置`, `Updated settings for ${editing.file}`))
          }}
        />
      )}
      {modal === 'validation' && (
        <ValidationDialog
          t={t}
          columns={result.columns}
          initial={options.preset.validations ?? []}
          close={() => show('')}
          apply={(validations) => {
            patch({ preset: { ...options.preset, validations } })
            notice('')
            show('')
            setReviewed(true)
            setToast(
              t(
                `已应用 ${validations.length} 列校验规则`,
                `Applied validation rules for ${validations.length} column(s)`,
              ),
            )
          }}
        />
      )}
      {modal === 'keys' && (
        <KeysDialog
          result={result}
          options={options}
          patch={(changes) => {
            patch(changes)
            setReviewed(true)
          }}
          close={() => show('')}
          t={t}
        />
      )}
      {modal === 'help' && <GuideDialog close={() => show('')} t={t} />}
    </div>
  )
}
