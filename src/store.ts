import { places, isPlace, reviewToys, trips, rounds, songSlots } from './catalog'
import type { Place, Toy } from './catalog'
export type Level = 'magic' | 'rescue'
export type Scene =
  'welcome' | 'map' | 'song' | Level | Place | 'library' | 'story' | 'review' | 'path' | 'picnic'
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
    chapters: Object.fromEntries(places.map((p) => [p, [0, 0, 0]])) as Record<Place, number[]>,
    recent: '' as Place | '',
    books: [0, 0, 0],
    trails: trips.map(() => [0, 0, 0, 0]),
    lastTrail: 0,
    nextRound: 0,
    nextSong: 0,
    guidedPlays: rounds.map(() => 0),
    reviews: 0,
    album: {} as Partial<
      Record<Toy, { independent: number; assisted: number; misses: number; earned: boolean }>
    >,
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
    const next = base.progress
    if (isPlace(p.recent)) next.recent = p.recent
    for (const place of places)
      next.chapters[place] = [0, 1, 2].map((i) => nonNegative(p.chapters?.[place]?.[i]))
    next.books = [0, 1, 2].map((i) => nonNegative(p.books?.[i]))
    next.reviews = nonNegative(p.reviews)
    next.trails = trips.map((_, i) => [0, 1, 2, 3].map((j) => nonNegative(p.trails?.[i]?.[j])))
    next.lastTrail = nonNegative(p.lastTrail) % trips.length
    next.nextRound = nonNegative(p.nextRound) % rounds.length
    next.nextSong = nonNegative(p.nextSong) % songSlots.length
    next.guidedPlays = rounds.map((_, i) => nonNegative(p.guidedPlays?.[i]))
    for (const toy of reviewToys) {
      const record = p.album?.[toy]
      if (record && typeof record === 'object')
        next.album[toy] = {
          earned:
            record.earned === true || nonNegative(record.independent) + nonNegative(record.assisted) > 0,
          independent: nonNegative(record.independent),
          assisted: nonNegative(record.assisted),
          misses: nonNegative(record.misses),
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
export function nextChapter(place: Place) {
  const seen = state.progress.chapters[place]
  const unseen = seen.findIndex((n) => n === 0)
  return unseen < 0 ? seen.reduce((x, y) => x + y, 0) % 3 : unseen
}
export function remember(toy: Toy, type: 'independent' | 'assisted' | 'misses') {
  if (toy === 'bush') return
  const entry = (state.progress.album[toy] ??= { independent: 0, assisted: 0, misses: 0, earned: false })
  if (type !== 'misses') entry.earned = true
  entry[type]++
  save()
}
export function reviewDeck() {
  const { album, reviews } = state.progress
  const earned = reviewToys.filter((id) => album[id]?.earned)
  const deck = earned
    .slice(reviews % (earned.length || 1))
    .concat(earned.slice(0, reviews % (earned.length || 1)))
  const score = (key: Toy) => {
    const card = album[key]!
    return card.independent - Math.min(3, card.assisted + card.misses)
  }
  deck.sort((a, b) => score(a) - score(b))
  return [...new Set<Toy>([...deck, 'rabbit', 'apple', 'duck', 'drum', 'teddy'])].slice(0, 3)
}
export function discover(toy: Toy) {
  if (toy === 'bush') return
  const record = (state.progress.album[toy] ??= { independent: 0, assisted: 0, misses: 0, earned: true })
  record.earned = true
  save()
}
