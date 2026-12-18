import {specialFloor, type Structure} from './special'
import {type Rect, type Step} from './events'
import {connect, type Routing} from './routing'

export type Settings = Routing & {
  method: 'BSP' | 'Random' | 'Grid'
  structure?: Structure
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

export function place({width, height, min, max, seed, method}: Settings) {
  const rand = randomInt(seed)
  const steps: Step[] = []
  function sample(area: Rect) {
    const w = rand(min, Math.min(max, area.w - 2))
    const h = rand(min, Math.min(max, area.h - 2))
    return { w, h, x: area.x + rand(1, area.w-w-1), y: area.y + rand(1, area.h-h-1) }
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
    return left.concat(right)
  }

  function scatter(area: Rect) {
    const rooms: Rect[] = []
    for (let i=0; i<area.w*area.h/4; i++) {
      const r = sample(area)
      if (rooms.some(a => a.x <= r.x+r.w && r.x <= a.x+a.w &&
                          a.y <= r.y+r.h && r.y <= a.y+a.h)) continue
      rooms.push(r)
    }
    // Even the smallest map must offer more than one possible connection.
    if (rooms.length < 2) {
      const h = Math.floor(area.h / 2)
      return [sample({...area,h}), sample({...area,y:area.y+h,h:area.h-h})]
    }
    return rooms
  }

  function grid(area: Rect) {
    const size = Math.max(min+2, Math.round((min+max)/2)+3)
    const cols = Math.max(1, Math.floor(area.w/size))
    const rows = Math.max(2, Math.floor(area.h/size))
    const x = (i:number)=>area.x+Math.floor(i*area.w/cols)
    const y = (i:number)=>area.y+Math.floor(i*area.h/rows)
    for (let c=1;c<cols;c++) steps.push({kind:'split',from:{x:x(c),y:y(0)},to:{x:x(c),y:y(rows)}})
    for (let r=1;r<rows;r++) steps.push({kind:'split',from:{x:x(0),y:y(r)},to:{x:x(cols),y:y(r)}})
    const rooms: Rect[] = []
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) {
      const w = rand(min,Math.min(max,x(c+1)-x(c)-2))
      const h = rand(min,Math.min(max,y(r+1)-y(r)-2))
      rooms.push({x:((x(c)+x(c+1))>>1)-(w>>1),y:((y(r)+y(r+1))>>1)-(h>>1),w,h})
    }
    return rooms
  }

  // Reserve a perimeter and a separating wall even when the ring is disabled.
  const cut = method==='Grid' ? Math.floor(width/2) : rand(Math.floor(width*.44), Math.ceil(width*.56))
  const make = method === 'BSP' ? divide : method==='Grid' ? grid : scatter
  if (method !== 'Random') {
    steps.push({kind:'split',from:{x:cut,y:3},to:{x:cut,y:height-3}})
  }
  const left = make({x:3,y:3,w:cut-3,h:height-6})
  const right = make({x:cut,y:3,w:width-cut-3,h:height-6})
  for (const room of [...left,...right]) steps.push({kind:'room',room})
  return {steps,left,right,width,height}
}

export function generate(settings: Settings) {
  if (settings.structure && settings.structure!=='standard') {
    return specialFloor(settings,settings.structure,randomInt(settings.seed))
  }
  return connect(place(settings),settings)
}
