import { Activity, button, line, toy } from './activity'
import { icon } from './art'
import type { Toy } from './catalog'
import { narration } from './cues'
import type { Session } from './scene'
import { flash, get, on } from './scene'
import { instrument, say, silence } from './sound'
import { state } from './store'

const band: Toy[] = ['drum', 'bell', 'piano']
function strike(id: Toy, note: number) {
  const el = get('[data-toy="' + id + '"]')
  flash(el, '#ffde68', 10)
  instrument(id, note)
  el.classList.add('ringing')
  return el
}

export function concert(s: Session) {
  if (s.chapter === 2) {
    dance(s)
    return
  }
  const a = new Activity(s, 'concert', 3)
  a.stage.innerHTML = `<div class="music-row">${band.map((id) => button(id, 'music-pad')).join('')}</div>
    <div class="echo-row"></div>`
  let note = 0,
    token = 0,
    beat = 0
  const echo = s.chapter === 1
  const sequence = state.progress.chapters.concert[1] % 2 ? [1, 2, 0] : [0, 1, 2]
  const target = () => band[echo ? sequence[beat] : a.index]
  const pad = (id: Toy) => get('[data-toy="' + id + '"]')
  function playSound(id: Toy) {
    const el = strike(id, note++)
    s.after(425, () => el.classList.remove('ringing'))
  }
  function demonstrate() {
    if (s.finished) return
    const turn = ++token
    a.busy = true
    beat = 0
    silence()
    get('.echo-row').innerHTML = sequence
      .slice(0, a.index + 1)
      .map((n) => `<span>${toy(band[n])}</span>`)
      .join('')
    s.phrase(line('q-listen'))
    s.afterSpeech(say('q-listen'), 1200, () => {
      if (token !== turn || s.finished) return
      for (let i = 0; i <= a.index; i++) {
        s.after(720 * i, () => {
          if (token !== turn || s.finished) return
          playSound(band[sequence[i]])
          get('.echo-row').children[i]?.classList.add('heard')
        })
      }
      s.after(50 + (a.index + 1) * 720, () => {
        if (token !== turn || s.finished) return
        a.ask('q-copy', 'w-' + target(), pad(target()), target())
        s.prompt = demonstrate
      })
    })
  }
  function ask() {
    if (a.index === 3) {
      get('.echo-row').replaceChildren()
      a.finish(echo ? 'end-echo' : 'end-band')
      return
    }
    if (echo) {
      s.prompt = demonstrate
      demonstrate()
      return
    }
    const id = target()
    a.ask('q-' + id, 'w-' + id, pad(id), id)
  }
  for (const id of band)
    on('[data-toy="' + id + '"]', () => {
      if (s.finished) {
        playSound(id)
        return
      }
      if (a.busy) return
      playSound(id)
      if (id !== target()) {
        a.tryAgain(pad(id), echo ? undefined : 'w-' + id)
        return
      }
      if (echo) {
        get('.echo-row').children[beat]?.classList.add('echoed')
        if (beat < a.index) {
          beat++
          a.ask('q-copy', 'w-' + target(), pad(target()), target())
          silence()
          s.prompt = demonstrate
          return
        }
      }
      a.yes(pad(id), echo ? '' : 'w-' + id, ask, echo ? 680 : 1180)
    })
  ask()
}

export const hand = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M26 84Q15 70 7 47Q4 36 14 35Q20 35 27 49L21 21Q20 13 27 12Q34 11 36 19L43 40L40 10Q40 3 47 3Q54 3 55 10L57 37L62 13Q63 5 70 7Q77 8 76 16L72 43L81 27Q86 17 93 22Q99 25 94 36L83 69Q75 96 51 96Q36 96 26 84Z" fill="#ffcd6e" stroke="#ee853e" stroke-width="3"/><path d="M26 50Q50 51 50 74M33 82Q43 91 59 86" fill="none" stroke="#ee954a" stroke-width="4" stroke-linecap="round"/></svg>`
const rhythms = [
  ['clap', hand + hand, [0, 0, 3, 0, 0, 3, 0, 3]],
  ['hop', toy('rabbit'), [1, 3, 4, 1, 3, 4, 1, 4]],
  ['wave', hand, [2, 4, 3, 2, 4, 3, 2, 3]],
  ['freeze', icon('flake'), [2, 1, 0, -1, -1, -1, -1, -1]],
] as const

// An action chant with a two-bar call for each movement. No camera and no movement scoring.
function dance(s: Session) {
  const a = new Activity(s, 'concert', rhythms.length)
  let epoch = 0,
    playing = false
  a.stage.innerHTML = `<button id="beat" aria-label="跟着做动作"></button>
    <button id="dance-toggle" class="round" aria-label="暂停或继续"></button>`
  const pad = get('#beat')
  const toggle = get('#dance-toggle')
  function bar() {
    if (a.index === rhythms.length) {
      playing = false
      toggle.hidden = true
      a.finish('end-dance')
      return
    }
    const current = ++epoch,
      [action, pic, music] = rhythms[a.index]
    playing = true
    pad.classList.remove('paused-move')
    toggle.setAttribute('aria-label', '暂停')
    toggle.innerHTML = '<span class="pause-icon"></span>'
    const prompt = 'q-' + action
    pad.dataset.move = action
    pad.innerHTML = pic
    s.phrase(line(prompt))
    void narration(prompt, prompt + '-zh', state.progress.chapters.concert[2] === 0)
    const interval = state.language === 'english' ? 440 : 630
    music.forEach((n, i) => {
      s.after(i * interval, () => {
        if (epoch !== current || !playing || n < 0) return
        instrument(i % 3 === 0 ? 'drum' : 'piano', n)
        if (action !== 'freeze' || i === 0) flash(pad, '#fff19b', 6)
      })
    })
    s.after(music.length * interval, () => {
      if (epoch !== current || !playing) return
      a.mark()
      bar()
    })
  }
  s.prompt = () => {
    if (playing) bar()
  }
  pad.onclick = () => {
    if (!s.finished) {
      flash(pad, '#ffa3ef')
      instrument('bell')
    }
  }
  function pause() {
    if (!playing || s.finished) return
    playing = false
    epoch++
    silence()
    pad.classList.add('paused-move')
    toggle.setAttribute('aria-label', '继续')
    toggle.innerHTML = icon('play')
  }
  toggle.onclick = () => {
    if (playing) pause()
    else bar()
  }
  s.background = pause
  bar()
}
