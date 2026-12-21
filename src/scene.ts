import { icon, micButton } from './art'
import * as sound from './sound'
import { narration } from './cues'
import { burst, center, celebrate } from './fx'
import { stopMic } from './voice'
import { save, state, win } from './store'
import { trips, type Route } from './catalog'
import type { Scene, Level, Word } from './store'
import type { Guide } from './guide'

export const play = document.querySelector<HTMLElement>('#play')!
export const get = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = play) =>
  root.querySelector<T>(selector)!
export function on(selector: string, action: () => void) {
  get(selector).onclick = action
}
export function bounce(el: Element) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    el.animate([{ scale: 1 }, { scale: 0.89, offset: 0.32 }, { scale: 1.06, offset: 0.66 }, { scale: 1 }], {
      duration: 330,
      easing: 'ease-out',
    })
}
export function flash(el: Element, color = '', n = 16, kind = 'star') {
  bounce(el)
  burst(center(el), color, n, kind)
}

export class Session {
  private timers = new Set<number>()
  private frameId = 0
  guide?: Guide
  alive = true
  finished = false
  command: (word: Word, voice: boolean) => void = () => {}
  prompt: () => void = () => {}
  background: () => void = () => {}
  constructor(
    public name: Scene,
    public navigate: (s: Scene, chapter?: number, route?: Route) => void,
    public chapter = 0,
    public route?: Route,
  ) {}
  private recorded = false
  startStop(trip: number, step: number) {
    const route = { trip, step }
    state.progress.lastTrail = trip
    save()
    if (step === 3) {
      this.navigate('picnic', trip, route)
      return
    }
    const [scene, n] = trips[trip].stops[step]
    this.navigate(scene, n, route)
  }
  recordStop() {
    if (!this.route || this.recorded) return
    this.recorded = true
    const { trip, step } = this.route
    const marks = state.progress.trails[trip]
    marks[step]++
    if (marks.every(Boolean)) state.progress.lastTrail = (trip + 1) % trips.length
    save()
  }
  continueRoute() {
    if (!this.route) return
    const { trip, step } = this.route
    if (step < 3) this.startStop(trip, step + 1)
    else this.navigate('path', trip)
  }
  after(delay: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id)
      if (this.alive) fn()
    }, delay)
    this.timers.add(id)
    return () => {
      clearTimeout(id)
      this.timers.delete(id)
    }
  }
  // Let a reaction finish and leave a short breath before the next automatic cue.
  // Time out on a stalled download, so a missing sound never traps the player.
  afterSpeech(audio: Promise<boolean>, minimum: number, next: () => void, timeout = 3800) {
    const start = performance.now()
    let done = false
    const run = () => {
      if (done || !this.alive || this.finished) return
      done = true
      next()
    }
    let cancel = this.after(Math.max(minimum, timeout), run)
    void audio.then((heard) => {
      if (done || !this.alive || this.finished) return
      cancel()
      const remaining = minimum - (performance.now() - start)
      cancel = this.after(Math.max(heard ? 155 : 0, remaining), run)
    })
    return () => {
      done = true
      cancel()
    }
  }
  loop(fn: (dt: number, t: number) => void) {
    let last = performance.now()
    const tick = (t: number) => {
      if (!this.alive || this.finished) return
      const dt = Math.max(0, Math.min((t - last) / 1000, 0.25))
      last = t
      if (!document.hidden && !document.querySelector('dialog[open]')) fn(dt, t / 1000)
      this.frameId = requestAnimationFrame(tick)
    }
    this.frameId = requestAnimationFrame(tick)
  }
  clear() {
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    cancelAnimationFrame(this.frameId)
    stopMic()
    sound.silence()
  }
  leave() {
    this.alive = false
    this.guide?.dispose()
    this.clear()
  }
  hud(extra: string) {
    return `<button class="bubble" id="bubble" aria-label="再听一次"><span id="phrase" lang="en" aria-live="polite"></span>${icon('sound')}</button>
      <div id="controls">${extra.replace('@mic', micButton())}</div>`
  }
  phrase(text: string) {
    get('#phrase').innerHTML = text
    get('#bubble').setAttribute('aria-label', '再听一次 ' + get('#phrase').innerText)
    bounce(get('#bubble'))
  }
  complete(level: Level) {
    if (this.finished) return
    this.finished = true
    document.querySelector<HTMLDialogElement>('#overlay dialog')?.close()
    this.clear()
    win(level)
    this.recordStop()
    if (this.guide) {
      const magic = level === 'magic'
      this.guide.finish(
        magic ? 'Beautiful!' : 'We did it!',
        magic ? 'beautiful' : 'saved',
        magic ? 'castle-zh' : 'saved-zh',
      )
      return
    }
    const magic = level === 'magic'
    const next = magic ? 'rescue' : 'magic'
    this.phrase(magic ? 'Beautiful!' : 'We did it!')
    const first = state.progress.wins[level] === 1
    this.prompt = () =>
      void narration(magic ? 'beautiful' : 'saved', magic ? 'castle-zh' : 'saved-zh', first)
    play.classList.add('completed')
    sound.chime('win')
    const cancelFeedback = this.after(350, () => {
      if (magic) this.prompt()
      else
        void sound.say(
          'thank',
          260,
          'saved',
          ...(state.language === 'bilingual' || (first && state.language === 'adaptive')
            ? [320, 'saved-zh']
            : []),
        )
    })
    celebrate()
    const controls = get('#controls')
    controls.innerHTML = `<button class="big replay" id="replay" aria-label="再玩一次">${icon('again')}<span>Again!</span></button>
      <button class="round home-end" id="home-end" aria-label="回到地图">${icon('home')}</button>
      <button class="big next ${next}" id="next" aria-label="${magic ? '玩小狗救援' : '玩冰雪魔法'}">${icon(magic ? 'paw' : 'flake')}<span>${magic ? 'Rescue' : 'Magic'}</span></button>`
    on('#replay', () => this.navigate(level, this.chapter, this.route))
    if (this.route) {
      const button = get('#next')
      button.className = 'big next magic'
      button.innerHTML = `Next${icon('next')}`
      button.setAttribute('aria-label', '继续主题路线')
      on('#next', () => this.continueRoute())
    } else on('#next', () => this.navigate(next))
    on('#home-end', () => this.navigate('map'))
    get('#bubble').onclick = this.prompt
    play.querySelectorAll<HTMLButtonElement>('.friend, #jeep').forEach((b) => (b.disabled = true))
    if (state.progress.wins[level] === 1)
      this.after(800, () => burst(center(get('#home-end')), '#ffc90f', 15))
    return cancelFeedback
  }
}
