import { label } from './activity'
import { icon } from './art'
import { guide, places, chapters, reviewToys, trips } from './catalog'
import { nextChapter } from './store'
import { instruction, pauseAfter } from './cues'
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
    <div class="pref-head"><strong>角色语音</strong>
      <div class="audition">
        <select id="sample-scene" aria-label="选择试听内容">
          <option value="color">找颜色</option>
          <option value="picnic">野餐对话</option>
          <option value="bedtime">睡前绘本</option>
        </select>
        <button id="sample" class="listen-to"></button>
      </div>
    </div>
    <div class="modes" role="radiogroup" aria-label="角色语音" aria-describedby="language-desc">
      ${languages.map((lang) => `<label data-mode="${lang}"><input type="radio" name="language" value="${lang}" ${state.language === lang ? 'checked' : ''}/><span>${modes[lang][0]}</span></label>`).join('')}
    </div>
    <p id="language-desc" aria-live="polite">${modes[state.language][1]}</p>
    <p id="sample-error" class="guide" role="status" hidden>语音没能播放，请再试一次。${import.meta.env.MODE !== 'portable' && !document.getElementById('audio-find-blue.mp3') ? '<a href="./ipad.html">打开自带配音版</a>' : ''}</p>
  </section>`
}
export function playAlongPanel() {
  return `<section class="tip">
    <div class="pref-head"><strong id="activity"></strong><button id="another" class="change">换一个</button></div>
    <p id="activity-text"></p>
    <button class="listen-to" id="play-along"></button>
  </section>`
}
export function journal() {
  const { books, chapters: cleared, album, reviews, recent, trails, lastTrail } = state.progress
  const focus = recent || 'grove'
  const words = reviewToys.filter((id) => album[id]?.earned).length
  const revisit = reviewToys
    .filter((id) => {
      const item = album[id]
      return item && item.independent < item.assisted + item.misses
    })
    .slice(0, 5)
    .map(label)
  const totals = places.reduce((sum, p) => sum + cleared[p].filter(Boolean).length, 0)
  const complete = trails.filter((m) => m.every(Boolean)).length
  return `<h3>主题路线</h3>
  <section class="journal trails">
    <div class="route-journal">${icon('compass')}<span>${complete} / ${trips.length} 个主题走完了</span></div>
    <p>点地图左上角的指南针，${trails[lastTrail].some(Boolean) && !trails[lastTrail].every(Boolean) ? '继续' : '试试'}「${trips[lastTrail].name}」。每条路线有三站游戏或绘本，最后去野餐桌聊两句。</p>
    <p>在野餐桌上，孩子可以选自己喜欢的图，听一句示范，再跟着说。这里不会打开麦克风，也不打分。</p>
    <div class="path-list">${trips.map((t, i) => `<b class="${trails[i].every(Boolean) ? 'ready' : ''}">${t.name}<span>${trails[i].filter(Boolean).length}/4</span></b>`).join('')}</div>
  </section>
  <h3>故事和活动</h3>
  <section class="journal"><div class="summary"><b>${totals}/15 <small>活动</small></b><b>${books.filter(Boolean).length}/3 <small>绘本</small></b><b>${words}/${reviewToys.length} <small>贴纸</small></b></div>
  ${places.map((place) => `<div class="trail-summary"><b>${guide[place][2]}</b><span>${chapters[place].map((item, i) => `<i class="${cleared[place][i] ? 'done' : ''}">${item[2]}</i>`).join('')}</span></div>`).join('')}
  <p>下次可以试试「${chapters[focus][nextChapter(focus)][2]}」。${guide[focus][3]}</p>
  ${revisit.length ? `<p class="revisit">还可以一起听听<strong>${revisit.join(' · ')}</strong>有些词之前用过提示或多试了几次，静音时也会显示提示。</p>` : ''}
  <p>听音找贴纸玩过 ${reviews} 次。贴纸只记下探索过的内容。复习会优先选出提示后找到或反复尝试过的词。</p></section>`
}
const activities = [
  {
    title: '布布说，摸摸鼻子',
    text: '先示范摸鼻子或耳朵。下一次听到 Nose 或 Ear，等孩子自己做，再交换角色。',
    cues: ['w-nose', 'w-ear', 'w-ear', 'w-nose'],
  },
  {
    title: '小小指挥家',
    text: '不用盯着屏幕，面对面拍拍手、挥挥手，听到 Freeze 就定住。',
    cues: ['q-clap', 'q-wave', 'q-freeze', 'q-clap'],
  },
  {
    title: '三个小伙伴',
    text: '放三个玩具在桌上，听着数字一个一个拿起来，再让孩子指挥你。',
    cues: ['w-one', 'w-two', 'w-three'],
  },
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
    cue(
      action || word.includes('-') ? word : 'find-' + word,
      word + '-zh',
      action ? [2950, 1900, 2250, 1700][i] : 3200,
    )
  })
  cue('your-turn', 'your-turn-zh', 0)
  return say(...sequence)
}

// A short exchange or two pages, with the same voices and language order as play.
// Previewing a scene mustn't move the child forward or turn on the microphone.
function audition(scene: string) {
  if (scene === 'color') return instruction('find-blue', 'blue-zh', 'blue', () => {})
  const story = scene === 'bedtime'
  const lines = story ? ['sleep-1', 'sleep-2'] : ['talk-3-0', 'talk-3-0-0', 'talk-3-0-0-reply']
  const sequence: (string | number)[] = []
  for (const en of lines) {
    if (sequence.length) sequence.push(story ? 1050 : 380)
    sequence.push(en)
    if (state.language !== 'english') sequence.push(pauseAfter(en), en + '-zh')
  }
  return say(...sequence)
}

export function bindFamily(dialog: HTMLElement) {
  const sample = get<HTMLButtonElement>('#sample', dialog)
  const scene = get<HTMLSelectElement>('#sample-scene', dialog)
  const play = get<HTMLButtonElement>('#play-along', dialog)
  const recent = state.progress.recent
  let selected =
    recent === 'den'
      ? 0
      : recent === 'concert'
        ? 1
        : recent === 'brook'
          ? 2
          : state.progress.last === 'magic'
            ? 4
            : 3
  let active: HTMLButtonElement | undefined
  let ticket = 0
  function refresh() {
    for (const button of [sample, play]) {
      button.disabled = !state.sound
      button.setAttribute('aria-pressed', String(button === active))
      button.innerHTML =
        button === active
          ? icon('stop') + (button === sample ? '停止' : '停止播放')
          : icon('sound') + (button === sample ? '试听' : '播放口令')
    }
    const item = activities[selected]
    get('#activity', dialog).textContent = item.title
    get('#activity-text', dialog).textContent = item.text
    const about = get('#language-desc', dialog)
    if (!state.sound) about.textContent = '游戏已静音。打开游戏声音后可以试听。'
    else if (scene.value !== 'color' && state.language === 'adaptive')
      about.textContent = '第一次听对话或故事，英文后会跟一句中文。再玩就只听英文。'
    else if (scene.value !== 'color' && state.language === 'bilingual')
      about.textContent = '每句先说英文，停一下，再用中文讲一遍。'
    else about.textContent = modes[state.language][1]
  }
  function stop() {
    get('#sample-error', dialog).hidden = true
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
    if (button === sample) await audition(scene.value)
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
  scene.onchange = stop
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
