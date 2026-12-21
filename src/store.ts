export type Level = 'magic' | 'rescue'
export type Scene = 'map' | Level
export type Color = 'red' | 'blue' | 'yellow'
export type Word = 'go' | 'stop' | Color
export const words: Word[] = ['go', 'stop', 'blue', 'red', 'yellow']
export const languages = ['adaptive', 'bilingual', 'english'] as const
export type Language = (typeof languages)[number]
const id = 'bubu.family.v1'
const blank = () => ({ heard: 0, tapped: 0, voice: 0, helped: 0, tries: 0 })
type Count = ReturnType<typeof blank>
function fresh() {
  return {
    wins: { magic: 0, rescue: 0 },
    last: '' as Level | '',
    counts: Object.fromEntries(words.map((w) => [w, blank()])) as Record<Word, Count>,
    discoveries: [] as string[],
  }
}
function nonNegative(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}
function load() {
  const base = { sound: true, music: true, language: 'adaptive' as Language, progress: fresh() }
  try {
    const read = JSON.parse(localStorage.getItem(id) || 'null')
    if (!read) return base
    base.sound = read.sound !== false
    base.music = read.music !== false
    // Keep existing families' language preferences when upgrading from the two-way switch.
    base.language = languages.includes(read.language)
      ? read.language
      : read.chinese === false
        ? 'english'
        : 'adaptive'
    const p = read.progress
    if (!p) return base
    const progress = base.progress
    for (const level of ['magic', 'rescue'] as const) progress.wins[level] = nonNegative(p.wins?.[level])
    if (p.last === 'magic' || p.last === 'rescue') progress.last = p.last
    for (const word of words) {
      for (const field of Object.keys(blank()) as (keyof Count)[]) {
        progress.counts[word][field] = nonNegative(p.counts?.[word]?.[field])
      }
    }
    if (Array.isArray(p.discoveries)) {
      progress.discoveries = ['rabbit', 'strawberry', 'dog', 'sing', 'water', 'helloThere'].filter((key) =>
        p.discoveries.includes(key),
      )
    }
  } catch {
    /* Guest mode still works with memory only. */
  }
  return base
}
export const state = load()
export let canSave = true
export function save() {
  try {
    localStorage.setItem(id, JSON.stringify(state))
  } catch {
    canSave = false
  }
}
export function resetProgress() {
  state.progress = fresh()
  save()
}
export function count(w: Word, field: keyof Count) {
  state.progress.counts[w][field]++
  save()
}
export function win(level: Level) {
  state.progress.wins[level]++
  state.progress.last = level
  save()
}
export function chooseColors(): Color[] {
  // First adventure follows the reference. Revisit the least independent responses first.
  const { counts, wins } = state.progress
  const colors: Color[] = ['blue', 'red', 'yellow']
  if (!wins.magic) return colors
  const score = (w: Color) =>
    counts[w].tapped + counts[w].voice - counts[w].helped * 0.5 - counts[w].tries * 0.5
  const i = wins.magic % colors.length
  return colors
    .slice(i)
    .concat(colors.slice(0, i))
    .sort((a, b) => score(a) - score(b))
}
