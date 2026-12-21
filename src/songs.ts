import { icon } from './art'
import { rounds, songSlots } from './catalog'
import { narration } from './cues'
import { burst, center } from './fx'
import { showIllustrations } from './illustrations'
import { titles } from './playlist'
import { scores, type Bar } from './score'
import { get, play, type Session } from './scene'
import { stages } from './song-art'
import { instrument, playSong, preload, silence } from './sound'
import { state } from './store'

function showLine(text: string, meaning: string, echo = false) {
  const line = get('.lyric')
  line.innerHTML = text
    .split(' ')
    .map((word) => `<span>${word}</span>`)
    .join(' ')
  get('.translation').textContent = state.language === 'english' ? '' : meaning
  play.classList.toggle('your-turn', echo)
  return line.children
}

// Each verse drives for 13 beats, stops fully, then sets off again. Derive
// distance from the music clock so rotating the tablet cannot miss a stop.
function travel(beat: number) {
  return [4, 20, 36].reduce((sum, start) => sum + Math.min(13, Math.max(0, beat - start)), 0)
}

function choreography(chapter: number) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const cue = get('#song-cue')
  const hands = cue.querySelectorAll<SVGElement>('.mitten')
  const wheels = cue.querySelectorAll<HTMLElement>('.wheel i')
  const road = get('.road')
  const field = get('.song-set')
  const colors = ['blue', 'red', 'yellow']
  let index = -1,
    active = -1
  let words: HTMLCollection
  return (beat: number, bars: readonly Bar[]) => {
    let next = Math.max(index, 0)
    while (next + 1 < bars.length && bars[next + 1].beat <= beat) next++
    const line = bars[next]
    const elapsed = beat - line.beat
    if (index !== next) {
      index = next
      play.dataset.bar = String(index)
      words = showLine(line.text, line.zh, line.echo)
      active = -1
    }
    let i = -1
    while (i + 1 < line.starts.length && line.starts[i + 1] <= elapsed) i++
    if (i !== active) {
      words[active]?.classList.remove('lit')
      words[i]?.classList.add('lit')
      active = i
    }
    const action = chapter === 2 && line.text === 'Blue, red, yellow!' ? colors[Math.max(0, i)] : line.cue
    if (play.dataset.cue !== action) play.dataset.cue = action
    const still = action === 'freeze' || action === 'stop' || action === 'finale'
    if (reduced.matches) {
      cue.style.removeProperty('--bob')
      for (const hand of hands) hand.style.removeProperty('transform')
      return
    }
    // The clap meets exactly on the downbeat, then opens for the next beat.
    if (chapter === 0) {
      const wave = action === 'wave'
      const hit = action === 'clap' && line.starts.length > 1 && line.text.startsWith('Clap')
      const pulse = hit ? Math.pow(Math.max(0, Math.cos(2 * Math.PI * beat)), 2) : 0
      const angle = wave ? Math.sin(beat * Math.PI * 2) * 25 : 0
      for (const [id, h] of hands.entries()) {
        const sign = id === 0 ? 1 : -1
        const movement = wave
          ? `rotate(${angle}deg)`
          : `translateX(${sign * pulse * 50}%) rotate(${sign * (pulse * 19 - 14)}deg)`
        h.style.transform = movement
      }
      cue.style.setProperty('--impact', String(pulse))
    }
    if (chapter === 1) {
      const d = travel(beat)
      const progress = d / 39
      cue.style.setProperty('--drive', String(progress))
      for (const wheel of wheels) wheel.style.rotate = d * 78 + 'deg'
      road.style.backgroundPosition = -d * 6 + 'vw 0'
      field.style.transform = `translateX(${-progress * 9}%)`
    }
    const bob =
      still || (chapter === 1 && beat < 4)
        ? 0
        : (1 - Math.cos(beat * 2 * Math.PI)) * (chapter === 1 ? -0.28 : -1.35)
    cue.style.setProperty('--bob', bob + '%')
  }
}

export function singAlong(s: Session, nav: HTMLElement) {
  const chapter = s.chapter
  const [slug, title] = titles[chapter]
  const score = scores[chapter]
  const clip = 'song-' + slug,
    intro = 'cue-' + slug
  const first = state.progress.guidedPlays[songSlots[chapter]] === 0
  const pause = document.createElement('button')
  pause.id = 'song-pause'
  pause.innerHTML = icon('pause')
  pause.setAttribute('aria-label', '暂停儿歌')
  nav.append(pause)
  play.dataset.song = slug
  play.dataset.cue = score.bars[0].cue
  play.innerHTML = `<div class="song-set" aria-hidden="true"></div>${chapter === 1 ? '<div class="road"></div>' : ''}
    <button id="song-cue" class="pickable" aria-label="跟着${rounds[songSlots[chapter]][2]}打节拍">${stages[chapter]}</button>
    <div class="sing-line"><div class="lyric" lang="en" aria-live="off"></div><div class="translation"></div></div>
    <div id="bubble" class="bubble" hidden><span id="phrase" lang="en" aria-live="polite"></span></div>
    <div id="controls"></div>`
  if (import.meta.env.MODE !== 'portable') showIllustrations('song', [...score.art])
  const tap = get<HTMLButtonElement>('#song-cue')
  const move = choreography(chapter)
  let run = 0,
    offset = 0,
    started = false,
    lastTap = -1,
    stalled = 0
  let clock: Awaited<ReturnType<typeof playSong>>
  let cancelIntro = () => {}
  function setMode(mode: 'intro' | 'loading' | 'playing' | 'paused' | 'retry' | 'done') {
    play.dataset.mode = mode
    const waiting = mode === 'paused' || mode === 'retry'
    tap.disabled = mode !== 'playing'
    pause.innerHTML = icon(waiting ? 'play' : 'pause')
    pause.setAttribute(
      'aria-label',
      waiting ? (mode === 'retry' ? '重试播放儿歌' : '继续儿歌') : '暂停儿歌',
    )
    pause.classList.toggle('resume-song', waiting)
  }
  function hold() {
    if (s.finished || pause.classList.contains('resume-song')) return
    ++run
    if (clock) offset = clock.elapsed()
    clock = undefined
    cancelIntro()
    silence()
    setMode('paused')
  }
  async function begin() {
    const ticket = ++run
    setMode('loading')
    const next = await playSong(clip, offset, 0.09 + (score.beats * 60) / score.bpm)
    if (!s.alive || s.finished || ticket !== run) return
    if (!next) {
      setMode('retry')
      showLine('Try again!', '儿歌没加载好，点播放再试')
      return
    }
    stalled = 0
    clock = next
    setMode('playing')
    s.guide!.perform()
  }
  function start() {
    const ticket = ++run
    preload(clip)
    if (started || !state.sound || (!first && state.language !== 'bilingual')) {
      void begin()
      return
    }
    setMode('intro')
    showLine(score.intro, score.zh)
    cancelIntro = s.afterSpeech(
      narration(intro, intro + '-zh', first),
      450,
      () => {
        if (ticket !== run || document.hidden) return
        started = true
        void begin()
      },
      6600,
    )
  }
  pause.onclick = () => {
    if (pause.classList.contains('resume-song')) start()
    else hold()
  }
  s.background = hold
  tap.onclick = () => {
    if (
      !clock ||
      lastTap === Number(play.dataset.beat) ||
      ['freeze', 'stop', 'finale'].includes(play.dataset.cue!)
    )
      return
    lastTap = Number(play.dataset.beat)
    instrument(chapter === 2 ? 'piano' : 'drum', chapter === 2 ? [0, 2, 3, 4][lastTap % 4] : 0)
    burst(center(tap), '#ffdd55', 6)
  }
  showLine(title, '')
  start()
  s.loop(() => {
    if (!clock) return
    if (!clock.running()) {
      if (!stalled) stalled = performance.now()
      else if (performance.now() - stalled > 1200) hold()
      return
    }
    stalled = 0
    const time = clock.elapsed()
    const beat = Math.max(0, ((time - 0.09) * score.bpm) / 60)
    const n = String(Math.floor(beat))
    if (play.dataset.beat !== n) play.dataset.beat = n
    move(beat, score.bars)
    if (time < clock.length) return
    clock = undefined
    s.finished = true
    setMode('done')
    get('#bubble').hidden = false
    s.guide!.finish(score.end[0], score.end[1], score.end[2])
  })
}
