import { Activity, carry, label, over, shuffle, toy } from './activity'
import { get, on, play } from './scene'
import type { Session } from './scene'
import { instrument, say } from './sound'
import type { Toy } from './catalog'
import { discover, state } from './store'

const menus: Record<string, Toy> = { rabbit: 'carrot', cat: 'fish', squirrel: 'acorn' }
const teams: Toy[][] = [
  ['rabbit', 'cat', 'duck'],
  ['bird', 'frog', 'squirrel'],
  ['rabbit', 'cat', 'squirrel'],
]
export function grove(s: Session) {
  const a = new Activity(s, 'grove', 3)
  const hide = s.chapter === 1,
    feed = s.chapter === 2
  const team = teams[s.chapter]
  const positions = shuffle(team)
  const order = state.progress.chapters.grove[s.chapter] ? shuffle(team) : team
  a.stage.innerHTML = `<div class="clearings">${positions
    .map(
      (id) =>
        `<button class="critter" data-animal="${id}" aria-label="${label(id)}">
      <i class="friend-shadow"></i>
      <span class="pet">${toy(id)}</span>
      ${!feed ? toy('bush') : '<span class="eaten"></span>'}
    </button>`,
    )
    .join('')}</div><div class="snack"></div>`
  const node = (id: Toy) => get('[data-animal="' + id + '"]')
  const snack = get('.snack')
  function ask() {
    if (a.index === 3) {
      play.classList.remove('hidden-friends')
      a.finish(['end-friends', 'end-peek', 'end-feed'][s.chapter])
      return
    }
    const id = order[a.index]
    const who = node(id)
    if (feed) {
      const food = menus[id]
      snack.innerHTML = `<button class="snack-item" aria-label="${label(food)}">${toy(food)}</button>`
      const piece = get('.snack-item')
      carry(piece, (p) => {
        if (a.busy) return
        const target = p ? positions.find((k) => over(node(k), p, 6)) : id
        if (target) select(target)
        else a.repeat()
      })
    }
    if (hide) play.classList.add('hidden-friends')
    a.ask((feed ? 'feed-' : 'q-') + id, 'w-' + id, who, id, () => {
      who.classList.add('peek-out')
      if (feed) snack.classList.add('ready')
    })
  }
  function select(id: Toy) {
    if (s.finished) {
      instrument('hop')
      void say('hi-' + id)
      return
    }
    if (a.busy) return
    const el = node(id)
    if (id !== order[a.index]) {
      el.classList.add('peek-out')
      a.tryAgain(el, 'w-' + id)
      s.after(950, () => {
        if (!el.classList.contains('clue')) el.classList.remove('peek-out')
      })
      return
    }
    el.classList.add('met')
    instrument('hop')
    if (feed) {
      const food = menus[id]
      discover(food)
      get('.eaten', el).innerHTML = toy(food)
      snack.replaceChildren()
      snack.classList.remove('ready')
    }
    a.yes(el, feed ? 'w-' + menus[id] : 'hi-' + id, ask, feed ? 1120 : 1780)
  }
  for (const id of team) on('[data-animal="' + id + '"]', () => select(id))
  if (hide) {
    a.busy = true
    s.phrase('Peekaboo!')
    void say('end-peek')
    s.after(2100, ask)
  } else ask()
}
