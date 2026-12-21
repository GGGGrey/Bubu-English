import { line, meaning, toy } from './activity'
import { icon, crystal } from './art'
import { books, chapters, isPlace, trips, type TripPicture } from './catalog'
import { narration } from './cues'
import { celebrate } from './fx'
import { showIllustrations } from './illustrations'
import { get, on, play, flash, type Session } from './scene'
import { chime, instrument, preload, silence } from './sound'
import { state } from './store'
import { hand } from './concert'

function picture(id: TripPicture) {
  switch (id) {
    case 'red':
    case 'blue':
      return `<span class="tiny-gem">${crystal(id)}</span>`
    case 'go':
    case 'stop':
      return `<span class="sign ${id}">${icon(id === 'go' ? 'play' : 'stop')}<b>${id.toUpperCase()}</b></span>`
    case 'ducks':
      return `<span class="duck-pair">${toy('duck')}${toy('duck')}</span>`
    case 'clap':
      return `<span class="applause">${hand}${hand}</span>`
    case 'hop':
      return `<span class="jumping">${toy('rabbit')}</span>`
    default:
      return toy(id)
  }
}
const scenery = ['grove', 'brook', 'castle', 'bakery', 'concert', 'picnic', 'den']
const caption = (step: number, index: number) => {
  if (step === 3) return 'Talk!'
  const [place, part] = trips[index].stops[step]
  return isPlace(place)
    ? chapters[place][part][1]
    : place === 'story'
      ? books[part][1]
      : place === 'rescue'
        ? 'Rescue'
        : place === 'magic'
          ? 'Magic'
          : 'Find!'
}

export function path(s: Session) {
  const index = s.chapter
  const trip = trips[index]
  const marks = state.progress.trails[index]
  const next = marks.indexOf(0)
  const done = next < 0
  const cue = 'topic-' + index
  const art = scenery[index]
  showIllustrations('path', [art])
  play.innerHTML = `<div class="trail-view" style="--back:var(--img-${art})"><div class="trail-scenery"></div>
    <button class="route-title" id="topic" aria-label="重听主题">
      <strong>${line(cue)}</strong><span>${trip.name}</span>
    </button>
    <div class="waypoints">
      ${[0, 1, 2, 3]
        .map(
          (
            step,
          ) => `<button data-step="${step}" class="waypoint ${step === next ? 'recommended' : ''} ${marks[step] ? 'visited' : ''}" aria-label="第${step + 1}站 ${caption(step, index)}">
        <span class="medallion">${step === 3 ? icon('talk') : picture(trip.stops[step][2])}
          <b>${marks[step] ? icon('star') : step + 1}</b></span>
        <span class="way-label">${caption(step, index)}</span></button>`,
        )
        .join('')}
    </div>
    <div class="trail-foot">
      <div class="go-row">
        <button class="round" id="earlier-trip" aria-label="上个主题">${icon('back')}</button>
        <button class="big replay" id="play-trip" aria-label="${done ? '再走一次主题路线' : next ? '继续路线' : '开始主题路线'}">${icon(done ? 'again' : 'play')}${done ? 'Again!' : next ? 'Next' : 'Play!'}</button>
        <button class="round" id="later-trip" aria-label="下个主题">${icon('next')}</button>
      </div>
      <div class="strip" role="group" aria-label="选一个主题">
        ${trips.map((t, i) => `<button data-trip="${i}" aria-label="${t.name}" aria-pressed="${i === index}"><i>${state.progress.trails[i].every(Boolean) ? icon('star') : i + 1}</i></button>`).join('')}
      </div>
    </div>
  </div>`
  s.prompt = () => void narration(cue, cue + '-zh', true)
  on('#topic', s.prompt)
  const change = (i: number) => s.navigate('path', (i + trips.length) % trips.length)
  on('#earlier-trip', () => change(index - 1))
  on('#later-trip', () => change(index + 1))
  on('#play-trip', () => s.startStop(index, done ? 0 : next))
  for (const n of [0, 1, 2, 3]) on('[data-step="' + n + '"]', () => s.startStop(index, n))
  trips.forEach((_, i) => on('[data-trip="' + i + '"]', () => change(i)))
  s.prompt()
}

// The child gets two equally valid answers. There is a pause for echoing the phrase,
// and no use of a microphone, recording or pronunciation score.
export function picnic(s: Session) {
  const n = s.chapter,
    trip = trips[n]
  let part = 0,
    turn = 0,
    choice = 0
  let cancel = () => {}
  let phase: 'ask' | 'model' | 'echo' | 'reply' | 'done' = 'ask'
  let invited = false
  const key = () => `talk-${n}-${part}`
  const answer = () => key() + '-' + choice
  const bilingual = state.language === 'bilingual'
  const first = !state.progress.trails[n][3]
  const paired = bilingual || (state.language === 'adaptive' && first)
  play.innerHTML = `<div class="picnic-place"></div>
    <button class="bookmark" id="back-to-trip" aria-label="回到主题路线">${icon('compass')}</button>
    <button class="speech-line" id="dialogue" aria-label="再听一次"></button>
    <div class="picnic-table"></div>`
  const table = get('.picnic-table')
  const text = get('#dialogue')
  on('#back-to-trip', () => s.navigate('path', n))
  on('#dialogue', () => s.prompt())
  function reset() {
    turn++
    table.classList.remove('turn-open')
    cancel()
    silence()
  }
  function show(id: string, translated: boolean) {
    play.dataset.phase = phase
    const bubu = (part === 1) !== (phase === 'model')
    play.dataset.speaker = phase === 'done' || phase === 'echo' ? 'both' : bubu ? 'bubu' : 'lumi'
    text.innerHTML = `<span lang="en">${line(id)}</span>${translated ? '<small>' + meaning(id) + '</small>' : ''}${icon('sound')}`
    text.setAttribute('aria-label', '重听 ' + line(id))
  }
  // Fallback timers keep play moving when a pack cannot be downloaded.
  function speak(id: string, translate: boolean, then?: () => void) {
    reset()
    show(id, translate)
    const ticket = turn
    const audio = narration(id, id + '-zh', translate)
    if (!then) return
    const go = () => {
      if (s.alive && turn === ticket) then()
    }
    cancel = s.after(7500, go)
    void audio.then((heard) => {
      if (!s.alive || turn !== ticket) return
      cancel()
      cancel = s.after(heard ? 325 : 1550, go)
    })
  }
  function ask() {
    phase = 'ask'
    table.innerHTML = `<div class="picnic-options">
      ${trip.pairs[part].map((p, i) => `<button data-answer="${i}" aria-label="${line(key() + '-' + i)}"><span>${picture(p)}</span></button>`).join('')}
      </div>`
    s.prompt = () => speak(key(), paired)
    trip.pairs[part].forEach((p, i) =>
      on('[data-answer="' + i + '"]', () => {
        if (phase !== 'ask') return
        choice = i
        if (['drum', 'bell', 'piano', 'hop'].includes(p)) instrument(p)
        else chime(p === 'go' || p === 'stop' ? p : 'pop')
        table.innerHTML = `<div class="picnic-options">
        <button class="round" id="pick-again" aria-label="换一种回答">${icon('again')}</button>
        <button id="chosen" aria-label="重听我的回答"><span>${picture(p)}</span></button>
        <button id="talk-next" class="round" aria-label="${part ? '完成对话' : '下一个问题'}">${icon(part ? 'check' : 'next')}</button>
      </div><div class="echo-dots"><i></i><i></i><i></i></div>`
        on('#chosen', model)
        on('#pick-again', ask)
        on('#talk-next', () => {
          if (part === 0) {
            part = 1
            ask()
          } else finish()
        })
        model()
      }),
    )
    s.prompt()
    preload(key() + '-0', key() + '-1')
    if (!invited) preload('try-it', ...(paired ? ['try-it-zh'] : []))
  }
  function model() {
    phase = 'model'
    s.prompt = model
    flash(get('#chosen'), '#ffd361', 10)
    speak(answer(), paired, echo)
  }
  function echo() {
    phase = 'echo'
    reset()
    show(answer(), paired)
    s.prompt = model
    const ticket = turn
    // Invite once, then let the dots and the quiet turn do the work.
    // Replaying the model never repeats the spoken instruction over the child.
    const prompt = invited ? Promise.resolve(true) : narration('try-it', 'try-it-zh', paired)
    invited = true
    cancel = s.after(8100, reply)
    void prompt.then(() => {
      if (!s.alive || ticket !== turn) return
      cancel()
      table.classList.add('turn-open')
      cancel = s.after(3100, reply)
    })
  }
  function reply() {
    phase = 'reply'
    s.prompt = reply
    const id = answer() + '-reply'
    speak(id, paired)
    flash(get('#chosen'), '#ff75a8', 13, 'heart')
  }
  function finish() {
    reset()
    phase = 'done'
    s.finished = true
    s.recordStop()
    const done = state.progress.trails[n].every(Boolean)
    const next = done ? (n + 1) % trips.length : n
    table.innerHTML = `<div class="picnic-final">
      <button class="round" id="talk-again" aria-label="再聊一次">${icon('again')}</button>
      <div>${icon('star')}<b>${trip.name}</b><small>${trip.idea}</small></div>
      <button class="round" id="next-trip" aria-label="${done ? '下一个主题' : '继续主题路线'}">${icon('compass')}</button>
    </div>`
    on('#talk-again', () => s.startStop(n, 3))
    on('#next-trip', () => s.navigate('path', next))
    if (n !== 6) chime('win')
    celebrate()
    const id = done && first && n !== 6 ? 'trip-done' : 'talk-' + n + '-bye'
    s.prompt = () => speak(id, paired)
    s.prompt()
  }
  s.background = () => {
    reset()
    if (phase === 'model' || phase === 'echo') {
      phase = 'echo'
      play.dataset.phase = 'echo'
      s.prompt = model
    }
  }
  ask()
}
