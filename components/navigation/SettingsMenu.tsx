'use client'

// Ustawienia w publicznej belce: jeden przycisk z zębatką (dymek „Ustawienia”) i menu podręczne
// z motywem (Ciemny / Jasny) oraz — dla zalogowanego admina / edytora — przełącznikiem Publiczny / Admin.

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { useThemeMode } from '@/components/ThemeToggle'
import { GearIcon, MoonIcon, SunIcon } from '@/components/kadra-v2/KadraV2Icons'

const OPTION_CLASS = 'kv-nav-item flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 font-barlow text-[15px] font-semibold'

export default function SettingsMenu({
  adminRole,
  open,
  onToggle,
  onClose,
  buttonClassName,
}: {
  adminRole: 'ADMIN' | 'EDITOR' | null
  open: boolean
  onToggle: () => void
  onClose: () => void
  buttonClassName: string
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const { theme, setTheme } = useThemeMode()

  // Kliknięcie obok albo Esc zamyka menu.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) onClose()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Ustawienia"
        aria-expanded={open}
        aria-haspopup="menu"
        data-tooltip={open ? undefined : 'Ustawienia'}
        className={buttonClassName}
      >
        <GearIcon className="h-5 w-5" />
      </button>

      {open ? (
        <div role="menu" className="kv-nav-panel absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-[var(--kv-nav-border)] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
          <p className="kv-nav-muted px-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider">Motyw</p>
          <div className="flex gap-1">
            <button type="button" role="menuitemradio" aria-checked={theme === 'dark'} onClick={() => setTheme('dark')} className={`${OPTION_CLASS} ${theme === 'dark' ? 'kv-nav-item--active' : ''}`}>
              <MoonIcon className="h-4 w-4" />
              Ciemny
            </button>
            <button type="button" role="menuitemradio" aria-checked={theme === 'light'} onClick={() => setTheme('light')} className={`${OPTION_CLASS} ${theme === 'light' ? 'kv-nav-item--active' : ''}`}>
              <SunIcon className="h-4 w-4" />
              Jasny
            </button>
          </div>

          {adminRole ? (
            <>
              <p className="kv-nav-muted px-1 pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-wider">Widok</p>
              <div className="flex gap-1">
                <span role="menuitemradio" aria-checked className={`${OPTION_CLASS} kv-nav-item--active`}>Publiczny</span>
                <Link role="menuitemradio" aria-checked={false} href="/admin/matches" onClick={onClose} className={OPTION_CLASS}>
                  Admin
                </Link>
              </div>
              <p className="kv-nav-muted px-1 pt-2 text-[12px]">Zalogowany jako {adminRole === 'ADMIN' ? 'admin' : 'edytor'}</p>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
