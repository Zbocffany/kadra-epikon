import Link from 'next/link'
import AdminListLayout from '@/components/admin/AdminListLayout'
import { getAdminActivityCheck, getAdminCityCoordinatesCheck, getAdminStadiumCheck } from '@/lib/db/checks'
import { ACTIVITY_DEFAULTS, ACTIVITY_LISTS, type ActivityCheck } from '@/lib/admin/activityCheck'
import { STADIUM_CHECK_LISTS, type StadiumCheckRow } from '@/lib/admin/stadiumCheck'
import { CITY_COORDINATES_CHECK_LISTS, type CityCoordinatesCheckRow } from '@/lib/admin/cityCoordinatesCheck'

// Kontrole danych: każda kontrola to osobna karta z liczbą rzeczy do przejrzenia przy domyślnych ustawieniach.
export default async function AdminChecksPage() {
  let activity: ActivityCheck | null = null
  let stadiums: StadiumCheckRow[] | null = null
  let cities: CityCoordinatesCheckRow[] | null = null
  let fetchError: string | null = null

  try {
    const [activityCheck, stadiumCheck, cityCheck] = await Promise.all([
      getAdminActivityCheck(ACTIVITY_DEFAULTS.activeOver, ACTIVITY_DEFAULTS.inactiveUpto),
      getAdminStadiumCheck(),
      getAdminCityCoordinatesCheck(),
    ])
    activity = activityCheck
    stadiums = stadiumCheck
    cities = cityCheck
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Unknown error'
  }

  return (
    <AdminListLayout title="Kontrole" breadcrumb="Admin" fetchError={fetchError} maxWidthClass="max-w-4xl">
      {activity && (
        <Link
          href="/admin/checks/activity"
          className="block rounded-xl border border-neutral-800 bg-neutral-950 px-5 py-4 transition-colors hover:bg-neutral-900"
        >
          <h2 className="text-lg font-semibold text-neutral-100">Aktywność piłkarzy</h2>
          <p className="mt-1 text-sm text-neutral-400">
            Czy znacznik „Aktywna osoba” (jeszcze gra w piłkę, na dowolnym poziomie) zgadza się z wiekiem i rolami osoby.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {ACTIVITY_LISTS.map((list) => {
              const count = activity.rows.filter((row) => row.list === list.key).length
              return (
                <li key={list.key} className="flex items-center gap-2 text-neutral-300">
                  <span className={count > 0 ? 'min-w-8 font-semibold text-amber-300 light:text-amber-700' : 'min-w-8 text-neutral-500'}>{count}</span>
                  <span>{list.label}</span>
                </li>
              )
            })}
          </ul>
        </Link>
      )}
      {stadiums && (
        <Link
          href="/admin/checks/stadiums"
          className="mt-4 block rounded-xl border border-neutral-800 bg-neutral-950 px-5 py-4 transition-colors hover:bg-neutral-900"
        >
          <h2 className="text-lg font-semibold text-neutral-100">Stadiony</h2>
          <p className="mt-1 text-sm text-neutral-400">
            Czy miasto meczu zgadza się z miastem stadionu, czy długie nazwy mają krótkie i czy każdy stadion ma mecze.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {STADIUM_CHECK_LISTS.map((list) => {
              const count = stadiums.filter((row) => row.list === list.key).length
              return (
                <li key={list.key} className="flex items-center gap-2 text-neutral-300">
                  <span className={count > 0 ? 'min-w-8 font-semibold text-amber-300 light:text-amber-700' : 'min-w-8 text-neutral-500'}>{count}</span>
                  <span>{list.label}</span>
                </li>
              )
            })}
          </ul>
        </Link>
      )}
      {cities && (
        <Link
          href="/admin/checks/cities"
          className="mt-4 block rounded-xl border border-neutral-800 bg-neutral-950 px-5 py-4 transition-colors hover:bg-neutral-900"
        >
          <h2 className="text-lg font-semibold text-neutral-100">Współrzędne miast</h2>
          <p className="mt-1 text-sm text-neutral-400">
            Czy miasta meczów i miasta urodzenia reprezentantów Polski mają współrzędne (bez nich nie ma ich na mapach).
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {CITY_COORDINATES_CHECK_LISTS.map((list) => {
              const count = cities.filter((row) => row.list === list.key).length
              return (
                <li key={list.key} className="flex items-center gap-2 text-neutral-300">
                  <span className={count > 0 ? 'min-w-8 font-semibold text-amber-300 light:text-amber-700' : 'min-w-8 text-neutral-500'}>{count}</span>
                  <span>{list.label}</span>
                </li>
              )
            })}
          </ul>
        </Link>
      )}
    </AdminListLayout>
  )
}
