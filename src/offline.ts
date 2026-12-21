// The worker handles only this installation. Nothing in this panel asks for a
// microphone or downloads its model. The portable edition is already self-contained.
import { version } from '../package.json'

type Progress = {
  edition?: string
  mode: '' | 'core' | 'pictures'
  core: number
  total: number
  pictures: number
  images: number
}
let data: Progress | undefined
let pending = false
let error = false
let watcher = 0
let registration: ServiceWorkerRegistration | undefined
const supported =
  import.meta.env.PROD && import.meta.env.MODE !== 'portable' && 'serviceWorker' in navigator

function request(prepare: 'status' | 'core' | 'pictures') {
  if (!supported) return
  const worker = navigator.serviceWorker.controller
  if (!worker || worker.state === 'redundant') return
  worker.postMessage({ prepare })
  if (prepare !== 'status') {
    pending = true
    error = false
    paint()
    watch()
  }
}
function watch() {
  window.clearTimeout(watcher)
  watcher = window.setTimeout(() => {
    if (!data || data.mode || pending) {
      pending = false
      error = true
      paint()
    }
  }, 40000)
}
function paint() {
  const panel = document.querySelector<HTMLElement>('#offline')
  if (!panel) return
  // An already open tab can still be running the previous document after
  // its service worker has updated. Never interrupt a game to switch versions.
  const update = document.querySelector<HTMLButtonElement>('#install-update')
  if (update) {
    const next = data?.edition
    update.hidden = !next || next.localeCompare(version, 'en', { numeric: true }) <= 0
    update.textContent = '新版 ' + (next ?? '') + ' 已就绪，点此重新打开'
    update.onclick = () => location.reload()
  }
  const title = panel.querySelector<HTMLElement>('strong')!
  const details = panel.querySelector<HTMLElement>('p')!
  const action = panel.querySelector<HTMLButtonElement>('button')!
  const bar = panel.querySelector<HTMLProgressElement>('progress')!
  const busy = !error && (pending || !!data?.mode)
  const ready = !!data && data.core === data.total
  const complete = !!data && ready && data.pictures === data.images
  const hd = data?.mode === 'pictures'
  bar.hidden = !data || (ready && !hd)
  if (data) {
    bar.max = hd ? data.images : data.total
    bar.value = hd ? data.pictures : data.core
  }
  panel.dataset.ready = complete ? 'hd' : ready ? 'yes' : 'no'
  action.hidden = complete || !supported || busy
  if (!supported) {
    title.textContent = '当前环境需要联网'
    details.textContent = '请用 Safari 打开正式地址，或用单文件版玩。'
  } else if (error) {
    title.textContent = '暂时无法确认离线状态'
    details.textContent = '可以继续玩。请检查网络和剩余空间，再试一次。'
    action.textContent = '重新检查'
  } else if (!data) {
    title.textContent = '正在准备离线游戏'
    details.textContent = '先保存游戏页面，再准备配音。请保持联网。'
    action.textContent = '再试一次'
  } else if (complete) {
    title.textContent = '配音和高清图已备好'
    details.textContent = '可在这个浏览器离线打开，点选、听故事和跟读。麦克风识别需另行准备。'
    bar.hidden = true
  } else if (ready) {
    title.textContent = '可以离线玩了'
    details.textContent =
      '画面和配音已保存。高清图 ' + data.pictures + ' / ' + data.images + '，整套约 7 MB。'
    action.textContent = '保存高清图'
  } else {
    title.textContent = busy ? '正在保存离线内容' : '还有内容未保存'
    details.textContent =
      '游戏和配音 ' +
      data.core +
      ' / ' +
      data.total +
      '。' +
      (busy ? '可以继续玩，请保持联网。' : '联网后可以接着下载。')
    action.textContent = '继续下载'
  }
  if (busy && hd && !complete && data) title.textContent = '正在保存高清图'
  action.onclick = () => {
    if (!navigator.serviceWorker.controller || error) {
      data = undefined
      start()
    } else request(ready ? 'pictures' : 'core')
  }
}
export function showOffline() {
  paint()
  request('status')
}

async function start() {
  pending = true
  error = false
  paint()
  watch()
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    if (registration.active && navigator.serviceWorker.controller) request('core')
  } catch {
    error = true
    pending = false
    paint()
  }
}

export function prepareOffline() {
  if (!supported) return
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.source !== navigator.serviceWorker.controller) return
    if (event.data?.type === 'bubu-progress') {
      data = event.data
      error = false
    } else if (event.data?.type === 'bubu-storage-error') error = true
    else return
    pending = false
    window.clearTimeout(watcher)
    if (data?.mode) watch()
    paint()
  })
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    data = undefined
    request('core')
  })
  window.addEventListener('online', () => {
    if (!navigator.serviceWorker.controller || !registration) void start()
    else request('core')
  })
  window.addEventListener('load', start, { once: true })
}
