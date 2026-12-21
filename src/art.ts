import type { Color } from './store'
const paths = {
  note: '<path d="M8 4.5Q8 3 9.6 2.9l10-1.6Q21.5 1 21.5 3v13c0 5-8.2 6.7-8.2 2 0-2.6 3-4.1 5.5-3.9V7L10.5 8.4v9.2c0 5.3-8.6 7.2-8.6 2.1 0-2.6 3.3-4.4 6.1-4z"/>',
  pause:
    '<rect x="5" y="3" width="5" height="18" rx="1.9"/><rect x="14" y="3" width="5" height="18" rx="1.9"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="3" stroke="none"/><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke-width="2.6"/><path d="M12 15v3" stroke="white" stroke-width="2.4"/>',
  home: '<path d="M3 10.7 10.4 4a2.4 2.4 0 0 1 3.2 0l7.4 6.7c1.2 1.1.5 2.8-1 2.8h-1.3v5.8a2 2 0 0 1-2 2h-3v-5.5h-3.4v5.5h-3a2 2 0 0 1-2-2v-5.8H4c-1.5 0-2.2-1.7-1-2.8Z"/>',
  sound:
    '<path d="M2.8 8.4h3L11 4.1c.9-.8 2-.4 2 .9v14c0 1.3-1.1 1.7-2 .9l-5.2-4.3h-3c-.8 0-1.3-.6-1.3-1.3V9.7c0-.7.5-1.3 1.3-1.3Z"/><path d="M16 8.2q3 3.8 0 7.6M19.4 5q5.4 7 0 14" fill="none" stroke-width="2.1"/>',
  mute: '<path d="M2.8 8.4h3L11 4.1c.9-.8 2-.4 2 .9v14c0 1.3-1.1 1.7-2 .9l-5.2-4.3h-3c-.8 0-1.3-.6-1.3-1.3V9.7c0-.7.5-1.3 1.3-1.3Z"/><path d="m16.7 9.4 5.1 5.2m0-5.2-5.1 5.2" fill="none" stroke-width="2.2"/>',
  settings:
    '<path fill-rule="evenodd" d="M10 1h4l.7 2.9 1.9.8L19.1 3l2.8 2.8-1.6 2.6.8 1.9 2.4.7v3l-2.5.8-.8 1.9 1.4 2.1-2.8 2.8-2.3-1.4-2 .8-.6 2.2h-4L9.3 21l-2-.8L5 21.6l-2.8-2.8 1.5-2.3-.8-1.9L.5 14v-3l2.4-.7.8-1.9-1.6-2.6L4.9 3l2.5 1.7 1.9-.8ZM12 8a4.2 4.2 0 1 0 .01 8.4A4.2 4.2 0 0 0 12 8Z"/>',
  play: '<path d="M5 5.1q0-3.3 3.1-1.9l12.2 7q2.1 1.8 0 3.6l-12.2 7Q5 22.2 5 18.9Z"/>',
  stop: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="3.8"/>',
  mic: '<rect x="8" y="1.4" width="8" height="13.6" rx="4"/><path d="M4 10.4a8 8 0 0 0 16 0M12 18.4v4m-4 0h8" stroke-width="2.25" fill="none"/>',
  compass:
    '<circle cx="12" cy="12" r="10.4" fill="#14bdbc" stroke="#008897" stroke-width=".9"/><path d="M15.2 15.2 4.3 19.7 8.8 8.8Z" fill="#fff" stroke="#fff3ba"/><path d="M8.8 8.8 19.7 4.3 15.2 15.2Z" fill="#fc6343" stroke="#fff3ba"/><circle cx="12" cy="12" r="1.7" fill="#fff894" stroke="#ac4d24" stroke-width=".45"/>',
  talk: '<path d="M2 9c0-4 4-7 10-7s10 3 10 8.7c0 4.5-4 8-10 8h-2.8L4 22l1.2-5.3Q2 14 2 9Z"/><g stroke="none" fill="#fff8dc"><circle cx="7.1" cy="10.5" r="1.46"/><circle cx="12" cy="10.5" r="1.46"/><circle cx="16.9" cy="10.5" r="1.46"/></g>',
  book: '<path d="M2 4q6-2 10 1.5Q16 2 22 4v15q-5-2-10 1.4Q7 17 2 19Z"/><path d="M12 6v13" fill="none" stroke="#fff3cf" stroke-width="1.5"/>',
  next: '<path d="M7 4l9 8-9 8" stroke-width="4" fill="none"/>',
  back: '<path d="M17 4l-9 8 9 8" stroke-width="4" fill="none"/>',
  again:
    '<path d="M20.5 11a8.5 8.5 0 1 0-1.9 6.6" fill="none" stroke-width="3.3"/><path d="m14 11.5 7.8.5.1-7.7Z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" stroke-width="3.5"/>',
  check: '<path d="m4 12 5 5 11-11" stroke-width="3" fill="none"/>',
  star: '<path d="M10.8 2.4Q12 .3 13.2 2.4l2.5 5.15 5.7.86q2.2.3.6 2.07l-4.1 4.1 1 5.59q.38 2.36-1.7 1.27L12 18.7l-5.2 2.74q-2.08 1.09-1.7-1.27l1-5.59-4.1-4.1q-1.6-1.77.6-2.07l5.7-.86Z"/>',
  paw: '<ellipse cx="4.2" cy="10" rx="2.4" ry="3.1" transform="rotate(-25 4 10)"/><ellipse cx="19.8" cy="10" rx="2.4" ry="3.1" transform="rotate(25 20 10)"/><ellipse cx="9" cy="5.6" rx="2.3" ry="3.2"/><ellipse cx="15" cy="5.6" rx="2.3" ry="3.2"/><path d="M5.6 16.6c2-3.3 3.6-5.2 6.4-5.2s4.4 1.9 6.4 5.2c1.7 3.3-.7 5.6-3.1 4.9a10 10 0 0 0-6.6 0c-2.4.7-4.8-1.6-3.1-4.9Z"/>',
  flake:
    '<g fill="none" stroke-width="1.65">' +
    [0, 60, 120, 180, 240, 300]
      .map((a) => `<path transform="rotate(${a} 12 12)" d="M12 12V1M9.4 3l2.6 2.6L14.6 3M9 6l3 3 3-3"/>`)
      .join('') +
    '</g>',
}
export function icon(id: keyof typeof paths) {
  return `<svg class="icon i-${id}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width=".65">${paths[id]}</svg>`
}
export const colorHex = { red: '#ff2545', blue: '#016cff', yellow: '#ffbf0b' }
const palette = {
  blue: ['#89ffff', '#00b3ff', '#084ff5', '#0216a6', '#4aeeff', '#1536cf'],
  red: ['#ffd7f4', '#ff5389', '#ff143d', '#ab0028', '#ff826a', '#ce0026'],
  yellow: ['#fffece', '#fff463', '#ffc200', '#e67702', '#ffff53', '#ffa900'],
}
export function crystal(w: Color) {
  const c = palette[w]
  const facets = [
    ['86,11 36,14 56,30', 0, 2],
    ['86,11 56,30 116,30', 1, 0],
    ['86,11 116,30 136,14', 1, 3],
    ['36,14 6,52 56,30', 1, 3],
    ['136,14 116,30 166,52', 2, 3],
    ['6,52 34,55 56,30', 3, 2],
    ['34,55 56,30 86,56', 1, 3],
    ['56,30 86,56 116,30', 0, 1],
    ['86,56 116,30 138,55', 2, 1],
    ['116,30 138,55 166,52', 1, 3],
    ['6,52 34,55 86,120', 3, 1],
    ['34,55 86,120 59,56', 5, 3],
    ['86,120 59,56 86,56', 4, 5],
    ['86,56 86,120 113,56', 3, 1],
    ['86,120 113,56 138,55', 5, 2],
    ['138,55 86,120 166,52', 1, 3],
  ] as [string, number, number][]
  return `<span class="base"><i>${icon('flake')}</i></span><span class="gem-float"><svg class="crystal" viewBox="0 0 172 125" aria-hidden="true">
  <defs>${facets.map(([, a, b], i) => `<linearGradient id="${w}${i}" x1="${i % 2}" x2="${1 - (i % 2)}" y1="0" y2="1"><stop stop-color="${c[a]}"/><stop offset="1" stop-color="${c[b]}"/></linearGradient>`).join('')}</defs>
  <path d="M6 52 36 14 86 11 136 14 166 52 86 120Z" fill="${c[2]}" stroke="#fff" stroke-width="2"/>
  ${facets.map(([p], i) => `<polygon points="${p}" stroke="white" stroke-opacity="${i < 10 ? 0.59 : 0.23}" stroke-width=".85" fill="url(#${w}${i})"/>`).join('')}
  <path d="M6 52 36 14 86 11 136 14 166 52 M6 52 86 56 166 52M36 14 86 56 116 30" fill="none" stroke="#fff" stroke-width="1.6" opacity=".7"/>
  </svg><i class="glint"></i></span>`
}
export function micButton() {
  if (import.meta.env.MODE === 'portable')
    return `<button id="mic" aria-label="再听一次"><span class="wave"></span><span class="mic-ball">${icon('sound')}</span><span class="wave"></span></button>`
  return `<button id="mic" aria-label="语音指令" aria-pressed="false"><span class="wave"></span><span class="mic-ball">${icon('mic')}</span><span class="wave"></span></button>`
}

// Show the gesture once. It belongs to the target and has no hit area of its own.
export function showTap(target: HTMLElement) {
  if (target.querySelector('.tap-hint')) return
  const hint = document.createElement('span')
  hint.className = 'tap-hint'
  hint.setAttribute('aria-hidden', 'true')
  hint.innerHTML = `<svg viewBox="0 0 72 80" fill="#fffdf4" stroke="#237a82" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
    <path d="M13 17 7 12m14-2-1-6m12 9 4-6" stroke="#ffaf19" stroke-width="4"/>
    <path d="M24 48V23c0-9 13-9 13 0v14c1-7 11-7 12 1 3-5 10-3 10 3 5-4 10 0 9 7l-1 8q-1 8-8 13H33L15 52c-6-8 2-14 9-4Z"/>
    <path d="M37 37v7m12-6v7m10-4v6" stroke-width="2.4"/>
    <rect x="30" y="65" width="33" height="11" rx="5.5" fill="#3addc4"/>
  </svg>`
  hint.onanimationend = () => hint.remove()
  target.append(hint)
}
