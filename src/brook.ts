import { Activity, button, carry, over, shuffle, toy } from './activity'
import type { Session } from './scene'
import { get, play } from './scene'
import { instrument, say } from './sound'
import { state } from './store'
import { burst, center } from './fx'
const numbers = ['one', 'two', 'three']
export function brook(s: Session) {
  if (s.chapter === 0) ducks(s)
  if (s.chapter === 1) fish(s)
  if (s.chapter === 2) hop(s)
}
function ducks(s: Session) {
  const a = new Activity(s, 'brook', 4)
  a.stage.innerHTML = `<button id="boat" aria-label="小船" class="ripples">
    ${toy('boat')}<span class="boat-friends"></span><span class="front-edge">${toy('boat')}</span><span class="passengers"></span></button>
    <div class="flock">${numbers.map((n, i) => button('duck', 'duckling ripples duck-' + i, n)).join('')}</div>`
  const boat = get('#boat')
  const birds = Array.from(play.querySelectorAll<HTMLButtonElement>('.duckling'))
  function ask() {
    if (a.index < 3) {
      const number = numbers[a.index]
      a.ask(
        'q-' + number,
        'w-' + number,
        birds.find((el) => !el.disabled)!,
        'duck',
      )
    } else {
      play.classList.add('full')
      a.ask('q-sail', 'go', boat, 'boat')
    }
  }
  for (const el of birds)
    carry(el, (p) => {
      if (a.busy || el.disabled) return
      if (p && !over(boat, p, 80)) {
        a.repeat()
        return
      }
      el.disabled = true
      const bird = document.createElement('span')
      bird.innerHTML = toy('duck')
      get('.boat-friends').appendChild(bird)
      const r = el.getBoundingClientRect(),
        dest = bird.getBoundingClientRect()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !p) {
        const x = r.x - dest.x,
          y = r.y - dest.y
        bird.animate(
          [
            { translate: x + 'px ' + y + 'px', scale: 1.6 },
            { translate: x * 0.5 + 'px ' + (y * 0.4 - 68) + 'px', rotate: '18deg' },
            { translate: '0 0', scale: 1 },
          ],
          { duration: 560, easing: 'ease-out' },
        )
      }
      instrument('water')
      get('.passengers').textContent = String(a.index + 1)
      a.yes(boat, 'w-' + numbers[a.index], ask, 940)
    })
  boat.onclick = () => {
    if (s.finished) {
      void say('w-boat')
      return
    }
    if (a.busy) return
    if (a.index < 3) {
      a.repeat()
      return
    }
    play.classList.add('sailing')
    instrument('pour')
    a.yes(boat, 'w-boat', () => a.finish('end-boat'), 1700)
  }
  ask()
}
function fish(s: Session) {
  const a = new Activity(s, 'brook', 3)
  const colors = ['red', 'yellow', 'blue']
  const order = state.progress.chapters.brook[1] ? shuffle(colors) : colors
  a.stage.innerHTML = shuffle(colors)
    .map(
      (color, i) =>
        `<button data-fish="${color}" class="swim lane-${i}" aria-label="${color} fish"><span>${toy('fish')}</span></button>`,
    )
    .join('')
  const node = (color: string) => get('[data-fish="' + color + '"]')
  function ask() {
    if (a.index === 3) {
      for (const color of colors) {
        node(color).classList.remove('caught')
        node(color).classList.add('freed')
      }
      a.finish('end-fish')
      return
    }
    const c = order[a.index]
    a.ask('q-' + c, 'w-' + c, node(c), 'fish')
  }
  for (const c of colors) {
    const el = node(c)
    el.onclick = () => {
      if (s.finished) {
        instrument('water')
        void say('w-' + c)
        return
      }
      if (a.busy || el.classList.contains('caught')) return
      if (c !== order[a.index]) {
        a.tryAgain(el, 'w-' + c)
        return
      }
      instrument('water')
      burst(center(el), '#9bffff', 18, 'snow')
      el.classList.add('caught')
      a.yes(el, 'w-' + c, ask, 1070)
    }
  }
  ask()
}
function hop(s: Session) {
  const a = new Activity(s, 'brook', 3)
  a.stage.innerHTML = `<div id="pond">${numbers
    .map(
      (n, i) =>
        `<button class="pad pad-${i}" data-pad="${i}" aria-label="${n}"><span>${i + 1}</span> <i class="lotus"></i></button>`,
    )
    .join('')}
    <span class="hopper">${toy('frog')}</span></div>`
  const pads = Array.from(play.querySelectorAll<HTMLElement>('.pad'))
  const frog = get('.hopper')
  function ask() {
    if (a.index === 3) {
      a.finish('end-jump')
      return
    }
    a.ask('q-jump' + (a.index + 1), 'w-' + numbers[a.index], pads[a.index], 'frog')
  }
  pads.forEach((el, i) => {
    el.onclick = () => {
      if (a.busy && !s.finished) return
      if (!s.finished && i !== a.index) {
        a.tryAgain(el, 'w-' + numbers[i])
        return
      }
      const start = frog.getBoundingClientRect()
      frog.className = 'hopper jump-' + i
      const stop = frog.getBoundingClientRect()
      const x = start.left - stop.left,
        y = start.top - stop.top
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        frog.animate(
          [
            { translate: x + 'px ' + y + 'px' },
            { translate: x / 2 + 'px ' + (y / 2 - 90) + 'px', rotate: '-12deg' },
            { translate: '0 0' },
          ],
          { duration: 580, easing: 'ease-in-out' },
        )
      instrument('hop')
      s.after(560, () => {
        el.classList.add('bloom')
        instrument('water')
      })
      if (!s.finished) a.yes(el, 'w-' + numbers[i], ask)
      else void say('w-' + numbers[i])
    }
  })
  ask()
}
