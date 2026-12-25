import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import {
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderInput,
  ListChecks,
  RotateCcw,
  Save,
  Table2,
} from 'lucide-react'
import type { Options, Result } from '../lib/merger'
import type { T } from '../types'

function Dropdown({
  id,
  menu,
  setMenu,
  title,
  disabled,
  busy,
  children,
}: {
  id: string
  menu: string
  setMenu: (next: string) => void
  title: ReactNode
  disabled?: boolean
  busy: string
  children: ReactNode
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (menu !== id) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu('')
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menu, id, setMenu])
  return (
    <div className="dropdown">
      <button
        ref={triggerRef}
        className={id}
        disabled={disabled || !!busy}
        aria-haspopup="menu"
        aria-expanded={menu === id}
        onClick={(e) => {
          e.stopPropagation()
          setMenu(menu === id ? '' : id)
        }}
      >
        {title}
        <ChevronDown />
      </button>
      {menu === id && (
        <div className="menu" role="menu">
          {children}
        </div>
      )}
    </div>
  )
}

export function Toolbar({
  t,
  busy,
  empty,
  failed,
  missingKey,
  result,
  options,
  menu,
  setMenu,
  onValidate,
  onResetPreset,
  onSave,
  presetInputRef,
}: {
  t: T
  busy: string
  empty: boolean
  failed: boolean
  missingKey: boolean
  result: Result
  options: Options
  menu: string
  setMenu: (next: string) => void
  onValidate: () => void
  onResetPreset: () => void
  onSave: (format: 'xlsx' | 'csv' | 'json') => void
  presetInputRef: RefObject<HTMLInputElement | null>
}) {
  const validationCount = options.preset.validations?.length ?? 0
  return (
    <div className="intro">
      <div>
        <h1>{t('多表汇总校验台', 'Spreadsheet merger')}</h1>
        <p>
          {t(
            '把多份 Excel / CSV 合并成一张表，自动对齐不同表头、标出来源与异常。',
            'Combine spreadsheets, align columns, trace sources and catch data issues.',
          )}
        </p>
      </div>
      <div className="actions">
        <button
          className="validate"
          disabled={!!busy || (!result.columns.length && !validationCount)}
          onClick={onValidate}
        >
          <ListChecks />
          {t('列校验', 'Validation')}
          {!!validationCount && <b>{validationCount}</b>}
        </button>
        <Dropdown
          id="preset"
          menu={menu}
          setMenu={setMenu}
          busy={busy}
          title={
            <>
              <FileJson />
              {t('映射预设', 'Presets')}
            </>
          }
        >
          <button onClick={() => presetInputRef.current?.click()}>
            <FolderInput />
            {t('加载预设', 'Load preset')} · JSON
          </button>
          <button disabled={!result.baseline.length} onClick={() => onSave('json')}>
            <Save />
            {t('保存预设', 'Save preset')} · JSON
          </button>
          <button onClick={onResetPreset}>
            <RotateCcw />
            {t('清除映射与校验', 'Reset mapping & validation')}
          </button>
        </Dropdown>
        <Dropdown
          id="primary"
          menu={menu}
          setMenu={setMenu}
          busy={busy}
          disabled={empty || failed || missingKey}
          title={
            <>
              <Download />
              {t('导出结果', 'Export')}
            </>
          }
        >
          <button onClick={() => onSave('xlsx')}>
            <FileSpreadsheet />
            {t('审计工作簿', 'Audit workbook')} · XLSX
          </button>
          <button disabled={!result.rows.length} onClick={() => onSave('csv')}>
            <Table2 />
            {t('汇总数据', 'Merged rows')} · CSV
          </button>
        </Dropdown>
      </div>
    </div>
  )
}
