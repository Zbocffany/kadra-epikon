import Link from 'next/link'

/**
 * Przełącznik trybu widoku ADMIN ↔ PUBLIC. Aktywny tryb wygląda jak dawny
 * badge `[ADMIN]`; tryb nieaktywny to link. Renderowany w obu belkach —
 * admina i publicznej (dla zalogowanych) — żeby jednym kliknięciem
 * przechodzić między panelem edycji a widokiem publicznym.
 * Wspólny element nawigacji (nie część panelu admina), więc może go używać część publiczna.
 */
export function ViewModeToggle({
  currentMode,
  role,
}: {
  currentMode: 'ADMIN' | 'PUBLIC'
  role: string
}) {
  const activeClass =
    'rounded-md border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-xs font-semibold text-neutral-200'
  const inactiveClass =
    'rounded-md border border-neutral-700 bg-neutral-900/40 px-2 py-0.5 text-xs font-semibold text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200'

  return (
    <span className="ml-1 inline-flex items-center gap-1">
      {currentMode === 'ADMIN' ? (
        <span className={activeClass} title={`Zalogowany jako ${role}`}>
          ADMIN
        </span>
      ) : (
        <Link href="/admin/matches" className={inactiveClass} title="Przejdź do panelu admina">
          ADMIN
        </Link>
      )}
      {currentMode === 'PUBLIC' ? (
        <span className={activeClass}>PUBLIC</span>
      ) : (
        <Link href="/" className={inactiveClass} title="Przejdź do widoku publicznego">
          PUBLIC
        </Link>
      )}
    </span>
  )
}
