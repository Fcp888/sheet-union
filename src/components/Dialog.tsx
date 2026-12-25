import { useEffect, useRef, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import type { T } from '../types'

export function Dialog({
  title,
  close,
  children,
  t,
  apply,
  disabled,
}: {
  title: string
  close: () => void
  children: ReactNode
  t: T
  apply?: () => void
  disabled?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const backdropDown = useRef(false)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClose={() => {
        backdropDown.current = false
      }}
      onPointerDown={(e) => {
        backdropDown.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (backdropDown.current && e.target === e.currentTarget) close()
        backdropDown.current = false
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
        <button className="primary done" disabled={disabled} onClick={apply ?? close}>
          <Check />
          {apply ? t('应用更改', 'Apply changes') : t('完成', 'Done')}
        </button>
      </div>
    </dialog>
  )
}
