'use client'

import { useSyncExternalStore } from 'react'

export type ThemeMode = 'dark' | 'light'

const STORAGE_KEY = 'kadra-theme'

// Motyw żyje w klasie <html> (ustawianej też przez skrypt przed hydratacją) — komponent ją obserwuje,
// zamiast kopiować do stanu w efekcie. Na serwerze zawsze ciemny.
function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

function readTheme(): ThemeMode {
  return document.documentElement.classList.contains('theme-light') ? 'light' : 'dark'
}

function readServerTheme(): ThemeMode {
  return 'dark'
}

export function applyTheme(nextTheme: ThemeMode) {
  const root = document.documentElement
  root.classList.remove('theme-light', 'theme-dark')
  root.classList.add(nextTheme === 'light' ? 'theme-light' : 'theme-dark')
  localStorage.setItem(STORAGE_KEY, nextTheme)
}

// Bieżący motyw + zmiana (np. menu ustawień w publicznej belce).
export function useThemeMode(): { theme: ThemeMode; setTheme: (theme: ThemeMode) => void } {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, readServerTheme)
  return { theme, setTheme: applyTheme }
}

// className: wygląd przycisku (domyślnie jak w adminie; publiczna belka podaje własny).
const DEFAULT_CLASS = 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-neutral-700 bg-neutral-900 text-sm text-neutral-200 hover:bg-neutral-800'

export default function ThemeToggle({ className = DEFAULT_CLASS }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, readServerTheme)

  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={() => applyTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Przelacz na tryb jasny' : 'Przelacz na tryb ciemny'}
      title={isDark ? 'Tryb jasny' : 'Tryb ciemny'}
      className={className}
    >
      <span aria-hidden="true">{isDark ? '☀' : '☾'}</span>
    </button>
  )
}
