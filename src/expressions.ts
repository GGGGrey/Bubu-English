// Deliberately short, staggered hand-drawn blinks. Coordinates refer to each
// illustration's own artboard, including its transparent margins.
type Eye = [number, number, number, number, number]
type Pose = [number, number, Eye, Eye]
const poses: Record<string, Pose> = {
  mapPup: [1672, 941, [667, 454, 21, 19, -27], [721, 431, 15, 17, -26]],
  mapGirl: [1672, 941, [955, 421, 18, 19, 25], [1006, 445, 21, 20, 24]],
  tallPup: [941, 1672, [310, 694, 24, 23, -27], [369, 670, 17, 21, -26]],
  tallGirl: [941, 1672, [597, 664, 22, 23, 16], [663, 686, 23, 25, 20]],
  iceGirl: [1448, 1086, [331, 336, 37, 32, -20], [405, 304, 22, 30, -24]],
  iceTallGirl: [941, 1672, [254, 545, 32, 27, -18], [324, 517, 19, 26, -23]],
  carPup: [1536, 1024, [660, 232, 52, 49, -17], [775, 195, 30, 42, -25]],
}
export function eyes(id: keyof typeof poses) {
  const [w, h, a, b] = poses[id]
  const girl = id.endsWith('Girl')
  const fill = girl ? '#ffbb99' : '#ea8936',
    shade = girl ? '#ee926c' : '#c76521'
  const ink = girl ? '#40192b' : '#5a2b1b'
  return `<svg aria-hidden="true" class="eyes ${id} ${girl ? 'human' : 'pup'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><radialGradient id="lid${id}"><stop stop-color="${fill}" offset=".27"/>
      <stop stop-color="${shade}" offset=".76"/><stop stop-color="${fill}" stop-opacity="0" offset="1"/></radialGradient></defs>
    ${[a, b]
      .map(
        (
          [x, y, rx, ry, d],
          i,
        ) => `<g transform="translate(${x},${y}) rotate(${d}) scale(${rx / 20},${ry / 20})">
      <ellipse rx="26" ry="26" fill="url(#lid${id})"/>
      <path d="M-20 7 Q0 -14 20 7 Q0 -5 -20 7" fill="${ink}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      ${girl ? `<path transform="scale(${i ? 1 : -1},1)" d="M12 2q8 3 12-2M15 4q7 4 11 1" stroke="${ink}" stroke-width="2" stroke-linecap="round" fill="none"/>` : ''}
    </g>`,
      )
      .join('')}
  </svg>`
}
