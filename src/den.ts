import { Activity, button, carry, over, shuffle, toy } from './activity'
import type { Toy } from './catalog'
import { flash, get, on, play } from './scene'
import type { Session } from './scene'
import { chime, instrument, say } from './sound'
import { burst, center } from './fx'
import { showIllustrations } from './illustrations'
import { icon } from './art'

export function den(s: Session) {
  const face = s.chapter === 0,
    wash = s.chapter === 1
  const a = new Activity(s, 'den', face || wash ? 3 : 4)
  const picture = get('.scene-surface')
  const bed = document.createElement('div')
  bed.className = 'bed'
  picture.append(bed)
  const body = ['nose', 'ear', 'paw']
  const gifts: Toy[] = wash ? ['soap', 'towel', 'toothbrush'] : ['book', 'pillow', 'teddy']
  bed.innerHTML = `
      <i class="night-sparkles">${icon('star')}${icon('star')}${icon('star')}</i>
      <span class="zzz">z Z z</span>
      ${body
        .concat(['ear', 'paw'])
        .map(
          (b, i) =>
            `<button aria-label="${b}" data-body="${b}" class="spot spot-${i}" ${face ? '' : 'disabled'}></button>`,
        )
        .join('')}
      <div class="suds">${Array.from({ length: 13 }, (_, i) => `<i style="--n:${i};--size:${3 + (i % 4)}%;left:${36 + ((i * 7) % 27)}%;top:${60 + ((i * 5) % 12)}%"></i>`).join('')}</div>
      <div id="held"></div>`
  if (!face)
    a.stage.innerHTML = `<div class="pieces">${shuffle(gifts)
      .map((t) => button(t))
      .join('')}</div>`
  const spots = Array.from(play.querySelectorAll<HTMLElement>('.spot'))
  const piece = (id: Toy) => get('[data-toy="' + id + '"]')
  function ask() {
    if (a.index === a.total) {
      a.finish(face ? 'end-body' : wash ? 'end-clean' : 'end-night')
      return
    }
    if (face) {
      const part = body[a.index]
      a.ask('q-' + part, 'w-' + part, spots[a.index])
    } else if (!wash && a.index === 3) {
      a.stage.innerHTML = `<button id="night" aria-label="关灯"><i class="moon"></i>${icon('star')}</button>`
      showIllustrations('den', ['dream'])
      a.ask('q-off', 'w-night', get('#night'))
      on('#night', () => {
        if (a.busy) return
        play.classList.add('asleep')
        a.yes(
          get('#night'),
          'w-night',
          () => {
            a.stage.replaceChildren()
            ask()
          },
          1450,
        )
      })
    } else {
      const id = gifts[a.index]
      const q = wash ? ['wash', 'towel', 'brush'][a.index] : id
      a.ask('q-' + q, 'w-' + id, piece(id), id)
    }
  }
  if (face)
    for (const spot of spots) {
      const id = spot.dataset.body!
      spot.onclick = () => {
        if (s.finished) {
          flash(spot, '#ff83b2', 12, 'heart')
          void say('w-' + id)
          return
        }
        if (a.busy) return
        if (id !== body[a.index]) {
          a.tryAgain(spot, 'w-' + id)
          return
        }
        instrument('hop')
        burst(center(spot), '#ff598b', 12, 'heart')
        spot.classList.add('touched')
        a.yes(spot, 'w-' + id, ask, 1130)
      }
    }
  if (!face)
    for (const id of gifts) {
      const item = piece(id) as HTMLButtonElement
      carry(item, (p) => {
        if (a.busy || item.disabled) return
        if (p && !over(bed, p, 30)) {
          a.repeat()
          return
        }
        if (gifts[a.index] !== id) {
          a.tryAgain(item, 'w-' + id)
          return
        }
        item.disabled = true
        const offered = document.createElement('span')
        offered.className = 'offered gift-' + id
        offered.innerHTML = toy(id)
        get('#held').append(offered)
        if (wash) {
          instrument('water')
          play.classList.toggle('bubbles', id === 'soap')
        } else chime('pop')
        const reply = wash ? ['w-wash', 'w-dry', 'w-brush'][a.index] : 'w-' + id
        a.yes(offered, reply, ask, wash ? 1580 : 1220)
      })
    }
  ask()
}
