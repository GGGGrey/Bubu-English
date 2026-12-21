import { eyes } from './expressions'
import { icon } from './art'
import type { Session } from './scene'
import { bounce, get, on, flash, play } from './scene'
import { burst, center, snowPuff } from './fx'
import { state, count } from './store'
import { say, chime, preload, speaking } from './sound'
import { instruction, narration } from './cues'
import { active } from './voice'

export function rescueScene(s: Session) {
  play.innerHTML = `<div id="valley"></div>
    <div class="road"></div>
    <div id="destination">
      <i class="heart"></i>
      <button class="penguin single" id="chick" aria-label="小企鹅"></button>
      <button class="penguin pair" id="hug" aria-label="小企鹅和妈妈" hidden></button>
      <i class="shadow"></i>
    </div>
    <button id="jeep" aria-label="点救援车，出发或停车">
      <i class="shadow"></i>
      <span class="chassis">
        <span class="jeep-art"></span>${eyes('carPup')}
        <span class="penguin single rider"></span>
        <span class="wheel back"><i></i></span>
        <span class="wheel front"><i></i></span>
        <i class="beacon"></i><i class="headlight"></i>
      </span>
    </button>
    ${s.hud(`<button class="big" id="go" lang="en">${icon('play')}GO</button>@mic<button class="big" id="stop" lang="en">${icon('stop')}STOP</button>`)}`
  if (s.guide) {
    get('#mic').remove()
    get('#jeep').setAttribute('disabled', '')
    get('#chick').setAttribute('disabled', '')
    get('#hug').setAttribute('disabled', '')
  }
  const car = get('#jeep'),
    destination = get('#destination'),
    valley = get('#valley')
  const go = get('#go'),
    stop = get('#stop'),
    road = get('.road')
  const wheels = [get('.wheel.back i'), get('.wheel.front i')]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let leg = 0,
    moving = false,
    busy = false,
    distance = 0,
    speed = 0,
    wait = 0,
    lastPuff = 0
  let prompted = false,
    assisted = false,
    angle = 0
  let cancelHint = () => {},
    cancelPrompt = () => {}
  const first = state.progress.wins.rescue === 0
  function resetHints() {
    cancelHint()
    cancelPrompt()
    go.classList.remove('hint')
    stop.classList.remove('hint')
  }
  function prompt(shouldSpeak = true, intro = '') {
    if (busy || s.finished) return
    resetHints()
    const w = moving ? 'stop' : 'go'
    const btn = moving ? stop : go
    s.phrase(moving ? '<b class="ink-red">Stop!</b>' : 'Go!')
    if (s.guide) {
      go.hidden = moving
      stop.hidden = !moving
      if (state.sound) count(w, 'heard')
      s.guide.ask({
        target: btn,
        en: w,
        zh: intro || w + '-zh',
        word: w,
        help: () => {
          assisted = true
        },
      })
      return
    }
    if (shouldSpeak) {
      if (state.sound) count(w, 'heard')
      void instruction(w, intro || w + '-zh', w, () => {
        assisted = true
      })
    }
    const delay = !state.sound ? 1450 : moving ? 3520 : 4750
    cancelHint = s.after(delay, () => {
      btn.classList.add('hint')
      assisted = true
      if (state.language === 'english' && !speaking() && !active()) void say(w)
    })
  }
  function pickup() {
    busy = true
    moving = false
    distance = 1
    const dest = center(destination)
    burst(dest, '#ff6886', 15, 'heart')
    if (!leg) {
      chime('magic')
      s.phrase('Hello!')
      const greeting = say('penguin')
      preload('talk-2-1-0-reply', 'talk-2-1-1-reply')
      const chick = get('#chick')
      const a = center(chick),
        b = center(get('.rider'))
      const dx = b.x - a.x,
        dy = b.y - a.y
      const jump = chick.animate(
        [
          { transform: 'translate(0,0)' },
          {
            transform: `translate(${dx * 0.48}px, ${dy - destination.offsetHeight * 0.83}px) rotate(-13deg) scale(.88)`,
          },
          { transform: `translate(${dx}px,${dy}px) scale(.6)` },
        ],
        { duration: reduced.matches ? 80 : 1050, easing: 'ease-in-out', fill: 'forwards' },
      )
      s.after(1060, () => {
        play.classList.add('riding')
        jump.cancel()
        destination.hidden = true
        flash(get('.rider'), '#ff839c', 13, 'heart')
        leg = 1
        distance = 0
        wait = 0
      })
      s.afterSpeech(greeting, 1640, () => {
        busy = false
        prompt(true, first ? 'go-home-zh' : '')
      })
    } else {
      play.classList.add('arrived')
      get('#chick').hidden = true
      destination.hidden = false
      get('#hug').hidden = false
      s.phrase('Thank you!')
      burst(center(get('#hug')), '#ff427b', 18, 'heart')
      s.after(850, () => s.complete('rescue'))
    }
  }
  function brake(auto = false) {
    s.guide?.answer()
    if (s.guide) stop.hidden = true
    resetHints()
    moving = false
    play.classList.remove('driving')
    s.phrase('<b class="ink-red">Stop!</b>')
    if (!reduced.matches)
      get('.chassis').animate(
        [
          { transform: 'rotate(0)' },
          { transform: 'translateY(1%) rotate(3deg)', offset: 0.25 },
          { transform: 'rotate(-1.7deg)', offset: 0.6 },
          { transform: 'rotate(0)' },
        ],
        { duration: 650, easing: 'ease-out' },
      )
    chime('stop')
    if (auto && state.sound) count('stop', 'heard')
    const arrived = leg === 1 && !auto && distance >= 0.56
    if (arrived) s.phrase('We stopped!')
    const response = say(arrived ? 'talk-2-1-1-reply' : 'stop')
    if (distance >= 0.56) {
      busy = true
      distance = 1
      s.afterSpeech(response, 900, pickup)
    } else {
      cancelPrompt = s.after(1150, () => prompt(false))
    }
  }
  s.command = (word, voice) => {
    if (busy || s.finished || (word !== 'go' && word !== 'stop')) return
    s.guide?.answer()
    const btn = word === 'go' ? go : stop
    flash(btn, word === 'go' ? '#c3ff50' : '#ff6e62', 8)
    if (state.sound) count(word, 'heard')
    const repeating = (word === 'go') === moving
    if (repeating) {
      void say(word)
      return
    }
    resetHints()
    count(word, voice ? 'voice' : assisted ? 'helped' : 'tapped')
    assisted = false
    if (word === 'stop') {
      brake()
      return
    }
    moving = true
    if (s.guide) go.hidden = true
    prompted = false
    wait = 0
    play.classList.add('driving')
    s.phrase(leg ? 'Off we go!' : 'Go!')
    void say(leg ? 'talk-2-1-0-reply' : 'go')
    chime('go')
  }
  on('#go', () => s.command('go', false))
  on('#stop', () => s.command('stop', false))
  on('#jeep', () => s.command(moving ? 'stop' : 'go', false))
  on('#chick', () => {
    if (busy || s.finished) return
    flash(get('#chick'), '#ff517b', 12, 'heart')
    void narration('penguin', 'penguin-zh', first)
  })
  on('#hug', () => {
    bounce(get('#hug'))
    void say('thank')
  })
  s.prompt = () => {
    if (busy) return
    if (moving && !prompted) {
      const cue = leg ? 'talk-2-1-0-reply' : 'go'
      void narration(cue, cue + '-zh')
    } else prompt()
  }
  on('#bubble', () => s.prompt())
  // Keep the cabin in view while the car rolls forward. Camera follows the second leg.
  let current = 0
  s.loop((dt, t) => {
    if (!moving && speed === 0 && Math.abs(distance - current) < 0.00001) return
    const accel = moving && distance < 1 ? Math.min(1, speed + dt * 2.2) : Math.max(0, speed - dt * 5.5)
    speed = accel
    if (moving) {
      distance = Math.min(1, distance + dt * speed * 0.253)
      if (distance >= 0.56 && !prompted) {
        prompted = true
        prompt()
      }
      if (distance >= 1) {
        wait += dt
        // Leave room for a slow spoken response and the device's local recognition delay.
        // Guided play has one Stop button, with no time limit or automatic answer.
        if (!s.guide && wait > (active() ? 5.75 : 3.5)) brake(true)
      }
    }
    current += (distance - current) * Math.min(dt * (busy ? 6 : 9), 1)
    const d = leg + current
    if (!reduced.matches) {
      valley.style.transform = `translateX(${-4.8 * d}%)`
      road.style.backgroundPositionX = `${-200 * d}vw`
    }
    car.style.setProperty('--drive', String(current))
    destination.style.setProperty('--drive', String(current))
    if (speed > 0.01 && !reduced.matches) {
      angle = (angle + dt * speed * 550) % 360
      for (const w of wheels) w.style.rotate = angle + 'deg'
      if (t - lastPuff > 0.035) {
        const c = car.getBoundingClientRect()
        snowPuff(c.x + c.width * 0.17, c.bottom - c.height * 0.08)
        snowPuff(c.x + c.width * 0.53, c.bottom - c.height * 0.045)
        lastPuff = t
      }
    }
  })
  preload('go', 'stop', 'penguin', 'thank', 'saved', 'go-zh', 'stop-zh')
  prompt(true, first ? 'go-story-zh' : '')
}
