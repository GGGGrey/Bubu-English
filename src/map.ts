import { eyes } from './expressions'
import { state } from './store'
import { on, get, flash, play } from './scene'
import type { Session } from './scene'
import { guide, places } from './catalog'
import { say } from './sound'
import { icon } from './art'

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
    ${places
      .map((name) => {
        const [id, short, full] = guide[name]
        const done = state.progress.chapters[name].filter(Boolean).length
        return `<button class="secret destination destination-${name}" id="${id}" data-place="${name}" aria-label="${full} ${short}">
        <span class="map-label big">${icon('play')}${short}${done ? '<i class="badge">' + icon('star') + '</i>' : ''}</span>
      </button>`
      })
      .join('')}
    <button class="secret" id="helloThere" aria-label="听听怎么玩"></button>
    </div><div class="peek" aria-live="polite" lang="en"></div>
    <button id="journey" class="round" aria-label="主题路线，和布布一起玩">${icon('compass')}</button>
    <button id="shelf" aria-label="星星书，绘本、选关和贴纸" class="round">${icon('book')}${icon('star')}</button>`
  for (const name of ['magic', 'rescue'] as const) {
    on('#' + name, () => s.navigate(name))
    on(name === 'magic' ? '#lumi' : '#bubu', () => s.navigate(name))
  }
  for (const name of places) {
    const id = guide[name][0]
    on('#' + id, () => s.navigate(name))
  }
  on('#journey', () => s.navigate('path', state.progress.lastTrail))
  on('#shelf', () => s.navigate('library'))
  let hide = () => {}
  on('#helloThere', () => {
    const peek = get('.peek')
    flash(get('#helloThere'))
    void say('helloThere', 'map-pick', ...(state.language === 'english' ? [] : ['map-pick-zh']))
    peek.textContent = 'Hello!'
    peek.classList.add('show')
    hide()
    hide = s.after(2100, () => peek.classList.remove('show'))
  })
}
