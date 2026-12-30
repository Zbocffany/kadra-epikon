// Generuje lib/public/maps/polandVoivodeships.ts — gotowe ścieżki SVG 16 województw (mapa „Skąd pochodzą”).
// Źródło: public/maps/poland-voivodeships.geojson. Odwzorowanie poprzeczne Merkatora z południkiem 19° E
// (jak polskie mapy urzędowe), dopasowane do szerokości 600. Punkty zaokrąglone do 0,1 i przerzedzone
// (odstęp < 2 jednostki — przy szerokości do ~600 px niewidoczne) — plik kilka razy mniejszy od GeoJSON, bez d3 w przeglądarce.
// Zapisuje też parametry odwzorowania (`POLAND_MAP_PROJECTION`) — kropki miast na mapie Polski (Miasta → Ogólne → mapa)
// liczone w przeglądarce tym samym odwzorowaniem co ścieżki.
// Uruchomienie: node scripts/build-poland-voivodeships-map.mjs

import fs from 'node:fs'
import { geoPath, geoTransverseMercator } from 'd3-geo'

const WIDTH = 600
const PAD = 6
const MIN_STEP = 2

const geo = JSON.parse(fs.readFileSync('public/maps/poland-voivodeships.geojson', 'utf8'))
const projection = geoTransverseMercator().rotate([-19, 0]).fitWidth(WIDTH - PAD * 2, geo)
const [[x0, y0], [, y1]] = geoPath(projection).bounds(geo)
const height = Math.ceil(y1 - y0 + PAD * 2)
const dx = PAD - x0
const dy = PAD - y0

function ringPath(ring) {
  const points = []
  for (const coord of ring) {
    const [px, py] = projection(coord)
    const x = Math.round((px + dx) * 10) / 10
    const y = Math.round((py + dy) * 10) / 10
    const last = points[points.length - 1]
    if (last && Math.hypot(last[0] - x, last[1] - y) < MIN_STEP) continue
    points.push([x, y])
  }
  return `M${points.map(([x, y]) => `${x},${y}`).join('L')}Z`
}

const items = geo.features.map((feature) => {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
  const d = polygons.flatMap((polygon) => polygon.map(ringPath)).join('')
  const [cx, cy] = geoPath(projection).centroid(feature)
  return { name: feature.properties.nazwa, d, cx: Math.round((cx + dx) * 10) / 10, cy: Math.round((cy + dy) * 10) / 10 }
}).sort((a, b) => a.name.localeCompare(b.name, 'pl'))

const out = `// Wygenerowane przez scripts/build-poland-voivodeships-map.mjs — nie edytować ręcznie.
// 16 województw: nazwa (małe litery, jak w bazie po zmianie wielkości liter), ścieżka SVG, środek (do etykiet).

export const POLAND_MAP_WIDTH = ${WIDTH}
export const POLAND_MAP_HEIGHT = ${height}

// Odwzorowanie ścieżek: geoTransverseMercator().rotate([rotate, 0]).scale(scale).translate(translate) — punkt [lon, lat]
// trafia w układ współrzędnych ścieżek (z marginesem).
export const POLAND_MAP_PROJECTION = ${JSON.stringify({ rotate: -19, scale: projection.scale(), translate: [projection.translate()[0] + dx, projection.translate()[1] + dy] })}

export type VoivodeshipShape = { name: string; d: string; cx: number; cy: number }

export const VOIVODESHIP_SHAPES: readonly VoivodeshipShape[] = ${JSON.stringify(items, null, 2)}
`
fs.mkdirSync('lib/public/maps', { recursive: true })
fs.writeFileSync('lib/public/maps/polandVoivodeships.ts', out)
console.log('height', height, 'bytes', out.length)
