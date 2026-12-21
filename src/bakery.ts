import { Activity, button, carry, over, shuffle, toy } from './activity'
import type { Toy } from './catalog'
import { get, play } from './scene'
import type { Session } from './scene'
import { instrument, chime, say } from './sound'
import { state } from './store'

const recipes: Toy[][] = [
  ['apple', 'banana', 'strawberry'],
  ['banana', 'strawberry', 'milk'],
  ['strawberry', 'strawberry', 'strawberry'],
]
const dishes = ['bowl', 'shake', 'cake'] as const
export function bakery(s: Session) {
  const a = new Activity(s, 'bakery', 4)
  const cake = s.chapter === 2,
    shake = s.chapter === 1
  const dish = dishes[s.chapter]
  const recipe = recipes[s.chapter]
  const order = state.progress.chapters.bakery[s.chapter] && !cake && !shake ? shuffle(recipe) : recipe
  const choices = shuffle(recipe)
  a.stage.innerHTML = `<button id="dish" aria-label="${['搅拌水果', '摇一摇奶昔', '吹蜡烛'][s.chapter]}">
    <span class="vessel"><i class="rim"></i><span class="toppings"></span>
    <span class="china"><i></i><i></i><i></i></span>${cake ? '<i class="candle"><i></i></i>' : ''}</span>
    <span class="made">${toy(dish)}</span>
    <i class="swirl"></i>
    </button>
    <div class="pieces">${choices.map((id, i) => button(id, 'piece', 'item' + i)).join('')}</div>`
  const bowl = get('#dish')
  const pieces = Array.from(play.querySelectorAll<HTMLButtonElement>('.piece'))
  function ask() {
    const i = a.index
    if (i === 3) {
      play.classList.add('stir')
      const cue = ['mix', 'shake', 'blow'][s.chapter]
      a.ask('q-' + cue, shake ? 'w-shaking' : 'w-' + cue, bowl)
      return
    }
    const wanted = order[i]
    const piece = pieces.find((el, j) => !el.disabled && choices[j] === wanted)!
    const cue = cake ? ['q-cake', 'q-more', 'q-more'][i] : 'q-' + wanted
    a.ask(cue, 'w-' + wanted, piece, wanted)
  }
  for (const [i, el] of pieces.entries()) {
    const item = choices[i]
    carry(el, (p) => {
      if (a.busy || s.finished || el.disabled || a.index === 3) return
      if (p && !over(bowl, p, Math.min(innerWidth * 0.18, 125))) {
        a.repeat()
        return
      }
      if (order[a.index] !== item) {
        a.tryAgain(el, 'w-' + item)
        return
      }
      el.disabled = true
      const pos = a.index
      const top = document.createElement('span')
      top.className = 'topping top-' + pos
      top.innerHTML = toy(item)
      get('.toppings').appendChild(top)
      const from = el.getBoundingClientRect(),
        to = top.getBoundingClientRect()
      const dx = from.x + from.width / 2 - to.x - to.width / 2,
        dy = from.y + from.height / 2 - to.y - to.height / 2
      if (!p && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        top.animate(
          [
            { translate: dx + 'px ' + dy + 'px', rotate: '-32deg' },
            { translate: dx * 0.45 + 'px ' + (dy * 0.32 - 40) + 'px', rotate: '15deg' },
            { translate: '0 0', rotate: '0deg' },
          ],
          { duration: 480, easing: 'ease-out' },
        )
      if (item === 'milk') play.classList.add('poured')
      instrument(item === 'milk' ? 'pour' : 'water')
      const spoken = cake ? ['w-one', 'w-two', 'w-three'][pos] : 'w-' + item
      a.yes(bowl, spoken, ask)
    })
  }
  carry(bowl, () => {
    if (s.finished) {
      void say('w-' + dish)
      return
    }
    if (a.busy) return
    if (a.index < 3) {
      a.repeat()
      return
    }
    play.classList.add('mixing')
    instrument('pour')
    a.yes(
      bowl,
      'w-' + ['mix', 'shaking', 'blow'][s.chapter],
      () => {
        play.classList.add('served')
        chime('pop')
        a.finish('end-' + dish)
      },
      1170,
    )
  })
  ask()
}
