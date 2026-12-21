import { eyes } from './expressions'
import { state, save } from './store'
import { on, get, flash, play } from './scene'
import type { Session } from './scene'
import { chime } from './sound'
import { narration } from './cues'
import { burst, center } from './fx'
import { icon } from './art'

const stops = [
  ['rabbit', '小兔子', 'Rabbit!'],
  ['strawberry', '草莓小屋', 'Strawberry!'],
  ['dog', '布布的小屋', 'Dog!'],
  ['sing', '星星剧场', 'Twinkle, twinkle!'],
  ['water', '溪流', 'Water!'],
  ['helloThere', '听听怎么玩', 'Hello!'],
]
function entry(level: 'magic' | 'rescue') {
  const won = state.progress.wins[level] > 0
  const txt = level === 'magic' ? 'Magic' : 'Rescue'
  return `<button class="gate ${level}" id="${level}" aria-label="${level === 'magic' ? '冰雪魔法 Magic' : '小狗救援 Rescue'}">
    <span class="map-label big ${level}">${icon('play')}${txt}${won ? '<i class="badge">' + icon('star') + '</i>' : ''}</span>
  </button>`
}
export function mapScene(s: Session) {
  play.innerHTML = `<div class="world">
    ${eyes('mapPup')}${eyes('mapGirl')}${eyes('tallPup')}${eyes('tallGirl')}
    <i class="beacon"></i><i class="wand"></i><i class="falls"></i>
    <i class="glint gemTip"></i><i class="glint starTip"></i><i class="glint lightTip"></i>
    ${entry('magic')}${entry('rescue')}
    <button class="friend" id="bubu" aria-label="和布布去救援"></button>
    <button class="friend" id="lumi" aria-label="和露米变魔法"></button>
    ${stops.map(([key, label]) => `<button class="secret" id="${key}" aria-label="${label}"></button>`).join('')}
    </div><div class="peek" aria-live="polite" lang="en"></div>`
  for (const name of ['magic', 'rescue'] as const) {
    on('#' + name, () => s.navigate(name))
    on(name === 'magic' ? '#lumi' : '#bubu', () => s.navigate(name))
  }
  const peek = get('.peek')
  let hide = () => {}
  for (const [key, , word] of stops) {
    const btn = get('#' + key)
    btn.onclick = () => {
      const first = !state.progress.discoveries.includes(key)
      if (first) {
        state.progress.discoveries.push(key)
        save()
      }
      const c = center(btn)
      burst(
        c,
        key === 'strawberry' ? '#ff547d' : '',
        14,
        key === 'dog' || key === 'strawberry' ? 'heart' : 'star',
      )
      chime(key === 'sing' ? 'star' : 'pop')
      void narration(key, key === 'helloThere' ? 'map-zh' : key + '-zh', first || key === 'helloThere')
      peek.textContent = word
      const margin = ((peek.offsetWidth / 2 + 15) / play.clientWidth) * 100
      peek.style.left = Math.max(margin, Math.min(100 - margin, (c.x / play.clientWidth) * 100)) + '%'
      peek.style.top = (key === 'helloThere' ? 24 : Math.max(14, (c.y / play.clientHeight) * 100 - 9)) + '%'
      peek.classList.add('show')
      flash(peek, '#ffde5e', 6)
      hide()
      hide = s.after(
        key === 'helloThere' ? 5300 : first || state.language === 'bilingual' ? 4300 : 2300,
        () => peek.classList.remove('show'),
      )
    }
  }
  // Preheat only the visuals. No speech model or microphone is needed to play.
  if (import.meta.env.MODE !== 'portable')
    s.after(600, () => {
      for (const name of ['castle', 'jeep', 'snow', 'penguins']) {
        const img = new Image()
        img.src = './art/' + name + '.webp'
      }
    })
}
