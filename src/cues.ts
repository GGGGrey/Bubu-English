import { say, preload } from './sound'
import { state } from './store'
import { active } from './voice'

// The recordings keep the breath and release of the last syllable. These are the
// additional pauses between speakers or languages, not delays between every word.
export function pauseAfter(en: string) {
  if (en.startsWith('sleep-') || en === 'end-night' || en.startsWith('talk-6-')) return 480
  if (/^(duck|cake)-/.test(en)) return 390
  if (en.startsWith('talk-')) return en.endsWith('-reply') ? 290 : 350
  if (en === 'go' || en === 'stop' || en.startsWith('w-')) return 230
  return 320
}

export function welcome() {
  const translation: (string | number)[] = state.language === 'english' ? [] : [410, 'map-pick-zh']
  return say('helloThere', 235, 'map-pick', ...translation)
}

// A short English prompt comes first. Let the child act before offering a translation.
export async function instruction(en: string, zh: string, word: string, onHelp: () => void, retry = false) {
  const paired = state.language === 'bilingual'
  if (state.language === 'english' || (active() && !paired)) {
    await say(en)
    return
  }
  preload(zh, word)
  const pause = paired ? pauseAfter(en) : retry ? 850 : 2600
  if (!(await say(en, pause))) return
  onHelp()
  // During microphone play yield the floor as quickly as possible.
  if (active()) await say(zh)
  else await say(zh, en === word ? 310 : 265, word)
}

// Discoveries and story beats have no required response, so translate on first discovery.
export function narration(en: string, zh: string, first = false) {
  const pair = state.language === 'bilingual' || (first && state.language === 'adaptive')
  return pair ? say(en, pauseAfter(en), zh) : say(en)
}
