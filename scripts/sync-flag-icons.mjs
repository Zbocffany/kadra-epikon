// Kopiuje flagi z pakietu flag-icons do public/flags/4x3 (tylko kody z lib/flags/fifaFlagMap.ts).
//
// Flagi z herbami (SVG > RASTER_THRESHOLD_BYTES, np. Serbia 182 KB, Meksyk 85 KB) zamienia na małe WebP:
// pokazujemy flagi najwyżej w rozmiarze ~30–45 px, więc obrazek 128×96 wygląda tak samo, a waży 1–3 KB.
// Lista takich flag trafia do lib/flags/rasterFlagCodes.ts (getFlagAssetPath wybiera po niej rozszerzenie).
//
// Uwaga: /flags/* jest serwowane z długim cache (next.config.ts). Zmiana treści flagi pod tym samym adresem
// nie dotrze do przeglądarek, które już ją mają — przy aktualizacji flag zmień katalog (FLAGS_DIR i ścieżkę
// w getFlagAssetPath), np. 4x3 → 4x3-v2.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const sourceDir = path.join(rootDir, 'node_modules', 'flag-icons', 'flags', '4x3')
// Własne flagi spoza flag-icons (ZSRR, WNP) — używane, gdy pakiet nie ma danego kodu.
const customDir = path.join(rootDir, 'scripts', 'flags-custom', '4x3')
const FLAGS_DIR = '4x3'
const targetDir = path.join(rootDir, 'public', 'flags', FLAGS_DIR)
const mappingFile = path.join(rootDir, 'lib', 'flags', 'fifaFlagMap.ts')
const rasterListFile = path.join(rootDir, 'lib', 'flags', 'rasterFlagCodes.ts')

const RASTER_THRESHOLD_BYTES = 10_000
const RASTER_WIDTH = 128
const RASTER_HEIGHT = 96

if (!existsSync(sourceDir)) {
  throw new Error(`Missing source flags directory: ${sourceDir}`)
}

rmSync(targetDir, { recursive: true, force: true })
mkdirSync(targetDir, { recursive: true })

const mappingSource = readFileSync(mappingFile, 'utf8')
// Tylko wpisy mapy FIFA → flaga (np. `  POL: 'pl',`), nie inne napisy w pliku.
const assetCodes = [...mappingSource.matchAll(/^\s+'?[A-Z0-9_]+'?: '([a-z0-9-]+)'/gm)]
  .map((match) => match[1])
  .filter((code, index, allCodes) => allCodes.indexOf(code) === index)

const rasterCodes = []
let svgBytes = 0
let rasterBytes = 0

for (const code of assetCodes) {
  const packageFile = path.join(sourceDir, `${code}.svg`)
  const sourceFile = existsSync(packageFile) ? packageFile : path.join(customDir, `${code}.svg`)

  if (!existsSync(sourceFile)) {
    throw new Error(`Missing source flag asset: ${code}.svg (ani w flag-icons, ani w ${customDir})`)
  }

  const size = statSync(sourceFile).size
  if (size > RASTER_THRESHOLD_BYTES) {
    const targetFile = path.join(targetDir, `${code}.webp`)
    await sharp(sourceFile, { density: 96 })
      .resize(RASTER_WIDTH, RASTER_HEIGHT, { fit: 'fill' })
      .webp({ quality: 85, effort: 6 })
      .toFile(targetFile)
    rasterCodes.push(code)
    rasterBytes += statSync(targetFile).size
  } else {
    copyFileSync(sourceFile, path.join(targetDir, `${code}.svg`))
    svgBytes += size
  }
}

rasterCodes.sort()
writeFileSync(
  rasterListFile,
  [
    '// Wygenerowane przez scripts/sync-flag-icons.mjs (npm run sync:flags) — nie edytować ręcznie.',
    `// Flagi z herbami (SVG > ${RASTER_THRESHOLD_BYTES / 1000} KB) leżą w public/flags/${FLAGS_DIR} jako WebP ${RASTER_WIDTH}×${RASTER_HEIGHT}.`,
    `export const RASTER_FLAG_CODES: ReadonlySet<string> = new Set([${rasterCodes.map((code) => `'${code}'`).join(', ')}])`,
    '',
  ].join('\n')
)

console.log(`Copied ${assetCodes.length - rasterCodes.length} flag SVGs (${Math.round(svgBytes / 1024)} KB)`)
console.log(`Rasterized ${rasterCodes.length} heavy flags to WebP (${Math.round(rasterBytes / 1024)} KB): ${rasterCodes.join(', ')}`)
