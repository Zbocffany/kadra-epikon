import { KvPageHeader } from '@/components/kadra-v2/KadraV2Parts'

// Karta Serie (passy: zwycięstw, meczów bez porażki, z golem…) — na razie pusta strona z tytułem; miejsce w menu
// zarezerwowane (decyzja użytkownika 2026-12-14, razem z kartą Okrągłe liczby).
export default function PublicStreaksPage() {
  return (
    <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
      <div className="mx-auto max-w-[80rem]">
        <KvPageHeader title="Serie" />
      </div>
    </main>
  )
}
