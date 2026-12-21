import { say, preload } from './sound'
import { state } from './store'
import { active } from './voice'
import type { Word } from './store'

// A short English prompt comes first. Let the child act before offering a translation.
export async function instruction(en: string, zh: string, word: Word, onHelp: () => void, retry = false) {
  const paired = state.language === 'bilingual'
  if (state.language === 'english' || (active() && !paired)) {
    await say(en)
    return
  }
  preload(zh, word)
  const pause = paired ? 260 : retry ? 850 : 2600
  if (!(await say(en, pause))) return
  onHelp()
  // During microphone play yield the floor as quickly as possible.
  if (active()) await say(zh)
  else await say(zh, 220, word)
}

// Discoveries and story beats have no required response, so translate on first discovery.
export function narration(en: string, zh: string, first = false) {
  const pair = state.language === 'bilingual' || (first && state.language === 'adaptive')
  return pair ? say(en, 260, zh) : say(en)
}
