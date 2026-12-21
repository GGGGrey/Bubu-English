import { playOrder, rounds, songSlots } from './catalog'
import { state } from './store'

export const titles = [
  ['clap', 'Clap & Freeze!'],
  ['go', 'Go, Go, Stop!'],
  ['colors', 'Blue Sky'],
] as const

// A direct concert link has an independent bookmark. A child can enjoy
// the music without losing their place halfway through the regular journey.
function playlistFromLocation() {
  const requested = titles.findIndex(([slug]) => location.hash === '#' + slug)
  const concert = location.pathname.endsWith('/sing.html') && !['#play', '#map'].includes(location.hash)
  return requested >= 0
    ? requested
    : concert || location.hash === '#sing'
      ? state.progress.nextSong
      : undefined
}
let selection = playlistFromLocation()

export function syncPlaylist() {
  selection = playlistFromLocation()
}

export function songsOnly() {
  return selection !== undefined
}

export function nextSlot() {
  return selection === undefined ? state.progress.nextRound : songSlots[selection]
}

export function choosePlaylist(song?: number) {
  selection = song
  // Keep the installed app on its own path. Reloading a shared song URL
  // while playing still starts with the same song.
  if (location.protocol === 'file:') return
  const hash =
    song === undefined ? (location.pathname.endsWith('/sing.html') ? '#play' : '') : '#' + titles[song][0]
  history.replaceState(null, '', location.pathname + location.search + hash)
}

export function completeSlot(slot: number) {
  const p = state.progress
  if (rounds[slot][0] === 'song') {
    p.nextSong = (rounds[slot][1] + 1) % songSlots.length
    if (songsOnly()) {
      selection = p.nextSong
      return
    }
  }
  p.nextRound = playOrder[(playOrder.indexOf(slot) + 1) % playOrder.length]
}
