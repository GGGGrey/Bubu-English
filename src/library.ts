import { Activity, button, label, line, meaning, shuffle, toy } from './activity'
import { icon } from './art'
import { books, chapters, guide, places, reviewToys } from './catalog'
import type { Toy } from './catalog'
import { narration } from './cues'
import { showIllustrations } from './illustrations'
import { bounce, flash, get, on, play } from './scene'
import type { Session } from './scene'
import { chime, silence } from './sound'
import { discover, reviewDeck, save, state } from './store'

export function library(s: Session) {
  const progress = state.progress
  const tabs = ['Stories', 'Play', 'Stickers']
  const tab = s.chapter
  const utterance = ['book-open', 'choose', 'my-stickers'][tab]
  s.prompt = () => void narration(utterance, utterance + '-zh', !progress.books.some(Boolean))
  play.innerHTML = `<div class="bookcase"><header role="group" aria-label="星星书">${tabs
    .map(
      (text, i) =>
        `<button data-tab="${i}" aria-pressed="${tab === i}">${icon(i === 0 ? 'book' : i === 1 ? 'play' : 'star')}<span>${text}</span></button>`,
    )
    .join('')}
    </header><div id="paper"></div></div>`
  tabs.forEach((_, i) => on('[data-tab="' + i + '"]', () => s.navigate('library', i)))
  const paper = get('#paper')
  if (tab === 0) {
    paper.innerHTML = `<div class="books">${books
      .map(
        (b, i) => `<button data-book="${i}" style="--cover:var(--img-${b[4]})">
      <span class="cover"><span class="cover-pic">${toy(b[3])}</span>${progress.books[i] ? icon('star') : ''}</span>
      <strong>${b[1]}</strong><small>${b[2]}</small><span class="read">${icon('play')}</span>
    </button>`,
      )
      .join('')}</div>`
    books.forEach((_, i) => on('[data-book="' + i + '"]', () => s.navigate('story', i)))
  } else if (tab === 1) {
    paper.innerHTML = `<div class="contents">${places
      .map(
        (p) => `<div class="chapter-line">
      <b style="--ill:var(--img-${p})"><em>${guide[p][1]}</em></b>
      ${chapters[p]
        .map(
          ([picture, title, zh], i) => `<button data-lesson="${p}-${i}" aria-label="${zh}">
        ${toy(picture)}<span>${title}</span>${progress.chapters[p][i] ? icon('star') : ''}</button>`,
        )
        .join('')}
      </div>`,
      )
      .join('')}</div>`
    for (const p of places)
      chapters[p].forEach((_, i) => on('[data-lesson="' + p + '-' + i + '"]', () => s.navigate(p, i)))
  } else {
    const cards = reviewToys
      .slice()
      .sort((a, b) => Number(!!progress.album[b]?.earned) - Number(!!progress.album[a]?.earned))
    const count = cards.filter((id) => progress.album[id]?.earned).length
    let sheet = 0
    const render = () => {
      paper.innerHTML = `<div class="sticker-page">
        <div class="sticker-label"><b>${icon('star')} ${count} / ${cards.length}</b>
        <span id="name-card" aria-live="polite"></span>
        <button class="big magic" id="review" aria-label="听音找贴纸">${icon('sound')} Find!</button></div>
        <div class="stickers">${cards
          .slice(sheet * 9, (sheet + 1) * 9)
          .map(
            (id) =>
              `<button class="sticker ${progress.album[id]?.earned ? 'earned' : ''}" aria-label="${label(id)}" data-card="${id}">${toy(id)}</button>`,
          )
          .join('')}</div>
        <div class="pages"><button class="round" id="prev-sheet" aria-label="上一页">${icon('back')}</button>
        ${[0, 1, 2].map((i) => `<i class="${sheet === i ? 'selected' : ''}"></i>`).join('')}
        <button class="round" id="next-sheet" aria-label="下一页">${icon('next')}</button></div></div>`
      on('#prev-sheet', () => {
        sheet = (sheet + 2) % 3
        silence()
        render()
      })
      on('#next-sheet', () => {
        sheet = (sheet + 1) % 3
        silence()
        render()
      })
      on('#review', () => s.navigate('review'))
      cards.slice(sheet * 9, (sheet + 1) * 9).forEach((id) => {
        const item = get('[data-card="' + id + '"]')
        item.onclick = () => {
          flash(item)
          get('#name-card').textContent = label(id)
          void narration('w-' + id, 'w-' + id + '-zh', true)
          item.classList.add('sample')
        }
      })
    }
    render()
  }
  s.prompt()
}

export function review(s: Session) {
  const a = new Activity(s, 'review', 3)
  const deck: Toy[] = s.route ? shuffle(['apple', 'strawberry', 'banana'] as const) : reviewDeck()
  const where = shuffle(deck)
  a.stage.innerHTML = `<div class="review-row">${where.map((id) => button(id, 'review-card')).join('')}</div>`
  const card = (id: Toy) => get('[data-toy="' + id + '"]')
  function ask() {
    if (a.index === 3) {
      a.finish('end-review')
      return
    }
    const id = deck[a.index]
    a.ask('w-' + id, 'w-' + id, card(id), id)
  }
  for (const id of deck)
    card(id).onclick = () => {
      if (a.busy) return
      if (id !== deck[a.index]) {
        a.tryAgain(card(id), 'w-' + id)
        return
      }
      card(id).classList.add('won')
      a.yes(card(id), 'w-' + id, ask, 1080)
    }
  ask()
}

const tales = [
  {
    back: ['grove', 'brook', 'brook', 'brook', 'map'],
    pair: ['rabbit', 'frog'],
    hero: 'duck',
    object: 'boat',
    final: 0,
  },
  {
    back: ['concert', 'bakery', 'bakery', 'bakery', 'concert'],
    pair: ['apple', 'strawberry'],
    hero: 'cake',
    object: 'cake',
    final: 2,
  },
  {
    back: ['grove', 'den', 'den', 'den', 'dream'],
    pair: ['cat', 'teddy'],
    hero: 'pillow',
    object: 'book',
    final: 2,
  },
] as const
export function story(s: Session) {
  const book = books[s.chapter]
  const spec = tales[s.chapter]
  let page = 0,
    choice = 0,
    automatic = false,
    counted = false
  const firstReading = !state.progress.books[s.chapter]
  let token = 0,
    cancel = () => {}
  function read() {
    cancel()
    const turn = ++token
    const key = book[0] + '-' + (page + 1) + (page === 3 ? (choice === 0 ? 'a' : 'b') : '')
    const text = get('#read-line')
    const bilingual = state.language !== 'english'
    const translate = bilingual && (state.language === 'bilingual' || firstReading)
    text.innerHTML = `<span>${line(key)}</span>${translate ? '<small>' + meaning(key) + '</small>' : ''}${icon('sound')}`
    const spoken = narration(key, key + '-zh', translate)
    if (!automatic || page === 2 || page === 4) return
    const advance = () => {
      if (s.alive && turn === token && automatic) {
        page++
        draw()
      }
    }
    cancel = s.after(10000, advance)
    void spoken.then((played) => {
      if (!s.alive || turn !== token) return
      cancel()
      cancel = s.after(played ? (book[0] === 'sleep' ? 1480 : 950) : 3200, advance)
    })
  }
  function draw() {
    silence()
    const chosen = spec.pair[choice]
    const art = spec.back[page]
    const choosing = page === 2
    const last = page === 4
    const pic =
      page === 0
        ? s.chapter === 2
          ? 'bird'
          : spec.hero
        : page === 1
          ? spec.object
          : page === 3
            ? chosen
            : spec.hero
    const ending = s.chapter === 2 && last
    const boat = s.chapter === 0 && page === 3
    const drawing = last
      ? `<div class="end-pair">${button(spec.hero, 'end-toy')}${button(chosen, 'end-toy')}</div>`
      : `<button id="story-toy" aria-label="${label(pic)}" class="${boat ? 'story-vessel' : ''}">${boat ? toy('boat') + toy('duck') + toy(pic) + '<span class="front-edge">' + toy('boat') + '</span>' : toy(pic)}</button>`
    showIllustrations('story', art === 'map' ? ['map', 'tall'] : [art])
    play.dataset.book = book[0]
    play.dataset.page = String(page)
    play.innerHTML = `<div id="spread" class="${ending ? 'twilight' : ''}" style="--ill:var(--img-${art})">
      <div class="paper-art"></div>
      <button id="close-book" class="round" aria-label="回到书架">${icon('book')}</button>
      <div class="story-progress">${spec.back.map((_, i) => `<i class="${i <= page ? 'filled' : ''}"></i>`).join('')}</div>
      <button id="auto" class="round" aria-label="连续朗读" aria-pressed="${automatic}">${automatic ? '<span class="pause-icon"></span>' : icon('play')}</button>
      ${
        choosing
          ? `<div class="decide">${spec.pair.map((id, i) => button(id, 'story-choice', 'choice' + i)).join('')}</div>`
          : drawing
      }
      <div class="read-strip">
        <button class="round" id="previous" aria-label="上一页">${icon('back')}</button>
        <button id="read-line" aria-label="重听这一页"></button>
        <button class="round" id="forward" aria-label="${last ? '去玩这个故事' : '下一页'}" ${choosing ? 'disabled' : ''}>${icon(last ? 'play' : 'next')}</button>
      </div>
      </div>`
    const leaveStory = () => (s.route ? s.navigate('path', s.route.trip) : s.navigate('library'))
    if (s.route) {
      get('#close-book').innerHTML = icon('compass')
      get('#close-book').setAttribute('aria-label', '回到主题路线')
    }
    on('#close-book', leaveStory)
    on('#previous', () => {
      if (page === 0) {
        leaveStory()
        return
      }
      page--
      draw()
    })
    on('#forward', () => {
      if (last) {
        if (s.route) s.continueRoute()
        else s.navigate(book[4], spec.final)
        return
      }
      if (!choosing) {
        page++
        draw()
      }
    })
    on('#read-line', read)
    on('#auto', () => {
      automatic = !automatic
      const btn = get('#auto')
      btn.setAttribute('aria-pressed', String(automatic))
      btn.innerHTML = automatic ? '<span class="pause-icon"></span>' : icon('play')
      if (automatic) read()
      else {
        token++
        cancel()
        silence()
      }
    })
    if (choosing)
      spec.pair.forEach((id, i) =>
        on('[data-toy="choice' + i + '"]', () => {
          choice = i
          discover(id)
          chime('pop')
          page++
          draw()
        }),
      )
    function namePicture(node: HTMLElement, id: Toy) {
      bounce(node)
      token++
      cancel()
      const spoken = narration('w-' + id, 'w-' + id + '-zh', true)
      const here = token
      void spoken.then(() => {
        if (s.alive && automatic && token === here && !last) read()
      })
    }
    if (last) {
      for (const id of [spec.hero, chosen]) {
        const node = get('[data-toy="' + id + '"]')
        node.onclick = () => namePicture(node, id)
      }
    } else if (!choosing) on('#story-toy', () => namePicture(get('#story-toy'), pic))
    read()
    if (last && !counted) {
      counted = true
      state.progress.books[s.chapter]++
      s.recordStop()
      save()
    }
  }
  s.background = () => {
    automatic = false
    token++
    cancel()
    const auto = get('#auto')
    auto.setAttribute('aria-pressed', 'false')
    auto.innerHTML = icon('play')
  }
  s.prompt = read
  draw()
}
