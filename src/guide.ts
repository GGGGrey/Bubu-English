import { icon, showTap } from './art'
import { completeSlot } from './playlist'
import { save, state } from './store'
import { get, play, type Session } from './scene'
import { chime, preload, say } from './sound'
import { pauseAfter } from './cues'
import { burst, center } from './fx'

type Turn = 'perform' | 'listen' | 'choose' | 'answer' | 'rest'
type Question = {
  target: HTMLElement
  en: string
  zh: string
  word: string
  help: () => void
  retry?: boolean
}

// One guided round is a regular game with fewer choices and a protected
// listening turn. The map keeps its original free play, dragging and mic.
export class Guide {
  private listeners = new AbortController()
  private turn: Turn = 'listen'
  private revision = 0
  private blocked = false
  private lastTap = -Infinity
  private showHelp = () => {}
  private previous?: HTMLElement
  private current?: HTMLElement
  private partner?: HTMLElement
  private retrying = false
  private emptyTaps = 0
  constructor(
    private session: Session,
    private slot: number,
  ) {
    const options = { capture: true, signal: this.listeners.signal }
    play.addEventListener('pointerdown', this.touch, options)
    play.addEventListener('click', this.click, options)
    play.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  }

  dispose() {
    this.revision++
    this.listeners.abort()
  }
  pause() {
    this.blocked = false
    this.lastTap = -Infinity
  }
  private available(event: Event) {
    const el = (event.target as Element).closest('button')
    if (this.turn === 'rest') return el?.id === 'done'
    if (this.turn === 'perform') return el?.id === 'song-cue'
    return this.turn === 'choose' && !!el && (el.id === 'bubble' || el.classList.contains('pickable'))
  }
  private touch = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    // Releases from a tap begun in the previous turn must never select a
    // newly appeared object. A stream of taps needs a short pause to count.
    const now = performance.now()
    this.blocked = !this.available(event) || now - this.lastTap < 300
    this.lastTap = now
    if (!this.blocked) return
    event.stopImmediatePropagation()
    if (this.turn === 'choose' && ++this.emptyTaps >= 2) this.showHelp()
  }
  private click = (event: MouseEvent) => {
    if (!this.available(event) || (event.detail !== 0 && this.blocked)) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }

  perform() {
    this.change('perform')
  }
  private change(turn: Turn) {
    this.turn = turn
    play.dataset.turn = turn
  }
  // Keep the hit target intact through pointerup. WebKit can deliver the
  // release to the scenery when pointer-events changes while a gem is held.
  beginDrag() {
    this.revision++
    this.showHelp = () => {}
  }
  answer() {
    this.revision++
    this.change('answer')
    this.showHelp = () => {}
    this.emptyTaps = 0
    play.querySelector('.tap-hint')?.remove()
    play.querySelectorAll('.point-here').forEach((n) => n.classList.remove('point-here'))
  }
  // Preserve positions on retries. The first encounter presents just the
  // object being named. Later turns can contrast it with one other object.
  private layout(target: HTMLElement, retry: boolean) {
    const fresh = this.current !== target
    if (fresh) {
      this.previous = this.current
      this.current = target
      this.partner = undefined
      this.retrying = false
    }
    if (retry) this.retrying = true
    const group = target.closest('#gems,.clearings,.pieces,.flock,.music-row')
    const options = group ? Array.from(group.querySelectorAll<HTMLButtonElement>('button')) : [target]
    if (fresh && this.previous && !target.classList.contains('duckling')) {
      const others = options.filter((b) => b !== target && !b.matches(':disabled'))
      this.partner = others.find((b) => b === this.previous) ?? others[0]
    }
    play.querySelectorAll('.pickable').forEach((el) => el.classList.remove('pickable'))
    for (const el of options) {
      el.hidden = el !== target && el !== this.partner
      const resting = this.retrying && el === this.partner
      el.classList.toggle('resting', resting)
      el.classList.toggle('pickable', !el.hidden && !resting)
    }
    // On Bubu's face either of the two ears or paws is a useful answer.
    if (target.dataset.body) {
      for (const el of play.querySelectorAll<HTMLElement>('[data-body]'))
        if (el.dataset.body === target.dataset.body) el.classList.add('pickable')
    }
    play.dataset.solo = this.partner ? 'no' : 'yes'
  }

  ask({ target, en, zh, word, help, retry = false }: Question) {
    this.answer()
    this.change('listen')
    this.layout(target, retry)
    const token = this.revision
    const valid = () => this.session.alive && token === this.revision
    let guided = false
    const reveal = () => {
      if (!valid() || guided || this.turn !== 'choose') return
      guided = true
      target.classList.add('point-here')
      help()
    }
    this.showHelp = () => {
      if (!valid() || this.turn !== 'choose') return
      reveal()
      showTap(target)
    }
    const paired = state.language === 'bilingual'
    if (state.sound) preload(zh, word)
    const prompt = paired ? say(en, pauseAfter(en), zh) : say(en)
    this.session.afterSpeech(
      prompt,
      state.sound ? 480 : 240,
      () => {
        if (!valid()) return
        this.change('choose')
        if (!this.partner || !state.sound || this.retrying || paired) reveal()
        // Give the child a chance to answer before translating. If the
        // instruction is missed, point to its object without changing scenes.
        this.session.after(retry ? 650 : 2450, () => {
          if (!valid() || this.turn !== 'choose' || document.hidden) return
          this.showHelp()
          if (state.language === 'adaptive') void say(zh, 265, word)
          else if (paired || word !== en) void say(word)
        })
      },
      paired ? 6500 : 3800,
    )
  }

  finish(title: string, en: string, zh: string) {
    this.answer()
    const token = this.revision
    const progress = state.progress
    const first = progress.guidedPlays[this.slot] === 0
    progress.guidedPlays[this.slot]++
    completeSlot(this.slot)
    save()
    this.session.phrase(title)
    play.classList.add('settled')
    get('#controls').innerHTML =
      `<button id="done" hidden aria-label="完成，回到首页">${icon('home')}<span lang="en">Done!</span></button>`
    const done = get('#done')
    done.onclick = () => this.session.navigate('welcome')
    if (en !== 'end-night') chime('win')
    const leave = () => {
      if (!this.session.alive || this.revision !== token || this.turn === 'rest') return
      this.change('rest')
      done.hidden = false
      if (en !== 'end-night') burst(center(done), '#ffca31', 12)
    }
    this.session.after(260, () => {
      const line =
        state.language === 'bilingual' || (state.language === 'adaptive' && first)
          ? say(en, pauseAfter(en), zh)
          : say(en)
      void line.then(() => {
        if (this.session.alive) this.session.after(state.sound ? 200 : 720, leave)
      })
    })
    this.session.after(5200, leave)
  }
}
