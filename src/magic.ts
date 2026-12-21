import { eyes } from './expressions'
import { line } from './activity'
import { icon, crystal, colorHex } from './art'
import { chooseColors, count, state } from './store'
import type { Color } from './store'
import { bounce, flash, get, on, play } from './scene'
import type { Session } from './scene'
import { chime, say, preload, silence, speaking } from './sound'
import { instruction, narration } from './cues'
import { burst, center } from './fx'
import { active } from './voice'

const roof = {
  blue: 'M973 198q-10 28-27 53c-21 34-56 60-42 78 36-17 108-18 148-2 12-20-30-48-42-75l-27-54Z',
  red: 'M1316 207q-13 37-32 68c-24 33-40 39-26 56 37-19 95-18 132-1 10-23-22-44-40-76l-26-47Z',
  yellow: 'M1107 124q-26 65-62 114-17 26-5 37c39-21 112-22 149-2 10-17-17-42-36-77l-37-72Z',
}
const highRoof = {
  blue: 'M634 489Q618 531 592 554T582 580Q631 564 689 579Q691 568 680 558T640 489Z',
  red: 'M865 491Q847 535 827 557T826 581Q869 562 919 578Q926 568 907 550T873 491Z',
  yellow: 'M721 435Q702 483 679 519T681 541Q720 522 777 537Q786 533 771 513T730 435Z',
}
const name = (w: string) => w[0].toUpperCase() + w.slice(1)
export function magicScene(s: Session) {
  const seq: Color[] =
    s.guide && !state.progress.guidedPlays[0] ? ['blue', 'red', 'yellow'] : chooseColors()
  const wins = state.progress.wins.magic
  const gems: Color[] =
    wins % 3 === 0
      ? ['red', 'blue', 'yellow']
      : wins % 3 === 1
        ? ['blue', 'yellow', 'red']
        : ['yellow', 'red', 'blue']
  play.innerHTML = `<div class="castle-art">
    ${eyes('iceGirl')}${eyes('iceTallGirl')}
    <svg class="roofs wide" viewBox="0 0 1448 1086" preserveAspectRatio="none" aria-hidden="true">
    ${seq.map((c) => `<path id="roof-${c}" fill="${colorHex[c]}" d="${roof[c]}"/>`).join('')}</svg>
    <svg class="roofs tall" viewBox="0 0 941 1672" preserveAspectRatio="none" aria-hidden="true">
    ${seq.map((c) => `<path id="high-${c}" fill="${colorHex[c]}" d="${highRoof[c]}"/>`).join('')}</svg>
    <button class="friend princess" aria-label="请露米再说一遍"></button>
    <button class="friend tower" aria-label="听咒语"></button>
    <i class="wand"></i><i class="glint tiara"></i>
    <i class="door"></i>
    <i class="twinkle-roof"></i>
    </div>
    <div id="gems">${gems.map((c) => `<button class="gem" id="${c}" data-color="${c}" aria-label="${name(c)}" style="--hue:${colorHex[c]}">${crystal(c)}</button>`).join('')}</div>
    ${s.hud(s.guide ? '' : '@mic')}`
  let held: Color | undefined
  let step = 0,
    busy = false,
    helped = false
  let cancelHint = () => {},
    cancelRepeat = () => {}
  const target = () => seq[step]
  const btn = (c: Color) => get('#' + c)
  const clean = () => {
    cancelHint()
    cancelRepeat()
    for (const c of seq) btn(c).classList.remove('hint')
  }
  function question(reveal = false) {
    const c = target()
    // On replays, give the ear a turn before showing the answer in the lettering.
    const ink = reveal || !wins || !state.sound ? 'ink-' + c : ''
    s.phrase(`Find <b class="${ink}">${c}!</b>`)
  }
  function hint() {
    if (busy || s.finished) return
    const c = target()
    helped = true
    btn(c).classList.add('hint')
    burst(center(btn(c)), colorHex[c], 8)
    if (wins && state.sound) question(true)
    if (state.language === 'english' && !active() && !speaking()) void say(c)
  }
  function ask(retry = false) {
    if (busy || held || s.finished) return
    clean()
    const c = target()
    question()
    if (state.sound) count(c, 'heard')
    if (s.guide) {
      s.guide.ask({
        target: btn(c),
        en: 'find-' + c,
        zh: c + '-zh',
        word: c,
        help: () => {
          helped = true
          if (wins) question(true)
        },
        retry,
      })
      return
    }
    void instruction(
      'find-' + c,
      c + '-zh',
      c,
      () => {
        helped = true
      },
      retry,
    )
    cancelHint = s.after(!state.sound ? 1450 : retry ? 1800 : 4850, hint)
  }
  function fly(c: Color, paint = false) {
    const wand = get('.castle-art .wand')
    const roof = get((matchMedia('(max-aspect-ratio:1/1)').matches ? '#high-' : '#roof-') + c)
    const a = center(get('.gem-float', btn(c))),
      b = center(wand),
      d = center(roof)
    const ball = document.createElement('div')
    ball.className = 'spell'
    ball.style.color = colorHex[c]
    ball.innerHTML = icon('flake')
    play.append(ball)
    const r = matchMedia('(prefers-reduced-motion: reduce)').matches
    const coords = (x: number, y: number, scale: number, deg: number) => ({
      transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale}) rotate(${deg}deg)`,
    })
    ball.animate(
      [
        coords(a.x, a.y, 0.65, 0),
        coords((a.x + b.x) / 2 - a.y * 0.09, (a.y + b.y) / 2, 1, 70),
        coords(b.x, b.y, 1.12, 145),
        coords((d.x + b.x) / 2, b.y * 0.7, 0.87, 240),
        coords(d.x, d.y, 1, 340),
      ],
      { duration: r ? 30 : 880, easing: 'ease-in-out', fill: 'forwards' },
    )
    if (!r) for (let i = 1; i < 24; i++) s.after(i * 36, () => burst(center(ball), colorHex[c], 2))
    s.after(r ? 30 : 440, () => flash(wand, colorHex[c]))
    s.after(r ? 40 : 885, () => {
      ball.remove()
      if (paint) {
        for (const top of play.querySelectorAll<SVGPathElement>('.roofs path')) {
          top.style.fill = colorHex[c]
          if (top.getBoundingClientRect().width) burst(center(top), colorHex[c], 12)
        }
        play.dataset.paint = c
      }
      get('#roof-' + c).classList.add('lit')
      get('#high-' + c).classList.add('lit')
      burst(d, colorHex[c], 26)
      btn(c).classList.add('used')
    })
  }
  let dismissInvitation = () => {}
  function invitePainting() {
    const cancelPraise = s.complete('magic')
    if (s.guide) return
    busy = false
    // The Chinese response, or a child replaying the English one, can run
    // past the sparkle animation. Leave space for the end of either voice.
    let cancelInvite = s.after(4300, invite)
    function invite() {
      if (speaking()) {
        cancelInvite = s.after(200, invite)
        return
      }
      s.phrase('Pick a color!')
      s.prompt = () => void narration('paint', 'paint-zh', !wins)
      on('#bubble', s.prompt)
      s.prompt()
      gems.forEach((c, i) => s.after(i * 160, () => bounce(btn(c))))
    }
    dismissInvitation = () => {
      cancelPraise?.()
      cancelInvite()
    }
  }
  const described = new Set<Color>()
  const comparisons = { blue: 'talk-2-0-0-reply', red: 'talk-2-0-1-reply', yellow: 'paint-yellow' }
  function paint(c: Color) {
    dismissInvitation()
    busy = true
    chime('magic')
    // Give the first free choice a response in context. The same gem is then
    // a repeatable, short sound. The bubble always replays what is on screen.
    const comparison = !described.has(c)
    const cue = comparisons[c]
    described.add(c)
    get('#bubble').classList.toggle('comparison', comparison)
    const color = `<b class="ink-${c}">${name(c)}</b>`
    s.phrase(comparison ? line(cue).replace(name(c), color) : color + '!')
    s.prompt = comparison
      ? () => void narration(cue, cue + '-zh', !wins)
      : () => void narration(c, 'make-' + c + '-zh')
    on('#bubble', s.prompt)
    s.prompt()
    fly(c, true)
    s.after(930, () => {
      busy = false
    })
  }
  s.command = (word, voice) => {
    if (!seq.includes(word as Color) || busy || held) return
    const c = word as Color
    s.guide?.answer()
    const el = btn(c)
    flash(get('.gem-float', el), colorHex[c], 12)
    if (state.sound) count(c, 'heard')
    if (s.finished) {
      paint(c)
      return
    }
    clean()
    if (c !== target()) {
      chime('pop')
      count(target(), 'tries')
      helped = true
      s.phrase(`<b class="ink-${c}">${name(c)}!</b>`)
      cancelRepeat = s.afterSpeech(say(c), 1000, () => ask(true))
      return
    }
    busy = true
    count(c, voice ? 'voice' : helped ? 'helped' : 'tapped')
    chime('magic')
    const reaction = say(c)
    s.phrase(`<b class="ink-${c}">${name(c)}!</b>`)
    fly(c)
    s.afterSpeech(reaction, 1470, () => {
      ++step
      if (step >= seq.length) {
        get('.castle-art').classList.add('shining')
        invitePainting()
      } else {
        helped = false
        busy = false
        ask()
      }
    })
  }
  s.prompt = () => ask()
  on('#bubble', s.prompt)
  on('.princess', () => {
    bounce(get('.wand'))
    s.prompt()
  })
  on('.tower', s.prompt)
  for (const c of gems) {
    const el = btn(c)
    let drag: { x: number; y: number; id: number } | null = null
    const image = get('.gem-float', el)
    const reset = () => {
      image.removeAttribute('style')
      el.classList.remove('drag')
      if (held === c) held = undefined
      drag = null
    }
    el.addEventListener('pointerdown', (e) => {
      if (busy || held || !e.isPrimary || e.button !== 0) return
      el.setPointerCapture(e.pointerId)
      held = c
      s.guide?.beginDrag()
      // A slow drag is already a response. Stop the hint before it can give the answer away.
      if (s.finished) dismissInvitation()
      else clean()
      silence()
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    })
    el.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      el.classList.add('drag')
      image.style.translate = `${e.clientX - drag.x}px ${e.clientY - drag.y}px`
    }
    el.onpointercancel = el.onlostpointercapture = () => {
      if (!drag) return
      reset()
      if (s.alive && !s.finished) ask()
    }
    el.onpointerup = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      reset()
      s.command(c, false)
    }
    el.onclick = (e) => {
      if (e.detail === 0) s.command(c, false)
    }
  }
  preload('blue', 'red', 'yellow', 'find-red', 'find-blue', 'find-yellow', 'beautiful', 'castle-zh')
  ask()
}
