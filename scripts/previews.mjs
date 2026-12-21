// Optional authoring command. Commit these small files so builds need no image tools.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('src/previews', { recursive: true })
for (const [name, size, quality, format] of [
  ['hello', 704, 66, 'webp'],
  ['meadow', 558, 54, 'jpg'],
  ['map', 576, 38, 'jpg'],
  ['tall', 576, 38, 'jpg'],
  ['castle', 448, 36, 'jpg'],
  ['castle-tall', 448, 36, 'jpg'],
  ['snow', 420, 31, 'jpg'],
  ['jeep', 432, 34, 'webp'],
  ['penguins', 432, 34, 'webp'],
  ['grove', 390, 36, 'jpg'],
  ['bakery', 390, 36, 'jpg'],
  ['brook', 390, 36, 'jpg'],
  ['den', 390, 36, 'jpg'],
  ['concert', 390, 36, 'jpg'],
  ['dream', 390, 36, 'jpg'],
  ['picnic', 406, 39, 'jpg'],
  ['friends', 354, 40, 'webp'],
  ['things', 354, 40, 'webp'],
  ['extra', 354, 40, 'webp'],
]) {
  execFileSync('magick', [
    `public/art/${name}.webp`,
    '-resize',
    `${size}x${size}>`,
    '-strip',
    '-sampling-factor',
    '4:2:0',
    '-define',
    'webp:method=6',
    '-quality',
    String(quality),
    `src/previews/${name}.${format}`,
  ])
}
