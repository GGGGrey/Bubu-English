import './posters.css'
import { version } from '../package.json'
import { showIllustrations } from './illustrations'
import './style.css'
import './guided.css'
import './songs.css'
import { singAlong } from './songs'
import { choosePlaylist, syncPlaylist } from './playlist'
import { Guide } from './guide'
import { startScreen, holdButton, parentModes, bindMode, songTip } from './welcome'
import { prepareOffline, showOffline } from './offline'
import { mapScene } from './map'
import { welcome } from './cues'
import { bakery } from './bakery'
import { grove } from './grove'
import { brook } from './brook'
import { den } from './den'
import { concert } from './concert'
import { library, story, review } from './library'
import { path, picnic } from './trail'
import { guide, isLegacy, isPlace, rounds, songSlots, type Route } from './catalog'
import { nextChapter } from './store'
import { magicScene } from './magic'
import { rescueScene } from './rescue'
import { Session, play, get, on } from './scene'
import { climate } from './fx'
import { state, words, save, canSave, resetProgress } from './store'
import type { Scene, Level } from './store'
import { icon } from './art'
import * as sound from './sound'
import * as voice from './voice'
import { bindFamily, languagePanel, playAlongPanel, journal } from './family'

const nav = document.querySelector<HTMLElement>('#nav')!
const overlay = document.querySelector<HTMLElement>('#overlay')!
const note = document.querySelector<HTMLElement>('#notice')!
let current: Session,
  micAllowed = false,
  hide = 0
function notice(message: string) {
  note.textContent = message
  note.classList.add('show')
  clearTimeout(hide)
  hide = window.setTimeout(() => note.classList.remove('show'), 3200)
}
function soundButton() {
  const b = get('#sound', nav)
  if (!b) return
  b.innerHTML = icon(state.sound ? 'sound' : 'mute')
  b.setAttribute('aria-label', state.sound ? '关闭声音' : '打开声音')
  b.setAttribute('aria-pressed', String(state.sound))
}
function toggleSound() {
  state.sound = !state.sound
  sound.silence()
  sound.updateVolume()
  soundButton()
  save()
  if (
    !state.sound &&
    (current.name === 'magic' || isPlace(current.name) || current.name === 'review') &&
    !current.finished
  )
    current.prompt()
  if (state.sound) {
    sound.chime()
    if (overlay.firstChild) return
    if (current.name === 'map') void welcome()
    else current.prompt()
  }
}
function closePanel() {
  const modal = overlay.querySelector('dialog')
  if (modal) sound.silence()
  modal?.close()
  overlay.replaceChildren()
}
function panel(title: string, content: string, small = false) {
  closePanel()
  overlay.innerHTML = `<dialog aria-label="${title}" class="${small ? 'small' : ''}">
    <header><h2>${title}</h2><button id="close" class="round" aria-label="关闭">${icon('close')}</button></header>
    <div class="scroll">${content}</div></dialog>`
  const dialog = get<HTMLDialogElement>('dialog', overlay)
  get('#close', overlay).onclick = closePanel
  dialog.oncancel = closePanel
  dialog.onclose = () => {
    if (overlay.contains(dialog)) overlay.replaceChildren()
  }
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closePanel()
    }
  }
  dialog.showModal()
}
function consent(level: Level) {
  const a = Math.floor(Math.random() * 4) + 5,
    b = Math.floor(Math.random() * 4) + 4
  const right = a + b
  sound.silence()
  panel(
    '请家长开启语音',
    `
   <p>点麦克风后，可以说 <strong>${level === 'rescue' ? 'Go / Stop' : 'Red / Blue / Yellow'}</strong>。识别在这台设备上完成，不上传、不保存录音。</p>
   <p>首次使用会下载约 25 MB 的识别资源。麦克风最多开启 30 秒，再点一下、回到地图或切换应用就会关闭。全程也可以用手玩。</p>
   <p class="equation">家长确认 · ${a} + ${b} = ?</p>
   <form class="answers" id="parent-gate">
    <input id="sum" aria-label="算式答案" inputmode="numeric" autocomplete="off" maxlength="2" placeholder="答案" pattern="[0-9]{1,2}" required>
    <button class="action" type="submit">开启语音</button>
   </form>
   <p id="explain" role="status">输入正确答案后会向浏览器请求麦克风权限。</p>
   <button id="without" class="plain">只用触摸玩</button>`,
    true,
  )
  get('#without', overlay).onclick = closePanel
  const input = get<HTMLInputElement>('#sum', overlay)
  get<HTMLFormElement>('#parent-gate', overlay).onsubmit = (e) => {
    e.preventDefault()
    if (Number(input.value) !== right) {
      input.select()
      get('#explain', overlay).textContent = '请家长再试一次，或者选择触摸。'
      return
    }
    closePanel()
    micAllowed = true
    toggleMic()
  }
}
function toggleMic() {
  const game = current
  if (game.finished || !isLegacy(game.name)) return
  if (import.meta.env.MODE === 'portable') {
    if (!state.sound) toggleSound()
    else game.prompt()
    return
  }
  if (voice.active()) {
    voice.stopMic()
    return
  }
  if (!voice.available()) {
    notice('当前浏览器不支持麦克风，可以直接用手玩')
    return
  }
  if (!micAllowed) {
    consent(game.name)
    return
  }
  void voice.listen(game.name, (w) => game.command(w, true), notice)
}
function parent() {
  const { wins, counts, discoveries } = state.progress
  const settings = [
    ['sound', '游戏声音', '角色语音、儿歌与互动音效'],
    ['music', '背景音乐', '轻柔的音乐盒旋律'],
  ] as const
  panel(
    '家长小屋',
    `${parentModes(current.name === 'map')}${languagePanel()}<section class="settings">
  ${settings.map(([key, label, help]) => `<button class="pref" role="switch" data-key="${key}" aria-label="${label}" aria-checked="${state[key]}"><span>${label}<small>${help}</small></span><i></i></button>`).join('')}
  </section>
  <h3>放下屏幕一起玩</h3>
  ${playAlongPanel()}
  <p class="guide">一次玩几分钟，孩子想停就停。留意下次会不会主动选故事，换一件玩具还能不能听懂口令。</p>
  ${
    import.meta.env.MODE === 'portable'
      ? ''
      : `<h3>离线使用</h3>
    <button hidden id="install-update" class="change"></button>
    <section id="offline">
      <div class="pref-head"><strong role="status"></strong><button class="change" hidden></button></div>
      <progress hidden aria-label="保存进度"></progress><p class="guide"></p>
      ${
        document.getElementById('audio-find-blue.mp3')
          ? '<p class="guide" id="bundled-voices">这个版本已内置全部中英文配音。</p>'
          : '<a id="tablet-voices" href="./ipad.html">iPad 听不到角色说话？打开自带配音版</a>'
      }
    </section>`
  }
  ${journal()}
  <h3>一起玩过</h3>
  <div class="played"><span>${icon('paw')}救援 ${wins.rescue} 次</span><span>${icon('flake')}魔法 ${wins.magic} 次</span></div>
  <p class="guide">在自由地图上，点布布或露米玩救援和魔法，这两关可以用语音控制。其余五个地点可以点选、拖动或跟着做动作。已探索 ${discoveries.filter((d) => d !== 'helloThere').length} / 5 个新地点。地图左上角的指南针可以选一条主题路线，右上角的星星书可以读绘本、选关和复习。</p>
  <table><thead><tr><th>单词</th><th>示范</th><th>点选</th><th>有提示</th><th>语音</th></tr></thead>
  <tbody>${words.map((w) => `<tr><th>${w}</th>${(['heard', 'tapped', 'helped', 'voice'] as const).map((k) => `<td>${counts[w][k] || '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p class="guide">点选记录提示前的触摸，有提示记录中文或画面提示后的触摸。次数只能反映互动，无法判断孩子是否掌握。幼儿发音可能漏识或误识。再玩时会优先练习需要帮助的颜色。</p>
  <p class="guide">${canSave ? '进度仅保存在本机的当前浏览器。' : '当前浏览器无法保存进度。'}${import.meta.env.MODE === 'portable' ? '单文件版支持触摸与跟读。点紫色喇叭可以重听，语音控制请用完整版。' : '麦克风默认关闭，首次启用须家长确认。语音在设备上识别，游戏不会上传或保存录音。'}</p>
  <button class="plain" id="delete">清空学习记录</button>`,
  )
  const edition = document.createElement('small')
  edition.className = 'release-id'
  edition.textContent = 'v' + version
  get('h2', overlay).append(edition)
  if (import.meta.env.MODE !== 'portable') showOffline()
  const stopSample = bindFamily(get('dialog', overlay))
  bindMode(
    get('dialog', overlay),
    () => {
      choosePlaylist()
      go(current.name === 'map' ? 'welcome' : 'map')
    },
    startRound,
  )
  for (const [key] of settings) {
    const b = get(`[data-key="${key}"]`, overlay)
    b.onclick = () => {
      if (key === 'sound') {
        toggleSound()
        get('#song-tip', overlay).textContent = songTip()
        stopSample()
      } else {
        state[key] = !state[key]
        sound.updateVolume()
        save()
        sound.chime()
      }
      b.setAttribute('aria-checked', String(state[key]))
    }
  }
  get('#delete', overlay).onclick = () => {
    panel(
      '清空本机记录？',
      `<p>本机的游戏次数、活动进度、主题路线、绘本、贴纸和复习记录都会清空。语音设置会保留。这个操作无法撤销。</p><div class="answers"><button class="action" id="keep">保留记录</button><button class="plain" id="clear">确认清空</button></div>`,
      true,
    )
    get('#keep', overlay).onclick = parent
    get('#clear', overlay).onclick = () => {
      resetProgress()
      if (current.name !== 'map') choosePlaylist()
      go(current.name === 'map' ? 'map' : 'welcome')
      notice('学习记录已清空')
    }
  }
}
const adventures = { grove, bakery, brook, den, concert, library, story, review, path, picnic }
function startRound(n: number) {
  go(rounds[n][0], rounds[n][1], undefined, n)
}
function go(name: Scene, chapter?: number, route?: Route, slot?: number) {
  const returning = !!current?.guide
  if (current) {
    current.leave()
    sound.chime()
  }
  current = new Session(name, go, chapter ?? (isPlace(name) ? nextChapter(name) : 0), route)
  if (name === 'song') slot ??= songSlots[current.chapter]
  if (slot !== undefined) current.guide = new Guide(current, slot)
  if (isPlace(name)) {
    const id = guide[name][0]
    if (!state.progress.discoveries.includes(id)) {
      state.progress.discoveries.push(id)
      save()
    }
  }
  closePanel()
  note.classList.remove('show')
  climate(name)
  sound.setScene(name)
  play.className = name
  if (import.meta.env.MODE !== 'portable' && name !== 'welcome' && name !== 'song') showIllustrations(name)
  for (const key of Object.keys(play.dataset)) delete play.dataset[key]
  nav.className = ''
  if (name === 'welcome') {
    nav.className = 'welcome-nav'
    nav.innerHTML = `<button id="parent" aria-label="长按一秒打开家长小屋和儿歌">${icon('lock')}<span>家长 · 儿歌</span><small>长按</small></button>`
    holdButton(get('#parent', nav), parent, () => notice('按住 1 秒，松手进入'))
    startScreen(current, startRound, returning)
    return
  }
  if (current.guide || name === 'song') {
    play.dataset.guided = 'true'
    nav.className = 'guide-nav'
    nav.innerHTML = `<button id="home" aria-label="长按一秒回到首页">${icon('home')}</button>`
    holdButton(
      get('#home', nav),
      () => go('welcome'),
      () => notice('按住 1 秒，松手回家'),
    )
    if (name === 'song') singAlong(current, nav)
    else if (name === 'magic') magicScene(current)
    else if (name === 'rescue') rescueScene(current)
    else if (isPlace(name)) adventures[name](current)
    return
  }
  const map = name === 'map'
  nav.innerHTML = `${map ? '' : `<button class="round" id="home" aria-label="回家">${icon('home')}</button>`}<button class="round" id="sound"></button>${map ? `<button class="round" id="parent" aria-label="家长设置">${icon('settings')}</button>` : ''}`
  get('#sound', nav).onclick = toggleSound
  soundButton()
  if (map) {
    get('#parent', nav).onclick = () => {
      sound.silence()
      sound.chime()
      parent()
    }
    mapScene(current)
  } else {
    get('#home', nav).onclick = () => go('map')
    if (isLegacy(name)) {
      if (name === 'magic') magicScene(current)
      else rescueScene(current)
      on('#mic', toggleMic)
    } else adventures[name](current)
  }
}
document.addEventListener('bubu-audio-unavailable', () => {
  if (current.name === 'song') return
  const failure = document.querySelector<HTMLElement>('#sample-error')
  if (failure) failure.hidden = false
  else notice('没能播放这句话，点气泡再听一次')
})
document.addEventListener('pointerdown', sound.unlock, true)
// iPadOS can require the end of a touch to resume a suspended AudioContext.
document.addEventListener('touchend', sound.unlock, { capture: true, passive: true })
document.addEventListener('click', sound.unlock, true)
document.addEventListener('keydown', (e) => {
  sound.unlock()
  if (overlay.firstChild || e.repeat) return
  if (current.guide) {
    if (e.key === 'Escape') go('welcome')
    return
  }
  if (e.key === 'Escape' && current.name !== 'map' && current.name !== 'welcome') {
    go('map')
    return
  }
  if (current.finished && current.name !== 'magic') return
  if (current.name === 'rescue') {
    if (e.key === 'ArrowRight') current.command('go', false)
    if (e.key === 'ArrowLeft') current.command('stop', false)
  }
  if (current.name === 'magic' && ['1', '2', '3'].includes(e.key)) {
    play.querySelectorAll<HTMLButtonElement>('.gem')[Number(e.key) - 1].click()
  }
})
function background() {
  current.background()
  current.guide?.pause()
  voice.stopMic()
  sound.suspend()
  micAllowed = false
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) background()
})
window.addEventListener('pagehide', background)
window.addEventListener('hashchange', () => {
  syncPlaylist()
  go(location.hash === '#map' ? 'map' : 'welcome')
})
go(location.hash === '#map' ? 'map' : 'welcome')
if (import.meta.env.PROD && import.meta.env.MODE !== 'portable') prepareOffline()
