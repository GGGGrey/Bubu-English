import { icon } from './art'
import { chapters, places, sheets } from './catalog'
import type { Place, Toy } from './catalog'
import { instruction, narration } from './cues'
import { celebrate } from './fx'
import lines from './lines.json'
import { get, on, flash, bounce, play } from './scene'
import type { Session } from './scene'
import { chime, say, silence } from './sound'
import { discover, remember, save, state } from './store'

const text: Record<string, string[]> = lines
export const line = (id: string) => text[id][0]
export const meaning = (id: string) => text[id][1]
export const label = (id: Toy) => line('w-' + id).replace(/!$/, '')
const pictures: Record<string, string> = {}
for (const [sheet, items] of Object.entries(sheets)) {
  items.forEach((id, i) => {
    pictures[id] =
      `<i class="toy toy-${id}" style="--sheet:var(--img-${sheet});--x:${(i % 3) * 50}%;--y:${Math.floor(i / 3) * 50}%" aria-hidden="true"></i>`
  })
}
export const toy = (id: Toy) => pictures[id]
export const button = (id: Toy, css = 'piece', value: string = id) =>
  `<button type="button" class="${css}" data-toy="${value}" aria-label="${label(id)}">${toy(id)}</button>`
export function shuffle<T>(source: readonly T[]): T[] {
  const dest = [...source]
  for (let i = dest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[dest[i], dest[j]] = [dest[j], dest[i]]
  }
  return dest
}
type Point = { x: number; y: number }
export function over(el: Element, p: Point, margin = 20) {
  const r = el.getBoundingClientRect()
  return (
    p.x >= r.left - margin && p.x <= r.right + margin && p.y >= r.top - margin && p.y <= r.bottom + margin
  )
}
// Touch, keyboard and drag all lead to the same action. Avoid accidental clicks after dragging.
export function carry(el: HTMLElement, take: (point: Point | null) => void) {
  let origin: Point,
    pointer = -1,
    moved = false,
    copy: HTMLElement | undefined
  el.ondragstart = () => false
  el.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    origin = { x: e.clientX, y: e.clientY }
    moved = false
    pointer = e.pointerId
    el.setPointerCapture?.(pointer)
  }
  el.onpointermove = (e) => {
    if (pointer !== e.pointerId) return
    if (!moved && Math.hypot(origin.x - e.clientX, origin.y - e.clientY) < 8) return
    if (!moved) {
      moved = true
      copy = document.createElement('div')
      copy.className = 'in-hand'
      copy.innerHTML = el.querySelector('.toy')?.outerHTML ?? el.innerHTML
      copy.style.width = Math.min(180, el.getBoundingClientRect().width * 1.12) + 'px'
      play.append(copy)
      el.classList.add('carried')
    }
    copy!.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0) translate(-50%,-56%) rotate(8deg)`
  }
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return
    pointer = -1
    copy?.remove()
    el.classList.remove('carried')
    if (moved && e.type === 'pointerup') {
      const drop = { x: e.clientX, y: e.clientY }
      // Small hands often slide a little while tapping. Let go on the toy
      // itself to pick it, or drag all the way to the bowl, boat or bed.
      take(play.dataset.guided && over(el, drop) ? null : drop)
    }
  }
  el.onpointerup = release
  el.onpointercancel = release
  el.onlostpointercapture = release
  el.onclick = (e) => {
    if (!moved || e.detail === 0) take(null)
    moved = false
  }
}

export class Activity {
  stage: HTMLElement
  busy = false
  index = 0
  helped = false
  private clue: HTMLElement | undefined
  private target?: Toy
  private generation = 0
  private cancelHint = () => {}
  private cancelRetry = () => {}
  private promptId = ''
  private echoId = ''
  private showHelp = () => {}
  constructor(
    readonly s: Session,
    readonly place: Place | 'review',
    readonly total: number,
  ) {
    play.classList.add('activity')
    play.dataset.part = String(s.chapter)
    play.innerHTML = `<div class="scene-surface"><div class="illustration"></div></div>
      <div id="stage"></div>${s.hud('')}
      <div class="steps" aria-label="本轮进度">${Array.from({ length: total }, () => icon('star')).join('')}</div>
      <button id="chapters" class="bookmark" aria-label="打开故事和活动册">${icon('book')}</button>`
    this.stage = get('#stage')
    if (s.route) {
      const exit = get('#chapters')
      exit.innerHTML = icon('compass')
      exit.setAttribute('aria-label', '回到主题路线')
      on('#chapters', () => s.navigate('path', s.route!.trip))
    } else on('#chapters', () => s.navigate('library', 1))
    on('#bubble', () => s.prompt())
    s.prompt = () => this.repeat()
  }
  private guide() {
    if (this.busy || this.s.finished) return
    this.clue?.classList.add('clue')
    this.showHelp()
    this.helped = true
  }
  private clean() {
    this.generation++
    this.cancelHint()
    this.cancelRetry()
    this.clue?.classList.remove('clue')
    silence()
  }
  ask(prompt: string, echo: string, el: HTMLElement, word?: Toy, showHelp = () => {}) {
    this.clean()
    this.busy = false
    this.helped = false
    const alternate = 'again-' + prompt
    if (
      this.place !== 'review' &&
      state.progress.chapters[this.place][this.s.chapter] % 2 &&
      text[alternate]
    )
      prompt = alternate
    this.promptId = prompt
    this.echoId = echo
    this.clue = el
    this.target = word
    this.showHelp = showHelp
    this.s.prompt = () => this.repeat()
    this.s.phrase(line(prompt))
    this.repeat()
  }
  repeat(retry = false) {
    if (this.busy || this.s.finished || !this.promptId) return
    this.clean()
    const token = this.generation
    const help = () => {
      if (this.s.alive && token === this.generation) this.guide()
    }
    if (this.s.guide && this.clue) {
      this.s.guide.ask({
        target: this.clue,
        en: this.promptId,
        zh: this.promptId + '-zh',
        word: this.echoId,
        help,
        retry,
      })
      return
    }
    // A silent device or a missing audio clip must never leave a non-reader stranded.
    this.cancelHint = this.s.after(!state.sound ? 100 : retry ? 2100 : 4700, help)
    void instruction(this.promptId, this.promptId + '-zh', this.echoId, help, retry)
  }
  tryAgain(el: HTMLElement, name?: string) {
    if (this.busy || this.s.finished) return
    this.clean()
    this.s.guide?.answer()
    if (this.target) remember(this.target, 'misses')
    this.helped = true
    bounce(el)
    chime('pop')
    const retry = () => this.repeat(true)
    this.cancelRetry = name ? this.s.afterSpeech(say(name), 1380, retry) : this.s.after(380, retry)
  }
  mark() {
    const stars = get('.steps')
    stars.children[this.index]?.classList.add('lit')
    this.index++
    stars.setAttribute('aria-label', `已经完成 ${this.index} 项，共 ${this.total} 项`)
  }
  yes(el: HTMLElement, spoken: string, next: () => void, delay = 1050) {
    if (this.busy || this.s.finished) return
    this.clean()
    this.busy = true
    this.s.guide?.answer()
    if (this.target) remember(this.target, this.helped ? 'assisted' : 'independent')
    this.target = undefined
    this.mark()
    flash(el, '#ffdb47', 18)
    if (!spoken) {
      this.s.after(delay, next)
      return
    }
    this.s.phrase(line(spoken))
    const generation = this.generation
    this.s.afterSpeech(say(spoken), delay, () => {
      if (generation === this.generation) next()
    })
  }
  finish(ending: string) {
    const { s, place } = this
    if (s.finished) return
    this.clean()
    this.busy = true
    s.clear()
    s.finished = true
    s.recordStop()
    const p = state.progress
    if (place === 'review') p.reviews++
    else {
      p.chapters[place][s.chapter]++
      p.recent = place
    }
    save()
    get('#chapters').hidden = true
    const last = place === 'review' || s.chapter === 2
    const badge = place === 'review' ? 'book' : chapters[place][s.chapter][0]
    if (place === 'bakery') discover(badge)
    if (s.guide) {
      s.guide.finish(line(ending), ending, ending + '-zh')
      return
    }
    play.classList.add('completed')
    const next =
      place === 'review' ? 'map' : last ? places[(places.indexOf(place) + 1) % places.length] : place
    get('#controls').innerHTML =
      `<button class="big replay" id="replay" aria-label="再玩一次">${icon('again')}Again!</button>
      <button id="reward" aria-label="打开我的贴纸">${toy(badge)}<i>${icon('star')}</i></button>
      <button class="big magic" id="next" aria-label="下一个活动">Next${icon('next')}</button>`
    on('#replay', () => s.navigate(place, s.chapter, s.route))
    on('#reward', () => s.navigate('library', 2))
    on('#next', () => (s.route ? s.continueRoute() : s.navigate(next, last ? undefined : s.chapter + 1)))
    s.phrase(line(ending))
    const first = place === 'review' ? p.reviews === 1 : p.chapters[place][s.chapter] === 1
    s.prompt = () => void narration(ending, ending + '-zh', first)
    if (ending !== 'end-night') {
      chime('win')
      celebrate()
    }
    s.after(260, s.prompt)
  }
}
