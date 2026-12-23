import { BookOpen, ShieldCheck } from 'lucide-react'
import type { T } from '../types'

export function Header({
  en,
  setEn,
  onHelp,
  t,
}: {
  en: boolean
  setEn: (next: boolean) => void
  onHelp: () => void
  t: T
}) {
  return (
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
        <button className="guide" onClick={onHelp}>
          <BookOpen />
          {t('使用指南', 'Guide')}
        </button>
        <div className="language">
          {['中文', 'EN'].map((label, i) => (
            <button key={label} aria-pressed={en === !!i} onClick={() => setEn(!!i)}>
              {label}
            </button>
          ))}
        </div>
      </nav>
    </header>
  )
}
