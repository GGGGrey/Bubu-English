import { icon, showTap } from './art'
import { rounds } from './catalog'
import { get, play, type Session } from './scene'
import { state, save } from './store'

// A short tap explains the control. Activation is on release so the same
// finger can't also tap an option in the newly opened parent panel.
export function holdButton(button: HTMLElement, activate: () => void, explain: () => void) {
  let pointer = -1,
    start = 0,
    x = 0,
    y = 0
  function reset() {
    pointer = -1
    button.classList.remove('holding')
  }
  button.oncontextmenu = (event) => event.preventDefault()
  button.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return
    start = performance.now()
    x = event.clientX
    y = event.clientY
    pointer = event.pointerId
    button.setPointerCapture?.(pointer)
    button.classList.add('holding')
  }
  button.onpointermove = (event) => {
    if (event.pointerId === pointer && Math.hypot(event.clientX - x, event.clientY - y) > 22) reset()
  }
  button.onpointercancel = button.onlostpointercapture = (event) => {
    if (pointer === event.pointerId) reset()
  }
  button.onpointerup = (event) => {
    if (pointer !== event.pointerId) return
    const held = performance.now() - start
    reset()
    if (!document.hidden && held >= 1000) activate()
    else explain()
  }
  // Assistive technology and keyboard activation have no physical press.
  button.onclick = (event) => {
    if (event.detail === 0 && pointer < 0) activate()
  }
}
export function startScreen(session: Session, begin: (slot: number) => void, returning: boolean) {
  const letters = [...'BubuEnglish']
    .map((letter, i) => {
      const [top, angle] = [
        [11, -10],
        [5, -5],
        [2, -5],
        [-2, -4],
        [-4, 0],
        [-4, 0],
        [-3, 2],
        [-1, 4],
        [2, 6],
        [5, 7],
        [10, 10],
      ][i]
      return `<span class="${i < 4 ? 'ocean' : i < 7 ? 'mango' : 'berry'}" data-letter="${letter}" style="transform:translateY(${top / 100}em) rotate(${angle}deg)">${letter}</span>`
    })
    .join('')
  play.innerHTML = `<div class="start-art"><h1 class="wordmark" aria-label="Bubu English"><span aria-hidden="true">${letters}</span></h1>
    <div class="duo" aria-hidden="true"></div></div>
    <button id="start" aria-label="开始玩，${rounds[state.progress.nextRound][2]}">${icon('play')}<span lang="en">Play!</span></button>`
  // Done and Play sit within reach of the same small hand. An ongoing burst
  // of taps must end before it can start a second round.
  const start = get('#start')
  let misses = 0
  const invite = () => {
    if (session.alive && !document.hidden && !document.querySelector('dialog[open]')) showTap(start)
  }
  const cancel = session.after(4000, invite)
  get('.start-art').onpointerdown = (event) => {
    if (event.isPrimary && ++misses >= 2) {
      misses = 0
      cancel()
      invite()
    }
  }
  let last = returning ? performance.now() : -Infinity
  let blocked = false
  start.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return
    const now = performance.now()
    blocked = now - last < 450
    last = now
  }
  start.onclick = (event) => {
    if (!blocked || event.detail === 0) begin(state.progress.nextRound)
  }
}
export function parentModes(free: boolean) {
  const index = state.progress.nextRound
  const choose = `<label class="round-choice" for="round-choice"><span>下一轮</span>
    <select id="round-choice">${rounds.map(([, , name, description], n) => `<option value="${n}" ${index === n ? 'selected' : ''}>${name} · ${description}</option>`).join('')}</select>
    </label>`
  return `<section class="parent-modes"><div class="pref-head">
    <strong>${free ? '自由地图' : '跟着玩'}</strong>
    <button class="change" id="switch-mode">${free ? '回到跟着玩' : '打开自由地图'}${icon('next')}</button></div>
    <p class="guide">${free ? '点地图选关、读绘本或使用麦克风。下次打开默认回到「跟着玩」。' : '每轮只玩一个小游戏。先听，再点发光的物品。长按左上角小房子可以退出。'}</p>
    ${choose}</section>`
}
export function bindMode(panel: HTMLElement, change: () => void) {
  get('#switch-mode', panel).onclick = change
  const pick = get<HTMLSelectElement>('#round-choice', panel)
  pick.onchange = () => {
    state.progress.nextRound = pick.selectedIndex
    save()
    document.getElementById('start')?.setAttribute('aria-label', '开始玩，' + rounds[pick.selectedIndex][2])
  }
}
