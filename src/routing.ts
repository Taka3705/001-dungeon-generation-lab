import {center, type Point, type Rect, type Step} from './events'
import type {place} from './generate'

export const patterns = {
  tree: ['ツリー', '近い部屋を順につなぎ、接続を必要最小限にします。'],
  loop: ['ループ追加', 'ツリーに近道を加え、別の経路で戻れるようにします。'],
  ring: ['外周一周', '内側の道を残し、外周を一周する迂回路を加えます。'],
  required: ['外周必須', '左右の部屋を行き来するには、必ず外周を通ります。'],
  long: ['外周長距離', '左右を外周の長い一本道だけでつなぎます。'],
} as const
export type Pattern = keyof typeof patterns
export type Shape = 'L' | 'Z'
export type Routing = {pattern?: Pattern; shape?: Shape}
type Layout = ReturnType<typeof place>

function pair(a: Rect,b: Rect) {
  const p = center(a), q = center(b)
  return {a,b,d:Math.abs(p.x-q.x)+Math.abs(p.y-q.y)}
}
type Edge = ReturnType<typeof pair>

// Kruskal's algorithm on room centers. Keep non-tree edges for shortcuts.
function plan(rooms: Rect[]) {
  const candidates = rooms.flatMap((a,i)=>rooms.slice(i+1).map(b=>pair(a,b)))
  candidates.sort((a,b)=>a.d-b.d)
  const group = new Map(rooms.map(r=>[r,r]))
  const tree: Edge[] = [], spare: Edge[] = []
  for (const edge of candidates) {
    const a = group.get(edge.a), b = group.get(edge.b)
    if (a===b) {
      spare.push(edge)
      continue
    }
    tree.push(edge)
    for (const room of rooms) if (group.get(room)===b) group.set(room,a!)

  }
  return {tree,spare}
}

export function trace(start:Point, ...via:Point[]) {
  const p = {...start}
  const cells = [start]
  for (const q of via) {
    for (const axis of ['x','y'] as const) {
      while (p[axis] !== q[axis]) {
        p[axis] += Math.sign(q[axis]-p[axis])
        cells.push({...p})
      }
    }
  }
  return cells
}

function routes({a,b}:Edge, shape:Shape) {
  const p=center(a), q=center(b)
  if (shape==='L') return [trace(p,q),trace(p,{x:p.x,y:q.y},q)]
  // Put both turns in the gap between facing walls. Offset aligned doors.
  const gapX = Math.max(a.x,b.x)-Math.min(a.x+a.w,b.x+b.w)
  const gapY = Math.max(a.y,b.y)-Math.min(a.y+a.h,b.y+b.h)
  if (gapX>=gapY) {
    const x = Math.max(a.x,b.x)-Math.ceil(gapX/2)
    if (p.y===q.y) {p.y--;q.y++}
    return [trace(p,{x,y:p.y},{x,y:q.y},q)]
  }
  const y = Math.max(a.y,b.y)-Math.ceil(gapY/2)
  if (p.x===q.x) {p.x--;q.x++}
  return [trace(p,{x:p.x,y},{x:q.x,y},q)]
}

export function connect(layout:Layout,{pattern='tree',shape='L'}:Routing) {
  const {left,right,width,height} = layout
  const steps: Step[] = [...layout.steps]
  const rooms = [...left,...right]
  const floor = Array.from({length:height},()=>Array<number>(width).fill(0))
  for (const r of rooms) {
    for(let y=r.y;y<r.y+r.h;y++) floor[y].fill(1,r.x,r.x+r.w)
  }
  function dig(cells:Point[], role:'inner'|'shortcut'|'perimeter'='inner') {
    for (const {x,y} of cells) floor[y][x] ||= 2
    steps.push({kind:'path',cells,role})
  }
  function route(edge: Edge, style:Shape = shape) {
    const options = routes(edge,style)
    // Prefer the L orientation that crosses fewer unrelated rooms.
    const score = (cells:Point[])=>cells.filter(({x,y})=>floor[y][x]===1).length
    return options.length===1 || score(options[0])<=score(options[1]) ? options[0] : options[1]
  }

  const west = plan(left), east = plan(right)
  const tree = [...west.tree,...east.tree]
  const bridges = left.flatMap(a=>right.map(b=>pair(a,b))).sort((a,b)=>a.d-b.d)
  if (pattern!=='required' && pattern!=='long') tree.push(bridges[0])
  for (const edge of tree) dig(route(edge))
  if (pattern==='tree') return steps

  const top = (rooms:Rect[])=>center(rooms.reduce((a,b)=>a.y<=b.y?a:b))
  const a=top(left), b=top(right)
  if (pattern==='loop') {
    const shortcuts = [...west.spare,...east.spare,...bridges.slice(1)]
      .sort((a,b)=>a.d-b.d)
    // Require new floor in both renderings so changing shape keeps the same pairs.
    const other = shape==='L' ? 'Z' : 'L'
    const alternate = floor.map(row=>row.map(n=>n===1))
    function mark(cells:Point[]) {
      for (const {x,y} of cells) alternate[y][x]=true
    }
    for (const edge of tree) mark(route(edge,other))
    const limit = Math.ceil(rooms.length/6)
    let remaining = limit
    for (const edge of shortcuts) {
      const cells = route(edge)
      if (cells.filter(({x,y})=>!floor[y][x]).length<3) continue
      const second = route(edge,other)
      if (second.filter(({x,y})=>!alternate[y][x]).length<3) continue
      mark(second)
      dig(cells,'shortcut')
      if (--remaining===0) break
    }
    // A compact layout may have no usable shortcut between nearby rooms.
    if (remaining===limit) {
      dig(trace(a,{x:a.x,y:2},{x:b.x,y:2},b),'shortcut')
    }
    return steps
  }

  const bottom=height-2, end=width-2
  const start={x:a.x,y:1}, finish={x:b.x,y:1}
  dig(trace(a,start),'perimeter')
  const corners = [start,{x:1,y:1},{x:1,y:bottom},{x:end,y:bottom},{x:end,y:1},finish]
  for (let i=1;i<corners.length;i++) dig(trace(corners[i-1],corners[i]),'perimeter')
  dig(trace(finish,b),'perimeter')
  if (pattern!=='long') dig(trace(start,finish),'perimeter')
  return steps
}
