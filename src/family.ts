import { icon } from './art'
import { instruction } from './cues'
import { get } from './scene'
import { languages, save, state } from './store'
import { chime, say, silence } from './sound'

const modes = {
  adaptive: ['按需中文', '先听英文，等两三秒。孩子还没动手，再用中文帮忙。'],
  bilingual: ['英中双语', '每个新指令先说英文，接一句中文，再听一次英文关键词。'],
  english: ['纯英文', '只播放英文。需要帮助时，画面仍会给出提示。'],
}
export function languagePanel() {
  return `<section class="language">
    <div class="pref-head"><strong>角色语音</strong><button id="sample" class="listen-to"></button></div>
    <div class="modes" role="radiogroup" aria-label="角色语音" aria-describedby="language-desc">
      ${languages.map((lang) => `<label data-mode="${lang}"><input type="radio" name="language" value="${lang}" ${state.language === lang ? 'checked' : ''}/><span>${modes[lang][0]}</span></label>`).join('')}
    </div>
    <p id="language-desc" aria-live="polite">${modes[state.language][1]}</p>
  </section>`
}
export function playAlongPanel() {
  return `<section class="tip">
    <div class="pref-head"><strong id="activity"></strong><button id="another" class="change">换一个</button></div>
    <p id="activity-text"></p>
    <button class="listen-to" id="play-along"></button>
  </section>`
}
const activities = [
  {
    title: '玩具车听口令',
    text: '拿辆玩具车，听到 Go 就推车，听到 Stop 就停。玩一轮后，请孩子当小队长，用声音或手势指挥你。',
    cues: ['go', 'stop', 'go', 'stop'],
  },
  {
    title: '找找身边的颜色',
    text: '拿出蓝色和红色的玩具，听到颜色就指一指。交换玩具的位置再找一遍，最后让孩子选个颜色考考你。',
    cues: ['blue', 'red', 'red', 'blue'],
  },
  {
    title: '一起拍手',
    text: '听到 Go 就一起拍手，听到 Stop 就把手藏到背后。轮到孩子发口令时，点头、摇头也可以。',
    cues: ['go', 'stop', 'go', 'stop'],
  },
  {
    title: '给小熊送积木',
    text: '准备一堆红、黄、蓝积木。听到什么颜色，就给小熊送一块。大人也可以故意选错，让孩子帮忙。',
    cues: ['yellow', 'blue', 'red', 'yellow'],
  },
]

// No camera, microphone, scoring or screen interaction is needed for these short family games.
function playAlong(cues: string[]) {
  const sequence: (string | number)[] = []
  const demonstrated = new Set<string>()
  function cue(en: string, zh: string, wait: number) {
    sequence.push(en)
    if (state.language === 'bilingual' || (state.language === 'adaptive' && !demonstrated.has(en))) {
      sequence.push(280, zh)
    }
    demonstrated.add(en)
    sequence.push(wait)
  }
  cue('ready', 'ready-zh', 780)
  cues.forEach((word, i) => {
    const action = word === 'stop' || word === 'go'
    cue(action ? word : 'find-' + word, word + '-zh', action ? [2950, 1900, 2250, 1700][i] : 3400)
  })
  cue('your-turn', 'your-turn-zh', 0)
  return say(...sequence)
}

export function bindFamily(dialog: HTMLElement) {
  const sample = get<HTMLButtonElement>('#sample', dialog)
  const play = get<HTMLButtonElement>('#play-along', dialog)
  let selected = state.progress.last === 'magic' ? 1 : 0
  let active: HTMLButtonElement | undefined
  let ticket = 0
  function refresh() {
    for (const button of [sample, play]) {
      button.disabled = !state.sound
      button.setAttribute('aria-pressed', String(button === active))
      button.innerHTML =
        button === active
          ? icon('stop') + '停止播放'
          : icon('sound') + (button === sample ? '试听' : '播放口令')
    }
    const item = activities[selected]
    get('#activity', dialog).textContent = item.title
    get('#activity-text', dialog).textContent = item.text
    get('#language-desc', dialog).textContent = state.sound
      ? modes[state.language][1]
      : '游戏已静音。打开游戏声音后可以试听。'
  }
  function stop() {
    ++ticket
    silence()
    active = undefined
    refresh()
  }
  async function listen(button: HTMLButtonElement) {
    const wasActive = button === active
    stop()
    if (wasActive || !state.sound) return
    const current = ticket
    active = button
    refresh()
    if (button === sample) await instruction('find-blue', 'blue-zh', 'blue', () => {})
    else await playAlong(activities[selected].cues)
    if (current === ticket) {
      active = undefined
      refresh()
    }
  }
  for (const lang of languages) {
    const radio = get<HTMLInputElement>(`input[value="${lang}"]`, dialog)
    radio.onchange = () => {
      if (!radio.checked) return
      state.language = lang
      save()
      stop()
      chime('pop')
    }
  }
  sample.onclick = () => void listen(sample)
  play.onclick = () => void listen(play)
  get('#another', dialog).onclick = () => {
    selected = (selected + 1) % activities.length
    stop()
    chime()
  }
  refresh()
  return stop
}
