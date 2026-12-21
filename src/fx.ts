import type { Scene } from './store'
const canvas = document.querySelector<HTMLCanvasElement>('#weather')!
const g = canvas.getContext('2d')!
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
let W = 0,
  H = 0,
  k = 1
function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 1.25)
  W = canvas.clientWidth
  H = canvas.clientHeight
  k = Math.min(W, H) / 800
  canvas.width = Math.floor(W * ratio)
  canvas.height = Math.floor(H * ratio)
  g.setTransform(ratio, 0, 0, ratio, 0, 0)
}
resize()
new ResizeObserver(resize).observe(canvas)
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  age: number
  size: number
  spin: number
  kind: string
  color: string
  gravity: number
}
const sparks: Particle[] = []
const dust = Array.from({ length: 67 }, () => [Math.random(), Math.random(), Math.random(), Math.random()])
const colors = ['#ffdd64', '#fff', '#ff9edf', '#ffdb37', '#91faff', '#fff']
let view: Scene = 'map'
const rand = (n: number) => Math.random() * n
export const center = (el: Element) => {
  const { x, y, width, height } = el.getBoundingClientRect()
  const r = canvas.getBoundingClientRect()
  return { x: x + width / 2 - r.x, y: y + height / 2 - r.y }
}
export function climate(s: Scene) {
  view = s
  sparks.length = 0
}
export function burst(at: { x: number; y: number }, color = '', n = 16, kind = 'star') {
  for (let i = 0; i < (reduce.matches ? 3 : n); i++) {
    const a = rand(6.28),
      speed = (90 + rand(285)) * k
    sparks.push({
      ...at,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 95 * k,
      life: 0.5 + rand(0.7),
      age: 0,
      size: (8 + rand(13)) * k,
      spin: rand(8),
      kind,
      color: color && i % 3 ? color : colors[i % colors.length],
      gravity: 380 * k,
    })
  }
}
export function snowPuff(x: number, y: number) {
  if (reduce.matches || sparks.length > 120) return
  sparks.push({
    x,
    y,
    vx: -(120 + rand(180)) * k,
    vy: -rand(100) * k - 60 * k,
    life: 0.32 + rand(0.35),
    age: 0,
    size: (3 + rand(11)) * k,
    spin: 0,
    kind: 'snow',
    color: '#fff',
    gravity: k * 195,
  })
}
export function celebrate() {
  for (let i = 0; i < (reduce.matches ? 8 : 72); i++) {
    sparks.push({
      x: W * rand(1),
      y: H * rand(0.28) - H * 0.28,
      vx: (rand(2) - 1) * 65 * k,
      vy: rand(180) * k + 90 * k,
      life: 2.8 + rand(1),
      age: 0,
      size: (9 + rand(14)) * k,
      spin: rand(15) - 7.5,
      kind: i % 4 ? 'paper' : 'star',
      color: ['#ffc427', '#ffe696', '#42e9cf', '#fb5171', '#fff', '#b87aff'][i % 6],
      gravity: 105 * k,
    })
  }
}
const star = new Path2D('M0 -1 Q.09 -.13 .78 0Q.09 .13 0 1Q-.09 .13 -.78 0Q-.09 -.13 0 -1')
const heart = new Path2D('M0 .8 C-2.1 -.6 -.5 -1.5 0 -.6 C.5 -1.5 2.1 -.6 0 .8')
let last = 0
function frame(time: number) {
  requestAnimationFrame(frame)
  if (time - last < (sparks.length ? 16 : 32)) return
  const dt = Math.min((time - last) / 1000, 0.06),
    t = time / 1000
  last = time
  g.clearRect(0, 0, W, H)
  if (!reduce.matches) {
    g.fillStyle = '#fff'
    for (const [i, [u, v, z, p]] of dust.entries()) {
      const x = (u + Math.sin(t * 0.39 + p * 14) * 0.016) * W
      if (view !== 'magic' && view !== 'rescue' && view !== 'map' && i > 14) continue
      if ((view !== 'magic' && view !== 'rescue') || (view === 'magic' && i < 20)) {
        const s = Math.sin(t * (1 + z) + p * 44)
        if (s < 0.38) continue
        const y = v * H + Math.sin(t * 0.83 + z * 9) * k * 14
        g.save()
        g.globalAlpha = (s - 0.38) * 1.3
        g.translate(x, y)
        const r = (3 + z * 7) * s * k
        g.scale(r, r)
        g.fill(star)
        g.restore()
      } else {
        g.globalAlpha = 0.35 + 0.64 * z
        g.beginPath()
        g.arc(x, ((v + t * (0.019 + 0.058 * z)) % 1) * H, (1.1 + z * 2.9) * k, 0, 6.29)
        g.fill()
      }
    }
  }
  g.globalAlpha = 1
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]
    p.age += dt
    if (p.age >= p.life) {
      sparks.splice(i, 1)
      continue
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vy += p.gravity * dt
    g.save()
    const f = p.age / p.life
    g.globalAlpha = Math.min(1, (1 - f) * 2.5)
    g.translate(p.x, p.y)
    g.rotate(p.age * p.spin)
    g.fillStyle = p.color
    const r = p.size * (1 - 0.48 * f)
    g.scale(r, r)
    if (p.kind === 'paper') g.fillRect(-0.28, -0.48, 0.54 * Math.sin(p.age * 12), 0.95)
    else if (p.kind === 'snow') {
      g.beginPath()
      g.arc(0, 0, 1, 0, 6.29)
      g.fill()
    } else {
      g.shadowColor = p.color
      g.shadowBlur = sparks.length < 55 ? 5 * k : 0
      g.fill(p.kind === 'heart' ? heart : star)
    }
    g.restore()
  }
}
requestAnimationFrame(frame)
