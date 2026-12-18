import { center, type Rect, type Step } from './events'

export type Settings = {
  method: 'BSP' | 'Random'
  width: number
  height: number
  min: number
  max: number
  seed: string
}

function randomInt(seed: string) {
  let state = 2166136261
  for (const c of seed) state = Math.imul(state ^ c.codePointAt(0)!, 16777619)
  return (lo: number, hi: number) => {
    state = (state + 0x6d2b79f5) | 0
    let z = Math.imul(state ^ state >>> 15, 1 | state)
    z ^= z + Math.imul(z ^ z >>> 7, 61 | z)
    return lo + Math.floor(((z ^ z >>> 14) >>> 0) / 4294967296 * (hi - lo + 1))
  }
}

export function generate({width, height, min, max, seed, method}: Settings) {
  const rand = randomInt(seed)
  const steps: Step[] = []
  const rooms: Rect[] = []
  const edges: [Rect, Rect][] = []
  const map = { x:0, y:0, w:width, h:height }
  function sample(area: Rect) {
    const w = rand(min, Math.min(max, area.w - 2))
    const h = rand(min, Math.min(max, area.h - 2))
    return { w, h, x: area.x + rand(1, area.w-w-1), y: area.y + rand(1, area.h-h-1) }
  }

  // Each subtree returns its rooms so sibling groups can be joined at their nearest pair.
  function distance(a: Rect, b: Rect) {
    const p = center(a), q = center(b)
    return Math.abs(p.x-q.x) + Math.abs(p.y-q.y)
  }
  function divide(area: Rect): Rect[] {
    const { x,y,w,h } = area
    const limit = min + 2
    const threshold = Math.max(limit * 2, max + 5)
    if (Math.max(w,h) < threshold) return [sample(area)]
    const vertical = h < threshold || (w >= threshold && w * rand(8,12) >= h * 10)
    const size = vertical ? w : h
    const margin = Math.max(limit, Math.floor(size * .35))
    const cut = rand(margin, size - margin)
    steps.push(vertical
      ? {kind:'split', from:{x:x+cut,y}, to:{x:x+cut,y:y+h}}
      : {kind:'split', from:{x,y:y+cut}, to:{x:x+w,y:y+cut}})
    const left = divide(vertical ? {...area,w:cut} : {...area,h:cut})
    const right = divide(vertical ? {...area,x:x+cut,w:w-cut} : {...area,y:y+cut,h:h-cut})
    let best: [Rect,Rect] = [left[0],right[0]]
    for (const a of left) for (const b of right) {
      if (distance(a,b) < distance(...best)) best = [a,b]
    }
    edges.push(best)
    return left.concat(right)
  }

  if (method === 'BSP') rooms.push(...divide(map))
  else {
    for (let i=0; i<width*height/5; i++) {
      const r = sample(map)
      if (rooms.some(a => a.x <= r.x+r.w && r.x <= a.x+a.w &&
                          a.y <= r.y+r.h && r.y <= a.y+a.h)) continue
      if (rooms.length) {
        const nearest = rooms.reduce((a,b) => distance(a,r) <= distance(b,r) ? a : b)
        edges.push([nearest,r])
      }
      rooms.push(r)
    }
  }
  for (const room of rooms) steps.push({kind:'room',room})
  for (const [a,b] of edges) {
    const p = center(a), q = center(b)
    const cells = []
    const axes = ['x','y'] as const
    for (const axis of rand(0,1) ? axes : [...axes].reverse()) {
      while (p[axis] !== q[axis]) {
        p[axis] += Math.sign(q[axis]-p[axis])
        cells.push({...p})
      }
    }
    steps.push({kind:'path',cells})
  }
  return steps
}
